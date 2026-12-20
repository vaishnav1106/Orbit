import {lazy,Suspense,useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Orbit,House,NotebookPen,ListChecks,Smartphone,LayoutGrid} from 'lucide-react'
import {themes} from '../../../shared/personal/theme'
import {ClockWidget} from '../dashboard/ClockWidget'
import {TasksWidget} from '../dashboard/TasksWidget'
import {FocusWidget} from '../dashboard/FocusWidget'
import {TasksPage} from '../productivity/TasksPage'
const NotesPage=lazy(()=>import('../productivity/NotesPage').then(m=>({default:m.NotesPage})))
import {CalendarPage} from '../productivity/CalendarPage'
import {FocusPage} from '../productivity/FocusPage'
import {TrackerPage,InsightsPage} from '../productivity/ActivityPages'
import {WorkspaceStatus} from '../productivity/Common'
const Devices=lazy(()=>import('../devices/Devices').then(m=>({default:m.Devices})))
import {usePersonal,paint} from '../personal/store'
import {addToday,loadWorkspace,useWorkspace,flushNotes} from '../store/tasks'
import {startBrowser} from './storage'
import '../styles.css'
import './mobile.css'

interface InstallRequest extends Event {prompt:()=>Promise<void>}
let invitation:InstallRequest|undefined
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault()
  invitation=event as InstallRequest
})
function Install(){
  const [available,offer]=useState(!!invitation)
  useEffect(()=>{
    const ready=()=>offer(true)
    const installed=()=>{invitation=undefined;offer(false)}
    window.addEventListener('beforeinstallprompt',ready)
    window.addEventListener('appinstalled',installed)
    return ()=>{
      window.removeEventListener('beforeinstallprompt',ready)
      window.removeEventListener('appinstalled',installed)
    }
  },[])
  if(matchMedia('(display-mode: standalone)').matches)return null
  return <section className="suite-card suite"><h3>Install ORBIT</h3>
    {available&&<button className="primary-button" onClick={async()=>{
      const request=invitation
      invitation=undefined
      offer(false)
      await request?.prompt().catch(()=>{})
    }}>Install on this device</button>}
    <p className="subtle">On iPhone or iPad, use Safari → Share → Add to Home Screen. On Android or a laptop, look for Install app in your browser menu. Wait for “Offline ready” before going offline.</p>
    <p className="subtle">Install before adding data. A home-screen app can have separate storage.</p>
  </section>
}
const pages=['Home','Tasks','Notes','Devices','More','Focus','Calendar','Reminders','Habits','Routines','Insights','Music','Assistant','Appearance'] as const
type Page=typeof pages[number]
const icons=[House,ListChecks,NotebookPen,Smartphone,LayoutGrid]
function selectTheme(selection:string){
  usePersonal.setState(s=>({look:{...s.look,selection}}))
  paint()
  localStorage.setItem('orbit.palette',selection)
}
function Mobile(){
  const [page,go]=useState<Page>('Home')
  const theme=usePersonal(s=>s.look.selection)
  const [song,set]=useState('')
  const audio=useRef<HTMLAudioElement>(null)
  const [query,edit]=useState('')
  const [reply,answer]=useState('')
  const tasks=useWorkspace(s=>s.tasks)
  const [offline,ready]=useState(false)
  useEffect(()=>{
    if('serviceWorker' in navigator&&import.meta.env.PROD)
      void navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>ready(true)).catch(()=>ready(false))
    const player=audio.current!
    return ()=>{if(player.src)URL.revokeObjectURL(player.src)}
  },[])
  function visit(next:Page){void flushNotes();go(next);document.querySelector('main')?.scrollTo(0,0)}
  async function ask(){
    const text=query.trim()
    const target=pages.find(p=>'open '+p.toLowerCase()===text.toLowerCase())
    if(target)visit(target)
    else if(/^(add|create) (a )?task .+/i.test(text)){
      const title=text.replace(/^(add|create) (a )?task /i,'')
      if(confirm('Add task “'+title+'” to this device?'))answer(await addToday(title)?'Added to Tasks.':'Could not save task.')
    }else if(/task|summary/i.test(text))answer(tasks.filter(t=>!t.archived&&t.status!=='Completed').length+' open tasks on this device.')
    else if(/time/i.test(text))answer(new Date().toLocaleTimeString())
    else answer('Try “Open Focus”, “Task summary”, “Time” or “Add task Read a book”.')
    edit('')
  }
  return <div className="mobile-app">
    <header><Orbit aria-hidden="true" className="text-accent"/><strong>ORBIT</strong>
      <span className="subtle">{page}</span><span className="subtle ml-auto">{offline?'Offline ready':'Local workspace'}</span>
    </header>
    <main aria-label={page}><div className="workspace">
      <WorkspaceStatus/>
      <Suspense fallback={<p role="status">Opening page…</p>}>
      {page==='Home'&&<div className="suite">
        <div className="tile"><ClockWidget/></div>
        <div className="device-grid mobile-cards"><TasksWidget/><FocusWidget/></div>
        <button className="secondary-button" onClick={()=>visit('Devices')}><Smartphone size={18}/>Connect a phone or laptop</button>
      </div>}
      {page==='Tasks'&&<TasksPage/>}
      {page==='Notes'&&<NotesPage/>}
      {page==='Calendar'&&<CalendarPage/>}
      {page==='Reminders'&&<CalendarPage reminders/>}
      {page==='Focus'&&<FocusPage web/>}
      {page==='Insights'&&<InsightsPage web/>}
      {page==='Habits'&&<TrackerPage habit/>}
      {page==='Routines'&&<TrackerPage/>}
      {page==='Devices'&&<Devices web={{title:song,play:()=>audio.current!.play(),pause:()=>audio.current!.pause()}}/>}
      {page==='More'&&<section className="suite"><h2>My workspace</h2><div className="mobile-cards">
        {pages.slice(5).map(p=><button className="suite-card" key={p} onClick={()=>visit(p)}>{p}</button>)}
      </div><Install/><a href="./THIRD_PARTY_NOTICES.md" target="_blank" rel="noreferrer" className="text-accent">Third-party notices</a><p className="subtle">Data stays in this browser. Clearing site data erases it. Keep ORBIT open for reminders. Save important notes separately.</p></section>}
      {page==='Music'&&<section className="suite suite-card"><h2>Local player</h2>
        <label>Choose an audio file<input type="file" accept="audio/*" onChange={e=>{
          const f=e.target.files?.[0]
          if(!f)return
          const player=audio.current!
          if(player.src)URL.revokeObjectURL(player.src)
          player.src=URL.createObjectURL(f)
          set(f.name)
        }}/></label><p>{song}</p></section>}
      <audio controls hidden={page!=='Music'} ref={audio}/>
      {page==='Assistant'&&<form className="suite suite-card" onSubmit={e=>{e.preventDefault();void ask()}}>
        <h2>Offline commands</h2><p>Open a page, check the time, count open tasks or add a task on this device.</p>
        <input aria-label="Local command" className="field" value={query} onChange={e=>edit(e.target.value)} placeholder="Open Calendar" maxLength={180}/>
        <button className="primary-button" disabled={!query.trim()}>Run local command</button>
        <p role="status">{reply}</p></form>}
      {page==='Appearance'&&<section className="suite"><h2>Appearance</h2><div className="swatches">{themes.map(t=>
        <button key={t.id} style={{background:t.tokens.card,color:t.tokens.primary}} aria-pressed={theme===t.id} onClick={()=>selectTheme(t.id)}>{t.name}</button>)}</div></section>}
      </Suspense>
    </div></main>
    <nav aria-label="Workspace">{pages.slice(0,5).map((p,i)=>{
      const Icon=icons[i]
      return <button key={p} aria-current={page===p||p==='More'&&pages.indexOf(page)>4?'page':undefined} onClick={()=>visit(p)}><Icon size={20}/>{p}</button>
    })}</nav>
  </div>
}
const root=createRoot(document.getElementById('root')!)
async function start(){
  root.render(<p className="p-6" role="status">Opening your local workspace…</p>)
  await startBrowser()
  selectTheme(localStorage.getItem('orbit.palette')??themes[0].id)
  await loadWorkspace()
  if(!useWorkspace.getState().ready)throw Error('Unable to load local records. Keep your browser data and try again.')
  root.render(<Mobile/>)
}
void start().catch(e=>root.render(<section className="suite suite-card m-4"><h2>Unable to open ORBIT</h2>
  <p>{e instanceof Error?e.message:'Check browser storage and your secure connection.'}</p>
  <button className="primary-button" onClick={()=>location.reload()}>Retry</button></section>))
