import { useState } from 'react'
import { ArrowUpRight, Check, Play, Plus } from 'lucide-react'
import { type WidgetInstance } from '../../../shared/personal/widgets'
import { dayKey, dueAt } from '../../../shared/productivity'
import { stats } from '../../../shared/assistant/context'
import { run, useWorkspace } from '../store/tasks'
import { useSystem } from '../store/system'
import { useNow } from '../productivity/Common'
import { useAssistant, ask } from '../assistant/store'
import { useHistory } from '../media/history'
import { useMedia, selectedSession, useMusicTab } from '../media/store'
import { AudioMixer } from '../media/AudioMixer'
import { MiniButton, Sleep } from '../media/Extras'
import { WidgetCard } from '../components/WidgetCard'
import type { WidgetProps } from './registry'
import type { LucideIcon } from 'lucide-react'

function Hardware({kind}:Pick<WidgetInstance,'kind'>) {
  const s=useSystem(state=>state.snapshot)
  if(kind==='Storage') return s?.drives?.length ? s.drives.map(d=><p key={d.id}>{d.id} · {d.capacity?(d.capacity.available/2**30).toFixed(1)+' GiB free':'Unavailable'}</p>) : 'Storage unavailable'
  const n=s?.network
  return n?.connected && n.down!=null && n.up!=null ? '↓ '+(n.down/1024).toFixed(1)+' · ↑ '+(n.up/1024).toFixed(1)+' KiB/s' : 'Network reading unavailable'
}
function Player({kind,navigate}:WidgetProps) {
  const s=useMedia(selectedSession)
  const history=useHistory(state=>state.data)
  if(kind==='Listening') return history?.enabled ? Math.round(history.total/60000)+' min recorded' : 'Listening history is off'
  if(kind==='Mini player') return <MiniButton/>
  if(kind==='Sleep timer') return <Sleep session={s}/>
  if(kind==='Audio mixer')return <AudioMixer/>
  return (['Library','Playlists'] as const).map(tab=>
    <button key={tab} className="secondary-button" onClick={()=>{useMusicTab.setState({tab});navigate('Music')}}>{tab}<ArrowUpRight size={15}/></button>)
}
function Commands({kind,config,navigate}:WidgetProps) {
  const [draft,set]=useState('')
  const {automation,preferences}=useAssistant(s=>s.config)
  const preview=(text:string)=>{navigate('Assistant'); void ask(text);set('')}
  if(kind==='Greeting') return <p className="text-lg">Welcome{preferences.name?', '+preferences.name:''}</p>
  if(kind==='Quick commands') return <form className="assistant-composer" onSubmit={e=>{e.preventDefault(); preview(draft)}}>
    <input aria-label="Command" maxLength={500} placeholder="Ask ORBIT…" value={draft} onChange={e=>set(e.target.value)}/>
    <button disabled={!draft.trim()} aria-label="Preview"><Play size={16}/></button></form>
  const app=kind==='Applications'
  const items=app?automation.targets:automation.workflows.filter(w=>w.enabled)
  return items.length ? items.slice(0,config.limit??5).map(t=><button key={t.id} className="secondary-button"
    onClick={()=>preview((app?'Open ':'Run workflow ')+t.name)}>{t.name}</button>) :
    <button className="secondary-button" onClick={()=>navigate(app?'Settings':'Routines')}>Configure {kind.toLowerCase()}</button>
}
function Work({kind,config,navigate}:WidgetProps) {
  const data=useWorkspace()
  const now=useNow(60000)
  const day=dayKey(new Date(now))
  const count=config.limit??5
  if (!data.ready) return 'Waiting for local data'
  if(kind==='Productivity') {
    const s=stats(data,day)
    return <p>{s.done} tasks done · {s.habits} habits · {s.focus} min focused today</p>
  }
  if(kind==='Quick notes') return <>
    {data.notes.slice().sort((a,b)=>b.modified-a.modified).slice(0,count).map(n=><p key={n.id} className="truncate">{n.title || 'Untitled'}</p>)}
    <div className="suite-tools"><button className="secondary-button" onClick={()=>navigate('Notes')}>Open Notes</button>
      <button className="secondary-button" onClick={()=>{
        navigate('Notes')
        requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('main [data-create]')?.click()))
      }}><Plus size={16}/>New note</button></div>
  </>
  if(kind==='Routines'||kind==='Habits') {
    const list=data.trackers.filter(t=>t.habit===(kind==='Habits')).slice(0,count)
    return list.length?list.map(t=><button className="secondary-button" key={t.id} aria-pressed={t.days.includes(day)}
      onClick={()=>void run({type:'check',day,id:t.id})}>{t.days.includes(day)&&<Check size={15}/>}{t.title}</button>):
      <button className="secondary-button" onClick={()=>navigate(kind)}>Set up {kind.toLowerCase()}</button>
  }
  const list=data.appointments.filter(a=>!a.done && a.reminder===(kind==='Reminders') && dueAt(a)>=now)
    .sort((a,b)=>dueAt(a)-dueAt(b)).slice(0,count)
  return list.length ? list.map(a=><p key={a.id}>{a.title}<br/><span className="subtle">{a.date} · {a.time}</span></p>) : 'No upcoming items'
}
export function Extra(props:WidgetProps & {icon:LucideIcon}) {
  const {kind,icon}=props
  const Content = ['Storage','Network'].includes(kind)?Hardware : ['Listening','Audio mixer','Music library','Sleep timer','Mini player'].includes(kind)?Player:
    ['Greeting','Applications','Workflows','Quick commands'].includes(kind)?Commands:Work
  return <WidgetCard title={kind} icon={icon}><div className="grid gap-3 mt-4 min-w-0"><Content {...props}/></div></WidgetCard>
}
