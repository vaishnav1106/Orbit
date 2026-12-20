import {networkInterfaces} from 'node:os'
import {createServer} from 'node:https'
import type {IncomingMessage,ServerResponse} from 'node:http'
import {Socket} from 'node:net'
import {X509Certificate} from 'node:crypto'
import {WebSocketServer} from 'ws'
import {MAX_BYTES,decode,id,media,type Endpoint} from '../../../packages/protocol'
import {network,socketTransport} from '../../../packages/sdk/node/wss'
import {type Binding,preferences,type Preferences} from '../../shared/connect'
import {Engine,Budget} from './engine'

export function interfaces(){
  const list:Binding[]=[{address:'127.0.0.1',kind:'loopback'}]
  for(const rows of Object.values(networkInterfaces()))for(const row of rows??[]){
    const kind=network(row.address)
    if(!row.internal&&row.family==='IPv4'&&kind&&!list.some(b=>b.address===row.address))list.push({address:row.address,kind})
  }
  return list
}

export class Listener {
  binding?:Binding
  endpoint?:Endpoint
  private release?:()=>void
  private opening=false
  private generation=0
  private requests=new Budget(120)
  constructor(readonly engine:Engine,private failure:()=>void=()=>{}){}
  async start(host:string,config:Preferences){
    if(this.opening||this.release)throw Error('Already started')
    const opts=preferences.parse(config)
    const binding=interfaces().find(b=>b.address===host)
    if(!binding||binding.kind==='local'&&!opts.local||binding.kind==='private'&&!opts.privateNetwork)throw Error('Interface refused')
    const ticket=++this.generation
    this.opening=true
    try{
      const keys=await this.engine.trust.certificate()
      if(ticket!==this.generation)throw Error('Cancelled')
      const server=createServer({key:keys.private,cert:keys.cert,minVersion:'TLSv1.3',handshakeTimeout:5000,
        requestTimeout:6000,headersTimeout:5000,maxHeaderSize:4096,keepAliveTimeout:2000},
        (req,res)=>{void this.api(req,res).catch(()=>{if(!res.headersSent)res.writeHead(400);res.end()})})
      const ws=new WebSocketServer({noServer:true,maxPayload:MAX_BYTES,perMessageDeflate:false})
      const sockets=new Set<Socket>()
      const connections=new Budget(48)
      server.maxConnections=opts.limit+8
      server.setTimeout(10000)
      server.on('connection',socket=>{
        if(!(socket instanceof Socket)||network(socket.remoteAddress??'')!==binding.kind||!connections.take()){
          socket.destroy()
          return
        }
        sockets.add(socket)
        socket.once('close',()=>sockets.delete(socket))
      })
      server.on('upgrade',(req,socket,head)=>{
        if(!(socket instanceof Socket)||req.url!=='/api/v1/ws'||req.method!=='GET'||req.headers.origin!==undefined||req.headers['sec-websocket-protocol']||
          req.headers.host!==host+':'+opts.port||this.engine.links.size>=opts.limit){
          socket.destroy()
          return
        }
        socket.setTimeout(0)
        ws.handleUpgrade(req,socket,head,channel=>this.engine.attach(socketTransport(channel,binding.kind)))
      })
      const tick=setInterval(()=>{
        try{
          this.engine.tick()
          if(binding.kind!=='loopback'&&!interfaces().some(b=>b.address===host)){this.stop();this.failure()}
        }catch{this.stop();this.failure()}
      },1000)
      this.release=()=>{
        clearInterval(tick)
        ws.close()
        server.close()
        for(const socket of sockets)socket.destroy()
      }
      await new Promise<void>((resolve,reject)=>{
        server.once('error',reject)
        server.once('close',()=>reject(Error('Stopped')))
        server.listen({host,port:opts.port,exclusive:true},()=>{server.off('error',reject);resolve()})
      })
      server.on('error',()=>{this.stop();this.failure()})
      if(ticket!==this.generation)throw Error('Cancelled')
      const identity=this.engine.trust.local.identity
      this.engine.trust.configure(opts)
      this.engine.trust.record('started')
      this.binding=binding
      this.endpoint={host,port:opts.port,server:identity.id,key:identity.key,certificate:new X509Certificate(keys.authority).raw.toString('base64url'),
        fingerprint:new X509Certificate(keys.cert).fingerprint256.replaceAll(':','').toLowerCase()}
    }catch(error){this.stop();throw error}
    finally{this.opening=false}
  }
  stop(){
    this.generation++
    const release=this.release
    this.release=undefined
    this.binding=undefined
    this.endpoint=undefined
    try{this.engine.stop();if(release)this.engine.trust.record('stopped')}finally{release?.()}
  }
  private async api(req:IncomingMessage,res:ServerResponse){
    const reply=(code:number,data:unknown={error:'denied'})=>{
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Connection':'close'})
      res.end(JSON.stringify(data))
    }
    const address=this.endpoint
    if(!address||req.headers.host!==address.host+':'+address.port||req.headers.origin!==undefined)return reply(403)
    if(!this.requests.take())return reply(429)
    const url=req.url??''
    if(req.method==='GET'&&url==='/api/v1/health')return reply(200,{version:1})
    const match=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization??'')
    const link=match&&this.engine.byToken(match[1])
    if(!link)return reply(401)
    if(req.method==='GET'){
      if(url==='/api/v1/device'&&link.allowed('device.read'))return reply(200,this.engine.trust.local.identity)
      if(url==='/api/v1/capabilities'&&link.allowed('device.read'))return reply(200,link.capabilities())
      if(url==='/api/v1/telemetry/snapshot'&&link.allowed('telemetry.read'))return reply(200,link.snapshot())
      if(url==='/api/v1/media/sessions'&&link.allowed('media.read')){
        const value=await this.engine.target.execute({action:'media.list'},AbortSignal.timeout(5000))
        if(!link.allowed('media.read'))return reply(403)
        return value===false?reply(409):reply(200,media.parse(value))
      }
      if(url.startsWith('/api/v1/commands/')){
        const item=link.lookup(id.parse(url.slice('/api/v1/commands/'.length)))
        return item?reply(200,item):reply(404)
      }
    }
    if(req.method==='POST'&&url==='/api/v1/commands'){
      if(req.headers['content-type']!=='application/json'||req.headers['transfer-encoding']||!req.headers['content-length'])return reply(415)
      if(Number(req.headers['content-length'])>MAX_BYTES)return reply(413)
      const parts:Buffer[]=[]
      for await(const chunk of req)parts.push(chunk)
      const frame=decode(Buffer.concat(parts).toString('utf8'))
      if(frame.type!=='command.request')return reply(400)
      const response=await link.dispatch(frame,false)
      return reply('reason' in response?403:200,response)
    }
    return reply(403)
  }
}
