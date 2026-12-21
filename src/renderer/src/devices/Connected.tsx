import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {Activity,ArrowLeft,History,Laptop,Link2,MonitorSmartphone,QrCode,ShieldCheck,SlidersHorizontal,Unplug} from 'lucide-react'
import {renderSVG} from 'uqr'
import type {Operation,Preferences,Status} from '../../../shared/connect'
import {type Permission,permissions} from '../../../../packages/protocol'
import {Devices} from './Devices'
import './connected.css'

type Send=(op:Operation)=>void
const labels:Record<Permission,string>={
  'device.read':'View device & capabilities','telemetry.read':'Read system metrics','media.read':'Read playback state',
  'media.control':'Control playback','audio.control':'Change volume & mute','display.control':'Change brightness',
  'hardware.read':'Hardware inventory','network.read':'Network statistics','process.read':'Read running apps',
  'history.read':'Historical charts','alerts.read':'Monitoring alerts','phone.share':'Receive shared phone readings'
}
const date=(at:number)=>new Date(at).toLocaleString()
function Scopes({initial,save,text}:{initial:Permission[];save:(selected:Permission[])=>void;text:string}){
  const [selection,set]=useState(initial)
  return <fieldset className="suite">
    <legend>Access to this desktop</legend>
    <div className="scope-list">{permissions.map(p=><label key={p}><input type="checkbox" checked={selection.includes(p)}
      onChange={e=>set(e.target.checked?[...selection,p]:selection.filter(x=>x!==p))}/>{labels[p]}</label>)}</div>
    <button className="primary-button" onClick={()=>save(selection)}>{text}</button>
  </fieldset>
}
function Pair({state,send}:{state:Status;send:Send}){
  const modal=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const node=modal.current!
    node.showModal()
    return ()=>node.close()
  },[])
  const {pending,invite}=state
  const code=invite?JSON.stringify(invite):''
  const qr=useMemo(()=>state.settings.qr&&code?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(renderSVG(code,{border:4,ecc:'M'})):'',[code,state.settings.qr])
  return <dialog className="connect-dialog suite-card" ref={modal} aria-labelledby="pair-heading" onCancel={e=>{e.preventDefault();send({type:'cancel'})}}>
    <div className="suite">
      <h2 id="pair-heading" className="text-xl font-semibold">{pending?'Verify device':'Pair new device'}</h2>
      <p>Expires at {new Date((pending??invite)!.expires).toLocaleTimeString()}. Keep this code private.</p>
      {pending?<><strong>{pending.identity.name} · {pending.identity.platform} · {pending.identity.type}</strong>
        <p>Compare both screens. Reject the request if the codes differ.</p>
        <strong className="text-accent text-2xl tracking-widest" data-compare>{pending.code}</strong>
        <Scopes initial={[]} text="Approve device" save={permissions=>send({type:'approve',id:pending.id,permissions})}/>
      </>:<>
        {qr&&<img src={qr} alt="Temporary ORBIT Connect pairing QR code"/>}
        <p>Scan with ORBIT Mobile or enter the code manually. The web workspace uses Quick share.</p>
        <details open={!qr}><summary>Manual pairing code</summary>
          <textarea className="field" aria-label="Temporary invitation" readOnly value={code} onFocus={e=>e.target.select()}/>
        </details>
      </>}
      <button className="secondary-button" onClick={()=>send({type:'cancel'})}>{pending?'Reject request':'Cancel pairing'}</button>
    </div>
  </dialog>
}

