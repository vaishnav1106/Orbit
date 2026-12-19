import { create } from 'zustand'
import { defaults, type Personal, type PersonalRequest } from '../../../shared/personal/schema'
import { resolveTheme,tokens,type ThemeDefinition } from '../../../shared/personal/theme'

export const usePersonal = create<Personal & { dark:boolean; high:boolean; error:string; ready:boolean }>(() =>
  ({ ...defaults(),dark:matchMedia('(prefers-color-scheme: dark)').matches,high:false,error:'',ready:false }))
const { getState, setState } = usePersonal
let revision = 0
let timer: number | undefined
export function paint(theme?: ThemeDefinition) {
  const { look,dark,high } = getState()
  const root = document.documentElement
  const vars = tokens(look,theme ?? resolveTheme(look,dark),high)
  for (const [key,value] of Object.entries(vars)) root.style.setProperty(key,value)
  root.dataset.motion = look.motion
  root.dataset.density = look.density
}
export function settings(): Personal {
  const { dark:_,high:__,error:___,ready:____,...data } = getState()
  return data
}
export async function personal(request: PersonalRequest) {
  try {
    const result = await window.orbit.personal(request)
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
export async function loadPersonal() {
  window.orbit.onPersonal(event => {
    if (event.type === 'appearance') {
      setState({ dark:event.dark,high:event.high })
      paint()
    }
  })
  const reply = await personal({ type:'read' })
  setState({ ...reply.value,ready:true,...(reply.recovered ? { error:'Recovered default preferences. Save changes to replace invalid settings.' } : {}) })
  paint()
  window.addEventListener('beforeunload',() => {
    if (timer !== undefined) { clearTimeout(timer); void personal({ type:'save',value:settings() }) }
  })
}
