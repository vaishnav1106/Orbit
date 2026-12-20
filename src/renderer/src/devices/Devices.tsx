import {useEffect,useRef,useState} from 'react'
import {Laptop,Smartphone,Link2,Unplug,FileUp} from 'lucide-react'
import {renderSVG} from 'uqr'
import {linkActions,type DeviceRequest,type DeviceStatus} from '../../../shared/link'
import {milliseconds} from '../../../shared/productivity'
import {useWorkspace,addToday,run} from '../store/tasks'
import {useSystem} from '../store/system'
import {selectedSession,transport,useMedia} from '../media/store'
import {Peer,idle} from './peer'
import './devices.css'

export interface WebAudio {title:string; play:()=>Promise<void>;pause:()=>void}
function snapshot(web?:WebAudio):DeviceStatus{
  const w=useWorkspace.getState(), s=useSystem.getState().snapshot
  const player=selectedSession(useMedia.getState())
  const time=Math.ceil(milliseconds(w.timer,Date.now()).left/60000)
  return {kind:'status',name:web?'ORBIT Web':'ORBIT Desktop',
    system:web?'Web workspace online':s?'CPU '+(s.cpu==null?'unavailable':Math.round(s.cpu)+'%')+' · Memory '+(s.memory?.percent==null?'unavailable':Math.round(s.memory.percent)+'%'):'Waiting for system readings',
    focus:w.timer.mode+' · '+(w.timer.since===null?'Stopped':'Active')+' · '+time+' min remaining',
    player:(web?web.title:player?.title||'').slice(0,180),
    tasks:w.tasks.filter(t=>!t.archived&&t.status!=='Completed').slice(0,12).map(({id,title})=>({id,title}))}
}
async function execute(op:DeviceRequest,web?:WebAudio){
  if(op.kind==='add')return addToday(op.title)
  if(op.kind==='complete')return snapshot(web).tasks.some(t=>t.id===op.id)&&run({type:'move',id:op.id,status:'Completed'})
  if(op.action==='Start focus'||op.action==='Pause focus')return run({type:'timer',action:op.action==='Start focus'?'start':'pause'})
  if(web){
    if(!web.title)return false
    if(op.action==='Play')await web.play()
    else if(op.action==='Pause')web.pause()
    else return false
    return true
  }
  return transport(({Play:'play',Pause:'pause',Previous:'previous',Next:'next'} as const)[op.action])
}

