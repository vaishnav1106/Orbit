import { Orbit } from 'lucide-react'
import { useAppStore } from '../store/app'
import { pages, type NavigationProps } from './navigation'

import {current as active,visible} from '../../../shared/personal/profiles'
import {usePersonal} from '../personal/store'
import {useAssistant,ask} from '../assistant/store'

export function Sidebar({ current, collapsed, onNavigate }: NavigationProps & { collapsed: boolean }) {
  const nav=usePersonal(s=>active(s.profiles).nav)
  const automation=useAssistant(s=>s.config.automation)
  const version = useAppStore((state) => state.version)

  return (
    <aside id="sidebar" className="sidebar">
      <div className="brand" aria-label="ORBIT">
        <Orbit size={31} strokeWidth={1.8} className="text-accent" aria-hidden="true" />
        {!collapsed && 'ORBIT'}
      </div>
      <nav aria-label="Main navigation">
        {nav.shortcuts.map(t=>{
          const app=t.kind==='App'
          const target=(app?automation.targets:automation.workflows.filter(w=>w.enabled)).find(w=>w.id===t.id)
          if(!target)return null
          return <button className="nav-item" key={t.id} title={target.name} aria-label={'Preview '+target.name}
            onClick={()=>{onNavigate('Assistant');void ask((app?'Open ':'Run workflow ')+target.name)}}>
            <Orbit size={18}/>{!collapsed&&<span className="truncate">{target.name}</span>}</button>
        })}
        {visible(nav).map(key=>pages.find(p=>p.name===key)!).map(({ name, icon: Icon }) => (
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
