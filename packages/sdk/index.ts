import type {Permission,Capability,Command,Endpoint,Identity,Output,Telemetry} from '../protocol'
export const states=['disconnected','discovering','connecting','authenticating','connected','reconnecting','offline','unauthorized','revoked','error'] as const
export type State=typeof states[number]
export interface Transport {
  readonly kind:'loopback'|'local'|'private'|'relay'|'memory'
  send(text:string):void
  close():void
  listen(onText:(s:string)=>void,onClose:()=>void):void
}
export type Dial=(endpoint:Endpoint)=>Promise<Transport>
export interface MonitorPort {
  presence?(identity:Identity,online:boolean):void
  page(device:string,filter:import('../protocol/monitor').Subscription,allowed:(p:Permission)=>boolean):import('../protocol/monitor').Packet
  history(device:string,r:import('../protocol/monitor').Range,allowed:(p:Permission)=>boolean):import('../protocol/monitor').HistoryPage
  phone(identity:Identity,reading?:import('../protocol/monitor').Phone):void
}
export interface Target {
  monitor?:MonitorPort
  capabilities():Capability[]
  snapshot(includeMedia:boolean,levels?:{audio:boolean;display:boolean}):Telemetry
  execute(command:Command,signal:AbortSignal):Promise<Output|false>
}
export interface IdentityProvider {
  identity:Identity
  sign(value:string):Promise<string>
  verify(key:string,value:string,signature:string):Promise<boolean>
}
export function delay(attempt:number,jitter=Math.random()){
  return Math.round(Math.min(30000,500*2**Math.min(6,attempt))*(0.75+0.25*jitter))
}
export function memoryPair():[Transport,Transport]{
  const receivers:Array<(s:string)=>void>=[]
  const closed:Array<()=>void>=[]
  let ended=false
  function port(i:number):Transport{
    return {kind:'memory',send(text){
      if(ended)throw Error('Closed')
      queueMicrotask(()=>{if(!ended)receivers[1-i]?.(text)})
    },close(){
      if(ended)return
      ended=true
      for(const handler of closed)handler?.()
    },listen(onText,onClose){receivers[i]=onText;closed[i]=onClose}}
  }
  return [port(0),port(1)]
}
export interface Challenge {
  client:string;server:string;clientKey:string;serverKey:string;clientNonce:string;serverNonce:string
}
export function proof(role:'host'|'pair'|'resume',value:Challenge){
  const {client,server,clientKey,serverKey,clientNonce,serverNonce}=value
  return JSON.stringify(['ORBIT Connect',1,role,server,client,serverKey,clientKey,clientNonce,serverNonce])
}
export function comparison(challenge:Challenge){
  const code=challenge.serverNonce.slice(0,10)
  return code.slice(0,5)+' '+code.slice(5)
}
