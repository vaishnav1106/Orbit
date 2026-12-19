import {Notification,type BrowserWindow} from 'electron'
import {z} from 'zod'
import {allowed,categories,type Alert,type Category,type Options} from '../../shared/personal/preferences'
import {dayKey,dueAt} from '../../shared/productivity'
import type {SystemSnapshot} from '../../shared/system'
import type {ProductivityDatabase} from '../productivity/database'

const record=z.strictObject({title:z.string(),body:z.string(),category:z.enum(categories),id:z.string(),at:z.number()})
const archive=z.strictObject({history:z.array(record).max(80),pending:z.array(record).max(16),seen:z.array(z.string()).max(300)})
export class Notices {
  private data:z.infer<typeof archive>
  private next=0
  private shows=0
  private batch=0
  constructor(private win:BrowserWindow,private db:ProductivityDatabase,private prefs:()=>Options,private emit:(a:Alert)=>void){
    const row=db.db.prepare("SELECT body FROM personalization_device WHERE key='notices'").get()
    this.data=archive.safeParse(row&&JSON.parse(String(row.body))).data??{history:[],pending:[],seen:[]}
  }
  get history(){return this.data.history}
  private save(){
    this.db.db.prepare("INSERT OR REPLACE INTO personalization_device VALUES('notices',?)").run(JSON.stringify(this.data))
  }
  clear(){this.data.history=[];this.data.pending=[];this.save()}
  snooze(id:string){
    const a=this.history.find(t=>t.id===id)
    if(!a)return
    this.data.pending=[{...a,at:Date.now()+this.prefs().snooze*60000},...this.data.pending.filter(t=>t.id!==id)].slice(0,16)
    this.save()
  }
  publish(category:Category,title:string,body:string,id:string=crypto.randomUUID(),direct=false){
    const now=Date.now()
    if(this.win.isDestroyed()||!allowed(this.prefs(),category)||this.data.seen.includes(id))return false
    const a={category,title,body,at:now,id}
    this.data.seen=[id,...this.data.seen].slice(0,300)
    this.data.history=[a,...this.history].slice(0,80)
    this.save()
    if(now-this.batch>30000){this.batch=now;this.shows=0}
    if(++this.shows<=3){
      if(!direct)this.emit(a)
      if(!this.win.isFocused()&&Notification.isSupported()){
        const n=new Notification({title,body,silent:!this.prefs().sound})
        n.once('click',()=>{if(!this.win.isDestroyed()){this.win.show();this.win.focus()}})
        n.show()
      }
    }
    return true
  }
  sample(s:SystemSnapshot){
    const slot=Math.floor(Date.now()/3600000)
    if(s.battery?.percent!=null&&s.battery.percent<=15&&s.battery.ac!==true)this.publish('Battery','Low battery',s.battery.percent+'% remaining','battery-'+slot)
    if((s.memory?.percent??0)>=90)this.publish('System','Memory warning','At least 90% of memory is in use.','memory-'+slot)
  }
  tick(){
    const now=Date.now()
    if(now<this.next)return
    this.next=now+30000
    const pending=this.data.pending.filter(a=>a.at<=now)
    if(pending.length){
      this.data.pending=this.data.pending.filter(a=>a.at>now)
      this.save()
      for(const a of pending)this.publish(a.category,a.title,a.body)
    }
    const p=this.prefs()
    if(!p.enabled.some(c=>['Task','Calendar','Routine'].includes(c)))return
    const w=this.db.snapshot()
    const due=(t:{date:string;time:string})=>dueAt(t)<=now&&dueAt(t)>now-900000
    for(const task of w.tasks.filter(t=>!t.archived&&t.status!=='Completed'&&due(t)))this.publish('Task','Task due',task.title,task.id+'-'+dueAt(task))
    for(const event of w.appointments.filter(e=>!e.done&&!e.reminder&&due(e)))this.publish('Calendar','Calendar event',event.title,event.id+'-'+dueAt(event))
    const day=dayKey()
    if(due({date:day,time:p.routine})&&w.trackers.some(t=>!t.habit&&!t.days.includes(day)))this.publish('Routine','Routine reminder','You have incomplete steps.','routine-'+day)
  }
}
