import type {Permission} from '../../../packages/protocol'
import {summaryIds,recordable,type Metric,type Incident} from '../../../packages/protocol/monitor'
import type {MonitorPort} from '../../../packages/sdk'
import type {PhoneReading} from '../../shared/monitor'
import type {Archive} from './history'
import type {Pipeline} from './pipeline'
import {safeField} from './reports'

type Allow=(p:Permission)=>boolean
export function feed(p:Pipeline,db:Archive,phones:Map<string,PhoneReading>,incidents:()=>Incident[]):MonitorPort {
  function can(m:Metric,allow:Allow){
    if(!allow('telemetry.read')||!safeField(m))return false
    if(m.category==='Network')return allow('network.read')
    if(m.category==='Hardware'||/\.(model|vendor|driver|class|bus|medium|cores|L2|L3)$/.test(m.id))
      return db.prefs.remoteHardware&&allow('hardware.read')
    return true
  }
  return {
    page(device,q,allow){
      const {section,offset}=q
      const processes=section==='Processes',alerts=section==='Alerts'
      const denied=!allow('telemetry.read')||processes&&(!db.prefs.processes||!db.prefs.remoteProcesses||!allow('process.read'))||
        alerts&&!allow('alerts.read')||section==='Network'&&!allow('network.read')||
        section==='Hardware'&&(!db.prefs.remoteHardware||!allow('hardware.read'))||
        section==='History'&&(!db.prefs.remoteHistory||!allow('history.read'))
      const at=Date.now()
      if(denied)return {device,section,offset,at,total:0,items:[],alerts:[],tasks:[],denied}
      const top=q.section==='Overview'&&q.top&&db.prefs.processes&&db.prefs.remoteProcesses&&allow('process.read')
      const news=q.alerts&&allow('alerts.read')
      p.observe(!!(processes||top))
      const all=p.values()
      const rows=all.filter(m=>can(m,allow)&&(section==='Overview'?(q.ids??summaryIds).includes(m.id):
        section==='History'?recordable(m):section===m.category&&(!q.ids||q.ids.includes(m.id))))
      const tasks=processes||top?p.tasks().slice().sort((a,b)=>(b.cpu??-1)-(a.cpu??-1)||(b.bytes??0)-(a.bytes??0)):[]
      const events=alerts||news?incidents().filter(a=>all.some(m=>m.id===a.metric&&can(m,allow))):[]
      return {device,section,offset,at,total:processes?tasks.length:alerts?events.length:rows.length,denied,
        items:rows.slice(offset,offset+(section==='Overview'&&q.ids?12:10)).map(m=>({...m,device})),tasks:top?tasks.slice(0,3):tasks.slice(offset,offset+10),alerts:alerts?events.slice(offset,offset+10):events.slice(0,4)}
    },
    history(device,range,allow){
      const m=p.values().find(x=>x.id===range.metric&&recordable(x))
      const denied=!m||!db.prefs.remoteHistory||!allow('history.read')||!can(m,allow)
      return {device,range,points:denied?[]:db.range(range,48),denied}
    },
    presence(identity,online){p.presence(identity.id,identity.name,online)},
    phone(identity,info){
      if(info)phones.set(identity.id,{device:identity.id,at:Date.now(),name:identity.name,info})
      else phones.delete(identity.id)
    }
  }
}
