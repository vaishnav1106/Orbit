import {z} from 'zod'

export const groups=['CPU','GPU','Memory','Storage','Battery','Network','Thermal','Processes','Hardware'] as const
export const sections=['Overview',...groups,'History','Alerts'] as const
export const status=['available','estimated','unsupported','denied','unavailable','stale','error'] as const
export type Group=typeof groups[number]
export type Section=typeof sections[number]
const key=z.string().regex(/^[a-zA-Z0-9._-]{1,78}$/)
const at=z.int().nonnegative().max(8640000000000000)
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
export const alertRow=z.strictObject({id:z.uuid(),rule:z.uuid().optional(),notify:z.boolean().optional(),updated:at.optional(),metric:key,at,severity:z.enum(['Info','Warning','Critical']),
  text:z.string().max(140),status:z.enum(['Active','Recovered','Acknowledged','Dismissed','Snoozed']),until:at})
export type Incident=z.infer<typeof alertRow>
export const range=z.strictObject({metric:key,from:at,to:at}).refine(r=>r.to>r.from&&r.to-r.from<=366*86400000)
export type Range=z.infer<typeof range>
export function evidence(m:Metric|undefined,data:Point[],r:Range,previous?:Point[]){
  const stats=summarize(data)
  if(!m||!stats.count)return 'No retained readings in this interval.'
  const known=data.filter(p=>p.avg!=null)
  const delta=known[known.length-1].avg!-known[0].avg!
  const prior=previous?summarize(previous).avg:null
  return [m.name+' · '+new Date(r.from).toLocaleString()+' – '+new Date(r.to).toLocaleString(),
    'Mean '+fmt(stats.avg,m.unit)+', peak '+fmt(stats.max,m.unit)+', low '+fmt(stats.min,m.unit),
    known.length>1?'Change between first and last bucket '+fmt(delta,m.unit):'',
    prior==null?'':'Previous interval mean '+fmt(prior,m.unit),
    stats.total==null?'':'Estimated observed transfer '+fmt(stats.total,'B'),
    stats.count+' readings · '+Math.min(100,Math.round(stats.covered*100/(r.to-r.from)))+'% time covered. Gaps excluded.'].filter(Boolean).join(' · ')
}
export function recordable(m:Metric){
  return !m.id.startsWith('peer.')&&m.unit!==''&&m.category!=='Processes'&&m.category!=='Hardware'&&m.unit!=='count'&&
    !/\.(received|sent|started|duration|cycles|limit|total|capacity|design|full|speed|size|shared|dedicated)$/.test(m.id)&&!m.id.includes('.engine')
}
export const windows=[['1 hour',3600000],['24 hours',86400000],['7 days',604800000],['30 days',2592000000],['90 days',7776000000]] as const
export const monitorSubscribe=z.strictObject({section:z.enum(sections),offset:z.int().min(0).max(1024),seconds:z.int().min(2).max(60),ids:z.array(key).max(16).optional(),top:z.boolean().optional(),alerts:z.boolean().optional()})
export type Subscription=z.infer<typeof monitorSubscribe>
export const packet=z.strictObject({delta:z.literal(true).optional(),device:z.uuid(),section:z.enum(sections),at,offset:z.int().nonnegative(),total:z.int().nonnegative(),
  items:z.array(metric).max(16),tasks:z.array(processRow).max(14),alerts:z.array(alertRow).max(10),denied:z.boolean()})
export type Packet=z.infer<typeof packet>
// Only omit readings when their category, key, value, quality and collection time still match.
export function incremental(previous:Packet|undefined,next:Packet):Packet{
  if(!previous||next.denied||previous.device!==next.device||previous.section!==next.section||previous.offset!==next.offset||
    previous.items.length!==next.items.length||!next.items.length||
    next.items.some((m,i)=>previous.items[i].id!==m.id||previous.items[i].category!==m.category))return next
  const items=next.items.filter((m,i)=>JSON.stringify(m)!==JSON.stringify(previous.items[i]))
  return items.length===next.items.length?next:{...next,delta:true,items}
}
export function expand(previous:Packet|undefined,next:Packet):Packet{
  if(!next.delta)return next
  if(!previous||next.denied||previous.device!==next.device||previous.section!==next.section||previous.offset!==next.offset)throw Error('Missing monitor snapshot')
  const items=previous.items.map(m=>next.items.find(v=>v.id===m.id&&v.category===m.category)??m)
  return {...next,items,delta:undefined}
}
export const historyPage=z.strictObject({device:z.uuid(),range,points:z.array(sample).max(48),denied:z.boolean()})
export type HistoryPage=z.infer<typeof historyPage>
export const phoneSchema=z.strictObject({model:z.string().max(90),version:z.string().max(40),app:z.string().max(40),
  battery:z.number().min(0).max(100).optional(),charging:z.boolean().optional(),memory:at.optional(),storage:at.optional(),
  network:z.enum(['Offline','Wi-Fi','VPN','Cellular','Other','Ethernet','Unknown']),uptime:z.number().nonnegative().optional(),
  thermal:z.string().max(36).optional(),temperature:z.number().min(-60).max(180).optional(),
  received:at.optional(),sent:at.optional(),appMemory:at.optional()})
export type Phone=z.infer<typeof phoneSchema>
