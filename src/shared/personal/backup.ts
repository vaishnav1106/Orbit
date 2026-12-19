import { z } from 'zod'
import { defaults,personalSchema,themeSchema,type Personal } from './schema'
import { current, navigation,profileSchema,title } from './profiles'
import { initialLayout,layoutSchema } from './widgets'

export const kinds=['Workspace','Layout','Settings','Configuration'] as const
export type Kind=typeof kinds[number]
export const themeFile=z.strictObject({format:z.literal('orbit-theme'),version:z.literal(1),theme:themeSchema})
const header={format:z.literal('orbit-personal'),version:z.literal(1)}
const portable=personalSchema.pick({look:true,options:true,keys:true})
export const archive=z.discriminatedUnion('kind',[
  z.strictObject({...header,kind:z.literal('Workspace'),data:profileSchema}),
  z.strictObject({...header,kind:z.literal('Layout'),data:layoutSchema}),
  z.strictObject({...header,kind:z.literal('Settings'),data:portable}),
  z.strictObject({...header,kind:z.literal('Configuration'),data:personalSchema})
])
export type Archive=z.infer<typeof archive>
// Strict schemas constrain every field. Also reject recognizable secrets and code in free text.
export function checked<T>(value:T) {
  if(/(?:sk-|gh[pousr]_|github_pat_)[\w-]{12,}|-----BEGIN [\w ]*PRIVATE KEY|(?:password|api[_ -]?key|token)\s*=|\b(?:eval|alert|require|url|import|function|javascript)\s*\(|=>|@import|[{}]\s*;/i.test(JSON.stringify(value))) throw Error()
  return value
}
export function pack(p:Personal,kind:Kind) {
  const {look,options,keys}=p
  const data=kind==='Configuration'?p:kind==='Settings'?{look,options,keys}:
    kind==='Workspace'?current(p.profiles):current(p.profiles).layout
  return checked(archive.parse({format:'orbit-personal',version:1,kind,data}))
}
export function uniqueName(name:string,existing:string[]) {
  let next=name,i=1
  while(existing.some(n=>n.toLowerCase()===next.toLowerCase())) next=name.slice(0,53)+' copy '+i++
  return next
}
export function merge(p:Personal,file:Archive,name=''):Personal {
  switch(file.kind) {
    case 'Configuration':return {...file.data,onboarded:true}
    case 'Settings':return {...p,...file.data}
    case 'Layout':return {...p,profiles:{...p.profiles,list:p.profiles.list.map(w=>w.id===p.profiles.active?{...w,layout:file.data}:w)}}
    case 'Workspace':{
      const next={...file.data,id:crypto.randomUUID(),name:title.parse(name)}
      return personalSchema.parse({...p,profiles:{...p.profiles,list:[...p.profiles.list,next],active:next.id}})
    }
  }
}
export const resets=['Theme','Appearance','Dashboard layout','Workspaces','Navigation','Keyboard shortcuts','Window','Assistant appearance','All personalization'] as const
export type Reset=typeof resets[number]
export function reset(p:Personal,kind:Reset):Personal {
  const d=defaults()
  const active=current(p.profiles)
  const replace=(patch:Partial<typeof active>)=>({...p.profiles,list:p.profiles.list.map(w=>w===active?{...w,...patch}:w)})
  switch(kind) {
    case 'Theme':return {...p,look:{...p.look,selection:d.look.selection,mode:'Manual',accent:''},profiles:replace({theme:''})}
    case 'Appearance':return {...p,look:{...d.look,custom:p.look.custom},profiles:replace({theme:''})}
    case 'Dashboard layout':return {...p,profiles:replace({layout:initialLayout()})}
    case 'Workspaces':return {...p,profiles:d.profiles}
    case 'Navigation':return {...p,profiles:replace({nav:navigation()})}
    case 'Keyboard shortcuts':return {...p,keys:d.keys,profiles:{...p.profiles,list:p.profiles.list.map(({keys:_,...w})=>w)}}
    case 'Window':return {...p,window:d.window}
    case 'Assistant appearance':return {...p,identity:d.identity}
    case 'All personalization':return d
  }
}
