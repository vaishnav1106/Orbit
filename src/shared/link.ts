import {z} from 'zod'

const title=z.string().trim().min(1).max(180)
export const linkActions=['Start focus','Pause focus','Play','Pause','Previous','Next'] as const
export const request=z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('add'),title}),
  z.strictObject({kind:z.literal('complete'),id:z.string().min(1).max(128)}),
  z.strictObject({kind:z.literal('control'),action:z.enum(linkActions)})
])
export type DeviceRequest=z.infer<typeof request>
export const status=z.strictObject({
  kind:z.literal('status'),name:title,system:z.string().max(140),focus:z.string().max(90),
  player:z.string().max(180),tasks:z.array(z.strictObject({id:z.string().max(128),title})).max(12)
})
export type DeviceStatus=z.infer<typeof status>
export const packet=z.union([request,status,
  z.strictObject({kind:z.literal('result'),message:z.enum(['Approved','Declined','Unavailable'])}),
  z.strictObject({kind:z.literal('file'),name:z.string().max(100).regex(/^[\p{L}\p{N} _()-]+\.(txt|md|pdf|jpg|jpeg|png|webp|mp3|wav|m4a|ogg)$/iu),size:z.int().min(1).max(8388608)}),
  z.strictObject({kind:z.enum(['accept','decline'])})
])
export type Packet=z.infer<typeof packet>

// Direct LAN candidates only. Never accept relay URLs, media descriptions or remote public IPs.
export function validSession(sdp:string){
  if(sdp.length>12000||!sdp.startsWith('v=0\r\n')||!/a=fingerprint:sha-256 [A-F\d:]{95}\r\n/i.test(sdp))return false
  const lines=sdp.split('\r\n')
  if(lines.filter(l=>/^a=fingerprint:/i.test(l)).length!==1||lines.some(l=>/[\n\r\0]/.test(l)))return false
  const channels=lines.filter(l=>l.startsWith('m='))
  if(channels.length!==1||!/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel$/.test(channels[0]))return false
  const candidates=lines.filter(l=>l.startsWith('a=candidate:'))
  return candidates.length>0&&candidates.length<=24&&candidates.every(line=>{
    const f=line.split(' ')
    return f[2]?.toLowerCase()==='udp'&&f[6]==='typ'&&f[7]==='host'&&
      /^(?:[a-z\d-]+\.local|(?:10|127)\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+|(?:fc|fd|fe[89ab])[\da-f:]+|::1)$/i.test(f[4])
  })
}
