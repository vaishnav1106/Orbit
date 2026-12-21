import {DeviceEventEmitter,NativeEventEmitter,NativeModules,Platform} from 'react-native'
import type {Dial,Transport} from '../../../packages/sdk'
import {identity} from '../../../packages/protocol'
import {version} from '../package.json'
import {transport,validTarget} from './profile'

export interface NativePort {
  uuid():string;nonce():string
  identity():Promise<string>;load():Promise<string|null>;store(data:string):Promise<boolean>;reset():Promise<boolean>
  sign(value:string):Promise<string>;verify(key:string,text:string,signature:string):Promise<boolean>
  open(id:string,endpoint:string):Promise<boolean>;send(id:string,text:string):void;close(id:string):void
  panel(enabled:boolean,awake:boolean,dim:boolean):void
  notify(event:string):void
  phone():Promise<import('../../../packages/protocol/monitor').Phone>
  scan():Promise<string|null>
}
export const native=NativeModules.OrbitNative as NativePort
export const events=Platform.OS==='ios'?new NativeEventEmitter(NativeModules.OrbitNative):DeviceEventEmitter
export async function provider(name:string){
  const data=JSON.parse(await native.identity())
  return {identity:identity.parse({...data,name,platform:Platform.OS==='ios'?'ios':'android',type:'phone',version:1,appVersion:version}),
    sign:(text:string)=>native.sign(text),verify:(key:string,text:string,sig:string)=>native.verify(key,text,sig)}
}
export const dial:Dial=async input=>{
  const endpoint=validTarget(input),id=native.uuid()
  let done=false,onText:((raw:string)=>void)|undefined,onClose:(()=>void)|undefined
  const listener=events.addListener('orbitSocket',(event:{id:string;kind:string;raw:string})=>{
    if(id!==event.id||done)return
    if(event.kind==='message'&&onText)onText(event.raw)
    else end()
  })
  function end(){
    if(done)return
    done=true
    listener.remove()
    native.close(id)
    onClose?.()
  }
  try{await native.open(id,JSON.stringify(endpoint))}catch(e){
    end()
    throw Error((e as {code?:string}).code==='certificate'?'certificate':'offline')
  }
  const port:Transport={
    kind:transport(endpoint.host)==='LAN'?'local':'private',
    listen(message,closed){onText=message;onClose=closed;if(done)queueMicrotask(closed)},
    send(text){if(done)throw Error('Offline');native.send(id,text)},close:end
  }
  return port
}
