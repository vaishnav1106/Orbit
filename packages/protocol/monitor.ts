import {z} from 'zod'

export const groups=['CPU','GPU','Memory','Storage','Battery','Network','Thermal','Processes','Hardware'] as const
export const sections=['Overview',...groups,'History','Alerts'] as const
export const status=['available','estimated','unsupported','denied','unavailable','stale','error'] as const
export type Group=typeof groups[number]
export type Section=typeof sections[number]
const key=z.string().regex(/^[a-zA-Z0-9._-]{1,78}$/)
const at=z.int().nonnegative()
const state=z.enum(status)
const value=z.union([z.number().finite(),z.string().min(1).max(100)])
export const metric=z.strictObject({
  version:z.literal(1),device:key,component:key,id:key,category:z.enum(groups),name:z.string().min(1).max(80),
  unit:z.string().max(14),value:value.nullable(),source:z.string().min(1).max(48),at,ttl:z.int().min(1).max(172800000),
  state,quality:z.enum(['measured','derived','estimated','reported','unknown']),error:z.string().max(100).optional()
}).refine(m=>((m.state==='available'||m.state==='estimated')===(m.value!==null))&&
  (m.state==='estimated')===(m.quality==='estimated')&&
  !(m.unit==='%'&&typeof m.value==='number'&&(m.value<0||m.value>100)))
export type Metric=z.infer<typeof metric>
export const active=(m:Metric,now=Date.now())=>m.value!=null&&m.at<=now+5000&&now-m.at<m.ttl
export const current=(m:Metric,now=Date.now()):Metric=>m.value==null||active(m,now)?m:
  {...m,value:null,state:'stale',quality:'unknown',error:'Waiting for a fresh reading'}
export const fmt=(v:Metric['value']|undefined,unit='',fahrenheit=false)=>{
  if(v==null)return '—'
  if(typeof v==='string')return v
  if(fahrenheit&&unit==='°C')return (v*1.8+32).toFixed(1)+' °F'
  if(unit==='B'||unit==='B/s'){
    const i=Math.max(0,Math.min(4,Math.floor(Math.log2(Math.max(v,1))/10)))
    return +(v/1024**i).toFixed(2)+' '+['B','KiB','MiB','GiB','TiB'][i]+(unit==='B/s'?'/s':'')
  }
  if(unit==='s'&&v>=60)return Math.floor(v/3600)+'h '+Math.floor(v/60%60)+'m'
  return +v.toFixed(2)+(unit==='%'?'%':unit?' '+unit:'')
}
export const sample=z.strictObject({at,min:z.number().nullable(),max:z.number().nullable(),avg:z.number().nullable(),
  count:z.int().nonnegative(),missing:z.int().nonnegative(),covered:z.number().nonnegative(),total:z.number().nullable()})
export type Point=z.infer<typeof sample>
export const processRow=z.strictObject({pid:z.int().nonnegative(),name:z.string().min(1).max(72),cpu:z.number().min(0).max(100).nullable(),
  bytes:at.nullable(),threads:at.nullable(),started:at.nullable(),state:z.string().max(30)})
export type Task=z.infer<typeof processRow>
export const summaryIds=['cpu.load','memory.load','gpu.0.load','battery.level','storage.free','network.down','network.up','system.uptime','cpu.temperature','gpu.0.temperature','network.connected']
export const labels={available:'Available',estimated:'Estimate',unsupported:'Unsupported',unavailable:'Temporarily unavailable',denied:'Permission denied',stale:'Stale',error:'Collection error'}

export function summarize(points:Point[]){
  const valid=points.filter(p=>p.count&&p.avg!=null)
  const count=valid.reduce((s,p)=>s+p.count,0)
  const totals=valid.filter(p=>p.total!=null)
  return {count,min:count?Math.min(...valid.map(p=>p.min!)):null,max:count?Math.max(...valid.map(p=>p.max!)):null,
    avg:count?valid.reduce((s,p)=>s+p.avg!*p.count,0)/count:null,
    missing:points.reduce((s,p)=>s+p.missing,0),covered:points.reduce((s,p)=>s+p.covered,0),
    total:totals.length?totals.reduce((s,p)=>s+p.total!,0):null}
}
export function series(points:Point[],limit=96){
  const size=Math.max(1,Math.ceil(points.length/limit)), out:Point[]=[]
  for(let i=0;i<points.length;i+=size){
    const group=points.slice(i,i+size)
    out.push({at:group[0].at,...summarize(group)})
  }
  return out
}
