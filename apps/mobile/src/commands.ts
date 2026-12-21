import {command,rules,type Command,type Sessions,type Telemetry} from '../../../packages/protocol'
import type {Peer} from './profile'
export function allowed(peer:Peer|undefined,c:Command,sample?:Telemetry,sessions:Sessions=[]){
  if(!peer||peer.revoked||!command.safeParse(c).success)return false
  const [scope,id]=rules[c.action]
  if(!peer.permissions.includes(scope)||!peer.features.some(f=>f.id===id&&f.available&&f.operations.includes(c.action)))return false
  if('sessionId' in c)return sessions.some(m=>m.id===c.sessionId&&m.controls.some(a=>'media.'+a===c.action))
  if(id==='audio')return !!sample?.audio
  if(c.action==='display.brightness')return sample?.brightness?.[c.output]!=null
  return true
}
