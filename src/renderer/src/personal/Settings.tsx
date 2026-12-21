import { lazy,Suspense,useEffect,useState } from 'react'
import { ArrowRight, Search } from 'lucide-react'
import { categories,formats,locales,modes,type Alert,type Options } from '../../../shared/personal/preferences'
import { priorities,modes as timerModes } from '../../../shared/productivity'
import type {ReleaseInfo,Tool,ToolResult} from '../../../shared/release'
import { current } from '../../../shared/personal/profiles'
import { useAssistant, request } from '../assistant/store'
const AssistantSettings=lazy(()=>import('../assistant/Settings').then(m=>({default:m.AssistantSettings})))
import { useEditing } from '../dashboard/Dashboard'
import { Select,useNow } from '../productivity/Common'
import { run,useWorkspace } from '../store/tasks'
import { useSystem } from '../store/system'
import { useMusicTab,useMedia,type MusicTab } from '../media/store'
import { useCenter,prefer } from '../media/center'
import { visuals } from '../../../shared/controls'
import { useHistory,historyRequest } from '../media/history'
import type { Page } from '../layout/navigation'
import {Welcome} from './Welcome'
const Backup=lazy(()=>import('./Backup').then(m=>({default:m.Backup})))
const Appearance=lazy(()=>import('./Appearance').then(m=>({default:m.Appearance})))

import { Profiles,NavigationSettings } from './Profiles'
import { Identity,Shortcuts,WindowSettings } from './Desktop'
import { useAbout,usePersonal,personal,save } from './store'