function Code({code}:{code:string}){
  const qr=code.length<=1800?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(renderSVG(code,{border:4,ecc:'M'})):''
  return <div className="pair-code">
    {qr&&<img src={qr} alt="Scan on the other device to exchange a pairing code"/>}
    <details><summary>Copy code manually</summary>
      <textarea aria-label="Your pairing code" readOnly value={code} onFocus={e=>e.target.select()}/>
    </details>
  </div>
}
async function scan(file:File){
  if(file.size>12*1024*1024||!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error()
  const {default:jsQR}=await import('jsqr')
  const image=await createImageBitmap(file)
  const canvas=document.createElement('canvas')
  const factor=Math.min(1,1700/Math.max(image.width,image.height))
  canvas.width=image.width*factor
  canvas.height=image.height*factor
  const g=canvas.getContext('2d')!
  g.drawImage(image,0,0,canvas.width,canvas.height)
  image.close()
  const value=jsQR(g.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)
  if(!value?.data.startsWith('ORBIT1.'))throw Error()
  return value.data
}
export function Devices({web}:{web?:WebAudio}){
  const [state,show]=useState(idle)
  const [code,edit]=useState('')
  const [error,warn]=useState('')
  const [title,setTitle]=useState('')
  const source=useRef(web)
  source.current=web
  const ref=useRef<Peer|null>(null)
  useEffect(()=>{
    const stop=()=>ref.current?.close()
    window.addEventListener('pagehide',stop)
    return ()=>{window.removeEventListener('pagehide',stop);stop()}
  },[])
  function start(host:boolean){
    warn('')
    try{
      const peer=new Peer(host,show,()=>snapshot(source.current),op=>execute(op,source.current))
      ref.current=peer
      void peer.start(code.trim())
      edit('')
    }catch{warn('Local pairing requires a recent browser with WebRTC enabled.')}
  }
  const {remote,pending:op}=state
  const action=op?.kind==='complete'?'Complete '+(snapshot(web).tasks.find(t=>t.id===op.id)?.title??'unavailable task'):
    op?.kind==='add'?'Add task · '+op.title:op?.action
  const disconnected=state.phase==='Disconnected'
  const entry=<div className="suite">
    <label>{disconnected?'Invitation from laptop':'Reply from phone'}
      <textarea className="field" aria-label="Other device code" maxLength={4096} value={code} placeholder="Paste the code or choose a QR photo" onChange={e=>edit(e.target.value)}/>
    </label>
    <label>QR photo or screenshot<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{
      const file=e.target.files?.[0]
      if(file)try{edit(await scan(file));warn('')}catch{warn('Could not read that QR. Paste its text instead.')}
    }}/></label>
    <button className="primary-button" disabled={!code.trim()} onClick={()=>{if(disconnected)start(false);else{void ref.current?.finish(code.trim());edit('')}}}>
      {disconnected?'Join device':'Connect reply'}</button>
  </div>
  return <section className="suite devices">
    <header className="suite-line flex-wrap"><h2 className="text-xl font-semibold">Connect devices</h2>
      <span role="status" className="inline-flex items-center gap-2 text-accent"><Link2 size={17}/>{state.phase}</span></header>
    {disconnected&&<><p>Use ORBIT on both devices on the same trusted Wi-Fi. No account or relay. Keep this page open while connected.</p>
      <div className="device-grid">
        <section className="suite-card suite"><Laptop className="text-accent"/><h3>Share this workspace</h3>
          <p>Create an invitation here. Join on the other device and bring its reply back. Codes expire in three minutes.</p>
          <button className="primary-button" onClick={()=>start(true)}>Create invitation</button>
        </section>
        <section className="suite-card suite"><Smartphone className="text-accent"/><h3>Join a workspace</h3>{entry}</section>
      </div></>}
    {state.code&&<div className="suite-card device-grid"><div className="suite"><h3>{state.host?'Invitation':'Your reply'}</h3><Code code={state.code}/></div>
      {state.host?entry:<p>Enter this reply on your laptop. Do not share either code publicly.</p>}</div>}
    {state.check&&!state.active&&<section className="suite-card suite"><h3>Match both screens</h3>
      <strong className="text-3xl tracking-widest text-accent">{state.check}</strong>
      <p>Only approve matching codes on devices you trust. The host shares system status, up to 12 open task titles, focus and the current media title. Commands and files need separate approval.</p>
      <button className="primary-button" disabled={state.phase!=='Compare codes'} onClick={()=>ref.current?.approve()}>Codes match · approve</button>
    </section>}
    {state.active&&<><p className="subtle">This direct session ends after 30 minutes or when you leave Devices.</p>
      {state.host&&<section className="suite-card suite"><h3>Sharing this workspace</h3><p>System, focus, current media and open task titles are visible to the paired device.</p>
        {op&&<div className="suite"><strong>Requested action · {action}</strong><div className="suite-tools">
          <button className="secondary-button" onClick={()=>void ref.current?.respond(false)}>Decline</button>
          <button className="primary-button" onClick={()=>void ref.current?.respond(true)}>Allow once</button>
        </div></div>}</section>}
      {remote&&<section className="suite-card suite"><h3>{remote.name}</h3><p>{remote.system}</p><p>{remote.focus}</p><p>{remote.player||'No active player'}</p>
        <div className="suite-tools">{linkActions.filter(a=>!['Previous','Next'].includes(a)||remote.name!=='ORBIT Web').map(action=>
          <button key={action} disabled={!remote.player&&!action.endsWith('focus')} className="secondary-button" onClick={()=>ref.current?.request({kind:'control',action})}>{action}</button>)}</div>
        <h3>Open tasks</h3>{remote.tasks.map(t=><div key={t.id} className="suite-line"><span>{t.title}</span>
          <button className="secondary-button" onClick={()=>ref.current?.request({kind:'complete',id:t.id})}>Complete</button></div>)}
        <form className="suite-tools" onSubmit={e=>{e.preventDefault();if(title.trim()){ref.current?.request({kind:'add',title});setTitle('')}}}>
          <input className="field" aria-label="Task for host" value={title} onChange={e=>setTitle(e.target.value)} maxLength={180} placeholder="New task for this device"/>
          <button className="primary-button" disabled={!title.trim()}>Request task</button></form>
      </section>}
      <section className="suite-card suite"><h3><FileUp size={17}/> Share a file</h3>
        <p className="subtle">Up to 8 MiB · text, Markdown, PDF, JPEG, PNG, WebP, MP3, WAV, M4A or OGG</p>
        <label>Choose and offer<input type="file" onChange={e=>{const f=e.target.files?.[0];if(f)ref.current?.offer(f);e.target.value=''}}/></label>
        {state.incoming&&<div className="suite-tools"><span>{state.incoming.name} · {Math.ceil(state.incoming.size/1024)} KiB</span>
          <button className="secondary-button" onClick={()=>ref.current?.accept(false)}>Decline file</button>
          <button className="primary-button" onClick={()=>ref.current?.accept(true)}>Receive file</button></div>}
        {state.download&&<button className="primary-button" onClick={()=>{
          const a=document.createElement('a')
          a.href=URL.createObjectURL(state.download!)
          a.download=state.download!.name
          a.click()
          setTimeout(()=>URL.revokeObjectURL(a.href),30000)
        }}>Save {state.download.name}</button>}
      </section></>}
    {state.message&&<p role="status">{state.message}</p>}
    {error&&<p role="alert">{error}</p>}
    {!disconnected&&<button className="secondary-button" onClick={()=>{ref.current?.close();edit('')}}><Unplug size={16}/>Disconnect</button>}
  </section>
}
