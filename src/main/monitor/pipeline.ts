import {fields} from '../system/metrics'
import type {NativeHost} from '../system/windows'
import type {SystemMonitor} from '../system/monitor'
import {type Group,type Task,type Metric,groups,processRow,current} from '../../../packages/protocol/monitor'
import {batch,Hardware,list,number} from './hardware'
import {Scheduler,processShare,type Job} from './schedule'

export class Processes{
  private previous=new Map<number,{started:number;cpu:number;ticks:number}>()
  rows:Task[]=[]
  at=0
  clear(){this.rows=[];this.at=0;this.previous.clear()}
  update(raw:unknown,logical:number,now:number){
    const data=fields(raw), ticks=number(data.ticks)
    const next=new Map<number,{started:number;cpu:number;ticks:number}>()
    this.rows=list(data.rows,1024).flatMap(p=>{
      const id=number(p.pid),cpu=number(p.cpu),started=number(p.started)
      if(id==null||typeof p.name!=='string')return []
      let load:number|null=null
      if(ticks!=null&&cpu!=null&&started!=null){
        const prior=this.previous.get(id)
        if(prior?.started===started)load=processShare(prior.cpu,cpu,ticks-prior.ticks,logical)
        next.set(id,{started,cpu,ticks})
      }
      const parsed=processRow.safeParse({pid:id,name:p.name.slice(0,72),cpu:load,bytes:number(p.bytes),threads:number(p.threads),started,state:'Running'})
      return parsed.success?[parsed.data]:[]
    })
    this.at=now;this.previous=next
  }
}
export type EventRow={at:number;message:string}
export class Pipeline{
  readonly scheduler=new Scheduler()
  readonly processes=new Processes()
  readonly hardware:Hardware
  events:EventRow[]=[]
  private peers=new Map<string,{name:string;online:boolean}>()
  presence(id:string,name:string,online:boolean){
    this.peers.set(id,{name,online})
    if(this.peers.size>32)this.peers.delete(this.peers.keys().next().value!)
    this.event(online?'Authorized device connected':'Authorized device disconnected')
  }
  connections(){
    const b=batch(this.device,Date.now(),45000,'ORBIT Connect')
    for(const [id,peer] of this.peers)b.add('Network','peer.'+id+'.online',peer.name+' online',Number(peer.online),'flag','measured')
    return b.items
  }
  private last=new Map<string,string>()
  private until=0
  private processesUntil=0
  private closed=false
  recording=false
  processEnabled=false
  enabled=new Set<Group>(groups)
  rulesActive=false
  onEvent?:(item:EventRow)=>void
  onBatch?:(readings:Metric[],time:number)=>void
  constructor(readonly device:string,readonly monitor:SystemMonitor,host:NativeHost){
    this.hardware=new Hardware(device)
    monitor.onStop=()=>this.close()
    monitor.onSample=(s,raw,background)=>{
      try{
        const now=s.at
        this.hardware.basic(s,raw,background?45000:15000)
        if(s.uptime!=null&&!this.last.has('boot')){
          this.last.set('boot','observed')
          this.event('System startup · estimated from uptime',now-Math.round(s.uptime*1000))
        }
        this.change('Network',s.network?.connected?s.network.kind+' connected':s.network?'Disconnected':'Unknown')
        this.change('Power source',s.battery?.ac==null?'Unknown':s.battery.ac?'AC':'Battery')
        this.change('Charging',s.battery?.charging==null?'Unknown':s.battery.charging?'Active':'Inactive')
        this.change('Windows helper',s.nativeAvailable?'Available':'Unavailable')
        const watching=now<this.until
        if(watching||this.recording||this.rulesActive){
          const jobs:Job[]=['inventory']
          if(this.enabled.has('GPU')||this.enabled.has('Storage'))jobs.push('activity')
          if(this.enabled.has('Thermal')||this.enabled.has('Storage'))jobs.push('sensors')
          if(this.enabled.has('Battery')||this.enabled.has('Memory'))jobs.push('power')
          if(this.processEnabled&&now<this.processesUntil&&this.enabled.has('Processes'))jobs.push('processes')
          void this.scheduler.collect(now,monitor.performance(),background&&!watching,jobs,async(job,signal)=>{
            const result=await host.request(job,signal)
            if(signal.aborted||this.closed)return false
            if(job==='processes'){
              if(this.processEnabled&&result)this.processes.update(result,s.logical,Date.now())
              else this.processes.clear()
            }else if(result)this.hardware.accept(job,result,monitor.snapshot)
            this.change(job+' collector',result?'Available':'Unavailable')
            return !!result
          })
        }
        if(now>=this.processesUntil||!this.processEnabled)this.processes.clear()
        if(this.recording||this.rulesActive)this.onBatch?.([...this.values(now),...this.connections()],now)
      }catch{this.change('Monitoring','Partial readings')}
    }
    this.event('ORBIT agent started')
  }
  observe(processes=false){
    if(this.closed)return
    this.until=Date.now()+18000
    if(processes)this.processesUntil=this.until
  }
  values(at=Date.now()){return this.hardware.metrics.filter(m=>this.enabled.has(m.category)).map(m=>current(m,at))}
  tasks(){return this.processEnabled&&this.enabled.has('Processes')&&Date.now()-this.processes.at<22000?this.processes.rows:[]}
  change(key:string,value:string){
    if(this.last.has(key)&&this.last.get(key)!==value)this.event(key+' · '+value)
    this.last.set(key,value)
  }
  event(message:string,at=Date.now()){
    const item={at,message}
    this.events=[item,...this.events].sort((a,b)=>b.at-a.at).slice(0,100)
    this.onEvent?.(item)
  }
  interrupt(resume:boolean){
    this.scheduler.reset();this.hardware.reset();this.processes.clear()
    this.event(resume?'System resumed':'System suspended')
    if(resume)this.monitor.resume()
  }
  close(){
    if(this.closed)return
    this.closed=true
    this.scheduler.close();this.processes.clear()
    this.event('ORBIT agent stopped')
  }
}