const catalog={
  General:'user display name language locale date time startup default workspace onboarding',
  Appearance:'theme custom accent dark light radius density animations font typography schedule',
  Dashboard:'edit layout widgets projects workspace profiles templates',
  Navigation:'sidebar favorite pins icons approved app workflow shortcuts',
  Window:'system tray minimize close login startup position compact opacity always on top',
  System:'hardware volume brightness refresh monitoring performance mode battery',
  Productivity:'focus timer break durations calendar task priority week routines habits reminders',
  Media:'music library local player audio history playlist visualization mini playback shortcuts',
  Assistant:'assistant permissions voice recognition speech accent appearance identity response AI providers memory launcher',
  Automation:'triggers workflows permissions schedules history logs',
  'Keyboard shortcuts':'keys record global shortcuts conflicts bindings hotkeys',
  Accessibility:'high contrast text scaling keyboard focus reduced motion',
  Notifications:'quiet hours alerts sound reminders battery routine history snooze',
  'Privacy and security':'microphone cloud permissions storage retention conversation data',
  'Backup and restore':'import export reset recover theme settings layout workspace',
  About:'diagnostics version Windows OS licenses project GitHub'
}
export type Category=keyof typeof catalog
type Navigate=(page:Page)=>void
export default function Settings({navigate,initial='General'}:{navigate:Navigate;initial?:Category}){
  const [page,set]=useState<Category>(initial)
  const [query,search]=useState('')
  const {options,error,profiles}=usePersonal()
  const f=formats(options)
  const matches=(Object.keys(catalog) as Category[]).filter(k=>query.trim().toLowerCase().split(/\s+/).every(t=>(k+' '+catalog[k]).toLowerCase().includes(t)))
  const active=matches.includes(page)?page:matches[0]
  const open=(p:Category)=>{set(p);search('');document.querySelector('main')?.scrollTo(0,0)}
  function panel(){
    switch(active){
      case 'Appearance':return <Appearance/>
      case 'Dashboard':return <Profiles editDashboard={()=>{useEditing.setState({active:true});navigate('Home')}}/>
      case 'Navigation':return <NavigationSettings/>
      case 'Window':return <WindowSettings/>
      case 'Keyboard shortcuts':return <Shortcuts key={profiles.active}/>
      case 'Assistant':return <><Identity/><AssistantSettings/></>
      case 'Privacy and security':return <Privacy/>
      case 'Notifications':return <Notifications/>
      case 'Media':return <Media navigate={navigate}/>
      case 'Automation':return <Automation navigate={navigate}/>
      case 'Productivity':return <Productivity navigate={navigate} open={open}/>
      case 'About':return <About/>
      case 'Accessibility':return <Accessibility/>
      case 'System':return <System navigate={navigate}/>
      case 'General':return <General open={open}/>
      case 'Backup and restore':return <Backup appearance={()=>open('Appearance')}/>
      default:return <p role="status">No settings match. Try “theme”, “keyboard” or “privacy”.</p>
    }
  }
  return <div className="settings-center">
    <aside>
      <label className="suite-search"><Search size={16}/><input type="search" aria-label={f.text('search')} placeholder={f.text('search')} value={query}
        onChange={e=>search(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')search('');if(e.key==='Enter'&&active)open(active)}}/></label>
      <nav aria-label="Settings categories">{matches.map(k=><button key={k} aria-current={k===active?'page':undefined}
        onClick={()=>open(k)}>{k}</button>)}</nav>
    </aside>
    <section className="preferences suite min-w-0">
      {error&&<p role="alert">{error}</p>}
      <Suspense fallback={<p role="status">Opening settings…</p>}>{panel()}</Suspense>
    </section>
  </div>
}
type Open=(key:Category)=>void
function useOptions(){
  const o=usePersonal(s=>s.options)
  return [o,(v:Partial<Options>)=>save({options:{...o,...v}})] as const
}
function General({open}:{open:Open}){
  const prefs=useAssistant(s=>s.config.preferences)
  const profiles=usePersonal(s=>s.profiles)
  const [o,patch]=useOptions()
  const f=formats(o)
  const [name,edit]=useState(prefs.name)
  return <>
    <h2>General</h2><Welcome reopen/>
    <section className="suite-card suite">
      <h3>Personal details</h3>
      <div className="settings-grid">
        <label>Display name<input className="field" maxLength={80} value={name} onChange={e=>edit(e.target.value)}
          onBlur={()=>{if(name!==prefs.name)void request({type:'preferences',value:{...prefs,name}})}}/></label>
        <label>Default workspace<select className="field" value={profiles.preferred} onChange={e=>save({profiles:{...profiles,preferred:e.target.value}})}>
          <option value="">Last used</option>{profiles.list.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
        <label>English interface region<Select label="English region" options={locales} value={o.locale} set={locale=>patch({locale})}/></label>
        <label>Date format<Select label="Date format" options={['Full','Short'] as const} value={o.date} set={date=>patch({date})}/></label>
        <label>Time format<Select label="Time format" options={['12 hour','24 hour'] as const} value={o.clock} set={clock=>patch({clock})}/></label>
      </div>
      <p className="subtle">{f.date(new Date())} · {f.time(new Date())} · {f.number(12345.67)}</p>
    </section>
    <div className="suite-tools">
      <button className="secondary-button" onClick={()=>open('Window')}>Startup and tray<ArrowRight size={16}/></button>
      <button className="secondary-button" onClick={()=>open('Assistant')}>Assistant permissions<ArrowRight size={16}/></button>
    </div>
  </>
}
import {MonitorSettings} from '../system/MonitorSettings'
function System({navigate}:{navigate:Navigate}){
  const [o,patch]=useOptions()
  const s=useSystem(t=>t.snapshot)
  return <><h2>System and performance</h2>
    <section className="suite-card suite">
      <label>Monitoring mode<Select label="Monitoring mode" options={modes} value={o.performance} set={performance=>patch({performance})}/></label>
      <p>Balanced refreshes every 2 seconds. Lightweight samples every 6 seconds and pauses animation and visualization. Detailed targets 1.5 seconds with additional Home charts.</p>
      <p className="subtle">Background sampling slows to 15 or 30 seconds. Reminders and workflow checks keep their own schedules.</p>
      <p>Audio · {s?.audio?'Available':'Unavailable'} · Displays · {s?.displays?.length??0} supported</p>
      <button className="secondary-button" onClick={()=>navigate('System')}>Open hardware controls</button>
    </section>
    <MonitorSettings/>
  </>
}
function Accessibility(){
  const look=usePersonal(s=>s.look)
  const [o,patch]=useOptions()
  return <><h2>Accessibility</h2><section className="suite-card suite">
    <label>Text scale · {look.scale}%<input type="range" min="90" max="150" value={look.scale} onChange={e=>save({look:{...look,scale:+e.target.value}})}/></label>
    <label><span><input type="checkbox" checked={look.highContrast} onChange={e=>save({look:{...look,highContrast:e.target.checked}})}/> High contrast</span></label>
    <label><span><input type="checkbox" checked={look.motion==='Off'} onChange={e=>save({look:{...look,motion:e.target.checked?'Off':'Full'}})}/> Reduce motion</span></label>
    <label><span><input type="checkbox" checked={o.focusRing} onChange={e=>patch({focusRing:e.target.checked})}/> Strong keyboard focus indicator</span></label>
    <p className="subtle">Use Tab and Shift+Tab to move, Enter or Space to activate, Escape to dismiss and arrow keys to adjust sliders. Dashboard controls also support keyboard reordering.</p>
  </section></>
}
function Productivity({navigate,open}:{navigate:Navigate;open:Open}){
  const [o,patch]=useOptions()
  const timer=useWorkspace(s=>s.timer)
  return <><h2>Productivity</h2><section className="suite-card suite">
    <div className="settings-grid">
      <label>Task editor priority<Select label="Task editor priority" value={o.priority} options={priorities} set={priority=>patch({priority})}/></label>
      <label>Calendar week starts<Select label="Week starts" value={o.week} options={['Monday','Sunday'] as const} set={week=>patch({week})}/></label>
      <label>Routine reminder time<input type="time" className="field" value={o.routine} onChange={e=>patch({routine:e.target.value})}/></label>
    </div>
    <h3>Session presets</h3><p className="subtle">Editing a duration selects that mode. Finish any current session first.</p>
    <div className="settings-grid">{timerModes.map(mode=><label key={mode}>{mode} · minutes<input className="field" type="number" min="1" max="180"
      disabled={!!timer.elapsed||timer.since!==null} defaultValue={timer.durations[mode]} onBlur={e=>{
        const minutes=+e.target.value
        if(e.target.checkValidity()&&minutes>0&&minutes!==timer.durations[mode])void run({type:'configure',mode,minutes,taskId:timer.taskId})
        else e.target.value=String(timer.durations[mode])
      }}/></label>)}</div>
    <div className="suite-tools"><button className="secondary-button" onClick={()=>open('Notifications')}>Reminder preferences</button>
      <button className="secondary-button" onClick={()=>navigate('Routines')}>Manage routines</button>
      <button className="secondary-button" onClick={()=>navigate('Focus')}>Focus and breaks</button></div>
  </section></>
}
function Media({navigate}:{navigate:Navigate}){
  const prefs=useCenter(s=>s.prefs)
  const sources=useMedia(s=>s.sessions)
  const enabled=useHistory(s=>!!s.data?.enabled)
  const open=(tab:MusicTab)=>{useMusicTab.setState({tab});navigate('Music')}
  return <><h2>Media</h2><section className="suite-card suite">
    <label>Preferred player<select className="field" value={prefs.preferred} onChange={e=>void prefer({preferred:e.target.value})}>
      <option value="">Automatic</option><option value="local">ORBIT local</option>{sources?.map(s=><option key={s.id} value={s.app}>{s.name}</option>)}
    </select></label>
    <label>Visualizer<Select label="Visualizer" options={visuals} value={prefs.visual} set={visual=>void prefer({visual})}/></label>
    <label><span><input type="checkbox" checked={prefs.pinned} onChange={e=>void prefer({pinned:e.target.checked})}/> Keep mini player on top</span></label>
    <label><span><input type="checkbox" checked={enabled} onChange={e=>void historyRequest({type:'enable',enabled:e.target.checked})}/> Record listening history locally</span></label>
    <div className="suite-tools"><button className="secondary-button" onClick={()=>open('Library')}>Music library</button>
    <button className="secondary-button" onClick={()=>open('History')}>Review listening history</button></div>
  </section></>
}
function Automation({navigate}:{navigate:Navigate}){
  const {rules,automation}=useAssistant(s=>s.config)
  return <><h2>Automation</h2><section className="suite-card suite">
    <p>Workflow permission · {rules.workflows}</p>
    <p>{automation.workflows.filter(w=>w.enabled).length} enabled · {automation.workflows.length} saved</p>
    <button className="secondary-button" onClick={()=>navigate('Routines')}>Edit workflows and triggers</button>
    {automation.runs.map((r,i)=><div className="log-row" key={i}>{r.name} · {r.status} · {new Date(r.at).toLocaleString()}</div>)}
  </section><AssistantSettings privacy/></>
}
function Privacy(){
  return <><h2>Privacy and security</h2><p className="subtle">No telemetry. Conversation history is optional. Clear history in Assistant or adjust retention below.</p>
    <button className="secondary-button" onClick={()=>{if(confirm('Clear saved conversation?'))void request({type:'clearChat'})}}>Clear saved conversation</button>
    <AssistantSettings privacy/></>
}
function Notifications(){
  const [o,patch]=useOptions()
  const [history,list]=useState<Alert[]>([])
  const [status,set]=useState('')
  const now=useNow(60000)
  const f=formats(o)
  async function refresh(){const reply=await personal({type:'alerts'});if('history' in reply)list(reply.history??[])}
  useEffect(()=>{void refresh();return window.orbit.onPersonal(e=>{if(e.type==='alert')void refresh()})},[])
  return <><h2>Notifications</h2><section className="suite-card suite">
    <div className="settings-grid">{categories.map(c=><label key={c}><span><input type="checkbox" checked={o.enabled.includes(c)}
      onChange={e=>patch({enabled:e.target.checked?[...o.enabled,c]:o.enabled.filter(t=>t!==c)})}/> {c}</span></label>)}</div>
    <label><span><input type="checkbox" checked={o.quiet} onChange={e=>patch({quiet:e.target.checked})}/> Quiet hours</span></label>
    <div className="settings-grid">
      {(['from','to'] as const).map(k=><label key={k}>Quiet {k}<input className="field" type="time" value={o[k]} onChange={e=>patch({[k]:e.target.value})}/></label>)}
      <label>Snooze · {o.snooze} min<input type="range" min="5" max="180" step="5" value={o.snooze} onChange={e=>patch({snooze:+e.target.value})}/></label>
    </div>
    <label><span><input type="checkbox" checked={o.sound} onChange={e=>patch({sound:e.target.checked})}/> Allow Windows notification sounds</span></label>
    <p className="subtle">Quiet hours silence alerts. Safety dialogs and workflow records stay available. Reminders require ORBIT running.</p>
    <h3>Recent alerts</h3>
    {history.map(a=><div className="log-row flex-wrap" key={a.id}><span>{a.title} · {a.body} · {f.relative(Math.round((a.at-now)/60000))}</span>
      <button className="secondary-button" onClick={()=>void personal({type:'snooze',id:a.id}).then(()=>set('Snoozed for '+o.snooze+' min'))}>Snooze</button></div>)}
    <p role="status">{status}</p>
    <button className="secondary-button" disabled={!history.length} onClick={()=>{if(confirm('Clear alert history and snoozed alerts?'))void personal({type:'clearAlerts'}).then(refresh)}}>Clear notification history</button>
  </section></>
}
function About(){
  const a=useAbout()
  const {profiles,options}=usePersonal()
  const [info,show]=useState<ReleaseInfo>()
  const [result,report]=useState<ToolResult>()
  const [busy,set]=useState(false)
  async function invoke(tool:Tool){
    set(true)
    try{
      const response=await window.orbit.release(tool)
      if(response.info)show(response.info)
      report(response)
    }catch{report({message:'Unable to reach the desktop service. Please retry.'})}
    finally{set(false)}
  }
  useEffect(()=>{void invoke('info')},[])
  function action(tool:Tool,title:string){
    return <button className="secondary-button" disabled={busy} onClick={()=>void invoke(tool)}>{title}</button>
  }
  return <><h2>About ORBIT</h2>
    <section className="suite-card suite">
      <h3>ORBIT Control Center · {info?.version??a.app}</h3>
      <p>{info?.channel} {info?.portable?'· Portable':''} · Electron {a.electron} · Windows {a.os.replace(/^win32 /,'')} · {info?.arch}</p>
      {info&&<p className="subtle">Built {new Date(info.built).toLocaleString()} · Commit <code>{info.commit}</code></p>}
      <p>github.com/vaishnav1106/Orbit · Project distribution license pending owner approval.</p>
      <div className="suite-tools">{action('repository','Project repository')}{action('issues','Report an issue')}{action('notices','Third-party notices')}</div>
    </section>
    <section className="suite-card suite">
      <h3>Updates</h3>
      <p>Checks contact GitHub only when requested. This unsigned build requires manual downloads and installation. Always back up first.</p>
      <div className="suite-tools">{action('updates','Check for updates')}{action('releases','View releases')}</div>
      {result?.notes&&<div className="whitespace-pre-wrap break-words">{result.notes}</div>}
    </section>
    <section className="suite-card suite">
      <h3>Local diagnostics</h3><p>Schema 4 · {options.performance} · {current(profiles).layout.length} widgets</p>
      <div className="suite-tools">{action('logs','Open diagnostic logs')}{action('diagnostics','Save build diagnostics')}</div>
    </section>
    <p role="status">{busy?'Working…':result?.message}</p>
  </>
}
