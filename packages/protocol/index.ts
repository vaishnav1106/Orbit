import {monitorSubscribe,packet,range,historyPage,phoneSchema} from './monitor'
import {z} from 'zod'

export const VERSION=1
export const MAX_BYTES=16384
export const maxAge=30000
export const id=z.uuid()
const time=z.int().nonnegative()
const token=z.string().regex(/^[A-Za-z0-9_-]{43}$/)
const signature=z.string().regex(/^[A-Za-z0-9_-]{86}$/)
export const name=z.string().trim().min(1).max(48).regex(/^[\p{L}\p{M}\p{N} ._()-]+$/u)
export const permissions=['device.read','telemetry.read','media.read','media.control','audio.control','display.control','hardware.read','network.read','process.read','history.read','alerts.read','phone.share'] as const
export const grants=z.array(z.enum(permissions)).max(permissions.length).refine(a=>new Set(a).size===a.length)
export type Permission=typeof permissions[number]
export const rules={
  'system.snapshot':['telemetry.read','system'],
  'media.list':['media.read','media'],
  'audio.volume':['audio.control','audio'],
  'audio.mute':['audio.control','audio'],
  'display.brightness':['display.control','display'],
  'media.play':['media.control','media'],
  'media.pause':['media.control','media'],
  'media.next':['media.control','media'],
  'media.previous':['media.control','media']
} as const
const action=z.enum(Object.keys(rules) as [keyof typeof rules,...(keyof typeof rules)[]])
export const capabilityIds=['system','audio','display','media','gpu','android.battery','android.media'] as const
export const capability=z.strictObject({
  id:z.enum(capabilityIds),available:z.boolean(),state:z.enum(['ready','unavailable','stale']),
  operations:z.array(action).max(10),permissions:grants,limitation:z.string().max(100),
  configuration:z.strictObject({outputs:z.int().min(0).max(64)}).optional()
}).refine(c=>c.available===(c.state==='ready')&&(!c.operations.length||c.available)
  &&c.operations.every(a=>rules[a][1]===c.id&&c.permissions.includes(rules[a][0])))
