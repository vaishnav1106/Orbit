import { useState } from 'react'
import { ArrowDown,ArrowUp,Book,Code,Copy,Eye,EyeOff,Music,Orbit,Pin,Star,Moon,Sun,Trash2 } from 'lucide-react'
import { current,navigation,profile,profileSet,removeProfile,symbols,templates,type Template,type WorkspaceProfile } from '../../../shared/personal/profiles'
import { themes } from '../../../shared/personal/theme'
import { move } from '../../../shared/personal/widgets'
import { Select } from '../productivity/Common'
import { useAssistant } from '../assistant/store'
import { IconButton } from '../components/IconButton'
import { save,usePersonal,changeWorkspace,updateProfile } from './store'
import { useEditing } from '../dashboard/Dashboard'

export const profileIcons={Orbit,Code,Book,Music,Sun,Moon,Star}
export function WorkspacePicker() {
  const p=usePersonal(s=>s.profiles)
  const Icon=profileIcons[current(p).icon]
  return <label className="workspace-picker"><Icon size={16}/><select className="field" aria-label="Switch workspace"
    disabled={useEditing(s=>s.active)} value={p.active} onChange={e=>changeWorkspace(e.target.value)}>
    {p.list.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}
  </select></label>
}
export function Profiles({editDashboard}:{editDashboard:()=>void}) {
  const {profiles:p,look}=usePersonal()
  const [draft,edit]=useState<WorkspaceProfile>()
  const editing=useEditing(s=>s.active)
  const list=draft?p.list.some(w=>w.id===draft.id)?p.list.map(w=>w.id===draft.id?draft:w):[...p.list,draft]:p.list
  const valid=profileSet.safeParse({...p,list}).success
  return <section className="suite preferences">
    <div className="suite-line"><h2>Workspaces</h2><button className="primary-button" onClick={editDashboard}>{editing?'Resume layout':'Edit dashboard'}</button></div>
    <p className="subtle">Each workspace shares your data. Switching never launches apps or runs workflows. Choose a project in the task widget to tailor Coding or Study.</p>
    {editing&&<p role="status">Finish your layout draft before switching.</p>}
    {p.list.map((w,i)=>{
      const Icon=profileIcons[w.icon]
      return <div className="suite-card suite-line" key={w.id}>
        <div><h3><Icon size={17}/>{w.name}{w.id===p.active?' · Current':''}</h3>
          <span className="subtle">{w.layout.length} widgets · {w.description||'Shared data'}</span></div>
        <div className="suite-tools">
          <button className="secondary-button" disabled={editing||w.id===p.active} onClick={()=>changeWorkspace(w.id)}>Switch</button>
          <button className="secondary-button" onClick={()=>edit(w)}>Edit</button>
          <IconButton label={'Duplicate '+w.name} icon={Copy} onClick={()=>edit({...w,id:crypto.randomUUID(),name:w.name.slice(0,55)+' copy'})}/>
          <IconButton label={'Earlier '+w.name} icon={ArrowUp} disabled={!i} onClick={()=>save({profiles:{...p,list:move(p.list,i,i-1)}})}/>
          <IconButton label={'Later '+w.name} icon={ArrowDown} disabled={i===p.list.length-1} onClick={()=>save({profiles:{...p,list:move(p.list,i,i+1)}})}/>
          <IconButton label={'Delete '+w.name} icon={Trash2} disabled={editing||p.list.length===1} onClick={()=>{
            if(confirm('Delete the workspace “'+w.name+'”? Your application data stays intact.')){edit(undefined);save({profiles:removeProfile(p,w.id)},true)}
          }}/>
        </div>
      </div>
    })}
    <label>Default at launch<select className="field" value={p.preferred} onChange={e=>save({profiles:{...p,preferred:e.target.value}})}>
      <option value="">Last workspace</option>{p.list.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}
    </select></label>
    <div className="suite-tools prompts">
      <button onClick={()=>edit({...profile(),name:'New workspace'})}>New workspace</button>
      {(Object.keys(templates) as Template[]).map(t=><button key={t} onClick={()=>edit(profile(t))}>{t} template</button>)}
    </div>
    {draft&&<section className="suite-card suite">
      <div className="settings-grid">
        <label>Workspace name<input className="field" value={draft.name} maxLength={64} onChange={e=>edit({...draft,name:e.target.value})}/></label>
        <label>Description<input className="field" value={draft.description} maxLength={180} onChange={e=>edit({...draft,description:e.target.value})}/></label>
        <label>Icon<Select label="Workspace icon" options={symbols} value={draft.icon} set={icon=>edit({...draft,icon})}/></label>
        <label>Theme override<select className="field" value={draft.theme} onChange={e=>edit({...draft,theme:e.target.value})}>
          <option value="">Use global appearance</option>{[...themes,...look.custom].map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
        </select></label>
      </div>
      {!valid&&<p role="alert">Choose a unique name and plain description without paths. Limit 16 profiles.</p>}
      <div className="suite-tools">
        <button className="primary-button" disabled={!valid||editing} onClick={()=>{save({profiles:{...p,list,active:draft.id}},true);edit(undefined)}}>Save and switch</button>
        <button className="secondary-button" onClick={()=>edit(undefined)}>Cancel</button>
      </div>
    </section>}
  </section>
}

export function NavigationSettings() {
  const {nav,name}=usePersonal(s=>current(s.profiles))
  const {targets,workflows}=useAssistant(s=>s.config.automation)
  const patch=(v:Partial<typeof nav>)=>updateProfile({nav:{...nav,...v}})
  const toggle=<T,>(items:T[],value:T)=>items.includes(value)?items.filter(x=>x!==value):[...items,value]
  return <section className="suite preferences">
    <h2>Navigation · {name}</h2>
    <label><span><input type="checkbox" checked={nav.icons} onChange={e=>patch({icons:e.target.checked})}/> Icon-only sidebar by default</span></label>
    <div className="suite-card">
      {nav.order.map((page,i)=><div className="log-row flex-wrap" key={page}>
        <span>{page}{nav.pinned.includes(page)?' · Pinned':''}{nav.hidden.includes(page)?' · Hidden':''}</span>
        <div className="suite-tools">
          <IconButton icon={ArrowUp} label={'Earlier '+page} disabled={!i} onClick={()=>patch({order:move(nav.order,i,i-1)})}/>
          <IconButton icon={ArrowDown} label={'Later '+page} disabled={i===nav.order.length-1} onClick={()=>patch({order:move(nav.order,i,i+1)})}/>
          <IconButton icon={Pin} label={'Pin '+page} aria-pressed={nav.pinned.includes(page)} onClick={()=>patch({pinned:toggle(nav.pinned,page)})}/>
          <IconButton icon={nav.hidden.includes(page)?Eye:EyeOff} label={'Toggle '+page} disabled={page==='Home'||page==='Settings'} onClick={()=>patch({hidden:toggle(nav.hidden,page)})}/>
        </div>
      </div>)}
    </div>
    <h3>Approved shortcuts</h3>
    <p className="subtle">Register destinations in Assistant settings or enable workflows in Routines. Each shortcut opens an action preview.</p>
    {[...targets,...workflows.filter(w=>w.enabled)].map(t=>{
      const checked=nav.shortcuts.some(s=>s.id===t.id)
      return <label key={t.id}><span><input type="checkbox" checked={checked} disabled={!checked&&nav.shortcuts.length>=10}
        onChange={()=>patch({shortcuts:checked?nav.shortcuts.filter(s=>s.id!==t.id):[...nav.shortcuts,{kind:'steps' in t?'Workflow':'App',id:t.id}]})}/> {t.name}</span></label>
    })}
    <button className="secondary-button" onClick={()=>{if(confirm('Restore navigation defaults for this workspace?'))patch(navigation())}}>Reset navigation</button>
  </section>
}
