import {useState} from 'react'
import {kinds,merge,reset,resets,uniqueName,type Archive,type Reset} from '../../../shared/personal/backup'
import {current,title} from '../../../shared/personal/profiles'
import {flushNotes} from '../store/tasks'
import {useEditing} from '../dashboard/Dashboard'
import {flushPersonal,personal,save,settings,usePersonal} from './store'

function describe(file:Archive){
  switch(file.kind){
    case 'Layout':return 'Replace this dashboard with '+file.data.length+' widgets including hidden items.'
    case 'Settings':return 'Replace appearance, alert, regional, performance, productivity and application key preferences. Includes '+file.data.look.custom.length+' custom themes.'
    case 'Workspace':return 'Add and switch to a workspace with '+file.data.layout.length+' widgets and '+file.data.nav.shortcuts.length+' shortcut references.'
    case 'Configuration':return 'Replace all personalization including local application keys, assistant appearance, '+file.data.profiles.list.length+' workspaces and '+file.data.look.custom.length+' themes. Tray '+(file.data.window.tray?'on':'off')+' · pin window '+(file.data.window.pinned?'on':'off')+'.'
  }
}
export function Backup({appearance}:{appearance:()=>void}){
  const [file,preview]=useState<Archive>()
  const [name,edit]=useState('')
  const [status,show]=useState('')
  const p=usePersonal(s=>s.profiles)
  const editing=useEditing(s=>s.active)
  const names=p.list.map(w=>w.name)
  const invalid=file?.kind==='Workspace'&&(!title.safeParse(name).success||names.some(n=>n.toLowerCase()===name.trim().toLowerCase())||names.length>=16)
  async function open(){
    show('')
    const result=await personal({type:'importConfig'})
    if(result.file?.kind==='Workspace')edit(uniqueName(result.file.data.name,names))
    preview(result.file)
  }
  function apply(){
    if(!file||invalid||editing)return
    if(file.kind!=='Workspace'&&!confirm(describe(file)+' Apply these changes?'))return
    save(merge(settings(),file,name),true)
    preview(undefined)
  }
  async function restore(kind:Reset){
    const keys=kind==='Keyboard shortcuts'||kind==='All personalization'
    const detail=kind==='All personalization'||kind==='Workspaces'?' All custom workspaces and layouts will be removed.':''
    if(!confirm('Reset '+kind.toLowerCase()+'?'+detail+(keys?' Assistant global keys will also be disabled.':'')+' Your tasks, notes, media, workflows, permissions and history will be kept.'))return
    preview(undefined)
    if(keys)await personal({type:'register',keys:{assistant:'',talk:''}})
    save(reset(settings(),kind),true)
    if(kind==='Window'||kind==='All personalization')await personal({type:'normalBounds'})
  }
  return <><h2>Backup and restore</h2>
    <section className="suite suite-card">
      <h3>Personalization files</h3>
      <p>Workspace and layout exports use {current(p).name}. Settings include custom themes and local keys. Configuration also includes all workspaces, window behavior and personal greetings. Keep it private.</p>
      <p className="subtle">Review names, descriptions and suggestions before sharing. Files exclude activity, credentials, approved destinations, global registrations and startup access.</p>
      <div className="suite-tools">{kinds.map(kind=><button className="secondary-button" key={kind} onClick={async()=>{
        show('')
        if(await flushPersonal()&&(await personal({type:'exportConfig',kind})).exported)show(kind+' exported.')
      }}>Export {kind.toLowerCase()}</button>)}
      <button className="secondary-button" onClick={appearance}>Import or export theme</button></div>
      <button className="primary-button" disabled={editing} onClick={()=>void open()}>Preview import</button>
      <span role="status">{status}</span>
      {file&&<section className="suite suite-card"><h3>{file.kind} · version {file.version}</h3><p>{describe(file)}</p>
        {file.kind==='Workspace'&&<label>Imported workspace name<input className="field" maxLength={64} value={name} onChange={e=>edit(e.target.value)}/></label>}
        {invalid&&<p role="alert">Use a unique name. Up to 16 workspaces are supported.</p>}
        <div className="suite-tools"><button className="primary-button" disabled={invalid||editing} onClick={apply}>Apply import</button>
          <button className="secondary-button" onClick={()=>preview(undefined)}>Cancel</button></div></section>}
    </section>
    <section className="suite suite-card">
      <h3>Reset preferences</h3>
      {editing&&<p>Save or cancel dashboard edits before importing or resetting.</p>}
      <p>Layout and navigation resets affect the active workspace. App data, media and workflow hotkeys, Windows login and assistant permissions are managed separately.</p>
      <div className="suite-tools">{resets.map(kind=><button key={kind} disabled={editing} className="secondary-button" onClick={()=>void restore(kind)}>Reset {kind.toLowerCase()}</button>)}</div>
    </section>
    <section className="suite suite-card"><h3>Private data backup</h3>
      <p>Snapshots contain your unencrypted records, preferences and approved workflows. Protect them like your database. Only restore your own backups.</p>
      <div className="suite-tools">{(['backup','restore','recover'] as const).map((action,i)=>
        <button className="secondary-button" key={action} disabled={editing} onClick={async()=>{
          if(!await flushNotes()||!await flushPersonal()){show('Finish saving your changes first.');return}
          show((await window.orbit.release(action)).message)
        }}>{['Save private snapshot','Restore private snapshot','Restart in recovery'][i]}</button>)}</div><p>With ORBIT fully closed, copy productivity.sqlite and any adjacent WAL and SHM files together. They include private productivity, media and assistant data. Keep your original audio files separately.</p></section>
  </>
}
