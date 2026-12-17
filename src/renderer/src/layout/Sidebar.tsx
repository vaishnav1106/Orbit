import { Orbit } from 'lucide-react'
import { useAppStore } from '../store/app'
import { pages, type NavigationProps } from './navigation'

export function Sidebar({ current, collapsed, onNavigate }: NavigationProps & { collapsed: boolean }) {
  const version = useAppStore((state) => state.version)

  return (
    <aside id="sidebar" className="sidebar">
      <div className="brand" aria-label="ORBIT">
        <Orbit size={31} strokeWidth={1.8} className="text-accent" aria-hidden="true" />
        {!collapsed && 'ORBIT'}
      </div>
      <nav aria-label="Main navigation">
        {pages.map(({ name, icon: Icon }) => (
          <button
            key={name}
            type="button"
            className="nav-item"
            title={name}
            aria-label={name}
            aria-current={current === name ? 'page' : undefined}
            onClick={() => onNavigate(name)}
          >
            <Icon size={19} aria-hidden="true" />
            {!collapsed && name}
            {name === 'Settings' && !collapsed && version && (
              <span className="ml-auto text-xs font-normal text-muted">v{version}</span>
            )}
          </button>
        ))}
      </nav>
    </aside>
  )
}
