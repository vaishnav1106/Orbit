import {create} from 'zustand'
import {Client} from '../../../packages/sdk/client'
import type {State} from '../../../packages/sdk'
import {discover,identity,name,type Permission,type Endpoint,type Frame} from '../../../packages/protocol'
import {empty,forget,profile,remember,restore,validTarget,type Profile,type Peer} from './profile'
import {dial,native,provider} from './adapter'
import type {Page} from './navigation'

interface View {
  page:Page;ready:boolean;blocked:boolean;profile:Profile;state:State;publicId?:string
  code?:string;error?:string;target?:string;pairing:boolean
}
export const useApp=create<View>(()=>({page:'Home',ready:false,blocked:false,profile:empty(),state:'disconnected',pairing:false}))
export const get=useApp.getState,patch=useApp.setState
export const go=(page:Page)=>patch({page,error:undefined})
export const selected=(state:View)=>state.profile.peers.find(p=>p.endpoint.server===state.profile.preferred)
let active:Client|undefined,epoch=0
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
}
export function note(event:string){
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
    if(profile.prefs.completed&&profile.prefs.auto&&peer&&!peer.revoked)connect(peer.endpoint)
  }catch{patch({ready:true,blocked:true,error:'Secure profile unavailable. Data has not been overwritten.'})}
}
export function disconnect(){
  epoch++
  active?.close()
  active=undefined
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
    const client=new Client(keys,dial,()=>native.nonce(),{
      state:state=>{
        if(ticket!==epoch||state==='disconnected'&&!active)return
        patch({state})
        if(state==='revoked'){
          if(old||selected(get())?.endpoint.server===id)updatePeer(id,{revoked:true,permissions:[]})
          note('Access revoked')
        }
        if(['offline','revoked','unauthorized','error','disconnected'].includes(state)){
          patch({pairing:false,code:undefined,...(get().page==='Compare'?{page:'Pair' as const}:{})})
          if(state!=='disconnected')note('Connection '+state)
        }
      },
      compare:code=>{if(ticket===epoch)patch({code})},
      failure:reason=>patch({error:{expired:'Invitation expired.',verification:'Certificate or identity verification failed.',declined:'Request declined, expired or already used.',unreachable:'Check the adapter, firewall and network.'}[reason]}),
      message:m=>{
        if(ticket!==epoch)return
        if(m.type==='session'){
          const trusted=old?.identity?.key===endpoint.key?old.identity:undefined
          const peer:Peer={endpoint,label:old?.label??'ORBIT Desktop',last:Date.now(),revoked:false,features:[],
            permissions:m.payload.permissions,identity:trusted}
          persist(remember(get().profile,peer))
          patch({pairing:false,code:undefined,error:undefined,...(get().page==='Compare'?{page:get().profile.prefs.mode==='Panel'?'Panel':'Home'}:{})})
          note(newPair?'Pairing approved':'Connected')
          newPair=false
        }
        if(m.type==='permission.update')updatePeer(id,{permissions:m.payload,features:[],identity:undefined})
        if(m.type==='session'||m.type==='permission.update'){
          if(selected(get())?.permissions.includes('device.read'))client.identify()
        }
        receive(m,endpoint)
      }
    },()=>[],{uuid:()=>native.uuid(),retry:()=>get().profile.prefs.auto})
    if(invitation)client.pair(invitation)
    else client.resume(endpoint)
    invitation=undefined
    active=client
  }catch{patch({error:'Secure connection could not start.',state:'error',pairing:false,code:undefined})}
}
function receive(m:Frame,endpoint:Endpoint){
  if(m.type==='device'){
    const info=identity.parse(m.payload.identity)
    if(info.id!==endpoint.server||info.key!==endpoint.key){disconnect();return}
    updatePeer(endpoint.server,{identity:info,features:m.payload.capabilities})
  }
}
export function rename(id:string,label:string){
  const value=name.safeParse(label)
  if(value.success)updatePeer(id,{label:value.data})
  else patch({error:'Use 1–48 letters, numbers, spaces or simple punctuation.'})
}