export const capabilities=z.array(capability).max(12).refine(a=>new Set(a.map(c=>c.id)).size===a.length)
export type Capability=z.infer<typeof capability>
export const identity=z.strictObject({
  id,name,platform:z.enum(['windows','linux','macos','android','ios','web','test']),
  type:z.enum(['desktop','phone','panel','test']),appVersion:z.string().regex(/^\d+\.\d+\.\d+(-[\w.]+)?$/).max(40),
  version:z.literal(1),key:z.string().regex(/^[A-Za-z0-9_-]{59}$/),created:time
})
export type Identity=z.infer<typeof identity>
export const level=z.int().min(0).max(100)
const sessionId=z.string().regex(/^[a-f0-9]{32}$/)
export const command=z.discriminatedUnion('action',[
  z.strictObject({action:z.enum(['system.snapshot','media.list'])}),
  z.strictObject({action:z.literal('audio.volume'),level}),
  z.strictObject({action:z.literal('audio.mute'),muted:z.boolean()}),
  z.strictObject({action:z.literal('display.brightness'),output:z.int().min(0).max(63),level}),
  z.strictObject({action:z.enum(['media.play','media.pause','media.next','media.previous']),sessionId})
])
export type Command=z.infer<typeof command>
const playback=z.enum(['Playing','Paused','Stopped','Opened','Closed','Changing','Unavailable'])
export const media=z.array(z.strictObject({id:sessionId,status:playback,controls:z.array(z.enum(['play','pause','next','previous'])).max(4)})).max(24)
export type Sessions=z.infer<typeof media>
const percent=z.number().min(0).max(100).nullable()
const quantity=z.number().nonnegative().nullable()
export const telemetry=z.strictObject({
  device:id,measured:time,stale:z.boolean(),storageAt:time.nullable(),mediaAt:time.nullable(),
  cpuPercent:percent,ramPercent:percent,batteryPercent:percent,charging:z.boolean().nullable(),
  storageBytes:quantity,freeBytes:quantity,downBytesPerSecond:quantity,upBytesPerSecond:quantity,
  audio:z.strictObject({level,muted:z.boolean()}).optional(),brightness:z.array(level).max(64).optional(),
  uptimeSeconds:quantity,playback:playback.nullable(),available:z.array(z.enum(capabilityIds)).max(12)
})
export type Telemetry=z.infer<typeof telemetry>
export function fresh(value:Telemetry,now=Date.now()){
  return !value.stale&&value.measured<=now+5000&&now-value.measured<=10000
}
export const result=z.union([telemetry,media,z.literal(true)])
export type Output=z.infer<typeof result>
const reasons=['unauthorized','revoked','expired','busy','unsupported','failed','invalid','duplicate','timeout','declined','rate','disconnected'] as const
export type Reason=typeof reasons[number]
const failure=z.strictObject({reason:z.enum(reasons)})
const empty=z.strictObject({})
const cert=z.string().regex(/^[A-Za-z0-9_-]{150,2200}$/)
export const endpoint=z.strictObject({host:z.ipv4(),port:z.int().min(1024).max(65535),server:id,certificate:cert,fingerprint:z.string().regex(/^[a-f0-9]{64}$/),key:identity.shape.key})
export type Endpoint=z.infer<typeof endpoint>
export const invitation=z.strictObject({v:z.literal(1),endpoint,token,expires:time})
export type Invitation=z.infer<typeof invitation>
export function discover(input:string,now=Date.now()){
  if(input.length>3500)throw Error('Invalid invitation')
  const value=invitation.parse(JSON.parse(input))
  if(value.expires<=now||value.expires>now+305000)throw Error('Expired invitation')
  return value
}
const common={version:z.literal(1),id,requestId:id,correlationId:id.optional(),source:id,target:id,time,expires:time,sequence:z.int().positive()}
function message<K extends string,P extends z.ZodType>(type:K,payload:P){
  return z.strictObject({...common,type:z.literal(type),payload})
}
const describe=z.strictObject({identity,capabilities})
const hello=z.strictObject({versions:z.array(z.int().positive()).min(1).max(4),identity,capabilities,nonce:token})
const proof=z.strictObject({signature})
export const schema=z.discriminatedUnion('type',[
  message('hello',hello),message('reconnect',hello),
  message('negotiated',z.strictObject({version:z.literal(1),nonce:token,signature})),
  message('identify',empty),message('device',describe),message('capabilities.get',empty),message('capabilities',capabilities),
  message('pair.request',z.strictObject({token,signature})),message('pair.pending',z.strictObject({expires:time})),
  message('pair.approved',grants),message('authenticate',proof),
  message('session',z.strictObject({credential:token,until:time,permissions:grants})),
  message('heartbeat',empty),message('pong',empty),
  message('telemetry.subscribe',z.strictObject({seconds:z.int().min(2).max(60)})),
  message('monitor.subscribe',monitorSubscribe),message('monitor.cancel',empty),message('monitor.snapshot',packet),
  message('monitor.update',packet),message('monitor.range',range),message('monitor.history',historyPage),
  message('phone.update',phoneSchema),message('phone.stop',empty),
  message('telemetry.unsubscribe',empty),message('telemetry.snapshot',telemetry),message('telemetry.update',telemetry),
  message('command.request',command),message('command.ack',z.strictObject({status:z.literal('accepted')})),
  message('command.result',z.strictObject({status:z.literal('completed'),value:result})),
  message('command.rejected',failure),message('permission.request',grants),message('permission.update',grants),
  message('revoked',empty),message('error',failure),message('disconnect',empty)
]).refine(m=>m.source!==m.target&&m.expires>m.time&&m.expires-m.time<=maxAge)
export type Frame=z.infer<typeof schema>
export type Kind=Frame['type']
export type Payload<K extends Kind>=Extract<Frame,{type:K}>['payload']
export function negotiate(versions:number[]):typeof VERSION{
  if(!versions.includes(VERSION))throw Error('Incompatible protocol')
  return VERSION
}
// Hermes does not require a browser TextEncoder or global crypto implementation.
function utf8Size(text:string){
  let bytes=0
  for(const ch of text){
    const p=ch.codePointAt(0)!
    bytes+=p<=127?1:p<=2047?2:p<=65535?3:4
  }
  return bytes
}
export function decode(raw:string,now=Date.now()):Frame{
  if(typeof raw!=='string'||raw.length>MAX_BYTES||utf8Size(raw)>MAX_BYTES)throw Error('Invalid size')
  const m=schema.parse(JSON.parse(raw))
  if(m.expires<=now||m.time>now+5000)throw Error('Expired message')
  return m
}
export class Conversation{
  private sent=0
  private received=0
  constructor(readonly local:string,readonly remote:string,private now=Date.now,private uuid:()=>string=()=>crypto.randomUUID()){}
  send<K extends Kind>(type:K,payload:Payload<K>,request?:Pick<Frame,'id'|'requestId'>){
    const time=this.now()
    const raw=JSON.stringify({version:VERSION,type,id:this.uuid(),requestId:request?.requestId??this.uuid(),
      correlationId:request?.id,source:this.local,target:this.remote,time,expires:time+maxAge,sequence:this.sent+1,payload})
    decode(raw,time)
    this.sent++
    return raw
  }
  receive(raw:string){
    const m=decode(raw,this.now())
    if(m.source!==this.remote||m.target!==this.local||m.sequence!==this.received+1)throw Error('Wrong peer or sequence')
    this.received=m.sequence
    return m
  }
}
