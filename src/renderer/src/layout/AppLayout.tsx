import { Activity, useEffect, useRef, useState } from 'react'
import { Dashboard } from '../dashboard/Dashboard'
import { TasksWidget } from '../dashboard/TasksWidget'
import { SystemPage } from '../system/SystemPage'
import { CommandPalette } from './CommandPalette'
import { PlaceholderPage } from './PlaceholderPage'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import type { Page } from './navigation'

const compactWindow = window.matchMedia('(max-width: 1100px)')

export function AppLayout() {
  const [current, setCurrent] = useState<Page>('Home')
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
        onSettings={() => navigate('Settings')}
      />
      <main ref={main} aria-label={current}>
        <div className="workspace">
          <Activity mode={current === 'Home' ? 'visible' : 'hidden'}>
            <Dashboard />
          </Activity>
          {current === 'Tasks' && <TasksWidget />}
          {current === 'System' && <SystemPage />}
          {current !== 'Home' && current !== 'Tasks' && current !== 'System' && <PlaceholderPage page={current} />}
        </div>
      </main>
      {paletteOpen && (
        <CommandPalette current={current} onNavigate={navigate} onClose={() => setPaletteOpen(false)} />
      )}
    </div>
  )
}