function Device({peer,send}:{peer:Status['devices'][number];send:Send}){
  const {identity,alias,online,revoked}=peer,id=identity.id
  const [name,set]=useState(alias)
  return <article className="suite suite-card">
    <header className="suite-line"><h3><MonitorSmartphone size={18}/>{alias}</h3>
      <span className={online?'text-accent':''}>{revoked?'Revoked':online?'Connected':'Offline'}</span>
    </header>
    <p>{identity.platform} · {identity.type} · Last seen {date(peer.last)}</p>
    <details><summary>Device details</summary><div className="suite">
      <p>Paired {date(peer.paired)} · v{identity.appVersion} · Protocol {identity.version}</p>
      <code>{id}</code><code>Public key · {identity.key}</code>
      <p>Reported capabilities</p>
      {peer.capabilities.length?peer.capabilities.map(c=><p key={c.id}>{c.id} · {c.state} · {c.operations.join(', ')} {c.limitation}</p>):<p>No capabilities reported</p>}
      <label>Local name<input className="field" maxLength={48} value={name} onChange={e=>set(e.target.value)}/></label>
      <button className="secondary-button" disabled={!name.trim()||alias===name} onClick={()=>send({type:'rename',id,name})}>Rename</button>
    </div></details>
    {peer.requested&&<p>Requested access · {peer.requested.map(p=>labels[p]).join(', ')||'None'}. Review permissions below.</p>}
    {!revoked&&<details><summary>Permissions · {peer.permissions.length} of {permissions.length}</summary>
      <Scopes key={peer.permissions.join()} initial={peer.permissions} text="Save permissions" save={permissions=>send({type:'permissions',id,permissions})}/>
    </details>}
    <div className="suite-tools">
      {online&&<button className="secondary-button" onClick={()=>send({type:'disconnect',id})}><Unplug size={16}/>Disconnect</button>}
      {!revoked&&<button className="secondary-button" onClick={()=>send({type:'revoke',id})}>Revoke access</button>}
      <button className="secondary-button" onClick={()=>send({type:'remove',id})}>Remove device</button>
    </div>
  </article>
}
const numbers=[
  ['port','TCP port',1024,65535],['seconds','Refresh (seconds)',2,60],['lifetime','Pairing (seconds)',30,300],
  ['limit','Connection limit',1,8],['days','History (days)',1,30]
] as const
function Service({state,send}:{state:Status;send:Send}){
  const [settings,set]=useState<Preferences>(state.settings)
  const [address,choose]=useState(state.listening?.address??'127.0.0.1')
  const kind=state.addresses.find(a=>a.address===address)?.kind
  const approved=kind==='loopback'||kind==='local'&&settings.local||kind==='private'&&settings.privateNetwork
  return <form className="suite suite-card" onSubmit={e=>{e.preventDefault();if(approved&&!state.enabled)send({type:'start',address,settings})}}>
    <header className="suite-line"><h3><Link2 size={18}/>Remote access</h3>
      <span role="status" className={state.enabled?'text-accent':''}>{state.enabled?'Enabled':'Off'}</span></header>
    <fieldset disabled={state.enabled} className="suite">
      <label>Listen on<select className="field" value={address} onChange={e=>choose(e.target.value)}>
        {state.addresses.map(a=><option key={a.address} value={a.address}>
          {a.kind==='loopback'?'This computer':a.kind==='local'?'Local network':'Private network candidate'} · {a.address}
        </option>)}
      </select></label>
      {kind!=='loopback'&&<p>Confirm the adapter belongs to your trusted LAN or private network. Never forward this port publicly.</p>}
      <details open={kind!=='loopback'}><summary>Network & privacy settings</summary>
        <div className="scope-list">{([['local','Allow local network'],['privateNetwork','Allow private network'],['qr','QR discovery'],['notifications','Security notifications']] as const).map(([k,label])=>
          <label key={k}><input type="checkbox" checked={settings[k]} onChange={e=>set({...settings,[k]:e.target.checked})}/>{label}</label>)}</div>
        <div className="scope-list">{numbers.map(([k,label,min,max])=><label key={k}>{label}
          <input className="field" type="number" min={min} max={max} required value={settings[k]||''} onChange={e=>set({...settings,[k]:Number(e.target.value)})}/>
        </label>)}</div>
        <p>Settings save on enable. Stop access to edit. Manual pairing stays available.</p>
      </details>
    </fieldset>
    {state.enabled?<div className="suite-tools">
      <button className="primary-button" type="button" disabled={!!(state.pending||state.invite)||state.clients>=state.settings.limit} onClick={()=>send({type:'invite'})}><QrCode size={17}/>Pair new device</button>
      <button type="button" className="secondary-button" onClick={()=>send({type:'stop'})}>Disable access</button>
    </div>:<button type="submit" className="primary-button" disabled={!approved||!state.identity}>Enable access</button>}
  </form>
}
export default function Connected(){
  const [state,show]=useState<Status>(),[legacy,toggle]=useState(false),[error,warn]=useState('')
  const inFlight=useRef(false)
  const send=useCallback(async(op:Operation)=>{
    if(inFlight.current&&op.type==='status')return
    if(op.type!=='status')inFlight.current=true
    try{
      const current=await window.orbit.connect(op)
      if(op.type==='status'&&inFlight.current)return
      show(current)
      if(op.type!=='status'||current.error)warn(current.error??'')
    }catch{warn('Connect is unavailable. Reopen Devices to retry.')}
    finally{if(op.type!=='status')inFlight.current=false}
  },[])
  useEffect(()=>{
    if(legacy)return
    const refresh=()=>{if(!document.hidden)void send({type:'status'})}
    void send({type:'status'})
    const timer=setInterval(refresh,1500)
    return ()=>clearInterval(timer)
  },[legacy,send])
  if(legacy)return <section className="suite devices"><button className="secondary-button justify-self-start" onClick={()=>toggle(false)}><ArrowLeft size={16}/>Connected Devices</button><Devices/></section>
  return <section className="suite devices connected">
    <header className="suite-line"><h2 className="text-xl font-semibold">Connected Devices</h2>
      <button className="secondary-button" onClick={()=>toggle(true)}>Quick share</button></header>
    {error&&<p className="suite-card" role="alert">{error}</p>}
    {state&&<>
      <div className="device-grid">
        <section className="suite suite-card">
          <h3><Laptop size={19}/>{state.identity?.name??'This computer'}</h3>
          <p>Windows · {state.identity?.appVersion} · Protocol v1</p>
          <span className="text-accent inline-flex gap-2"><ShieldCheck size={18}/>{state.clients} connected · {state.devices.filter(d=>!d.revoked).length} trusted</span>
          <p>Access stops on sleep, screen lock or exit. Only approve devices you recognize.</p>
          <details><summary><Activity size={16}/>Connection diagnostics</summary>
            <p>{state.listening?'TLS 1.3 · '+state.listening.address+' · TCP '+state.settings.port:'No listening socket'}</p>
            <code>{state.identity?.id}</code>
            {state.features?.map(c=><p key={c.id}>{c.id} · {c.state} · {c.limitation}</p>)}
          </details>
        </section>
        <Service state={state} send={send}/>
      </div>
      <h3><SlidersHorizontal size={17}/>Paired devices</h3>
      {state.devices.length?<div className="device-grid">{state.devices.map(peer=><Device key={peer.identity.id} peer={peer} send={send}/>)}</div>:
        <p className="suite-card">No paired devices yet. Enable access and select Pair new device to connect ORBIT Mobile. For the web app, choose Quick share.</p>}
      <details className="suite-card"><summary><History size={17}/>Connection history</summary>
        <div className="suite">
          <p>Up to 60 recent events · Stored locally for {state.settings.days} days</p>
          {state.audit.map((a,i)=><div className="suite-line" key={i}><time>{date(a.at)}</time><strong>{a.event}</strong>
            <span>{state.devices.find(d=>d.identity.id===a.device)?.alias??a.device.slice(0,8)}</span></div>)}
          <button className="secondary-button" disabled={!state.audit.length} onClick={()=>send({type:'clear'})}>Clear history</button>
        </div>
      </details>
      {(state.invite||state.pending)&&<Pair key={state.pending?.id??'invite'} state={state} send={send}/>}
    </>}
  </section>
}
