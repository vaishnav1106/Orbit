import type {Capability,Command,Endpoint,Identity,Output,Telemetry} from '../protocol'
export const states=['disconnected','discovering','connecting','authenticating','connected','reconnecting','offline','unauthorized','revoked','error'] as const
export type State=typeof states[number]
export interface Transport {
  readonly kind:'loopback'|'local'|'private'|'relay'|'memory'
  send(text:string):void
  close():void
  listen(onText:(s:string)=>void,onClose:()=>void):void
}
export type Dial=(endpoint:Endpoint)=>Promise<Transport>
export interface Target {
  capabilities():Capability[]
  snapshot(includeMedia:boolean):Telemetry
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
