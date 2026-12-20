import { lazy,Suspense,Activity, useEffect, useRef, useState } from 'react'
import { Dashboard,useEditing } from '../dashboard/Dashboard'
import { TasksPage } from '../productivity/TasksPage'
import { MusicPage } from '../media/MusicPage'
import { AssistantPage } from '../assistant/AssistantPage'
import { FocusPage } from '../productivity/FocusPage'
import { CalendarPage } from '../productivity/CalendarPage'
import { InsightsPage, TrackerPage } from '../productivity/ActivityPages'
import { NotesPage } from '../productivity/NotesPage'
import { WorkspaceStatus } from '../productivity/Common'
import { useWorkspace } from '../store/tasks'
import { SystemPage } from '../system/SystemPage'
import { CommandPalette } from './CommandPalette'
import { QuickControlsWidget } from '../dashboard/QuickControlsWidget'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import type { Page } from './navigation'

import { Builder } from '../assistant/Builder'

import { current as activeProfile } from '../../../shared/personal/profiles'
import { usePersonal } from '../personal/store'

import {stroke} from '../../../shared/personal/desktop'
import {actions,type DesktopCommand} from '../../../shared/personal/desktop'
import {changeWorkspace} from '../personal/store'
import {useAssistant,ask} from '../assistant/store'
import {listen,voice,useVoice} from '../assistant/voice'
import {center} from '../media/center'
import {notify} from '../store/tasks'

import type {Category} from '../personal/Settings'
const Devices=lazy(()=>import('../devices/Devices').then(m=>({default:m.Devices})))
const Settings=lazy(()=>import('../personal/Settings'))

const compactWindow = window.matchMedia('(max-width: 1100px)')

export function AppLayout() {
  const profile=usePersonal(s=>activeProfile(s.profiles))
  const [category,choose]=useState<Category>('General')
  const [current, setCurrent] = useState<Page>('Home')
  const ready = useWorkspace(s => s.ready)
  const [collapsed, setCollapsed] = useState(compactWindow.matches)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    const resize = () => setCollapsed(profile.nav.icons || compactWindow.matches)
    resize()
    compactWindow.addEventListener('change',resize)
    return ()=>compactWindow.removeEventListener('change',resize)
  },[profile.id,profile.nav.icons])

  useEffect(()=>{
    function command(action:DesktopCommand,id?:string) {
      const {profiles}=usePersonal.getState()
      const index=profiles.list.findIndex(w=>w.id===profiles.active)
      const editing=useEditing.getState().active
      if(action==='Release voice'){
        const {listening,starting}=useVoice.getState()
        if(listening||starting)void voice({type:starting?'cancel':'finish'})
        return
      }
      if(document.querySelector('dialog[open]')&&!paletteOpen)return
      switch(action) {
        case 'Command palette':setPaletteOpen(v=>!v);break
        case 'Toggle sidebar':setCollapsed(v=>!v);break
        case 'Edit dashboard':
          navigate('Home')
          if(editing&&current!=='Home')return
          if(!editing||confirm('Discard unsaved layout edits?'))useEditing.setState({active:!editing})
          break
        case 'Switch workspace':case 'Profile':
          if(editing){notify('Save or cancel the layout before switching.');return}
          changeWorkspace(id??profiles.list[(index+1)%profiles.list.length].id);navigate('Home');break
        case 'Create task':case 'Create note': {
          navigate(action==='Create task'?'Tasks':'Notes')
          requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('main [data-create]')?.click()))
          break
        }
        case 'Mini':void center({type:'open'});break
        case 'Start focus':case 'Pause focus':case 'Pause media':navigate('Assistant');void ask(action);break
        case 'Voice':
          navigate('Assistant')
          if(useAssistant.getState().config.rules.microphone==='Disabled'){notify('Microphone disabled in Settings.');return}
          if(useVoice.getState().listening)void voice({type:'finish'})
          else listen()
          break
        default:navigate(action)
      }
    }
    function shortcut(event: KeyboardEvent) {
      if(event.repeat||event.isComposing||event.defaultPrevented)return
      const keys=profile.keys??usePersonal.getState().keys
      const key=stroke(event)
      if(!key)return
      const action=actions.find(a=>keys[a]===key)
      if(!action || (action!=='Command palette'&&event.target instanceof HTMLElement&&event.target.closest('input,textarea,select,[contenteditable]')))return
      event.preventDefault()
      command(action)
    }
    const off=window.orbit.onPersonal(event=>{if(event.type==='command')command(event.command,event.id)
      if(event.type==='alert')notify(event.alert.title+' · '+event.alert.body)})
    window.addEventListener('keydown',shortcut)
    return ()=>{off();window.removeEventListener('keydown',shortcut)}
  },[paletteOpen,profile,current])

  function navigate(page: Page) {
    setPaletteOpen(false)
    if(page==='Settings')choose('General')
    setCurrent(page)
    main.current?.scrollTo(0, 0)
  }

  return (
    <div className="app-layout" data-collapsed={collapsed}>
      <Sidebar current={current} collapsed={collapsed} onNavigate={navigate} />
      <TopBar
        current={current}
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        onSearch={() => setPaletteOpen(true)}
        onVoice={() => navigate('Assistant')}
        onSettings={() => navigate('Settings')}
      />
      <main ref={main} aria-label={current}>
        <div className="workspace">
          <WorkspaceStatus />
          <Activity mode={current === 'Home' ? 'visible' : 'hidden'}>
            <Dashboard navigate={navigate} />
          </Activity>
          {ready && current === 'Tasks' && <TasksPage />}
          {ready && current === 'Notes' && <NotesPage />}
          {ready && current === 'Focus' && <FocusPage />}
          {ready && current === 'Calendar' && <CalendarPage />}
          {ready && current === 'Reminders' && <CalendarPage reminders />}
          {ready && current === 'Routines' && <><TrackerPage /><Builder open={() => navigate('Assistant')} /></>}
          {ready && current === 'Habits' && <TrackerPage habit />}
          {ready && current === 'Insights' && <InsightsPage />}
          {current === 'Devices' && <Suspense fallback={<p>Opening Devices…</p>}><Devices/></Suspense>}
          {current === 'System' && <SystemPage />}
          {current === 'Music' && <MusicPage />}
          {current === 'Assistant' && <AssistantPage settings={() => {navigate('Settings');choose('Assistant')}} />}
          {current === 'Settings' && <Suspense fallback={<p role="status">Loading settings…</p>}><Settings key={category} initial={category} navigate={navigate}/></Suspense>}
          {current === 'Screen' && <section className="suite"><h2>Display brightness</h2>
            <p className="subtle">Choose a supported laptop display or external monitor. If unavailable, use Windows display settings or the monitor controls.</p>
            <QuickControlsWidget detailed only="Brightness" />
          </section>}
        </div>
      </main>
      {paletteOpen && (
        <CommandPalette current={current} onNavigate={navigate} onClose={() => setPaletteOpen(false)} />
      )}
    </div>
  )
}
