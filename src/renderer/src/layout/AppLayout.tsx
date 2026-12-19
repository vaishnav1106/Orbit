import { Activity, useEffect, useRef, useState } from 'react'
import { Dashboard } from '../dashboard/Dashboard'
import { TasksPage } from '../productivity/TasksPage'
import { MusicPage } from '../media/MusicPage'
import { AssistantPage } from '../assistant/AssistantPage'
import { AssistantSettings } from '../assistant/Settings'
import { FocusPage } from '../productivity/FocusPage'
import { CalendarPage } from '../productivity/CalendarPage'
import { InsightsPage, TrackerPage } from '../productivity/ActivityPages'
import { NotesPage } from '../productivity/NotesPage'
import { WorkspaceStatus } from '../productivity/Common'
import { useWorkspace } from '../store/tasks'
import { SystemPage } from '../system/SystemPage'
import { CommandPalette } from './CommandPalette'
import { PlaceholderPage } from './PlaceholderPage'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import type { Page } from './navigation'

import { Builder } from '../assistant/Builder'

import { AssistantWidget } from '../assistant/AssistantWidget'

import { Appearance } from '../personal/Appearance'

const compactWindow = window.matchMedia('(max-width: 1100px)')

export function AppLayout() {
  const [current, setCurrent] = useState<Page>('Home')
  const ready = useWorkspace(s => s.ready)
  const [collapsed, setCollapsed] = useState(compactWindow.matches)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    const resize = () => setCollapsed(compactWindow.matches)
    function shortcut(event: KeyboardEvent) {
      if (!event.ctrlKey || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      if (event.repeat || (!paletteOpen && document.querySelector('dialog[open]'))) return
      setPaletteOpen((open) => !open)
    }
    compactWindow.addEventListener('change', resize)
    window.addEventListener('keydown', shortcut)
    return () => {
      compactWindow.removeEventListener('change', resize)
      window.removeEventListener('keydown', shortcut)
    }
  }, [paletteOpen])

  function navigate(page: Page) {
    setPaletteOpen(false)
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
            <Dashboard openMusic={() => navigate('Music')} />
            <AssistantWidget navigate={navigate} />
          </Activity>
          {ready && current === 'Tasks' && <TasksPage />}
          {ready && current === 'Notes' && <NotesPage />}
          {ready && current === 'Focus' && <FocusPage />}
          {ready && current === 'Calendar' && <CalendarPage />}
          {ready && current === 'Reminders' && <CalendarPage reminders />}
          {ready && current === 'Routines' && <><TrackerPage /><Builder open={() => navigate('Assistant')} /></>}
          {ready && current === 'Habits' && <TrackerPage habit />}
          {ready && current === 'Insights' && <InsightsPage />}
          {current === 'System' && <SystemPage />}
          {current === 'Music' && <MusicPage />}
          {current === 'Assistant' && <AssistantPage settings={() => navigate('Settings')} />}
          {current === 'Settings' && <><Appearance /><AssistantSettings /></>}
          {current === 'Screen' && <PlaceholderPage page={current} />}
        </div>
      </main>
      {paletteOpen && (
        <CommandPalette current={current} onNavigate={navigate} onClose={() => setPaletteOpen(false)} />
      )}
    </div>
  )
}
