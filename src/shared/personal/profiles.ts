import { z } from 'zod'
import { initialLayout, layoutSchema, widget, type WidgetType } from './widgets'
export const pages=['Home','Assistant','Tasks','Notes','Focus','Calendar','Reminders','Routines','Habits','Insights','Music','Screen','Devices','System','Settings'] as const
import { keysSchema } from './desktop'
const page=z.enum(pages)
const unique=(list:string[])=>new Set(list).size===list.length
const optionalPages=z.array(page).max(pages.length).refine(unique)
export const navigationSchema=z.strictObject({
  order:z.preprocess(raw=>{
    if(!Array.isArray(raw)||raw.length!==pages.length-1||raw.includes('Devices'))return raw
    const list=raw.slice()
    list.splice(Math.max(0,list.indexOf('System')),0,'Devices')
    return list
  },optionalPages.refine(list=>list.length===pages.length)),
  hidden:optionalPages.refine(list=>!list.includes('Home')&&!list.includes('Settings')),pinned:optionalPages,
  icons:z.boolean(), shortcuts:z.array(z.strictObject({kind:z.enum(['App','Workflow']),id:z.uuid()})).max(10)
})
export const symbols=['Orbit','Code','Book','Music','Sun','Moon','Star'] as const
export const title=z.string().trim().max(64).min(1).regex(/^[^<>\\/:\x00-\x1f\u202a-\u202e\u2066-\u2069]+$/).refine(t=>!/sk-[a-z0-9_-]{16}/i.test(t))
export const profileSchema=z.strictObject({
  id:z.uuid(),name:title,description:z.string().max(180).regex(/^[^<>\\/:\x00-\x1f]*$/).refine(t=>!/sk-[a-z0-9_-]{16}/i.test(t)),
  keys:keysSchema.optional(),icon:z.enum(symbols),theme:title.or(z.literal('')),layout:layoutSchema,nav:navigationSchema
})
export type WorkspaceProfile=z.infer<typeof profileSchema>
export const profileSet=z.strictObject({
  active:z.uuid(),preferred:z.uuid().or(z.literal('')),list:z.array(profileSchema).min(1).max(16)
}).refine(p=>unique(p.list.map(w=>w.id))&&unique(p.list.map(w=>w.name.toLowerCase()))&&
  p.list.some(w=>w.id===p.active)&&(!p.preferred||p.list.some(w=>w.id===p.preferred)))
export type Profiles=z.infer<typeof profileSet>
export const templates={
  Daily:['Clock and date','Today’s tasks','Agenda','System health','Reminders','Assistant'],
  Coding:['Focus','Today’s tasks','CPU','RAM','Applications','Quick notes','Assistant','Now playing'],
  Study:['Focus','Today’s tasks','Quick notes','Agenda','Habits','Productivity'],
  Entertainment:['Now playing','Audio mixer','Music library','Sleep timer','Volume','Mini player'],
  Minimal:['Clock and date','Focus','Today’s tasks','Quick commands']
} satisfies Record<string,WidgetType[]>
export type Template=keyof typeof templates
export function navigation():WorkspaceProfile['nav'] {
  return {order:[...pages],hidden:[],pinned:[],icons:false,shortcuts:[]}
}
export function profile(template?:Template):WorkspaceProfile {
  return {id:crypto.randomUUID(),name:template?template+' Workspace':'ORBIT',description:'',
    icon:template==='Coding'?'Code':template==='Study'?'Book':template==='Entertainment'?'Music':'Orbit',theme:'',
    layout:template ? templates[template].map(k=>widget(k,k==='Focus'&&template==='Study'?{duration:25}:
      k==='Today’s tasks'&&template==='Minimal'?{filter:'Priority'}:{})) : initialLayout(),nav:navigation()}
}
export function initialProfiles():Profiles {
  const first=profile()
  return {active:first.id,preferred:'',list:[first]}
}
export function current(p:Profiles) {return p.list.find(w=>w.id===p.active)??p.list[0]}
export function visible(nav:WorkspaceProfile['nav']) {
  return [...nav.pinned,...nav.order.filter(p=>!nav.pinned.includes(p))].filter(p=>!nav.hidden.includes(p))
}
export function removeProfile(p:Profiles,id:string):Profiles {
  const list=p.list.filter(w=>w.id!==id)
  if(!list.length)return p
  return {...p,list,active:p.active===id?list[0].id:p.active,preferred:p.preferred===id?'':p.preferred}
}
