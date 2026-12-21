import {defaults as panel,panelSchema} from './widgets'
import {z} from 'zod'
import {endpoint,grants,id,name,capabilities,identity,type Endpoint} from '../../../packages/protocol'

export function transport(host:string){
  const [a,b]=host.split('.').map(Number)
  if(a===10||a===172&&b>=16&&b<=31||a===192&&b===168)return 'LAN'
  if(a===100&&b>=64&&b<=127)return 'Private'
  throw Error('Choose a LAN or private adapter on the desktop.')
}
export const target=endpoint.refine(e=>{try{transport(e.host);return true}catch{return false}})
const peer=z.strictObject({endpoint:target,label:name,last:z.int().nonnegative(),revoked:z.boolean(),
  sharing:z.boolean().optional(),watch:z.boolean().optional(),refresh:z.int().min(2).max(60).optional(),permissions:grants,features:capabilities,identity:identity.optional()})
export type Peer=z.infer<typeof peer>
export const preferences=z.strictObject({
  name,panel:panelSchema,mode:z.enum(['Remote','Panel']),theme:z.enum(['Dark','Light','AMOLED','System']),
  accent:z.enum(['Iris','Lagoon','Apricot','Lilac']),seconds:z.int().min(2).max(10),
  auto:z.boolean(),completed:z.boolean(),reducedMotion:z.boolean(),notices:z.boolean(),lowPower:z.boolean()
})
export const defaults:z.infer<typeof preferences>={panel,name:'My phone',mode:'Remote',theme:'Dark',accent:'Iris',seconds:2,auto:true,completed:false,reducedMotion:false,notices:false,lowPower:false}
export const record=z.strictObject({at:z.int().nonnegative(),event:z.string().max(100)})
export const profile=z.strictObject({schema:z.literal(2),prefs:preferences,peers:z.array(peer).max(16),
  preferred:id.optional(),events:z.array(record).max(50)})
export type Profile=z.infer<typeof profile>
export function empty():Profile{return {schema:2,prefs:{...defaults},peers:[],events:[]}}
export function restore(text:string|null){
  if(text===null)return empty()
  const raw=JSON.parse(text)
  if(raw.schema===1){raw.schema=2;raw.prefs={...defaults,...raw.prefs}}
  const value=profile.parse(raw)
  const ids=new Set(value.peers.map(p=>p.endpoint.server))
  if(ids.size!==value.peers.length||value.preferred&&!ids.has(value.preferred))throw Error('Invalid registry')
  return value
}
export function remember(state:Profile,entry:Peer):Profile{
  const others=state.peers.filter(p=>p.endpoint.server!==entry.endpoint.server)
  return profile.parse({...state,preferred:entry.endpoint.server,peers:[entry,...others]})
}
export function forget(state:Profile,key:string):Profile{
  return {...state,peers:state.peers.filter(p=>p.endpoint.server!==key),preferred:state.preferred===key?undefined:state.preferred}
}
export function validTarget(e:Endpoint){return target.parse(e)}
