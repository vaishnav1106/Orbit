import { z } from 'zod'
import { priorities } from '../productivity'
import { inRange } from './theme'

export const modes=['Balanced','Lightweight','Detailed'] as const
export const categories=['Task','Calendar','Reminder','Focus','Routine','Battery','System','Assistant','Media','Automation'] as const
export type Category=typeof categories[number]
export const locales=['en-US','en-GB','en-IN'] as const
const clock=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const optionsSchema=z.strictObject({
  locale:z.enum(locales),date:z.enum(['Full','Short']),clock:z.enum(['12 hour','24 hour']),week:z.enum(['Monday','Sunday']),
  priority:z.enum(priorities),routine:clock,performance:z.enum(modes),focusRing:z.boolean(),
  enabled:z.array(z.enum(categories)).max(categories.length),quiet:z.boolean(),from:clock,to:clock,
  sound:z.boolean(),snooze:z.int().min(5).max(180)
}).refine(o=>!o.quiet||o.from!==o.to)
export type Options=z.infer<typeof optionsSchema>
export const options:Options={locale:'en-US',date:'Full',clock:'12 hour',week:'Monday',priority:'Medium',routine:'18:00',
  performance:'Balanced',focusRing:false,enabled:['Reminder','Focus','Assistant','Automation'],quiet:false,
  from:'22:00',to:'07:00',sound:false,snooze:30}
export function allowed(p:Options,c:Category,now=new Date()){
  return p.enabled.includes(c)&&!(p.quiet&&inRange(now.toTimeString().slice(0,5),p.from,p.to))
}
export const intervals={Balanced:2000,Lightweight:6000,Detailed:1500}
export interface Alert {id:string;at:number;category:Category;title:string;body:string}
export interface About {app:string;electron:string;os:string}
const strings = {
  'en-US': { today:'Today',settings:'Settings',search:'Search settings',unavailable:'Unavailable',welcome:'Welcome to ORBIT',next:'Next',finish:'Finish setup',skip:'Skip setup' }
}
export type MessageId=keyof typeof strings['en-US']
export function translate(key:MessageId,locale:string){
  const locales:Record<string,Partial<typeof strings['en-US']>>=strings
  return locales[locale]?.[key]??strings['en-US'][key]
}
export function formats(o:Options){
  return {
    text:(key:MessageId)=>translate(key,o.locale),
    date:(date:Date)=>date.toLocaleDateString(o.locale,{dateStyle:o.date==='Full'?'full':'short'}),
    time:(date:Date)=>date.toLocaleTimeString(o.locale,{hour:'numeric',minute:'2-digit',hour12:o.clock==='12 hour'}),
    number:(n:number)=>n.toLocaleString(o.locale),
    relative:(minutes:number)=>new Intl.RelativeTimeFormat(o.locale,{numeric:'auto'}).format(minutes,'minute')
  }
}
