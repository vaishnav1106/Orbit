import { z } from 'zod'

export const defaultKeys = {
  'Command palette':'Ctrl+K',Home:'Ctrl+1',Tasks:'Ctrl+2',Notes:'Ctrl+3',Music:'Ctrl+4',System:'Ctrl+5',
  Assistant:'Ctrl+6',Settings:'Ctrl+7','Start focus':'Ctrl+Shift+F','Pause focus':'Ctrl+Shift+P',
  'Create task':'Ctrl+Shift+T','Create note':'Ctrl+Shift+N','Switch workspace':'Ctrl+Shift+W',
  'Toggle sidebar':'Ctrl+Shift+B','Edit dashboard':'Ctrl+Shift+D'
}
export type ShortcutAction=keyof typeof defaultKeys
export const actions=Object.keys(defaultKeys) as ShortcutAction[]
export const availableKey=(value:string)=>!value||(/^Ctrl\+(Shift\+)?[A-Z0-9]$/.test(value)&&
  !/^Ctrl\+(Shift\+)?[ACVXYZRLQOS]$|^Ctrl\+[FWNTPUBI]$/.test(value) && !['Ctrl+Shift+R','Ctrl+Shift+I'].includes(value))
export const keysSchema=z.record(z.enum(actions),z.string().refine(availableKey)).refine(keys=>{
  const values=Object.values(keys).filter(Boolean)
  return new Set(values).size===values.length
})
export const desktopSchema=z.strictObject({
  size:z.boolean(),position:z.boolean(),maximize:z.boolean(),compact:z.boolean(),pinned:z.boolean(),
  opacity:z.int().min(80).max(100),tray:z.boolean(),minimize:z.boolean(),close:z.boolean()
})
export type WindowPreferences=z.infer<typeof desktopSchema>
export const windowDefaults:WindowPreferences={size:true,position:true,maximize:true,compact:false,pinned:false,opacity:100,tray:false,minimize:false,close:false}
export const personas=['Orbital core','Minimal pulse','Digital waveform','Static icon'] as const
export const identitySchema=z.strictObject({
  greeting:z.string().max(70).regex(/^[^<>\\/:\x00-\x1f]*$/),accent:z.string().regex(/^(#[a-f0-9]{6})?$/i),
  style:z.enum(personas),suggestions:z.array(z.string().trim().min(1).max(120).regex(/^[^<>\\/:\x00-\x1f]+$/)).max(8)
}).refine(v=>!/sk-[a-z0-9_-]{16}/i.test(JSON.stringify(v)))
export const identity:z.infer<typeof identitySchema>={greeting:'',accent:'',style:'Orbital core',suggestions:[]}
export const globalKeys=z.strictObject({assistant:z.string().regex(/^[A-Z0-9]?$/),talk:z.string().regex(/^[A-Z0-9]?$/)})
  .refine(v=>!v.assistant||v.assistant!==v.talk)
export type GlobalKeys=z.infer<typeof globalKeys>
export interface DesktopStatus {keys:GlobalKeys; conflicts:string[]; login:boolean; packaged:boolean; tray:boolean}
export type DesktopCommand=ShortcutAction|'Voice'|'Release voice'|'Mini'|'Pause media'|'Profile'
interface Rect { x:number; y:number; width:number; height:number }
export function fit(bounds:Rect,area:Rect) {
  const width=Math.min(area.width,Math.max(460,bounds.width)),height=Math.min(area.height,Math.max(380,bounds.height))
  return {width,height,x:Math.min(Math.max(bounds.x,area.x),area.x+area.width-width),y:Math.min(Math.max(bounds.y,area.y),area.y+area.height-height)}
}
export class DesktopKeys {
  private registered:string[]=[]
  constructor(private host:{register:(key:string,cb:()=>void)=>boolean;unregister:(key:string)=>void},
    private run:(command:DesktopCommand)=>void){}
  close(){for(const key of this.registered)this.host.unregister(key);this.registered=[]}
  apply(keys:GlobalKeys){
    this.close()
    const errors:string[]=[]
    for(const [name,letter] of Object.entries(keys)){
      if(!letter)continue
      const key='CommandOrControl+Alt+'+letter
      try {
        if(this.host.register(key,()=>this.run(name==='talk'?'Voice':'Assistant'))){this.registered.push(key);continue}
      }catch{ /* Windows may reserve the combination. */ }
      errors.push('Ctrl+Alt+'+letter)
    }
    return errors
  }
}
export function stroke(e:{ctrlKey:boolean;shiftKey:boolean;metaKey:boolean;altKey:boolean;key:string}){
  return e.ctrlKey&&!e.metaKey&&!e.altKey?'Ctrl+'+(e.shiftKey?'Shift+':'')+e.key.toUpperCase():''
}
