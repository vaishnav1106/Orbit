import {fresh,telemetry,type Telemetry} from '../../../packages/protocol'
import type {Page} from './navigation'

export function reading(raw:unknown,host:string,now:number){
  const parsed=telemetry.safeParse(raw)
  if(!parsed.success||parsed.data.device!==host||!fresh(parsed.data,now))return
  return parsed.data
}
export function interval(page:Page,seconds:number){
  if(page==='Devices')return 8
  return ['Home','Panel','Details','Media'].includes(page)?Math.min(10,Math.max(2,seconds)):0
}
export const history=(items:Telemetry[],value:Telemetry)=>[...items.filter(s=>s.measured<value.measured).slice(-29),value]
export const percent=(value?:number|null)=>value==null?'—':Math.round(value)+'%'
export function bytes(value?:number|null){
  if(value==null)return '—'
  const scale=Math.min(4,Math.floor(Math.log2(Math.max(1,value))/10))
  return (value/(1024**scale)).toFixed(scale?1:0)+' '+['B','KiB','MiB','GiB','TiB'][scale]
}
export function uptime(seconds?:number|null){
  if(seconds==null)return '—'
  return Math.floor(seconds/3600)+' h '+Math.floor(seconds/60%60)+' min'
}
export function resumeAfterBackground(state:string,pairing:boolean){
  return !pairing&&['connected','connecting','reconnecting','authenticating'].includes(state)
}
export function canRetry(foreground:boolean,auto:boolean,revoked:boolean,pairing:boolean){
  return foreground&&auto&&!revoked&&!pairing
}
