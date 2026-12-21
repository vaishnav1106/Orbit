import {AppState,Platform} from 'react-native'
import {allowed} from './commands'
import type {Command,Sessions} from '../../../packages/protocol'
import {interval,history,reading,resumeAfterBackground,canRetry} from './live'
import type {Telemetry} from '../../../packages/protocol'
import {create} from 'zustand'
import {Client} from '../../../packages/sdk/client'
import type {State} from '../../../packages/sdk'
import {discover,identity,name,type Permission,type Endpoint,type Frame} from '../../../packages/protocol'
import {empty,forget,profile,remember,restore,validTarget,type Profile,type Peer} from './profile'
import {dial,native,provider,events} from './adapter'
import type {Page} from './navigation'

import {phoneSchema,type Subscription,type Packet,type Range,type HistoryPage} from '../../../packages/protocol/monitor'
interface View {
  packet?:Packet;series?:HistoryPage;revision?:number
  page:Page;ready:boolean;blocked:boolean;profile:Profile;state:State;publicId?:string
  pending?:{id:string;action:Command['action'];accepted:boolean};sessions?:Sessions;outcome?:string
  sample?:Telemetry;history:Telemetry[];stale:boolean
  code?:string;error?:string;target?:string;pairing:boolean
}
export const useApp=create<View>(()=>({page:'Home',history:[],stale:false,ready:false,blocked:false,profile:empty(),state:'disconnected',pairing:false}))
export const get=useApp.getState,patch=useApp.setState
export function go(page:Page){patch({page,error:undefined});subscribe();refreshMedia()}
export const selected=(state:View)=>state.profile.peers.find(p=>p.endpoint.server===state.profile.preferred)
let active:Client|undefined,epoch=0
let inBackground=false
let saving:Promise<unknown>=Promise.resolve()
export function persist(next:Profile){
  const clean=profile.parse(next)
  patch({profile:clean})
  saving=saving.then(()=>native.store(JSON.stringify(clean))).catch(()=>{
    patch({error:'Could not save changes. Check secure storage.'})
  })
}
export function settings(update:Partial<Profile['prefs']>){
  const p=get().profile
  persist({...p,prefs:{...p.prefs,...update}})
  if(update.seconds||update.lowPower!==undefined)subscribe()
}
export function note(event:string){
  if(get().profile.prefs.notices)native.notify(event)
  const p=get().profile
  persist({...p,events:[{event,at:Date.now()},...p.events].slice(0,50)})
}
export function updatePeer(id:string,change:Partial<Peer>){
  const p=get().profile
  persist({...p,peers:p.peers.map(r=>r.endpoint.server===id?{...r,...change}:r)})
}
export async function boot(){
  try{
    const profile=restore(await native.load())
    const keys=await provider(profile.prefs.name)
    patch({profile,ready:true,publicId:keys.identity.id,page:profile.prefs.completed?profile.prefs.mode==='Panel'?'Panel':'Home':'Welcome'})
    const peer=selected(get())
    if(!inBackground&&profile.prefs.completed&&profile.prefs.auto&&peer&&!peer.revoked)connect(peer.endpoint)
  }catch{patch({ready:true,blocked:true,error:'Secure profile unavailable. Data has not been overwritten.'})}
}
export function disconnect(){
  epoch++
  active?.close()
  active=undefined
  resetMonitor()
  clearReadings()
  clearMedia()
  patch({target:undefined,state:'disconnected',code:undefined,pairing:false})
}
export async function resetIdentity(){
  disconnect()
  try{
    await saving
    await native.reset()
    patch({profile:empty(),ready:false,blocked:false,error:undefined})
    await boot()
  }catch{patch({blocked:true,error:'Identity reset failed.'})}
}
export function remove(id:string){
  if(id===get().target)disconnect()
  persist(forget(get().profile,id))
}
export function pair(text:string){
  try{
    const input=text.trim()
    const invite=discover(input)
    const target=validTarget(invite.endpoint)
    const p=get().profile
    if(!p.peers.some(x=>x.endpoint.server===target.server)&&p.peers.length>=16){
      patch({error:'Forget an unused device first.'});return
    }
    void connect(target,input)
  }catch{patch({error:'Invalid or expired invitation. Generate a new code on an approved LAN or private adapter.'})}
}
export function request(scopes:Permission[]){
  if(active?.state==='connected')active.requestPermissions(scopes)
}
export async function connect(endpoint:Endpoint,invitation?:string){
  disconnect()
  const ticket=epoch,id=endpoint.server
  let newPair=!!invitation
  const old=get().profile.peers.find(p=>p.endpoint.server===id)
  if(!invitation&&(!old||old.revoked))return
  if(!invitation)persist({...get().profile,preferred:id})
  patch({target:id,pairing:!!invitation,state:'connecting',error:undefined,...(invitation?{page:'Compare' as const}:{})})
  try{
    validTarget(endpoint)
    const keys=await provider(get().profile.prefs.name)
    if(ticket!==epoch)return
    if(inBackground){disconnect();return}
    const client=new Client(keys,dial,()=>native.nonce(),{
      state:state=>{
        if(ticket!==epoch||state==='disconnected'&&!active)return
        if(state!=='connected'){resetMonitor();clearReadings();clearMedia()}
        patch({state})
        if(state==='reconnecting')note('Connection lost')
        if(state==='revoked'){
          if(old||selected(get())?.endpoint.server===id)updatePeer(id,{revoked:true,permissions:[]})
          note('Access revoked')
        }
        if(['offline','revoked','unauthorized','error','disconnected'].includes(state)){
          patch({pairing:false,code:undefined,...(get().page==='Compare'?{page:'Pair' as const}:{})})
          if(state==='unauthorized')note(newPair?'Pairing rejected':'Connection failed')
          if(state==='offline'||state==='error')note('Connection failed')
        }
      },
      stale:()=>clearReadings(true),
      timeout:id=>{if(get().pending?.id===id)patch({pending:undefined,outcome:'Timed out · verify the computer before retrying'})},
      compare:code=>{if(ticket===epoch)patch({code})},
      failure:reason=>patch({error:{expired:'Invitation expired.',verification:'Certificate or identity verification failed.',declined:'Request declined, expired or already used.',unreachable:'Check the adapter, firewall and network.'}[reason]}),
      message:m=>{
        if(ticket!==epoch)return
        if(m.type==='session'){
          const trusted=old?.identity?.key===endpoint.key?old.identity:undefined
          const peer:Peer={endpoint,label:old?.label??'ORBIT Desktop',last:Date.now(),revoked:false,features:[],
            permissions:m.payload.permissions,identity:trusted,
            ...(!newPair&&old?.endpoint.key===endpoint.key?{sharing:old.sharing,watch:old.watch,refresh:old.refresh}:{})}
          persist(remember(get().profile,peer))
          patch({pairing:false,code:undefined,error:undefined,...(get().page==='Compare'?{page:get().profile.prefs.mode==='Panel'?'Panel':'Home'}:{})})
          note(newPair?'Pairing approved':'Connected')
          newPair=false
        }
        if(m.type==='permission.update')updatePeer(id,{permissions:m.payload,features:[],identity:undefined})
        if(m.type==='session'||m.type==='permission.update'){
          clearReadings()
          clearMedia()
          if(selected(get())?.permissions.includes('device.read'))client.identify()
          subscribe()
          resetMonitor()
          publishPhone()
        }
        receive(m,endpoint)
      }
    },()=>[],{uuid:()=>native.uuid(),retry:()=>get().profile.prefs.auto})
    if(invitation)client.pair(invitation)
    else client.resume(endpoint)
    invitation=undefined
    active=client
  }catch{
    if(ticket!==epoch)return
    patch({error:'Secure connection could not start.',state:'error',pairing:false,code:undefined,
      ...(get().page==='Compare'?{page:'Pair' as const}:{})})
  }
}
function receive(m:Frame,endpoint:Endpoint){
  if(m.type==='monitor.snapshot'||m.type==='monitor.update'){
    if(filter?.section===m.payload.section&&filter?.offset===m.payload.offset){
      patch({packet:m.payload})
      for(const a of m.payload.alerts){
        const key=endpoint.server+a.id+a.status+a.updated
        if(a.notify&&!announced.has(key)&&Date.now()-(a.updated??a.at)<30000&&['Active','Recovered'].includes(a.status)){
          announced.add(key)
          if(announced.size>100)announced.delete(announced.values().next().value!)
          if(new Date().getHours()>=8&&new Date().getHours()<22)note(a.status==='Active'?'Monitoring alert':'Monitoring recovered')
        }
      }
    }
  }
  if(m.type==='monitor.history'&&m.payload.range.from===query?.from&&m.payload.range.metric===query.metric)patch({series:m.payload})
  if(m.type==='telemetry.update'||m.type==='telemetry.snapshot'){
    if(!wantsData())return
    const sample=reading(m.payload,endpoint.server,Date.now())
    if(!sample)return clearReadings(true)
    patch({sample,history:history(get().history,sample),stale:false})
    clearTimeout(expires)
    expires=setTimeout(()=>clearReadings(true),Math.max(0,sample.measured+10001-Date.now()))
    const peer=selected(get())
    if(peer&&Date.now()-peer.last>=30000)updatePeer(endpoint.server,{last:Date.now()})
  }
  if(m.type==='capabilities'){
    updatePeer(endpoint.server,{features:m.payload})
    loadSessions()
  }
  const pending=get().pending
  if(pending&&pending.id===m.requestId){
    if(m.type==='command.ack')patch({pending:{...pending,accepted:true}})
    if(m.type==='command.rejected')patch({pending:undefined,outcome:'Rejected · '+m.payload.reason})
    if(m.type==='command.result'){
      if(pending.action==='media.list'&&Array.isArray(m.payload.value))patch({pending:undefined,sessions:m.payload.value})
      else if(m.payload.value===true){
        patch({pending:undefined,outcome:'Completed'})
        refreshMedia(1100)
      }else patch({pending:undefined,outcome:'Unexpected command result'})
    }
  }
  if(m.type==='device'){
    const info=identity.parse(m.payload.identity)
    if(info.id!==endpoint.server||info.key!==endpoint.key){disconnect();return}
    updatePeer(endpoint.server,{identity:info,features:m.payload.capabilities})
    loadSessions();refreshMedia()
  }
}
export function rename(id:string,label:string){
  const value=name.safeParse(label)
  if(value.success)updatePeer(id,{label:value.data})
  else patch({error:'Use 1–48 letters, numbers, spaces or simple punctuation.'})
}
let expires:ReturnType<typeof setTimeout>|undefined
function clearReadings(stale=false){
  clearTimeout(expires)
  patch({sample:undefined,history:[],stale})
}
function wantsData(){
  const s=get()
  return s.state==='connected'&&selected(s)?.permissions.includes('telemetry.read')?interval(s.page,s.profile.prefs.lowPower?8:s.profile.prefs.seconds):0
}
function subscribe(){
  const seconds=wantsData()
  if(!seconds)clearReadings()
  if(active?.state==='connected')try{active.subscribe(seconds)}catch{clearReadings(true)}
}
let nextRefresh:ReturnType<typeof setTimeout>|undefined
let lastSent=0
function clearMedia(){
  clearTimeout(nextRefresh)
  patch({pending:undefined,outcome:undefined,sessions:undefined})
}
function mediaVisible(){return ['Media','Panel'].includes(get().page)}
function loadSessions(){
  if(!mediaVisible())return
  if(allowed(selected(get()),{action:'media.list'}))act({action:'media.list'})
  else patch({sessions:undefined})
}
function refreshMedia(after=5000){
  clearTimeout(nextRefresh)
  if(!mediaVisible()||active?.state!=='connected'||!selected(get())?.permissions.includes('device.read'))return
  nextRefresh=setTimeout(()=>{
    try{active?.discoverCapabilities()}catch{patch({sessions:undefined})}
    refreshMedia()
  },after)
}
export function act(cmd:Command){
  const s=get(),peer=selected(s),now=Date.now()
  if(!active||active.state!=='connected'||s.pending||s.target!==peer?.endpoint.server||!allowed(peer,cmd,active.latest,s.sessions))return
  if(now-lastSent<450){if(cmd.action!=='media.list')patch({outcome:'Wait a moment before another change.'});return}
  try{
    const id=active.command(cmd)
    lastSent=now
    patch({pending:{id,action:cmd.action,accepted:false},...(cmd.action==='media.list'?{}:{outcome:undefined})})
  }catch{patch({outcome:'Could not send command'})}
}
export function lifecycle(){
  let resume=false
  const state=AppState.addEventListener('change',next=>{
    if(next==='background'){
      inBackground=true
      resume=resumeAfterBackground(get().state,get().pairing)
      if(get().page==='Compare')go('Devices')
      disconnect()
    }else if(next==='active'){
      inBackground=false
      if(!resume)return
      resume=false
      const peer=selected(get())
      if(peer&&!peer.revoked&&get().profile.prefs.auto)void connect(peer.endpoint)
    }
  })
  let returned:ReturnType<typeof setTimeout>|undefined
  const network=events.addListener('orbitNetwork',available=>{
    clearTimeout(returned)
    if(!available){
      if(active?.state==='connected')active.networkChanged()
      return
    }
    returned=setTimeout(()=>{
      const peer=selected(get())
      if(!peer||!canRetry(AppState.currentState==='active',get().profile.prefs.auto,peer.revoked,get().pairing))return
      if(get().state==='offline')void connect(peer.endpoint)
      else if(active?.state==='connected')active.networkChanged()
    },900)
  })
  return ()=>{clearTimeout(returned);state.remove();network.remove();disconnect()}
}
let filter:Subscription|undefined,query:Range|undefined,shareTimer:ReturnType<typeof setTimeout>|undefined,shareId=0
const announced=new Set<string>()
function resetMonitor(){
  filter=undefined;query=undefined
  clearTimeout(shareTimer);shareId++
  patch({packet:undefined,series:undefined,revision:(get().revision??0)+1})
}
export function stream(q?:Subscription){
  filter=q;query=undefined;patch({packet:undefined,series:undefined})
  try{if(active?.state==='connected')active.monitor(q)}catch{patch({error:'Monitoring unavailable'})}
}
export function askRange(r:Range){
  query=r;patch({series:undefined})
  try{if(active?.state==='connected')active.history(r)}catch{patch({error:'History unavailable'})}
}
export function sharing(on:boolean){
  const peer=selected(get())
  if(!peer)return
  updatePeer(peer.endpoint.server,{sharing:on})
  if(!on&&active?.state==='connected')active.share()
  publishPhone()
}
function publishPhone(){
  clearTimeout(shareTimer)
  const token=++shareId,peer=selected(get())
  if(!peer?.sharing||!peer.permissions.includes('phone.share')||get().target!==peer.endpoint.server)return
  async function tick(){
    if(token!==shareId||inBackground||active?.state!=='connected')return
    try{
      const sample=phoneSchema.parse(await native.phone())
      if(Platform.OS==='ios'){delete sample.storage;delete sample.uptime}
      if(token===shareId&&!inBackground)active?.share(sample)
    }catch{if(token===shareId)patch({error:'Phone readings unavailable.'})}
    if(token===shareId)shareTimer=setTimeout(tick,15000)
  }
  void tick()
}
