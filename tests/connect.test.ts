import {test} from 'node:test'
import assert from 'node:assert/strict'
import {capability,command,Conversation,decode,MAX_BYTES,negotiate} from '../packages/protocol'
import {delay,memoryPair} from '../packages/sdk'

test('v1 rejects unknown, mismatched, expired, malformed, oversized and repeated frames',async()=>{
  const a=crypto.randomUUID(),b=crypto.randomUUID(),now=Date.now()
  const wire=new Conversation(a,b,()=>now),receive=new Conversation(b,a,()=>now)
  const raw=wire.send('command.request',{action:'audio.volume',level:22})
  assert.equal(negotiate([2,1]),1)
  assert.throws(()=>negotiate([2]))
  for(const change of [{extra:1},{version:2},{type:'sql'},{sequence:0},{payload:{action:'audio.volume',level:101}}]){
    assert.throws(()=>decode(JSON.stringify({...JSON.parse(raw),...change}),now))
  }
  for(const input of ['{',' '.repeat(MAX_BYTES+1)])assert.throws(()=>decode(input))
  assert.throws(()=>decode(raw,now+30000))
  assert.throws(()=>wire.receive(raw))
  const [sender,other]=memoryPair()
  await new Promise<void>(done=>{other.listen(text=>{assert.equal(receive.receive(text).type,'command.request');done()},()=>{});sender.send(raw)})
  assert.throws(()=>receive.receive(raw))
  sender.close()
  assert.throws(()=>sender.send(raw))
  assert(delay(0,0)<delay(1,0)&&delay(15,1)<=30000)
})
test('remote commands and capability declarations must match the registry',()=>{
  assert(!command.safeParse({action:'power.shutdown'}).success)
  assert(!command.safeParse({action:'audio.mute',muted:true,path:'bad'}).success)
  assert(!capability.safeParse({id:'system',available:true,state:'ready',operations:['audio.volume'],permissions:[],limitation:''}).success)
})
import {Trust,type Vault} from '../src/main/connect/trust'
import {createIdentity,nonce,signer,verifySignature} from '../packages/sdk/node/keys'
import {proof} from '../packages/sdk'
import {mkdtempSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'

const label={name:'Test client',type:'test',platform:'test',appVersion:'1.0.0'} as const
async function store(file=':memory:',now=Date.now){
  // Vault fixture stores only random handles on disk. Key material lives in this test process.
  const secrets=new Map<string,string>()
  const vault:Vault={
    seal(value){const key=crypto.randomUUID();secrets.set(key,value);return Buffer.from(key)},
    open(bytes){return secrets.get(bytes.toString())!}
  }
  const open=()=>Trust.open(file,vault,label,now)
  return {trust:await open(),open}
}
test('isolated identity and schema persist, approval is explicit, revocation and expiry fail closed',async()=>{
  mkdirSync('.cache/smoke',{recursive:true})
  const file=join(mkdtempSync('.cache/smoke/connect-'),'registry.sqlite')
  let now=Date.now()
  const {trust,open}=await store(file,()=>now)
  const local=trust.local.identity
  const client=signer(createIdentity(),label)
  const remote=client.identity
  const endpoint={host:'127.0.0.1',port:47832,fingerprint:'0'.repeat(64),certificate:'a'.repeat(230),server:local.id,key:local.key}
  const old=trust.create(endpoint)
  now=old.expires
  assert(!trust.request(old.token,remote,[],'check'))
  const invitation=trust.create(endpoint)
  assert(!trust.request(nonce(),remote,[],'check'))
  const pending=trust.request(invitation.token,remote,[],'check')!
  assert(!trust.request(invitation.token,remote,[],'check'))
  assert(!trust.authorized(remote))
  assert.throws(()=>trust.approve(crypto.randomUUID(),[]))
  trust.approve(pending.id,['telemetry.read'])
  assert(trust.authorized(remote,'telemetry.read'))
  assert(!trust.authorized({...remote,key:local.key}))
  assert(!trust.authorized(remote,'audio.control'))
  trust.change(remote.id,'permissions',[])
  assert(!trust.authorized(remote,'telemetry.read'))
  const challenge={server:local.id,client:remote.id,clientKey:remote.key,serverKey:local.key,clientNonce:nonce(),serverNonce:nonce()}
  const sig=await client.sign(proof('pair',challenge))
  assert(verifySignature(remote.key,proof('pair',challenge),sig))
  assert(!verifySignature(remote.key,proof('resume',challenge),sig))
  assert(!verifySignature(remote.key,proof('pair',{...challenge,serverNonce:nonce()}),sig))
  trust.change(remote.id,'revoke')
  assert(!JSON.stringify(trust.history()).includes(invitation.token))
  trust.close()
  const next=await open()
  assert.deepEqual(next.local.identity,local)
  assert(!next.authorized(remote))
  assert(next.get(remote.id)?.revoked)
  next.change(remote.id,'remove')
  assert.equal(next.list().length,0)
  next.close()
  const db=new DatabaseSync(file)
  db.exec('PRAGMA user_version=99')
  db.close()
  await assert.rejects(open)
})
import {setTimeout as wait} from 'node:timers/promises'
import {createServer} from 'node:net'
import {get} from 'node:https'
import {Budget,Engine} from '../src/main/connect/engine'
import {Listener} from '../src/main/connect/network'
import {Client} from '../packages/sdk/client'
import {dial,network,pinned} from '../packages/sdk/node/wss'
import {fresh,type Endpoint,type Frame} from '../packages/protocol'
import type {Target,Transport} from '../packages/sdk'
import {defaults} from '../src/shared/connect'

const simulated:Target={
  capabilities:()=>[{id:'system',available:true,state:'ready',permissions:['telemetry.read'],operations:['system.snapshot'],limitation:'Test'}],
  snapshot(){throw Error('No live samples in a test fixture')},
  async execute(){return false}
}
async function until(check:()=>unknown){
  for(let i=0;i<250;i++){if(check())return;await wait(20)}
  throw Error('Timed out waiting for connection state')
}
async function freePort(){
  const temp=createServer()
  await new Promise<void>(r=>temp.listen(0,'127.0.0.1',r))
  const address=temp.address()!
  assert(typeof address!=='string')
  await new Promise<void>(r=>temp.close(()=>r()))
  return address.port
}
function read(endpoint:Endpoint,path:string,headers:Record<string,string>={}){
  return new Promise<number>((resolve,reject)=>{
    get({...pinned(endpoint),host:endpoint.host,port:endpoint.port,path:'/api/v1/'+path,agent:false,headers},
      res=>{res.resume();resolve(res.statusCode!)}).on('error',reject)
  })
}

test('real TLS and WSS loopback require pinned trust, valid proof, local approval and live permissions',async()=>{
  const {trust}=await store()
  const engine=new Engine(trust,simulated)
  const service=new Listener(engine)
  const keys=signer(createIdentity(),label)
  let code='',credential=''
  const client=new Client(keys,dial,nonce,{state(){},compare(s){code=s},message(m){if(m.type==='session')credential=m.payload.credential}})
  try{
    assert(!network('8.8.8.8'))
    assert.equal(network('100.100.1.1'),'private')
    await assert.rejects(service.start('0.0.0.0',defaults))
    await service.start('127.0.0.1',{...defaults,port:await freePort()})
    const endpoint=service.endpoint!
    await assert.rejects(read({...endpoint,certificate:endpoint.certificate.slice(0,-5)+'AAAAA'},'health'))
    await assert.rejects(read({...endpoint,fingerprint:'0'.repeat(64)},'health'))
    assert.equal(await read(endpoint,'health'),200)
    assert.equal(await read(endpoint,'health',{Origin:'https://invalid.example'}),403)
    assert.equal(await read(endpoint,'device'),401)
    const invite=JSON.stringify(trust.create(endpoint))
    client.pair(invite)
    await until(()=>trust.pending)
    assert.equal(credential,'')
    assert.equal(code,trust.pending!.code)
    engine.approve(trust.pending!.id,[])
    await until(()=>credential)
    const headers={Authorization:'Bearer '+credential}
    assert.equal(await read(endpoint,'device',headers),403)
    engine.change(keys.identity.id,'permissions',['device.read'])
    assert.equal(await read(endpoint,'device',headers),200)
    engine.change(keys.identity.id,'disconnect')
    await until(()=>client.state==='disconnected')
    assert.equal(await read(endpoint,'device',headers),401)
    client.resume(endpoint)
    await until(()=>client.state==='connected')
    engine.change(keys.identity.id,'revoke')
    await until(()=>client.state==='revoked')
    client.resume(endpoint)
    await until(()=>client.state==='revoked')
    assert(!engine.byToken(credential))
    assert(!JSON.stringify(trust.history()).includes(credential))
  }finally{client.close();service.stop();assert.equal(engine.links.size,0);trust.close()}
})

test('simulated interruptions reauthenticate, commands are never retried and removed scopes stop publication',async()=>{
  const {trust}=await store()
  let count=0
  const target:Target={...simulated,
    capabilities:()=>[...simulated.capabilities(),{id:'audio',available:true,state:'ready',permissions:['audio.control'],operations:['audio.mute'],limitation:'Test'}],
    snapshot:()=>({device:trust.local.identity.id,measured:Date.now(),stale:false,storageAt:null,mediaAt:null,cpuPercent:42,ramPercent:null,
      batteryPercent:null,charging:null,storageBytes:null,freeBytes:null,downBytesPerSecond:null,upBytesPerSecond:null,
      uptimeSeconds:null,playback:null,available:['system']}),
    async execute(){count++;return true}}
  const engine=new Engine(trust,target)
  const keys=signer(createIdentity(),label)
  let remote:Transport|undefined
  const received:Frame[]=[]
  const client=new Client(keys,async()=>{
    const [a,b]=memoryPair()
    engine.attach(a)
    remote=b
    return b
  },nonce,{compare(){},state(){},message:m=>received.push(m)})
  const endpoint={server:trust.local.identity.id,key:trust.local.identity.key,fingerprint:'0'.repeat(64),certificate:'a'.repeat(200),host:'127.0.0.1',port:47832}
  try{
    client.pair(JSON.stringify(trust.create(endpoint)))
    await until(()=>trust.pending)
    engine.approve(trust.pending!.id,['telemetry.read'])
    await until(()=>client.state==='connected')
    client.subscribe()
    await until(()=>client.latest)
    assert(engine.watching)
    assert(!fresh(client.latest!,Date.now()+11000))
    client.command({action:'audio.mute',muted:true})
    await until(()=>received.some(m=>m.type==='command.rejected'))
    assert.equal(count,0)
    engine.change(keys.identity.id,'permissions',['audio.control'])
    assert(!engine.watching)
    const request=client.command({action:'audio.mute',muted:true})
    await until(()=>received.some(m=>m.type==='command.result'))
    assert(!trust.claim(keys.identity.id,request))
    remote!.close()
    assert.equal(client.state,'reconnecting')
    await until(()=>client.state==='connected')
    assert.equal(count,1)
    assert.equal(client.latest,undefined)
  }finally{client.close();engine.stop();trust.close()}
})

test('idle handshakes, malformed traffic, limits and cancellation reclaim all slots',async()=>{
  let now=Date.now()
  const {trust}=await store()
  trust.configure({...defaults,limit:1})
  const engine=new Engine(trust,simulated,undefined,()=>now)
  const [host,other]=memoryPair()
  engine.attach(host)
  assert(!engine.attach(memoryPair()[0]))
  other.send('bad')
  await wait(1)
  assert.equal(engine.links.size,0)
  engine.attach(memoryPair()[0])
  now+=13000
  engine.tick()
  assert.equal(engine.links.size,0)
  const budget=new Budget(1,100)
  assert(budget.take(now)&&!budget.take(now)&&budget.take(now+100))
  trust.close()
})

import {desktopTarget} from '../src/main/connect/target'
import {emptySnapshot} from '../src/main/system/monitor'
import {sessions} from '../src/main/media/sessions'
test('desktop redacts native data, drops stale samples and verifies hardware results',async()=>{
  const id='a'.repeat(32)
  const state=sessions([{id,app:'private',name:'private',icon:null,metadata:null,capabilities:['play','seek'],
    status:'Paused',rate:1,shuffle:null,timeline:null}])
  const snapshot=emptySnapshot()
  snapshot.at=snapshot.drivesAt=Date.now()
  snapshot.cpu=43
  snapshot.audio={volume:20,muted:false}
  snapshot.displays=[{id:'private',name:'private',brightness:24,method:'WMI'}]
  snapshot.drives=[{id:'private',label:'private',capacity:{available:25,total:48,used:23,percent:48}}]
  let writes=0
  const target=desktopTarget(crypto.randomUUID(),{snapshot,setAudio:async()=>{writes++;return true},
    setBrightness:async()=>true},{state,measured:Date.now(),control:async()=>true})
  const signal=new AbortController()
  assert.equal(target.snapshot(false).playback,null)
  assert.equal(target.snapshot(false).audio,undefined)
  assert.deepEqual(target.snapshot(false,{audio:true,display:false}).audio,{level:20,muted:false})
  assert.equal(target.snapshot(false,{audio:true,display:false}).brightness,undefined)
  assert.deepEqual(target.snapshot(false,{audio:false,display:true}).brightness,[24])
  assert.equal(target.snapshot(true).playback,'Paused')
  assert.equal(target.snapshot(true).storageBytes,48)
  assert.equal(target.snapshot(true).cpuPercent,43)
  assert(!JSON.stringify(target.snapshot(true)).includes('private'))
  assert.deepEqual(await target.execute({action:'media.list'},signal.signal),[{id,status:'Paused',controls:['play']}])
  assert.equal(await target.execute({action:'media.next',sessionId:id},signal.signal),false)
  assert.equal(await target.execute({action:'audio.volume',level:60},signal.signal),false)
  assert.equal(await target.execute({action:'audio.volume',level:20},signal.signal),true)
  assert.equal(await target.execute({action:'display.brightness',output:0,level:60},signal.signal),false)
  signal.abort()
  assert.equal(await target.execute({action:'audio.mute',muted:true},signal.signal),false)
  assert.equal(writes,2)
  snapshot.at=snapshot.drivesAt=Date.now()-100000
  assert(target.snapshot(false).stale)
  assert.equal(target.snapshot(false).cpuPercent,null)
  assert.equal(target.snapshot(false).storageBytes,null)
})

test('authenticated command API enforces expiry, duplicate IDs, timeout and revoked results',async()=>{
  const {trust}=await store()
  const keys=signer(createIdentity(),label)
  let writes=0,stalled=false
  const engine=new Engine(trust,{
    ...simulated,capabilities:()=>[{id:'audio',state:'ready',available:true,permissions:['audio.control'],operations:['audio.mute'],limitation:'Test'}],
    async execute(_,signal){
      writes++
      if(stalled)await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}))
      return true
    }
  })
  const server=new Listener(engine)
  let credential=''
  const client=new Client(keys,dial,nonce,{compare(){},state(){},message:m=>{if(m.type==='session')credential=m.payload.credential}})
  try{
    await server.start('127.0.0.1',{...defaults,port:await freePort()})
    const endpoint=server.endpoint!
    client.pair(JSON.stringify(trust.create(endpoint)))
    await until(()=>trust.pending)
    engine.approve(trust.pending!.id,['audio.control'])
    await until(()=>credential)
    const {request}=await import('node:https')
    const headers={Authorization:'Bearer '+credential}
    const send=(data:unknown)=>new Promise<number>((resolve,reject)=>{
      const body=JSON.stringify(data)
      const req=request({...pinned(endpoint),host:endpoint.host,port:endpoint.port,path:'/api/v1/commands',agent:false,method:'POST',
        headers:{...headers,'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)}},res=>{
          res.resume();resolve(res.statusCode!)
        })
      req.on('error',reject)
      req.end(body)
    })
    const wire=new Conversation(keys.identity.id,endpoint.server)
    const make=()=>JSON.parse(wire.send('command.request',{action:'audio.mute',muted:true}))
    const first=make()
    assert.equal(await send(first),200)
    assert.equal(await read(endpoint,'commands/'+first.requestId,headers),200)
    assert.equal(await send(first),403)
    assert.equal(await send({...make(),requestId:first.requestId}),403)
    const old=make()
    assert.equal(await send({...old,time:Date.now()-5000,expires:Date.now()-1000}),400)
    assert.equal(writes,1)
    stalled=true
    assert.equal(await send({...make(),expires:Date.now()+800}),403)
    assert(trust.history().some(h=>h.event==='timeout'))
    engine.change(keys.identity.id,'permissions',[])
    assert.equal(await read(endpoint,'commands/'+first.requestId,headers),404)
    assert.equal(await send(make()),403)
    assert.equal(writes,2)
  }finally{client.close();server.stop();trust.close()}
})

