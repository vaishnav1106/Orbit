import { create } from 'zustand'
import { defaults, type Personal, type PersonalRequest } from '../../../shared/personal/schema'
import { resolveTheme,tokens,type ThemeDefinition } from '../../../shared/personal/theme'

import {current,type WorkspaceProfile} from '../../../shared/personal/profiles'

import type { DesktopStatus } from '../../../shared/personal/desktop'
import type { About } from '../../../shared/personal/preferences'
export const useAbout=create<About>(()=>({app:'',electron:'',os:''}))
export const useDesktop=create<DesktopStatus>(()=>({keys:{assistant:'',talk:''},conflicts:[],packaged:false,login:false,tray:false}))
export const usePersonal = create<Personal & { dark:boolean; high:boolean; error:string; ready:boolean }>(() =>
  ({ ...defaults(),dark:matchMedia('(prefers-color-scheme: dark)').matches,high:false,error:'',ready:false }))
const { getState, setState } = usePersonal
let revision = 0
let timer: number | undefined
let paintFrame=0
export function paint(theme?: ThemeDefinition) {
  const { look,dark,high } = getState()
  const root = document.documentElement
  const vars = tokens(look,theme ?? resolveTheme(look,dark,new Date(),current(getState().profiles).theme),high)
  if(root.style.getPropertyValue('--color-base-bg')!==vars['--color-base-bg']||
    root.style.getPropertyValue('--color-primary')!==vars['--color-primary']){
    // Keep foreground and surface changes in the same frame, even on hovered buttons.
    root.dataset.switching='true'
    cancelAnimationFrame(paintFrame)
    paintFrame=requestAnimationFrame(()=>{paintFrame=requestAnimationFrame(()=>{delete root.dataset.switching})})
  }
  for (const [key,value] of Object.entries(vars)) if(root.style.getPropertyValue(key)!==value)root.style.setProperty(key,value)
  const options=getState().options
  root.dataset.contrast=String(look.highContrast||high)
  root.dataset.focusRing=String(options.focusRing)
  root.dataset.performance=options.performance
  root.dataset.motion = options.performance==='Lightweight'?'Off':look.motion
  root.dataset.density = look.density
}
export function settings(): Personal {
  const { dark:_,high:__,error:___,ready:____,...data } = getState()
  return data
}
export async function personal(request: PersonalRequest) {
  try {
    const result = await window.orbit.personal(request)
    if(result.about)useAbout.setState(result.about)
    if(result.desktop)useDesktop.setState(result.desktop)
    setState({ error:result.error ?? '' })
    return result
  } catch {
    setState({ error:'Preferences unavailable. Changes may not persist.' })
    return {}
  }
}
export function save(patch: Partial<Personal>, immediate = false) {
  const id = ++revision
  setState(patch)
  paint()
  clearTimeout(timer)
  async function persist() {
    timer = undefined
    const reply = await personal({ type:'save',value:settings() })
    if (id === revision && !reply.value) {
      const error = getState().error
      const read = await personal({ type:'read' })
      setState({ ...read.value,error })
      paint()
    }
  }
  if (immediate) void persist()
  else timer = window.setTimeout(persist,180)
}
export async function flushPersonal(){
  if(timer===undefined)return true
  clearTimeout(timer)
  timer=undefined
  return !!(await personal({type:'save',value:settings()})).value
}
export async function loadPersonal() {
  window.orbit.onPersonal(event => {
    if (event.type === 'appearance') {
      setState({ dark:event.dark,high:event.high })
      paint()
    }
  })
  const reply = await personal({ type:'read' })
  let legacy=false
  try{legacy=!!localStorage.getItem('orbit.tasks.v1')}catch{ /* Storage can be disabled. */ }
  if(reply.value&&!reply.value.onboarded&&legacy){
    reply.value.onboarded=true
    await personal({type:'save',value:reply.value})
  }
  setState({ ...reply.value,ready:true,...(reply.recovered ? { error:'Recovery mode is using defaults. Saving preferences will replace stored personalization.' } : {}) })
  paint()
  window.addEventListener('beforeunload',() => {
    if (timer !== undefined) { clearTimeout(timer); void personal({ type:'save',value:settings() }) }
  })
}
export function changeWorkspace(id:string) {
  const p=getState().profiles
  if(p.list.some(w=>w.id===id))save({profiles:{...p,active:id}},true)
}
export function updateProfile(patch:Partial<WorkspaceProfile>, immediate=false) {
  const p=getState().profiles
  save({profiles:{...p,list:p.list.map(w=>w.id===p.active?{...w,...patch}:w)}},immediate)
}
