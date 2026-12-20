import {WebSocket} from 'ws'
import {createHash,X509Certificate} from 'node:crypto'
import {checkServerIdentity} from 'node:tls'
import {MAX_BYTES,endpoint,type Endpoint} from '../../protocol'
import type {Dial,Transport} from '..'

export function network(address:string){
  if(address==='127.0.0.1')return 'loopback'
  if(!/^\d+\.\d+\.\d+\.\d+$/.test(address))return
  const [a,b]=address.split('.').map(Number)
  if(a===10||a===172&&b>=16&&b<=31||a===192&&b===168)return 'local'
  if(a===100&&b>=64&&b<=127)return 'private'
}
export function socketTransport(socket:WebSocket,kind:Transport['kind']):Transport{
  socket.on('error',()=>socket.terminate())
  return {kind,
    send(text){
      if(socket.readyState!==WebSocket.OPEN||socket.bufferedAmount>MAX_BYTES*4)throw Error('Slow transport')
      socket.send(text)
    },
    close(){
      socket.close()
      const timeout=setTimeout(()=>socket.terminate(),1200)
      timeout.unref()
      socket.once('close',()=>clearTimeout(timeout))
    },
    listen(text,closed){
      socket.once('close',closed)
      socket.on('message',(data,binary)=>{
        if(binary||data.toString().length>MAX_BYTES)socket.terminate()
        else text(data.toString())
      })
    }}
}
export function pinned(input:Endpoint){
  const peer=endpoint.parse(input)
  if(!network(peer.host))throw Error('Unsupported interface')
  const cert=new X509Certificate(Buffer.from(peer.certificate,'base64url'))
  if(!cert.ca||!cert.verify(cert.publicKey)||cert.raw.toString('base64url')!==peer.certificate)throw Error('Invalid trust anchor')
  return {ca:cert.toString(),servername:'orbit.local',rejectUnauthorized:true,minVersion:'TLSv1.3' as const,
    checkServerIdentity(host:string,remote:Parameters<typeof checkServerIdentity>[1]){
      if(createHash('sha256').update(remote.raw).digest('hex')!==peer.fingerprint)return Error('Unexpected peer certificate')
      return checkServerIdentity(host,remote)
    }}
}
export const dial:Dial=async peer=>{
  const config=pinned(peer)
  return new Promise((resolve,reject)=>{
    // ws forwards the TLS options directly to Node's HTTPS request.
    const options={...config,handshakeTimeout:7000,followRedirects:false,perMessageDeflate:false,maxPayload:MAX_BYTES}
    const request:import('node:https').RequestOptions=options
    const ws=new WebSocket('wss://'+peer.host+':'+peer.port+'/api/v1/ws',request)
    ws.once('error',()=>reject(Error('Secure connection failed')))
    ws.once('open',()=>resolve(socketTransport(ws,network(peer.host)!)))
  })
}