test('a valid device ID with a different signing key cannot resume an approved session',async()=>{
  const {trust}=await store()
  const engine=new Engine(trust,simulated)
  const source=createIdentity()
  const original=signer(source,label)
  const wrong=signer({...createIdentity(),id:source.id},label)
  const endpoint={server:trust.local.identity.id,key:trust.local.identity.key,fingerprint:'0'.repeat(64),certificate:'a'.repeat(200),host:'127.0.0.1',port:47832}
  const invite=trust.create(endpoint)
  const pending=trust.request(invite.token,original.identity,[],'test')!
  trust.approve(pending.id,['device.read'])
  const client=new Client(wrong,dial,nonce,{compare(){},state(){},message(){}})
  const service=new Listener(engine)
  try{
    await service.start('127.0.0.1',{...defaults,port:await freePort()})
    client.resume(service.endpoint!)
    await until(()=>client.state==='unauthorized')
    assert.equal(engine.links.size,0)
    assert(!trust.authorized(wrong.identity))
    assert(trust.history().some(h=>h.event==='denied'))
  }finally{client.close();service.stop();trust.close()}
})
test('authenticated monitoring cancels on permission change and drops shared phone data on revocation',async()=>{
  const {trust}=await store()
  let phone=false,snapshots=0,denied=false,history=false
  const engine=new Engine(trust,{...simulated,monitor:{
    page:(device,q,can)=>({device,at:Date.now(),total:0,offset:q.offset,items:[],tasks:[],alerts:[],section:q.section,denied:!can('telemetry.read')}),
    history:(device,range,can)=>({device,range,points:[],denied:!can('history.read')}),
    phone:(_,info)=>{phone=!!info}
  }})
  const service=new Listener(engine)
  const keys=signer(createIdentity(),{...label,platform:'android',type:'phone',appVersion:'2.0.0-alpha.3'})
  const client=new Client(keys,dial,nonce,{state(){},compare(){},message(m){
    if(m.type==='monitor.snapshot'){snapshots++;denied=m.payload.denied}
    if(m.type==='monitor.history')history=m.payload.denied
  }})
  try{
    await service.start('127.0.0.1',{...defaults,port:await freePort()})
    client.pair(JSON.stringify(trust.create(service.endpoint!)))
    await until(()=>trust.pending)
    engine.approve(trust.pending!.id,['telemetry.read','phone.share'])
    await until(()=>client.state==='connected')
    const filter={section:'CPU' as const,offset:0,seconds:2}
    client.monitor(filter)
    client.share({model:'lab',version:'test',app:'test',network:'Unknown',uptime:1})
    client.history({metric:'cpu.load',from:1,to:2})
    await until(()=>phone&&history&&snapshots===1)
    assert(engine.watching&&!denied)
    client.monitor()
    await until(()=>!engine.watching)
    client.monitor(filter)
    await until(()=>engine.watching)
    engine.change(keys.identity.id,'permissions',[])
    assert(!engine.watching&&!phone)
    client.monitor(filter)
    await until(()=>denied)
    engine.change(keys.identity.id,'revoke')
    await until(()=>client.state==='revoked')
  }finally{client.close();service.stop();trust.close()}
})
import {gzipSync} from 'node:zlib'
import {Peer,idle} from '../src/renderer/src/devices/peer'
test('Quick Share waits for the committed answer when a channel opens during signaling',async t=>{
  const candidate='a=candidate:1 1 udp 10 lab.local 1234 typ host'
  const sdp=['v=0','m=application 9 UDP/DTLS/SCTP webrtc-datachannel','a=fingerprint:sha-256 '+Array(32).fill('AB').join(':'),candidate,''].join('\r\n')
  const code='ORBIT1.'+gzipSync(sdp).toString('base64')
  const channel={readyState:'open',onopen:()=>{},close:()=>{}}
  class MockConnection{
    localDescription={sdp}
    remoteDescription?:{sdp:string}
    createDataChannel(){return channel}
    async setRemoteDescription(answer:{sdp:string}){
      channel.onopen()
      await wait(10)
      this.remoteDescription=answer
    }
    close(){}
  }
  const globals=globalThis as unknown as Record<string,unknown>
  const before=[globals.window,globals.RTCPeerConnection]
  globals.window=globalThis
  globals.RTCPeerConnection=MockConnection
  t.after(()=>{[globals.window,globals.RTCPeerConnection]=before})
  let view=idle
  const peer=new Peer(true,s=>{view=s},()=>{throw Error()},async()=>false)
  try{
    await peer.finish(code)
    await until(()=>view.check)
    assert.equal(view.phase,'Compare codes')
    assert(!view.active)
  }finally{peer.close()}
})
