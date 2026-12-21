import {app,BrowserWindow,dialog,powerMonitor} from 'electron'
import {join} from 'node:path'
import {writeFile} from 'node:fs/promises'
import {channels} from '../../shared/ipc'
import {request,initial,type MonitorState,type PhoneReading} from '../../shared/monitor'
import type {SystemMonitor} from '../system/monitor'
import type {NativeHost} from '../system/windows'
import {register} from '../media/ipc'
import {Archive} from './history'
import {Pipeline} from './pipeline'
import {renderReport} from './reports'
import {AlertEngine} from './alerts'
import {feed} from './feed'

async function pdf(html:string){
  const preview=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,javascript:false}})
  try{
    await preview.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html))
    return await preview.webContents.printToPDF({printBackground:true})
  }finally{preview.destroy()}
}

function open(){
  let db:Archive|undefined
  try{
    db=new Archive(join(app.getPath('userData'),'monitor.sqlite'))
    db.cleanup(Date.now())
    db.events();db.alerts()
    return db
  }catch{
    db?.close()
    const temp=new Archive(':memory:')
    temp.issue='Monitoring database unavailable. Using temporary storage for this session. Original file retained.'
    return temp
  }
}
export function bindMonitoring(win:BrowserWindow,url:string,monitor:SystemMonitor,host:NativeHost,notify:(title:string,body:string)=>void){
  const db=open(),p=new Pipeline(db.device,monitor,host)
  const phones=new Map<string,PhoneReading>()
  p.events=[...p.events,...db.events()]
  let incidents=db.alerts()
  const alerts=()=>incidents
  const engine=new AlertEngine(a=>{
    incidents=[a,...incidents.filter(v=>v.id!==a.id)].slice(0,100)
    try{db.incident(a)}catch{db.issue='Could not record alert history.'}
  },a=>{if(db.prefs.notifications)notify(a.severity+' · '+a.status,a.text)})
  const config=()=>{
    engine.configure(db.prefs.rules,alerts())
    p.rulesActive=db.prefs.rules.some(r=>r.enabled)
    p.enabled=new Set(db.prefs.enabled)
    p.recording=db.prefs.record
    p.processEnabled=db.prefs.processes
    if(!p.processEnabled)p.processes.clear()
    monitor.intervalOverride=db.prefs.interval*1000
  }
  config()
  p.onEvent=e=>{try{db.addEvent(e.at,e.message)}catch{db.issue='Event storage unavailable.'}}
  p.onEvent(p.events[0])
  p.onBatch=(items,now)=>{
    db.record(items,now)
    engine.sample(db.prefs.rules,items,now)
  }
  const suspend=()=>{engine.interrupt();p.interrupt(false)},resume=()=>p.interrupt(true)
  powerMonitor.on('suspend',suspend).on('resume',resume)
  function close(){
    powerMonitor.off('suspend',suspend).off('resume',resume)
    p.close();host.close();db.close();phones.clear()
  }
  const confirm=async(message:string)=>(await dialog.showMessageBox(win,{type:'warning',message,buttons:['Cancel','Confirm'],defaultId:0,cancelId:0})).response===1
  register(win,url)(channels.monitor,1,async(raw):Promise<MonitorState>=>{
    const op=request.parse(raw)
    if(op.type!=='read'&&!win.isFocused())throw Error('Bring ORBIT to the foreground')
    let preview:string|undefined
    switch(op.type){
      case 'save':
        if(op.prefs.rules.some(r=>r.device!==db.device))throw Error('Unknown monitoring source')
        if((op.prefs.days<db.prefs.days||op.prefs.budget<db.prefs.budget||op.prefs.rawHours<db.prefs.rawHours)&&
          !await confirm('Reduce retention? Older monitoring samples may be permanently discarded.'))break
        db.save(op.prefs);config();break
      case 'reset':
        if(await confirm('Reset monitoring preferences and rules? The default retention limits will apply.')){
          db.save(initial);config()
        }
        break
      case 'clear':
        if(await confirm('Permanently delete recorded metrics, sessions, monitoring alerts and events?')){
          db.clear();p.events=[];incidents=[];engine.reset();config()
        }
        break
      case 'report':{
        const text=renderReport(op.report,op.format,op.range,p.values(),alerts(),id=>db.range({...op.range,metric:id}))
        if(!op.save){preview=text.slice(0,30000)+(text.length>30000?'…':'');break}
        const ext=op.format.toLowerCase()
        const result=await dialog.showSaveDialog(win,{defaultPath:'ORBIT-'+op.report+'.'+ext,filters:[{name:op.format,extensions:[ext]}]})
        if(result.filePath&&!result.canceled&&result.filePath.toLowerCase().endsWith('.'+ext)){
          await writeFile(result.filePath,op.format==='PDF'?await pdf(text):text)
          db.report(op.report,op.format)
          preview='Saved '+op.report+' report.'
        }
        break
      }
      case 'alert':engine.action(op.id,op.action,Date.now());break
      case 'read':p.observe(op.processes);break
    }
    const r=op.type==='read'?op.range:undefined
    const prior=r&&r.from>=r.to-r.from?db.range({...r,from:r.from-(r.to-r.from),to:r.from}):[]
    const at=Date.now()
    return {device:p.device,at,mode:monitor.performance(),items:[...p.values(),...p.connections()],tasks:op.type==='read'&&op.processes?p.tasks():[],phones:[...phones.values()].filter(x=>at-x.at<45000),
      prefs:db.prefs,events:p.events,alerts:alerts(),points:r?db.range(r):[],prior,sessions:r?db.sessions():[],bytes:db.bytes,issue:db.issue,preview}
  })
  return {...feed(p,db,phones,alerts),close}
}
