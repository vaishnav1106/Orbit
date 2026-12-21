const {Trust}=require('../.cache/tests/src/main/connect/trust')
const {Listener}=require('../.cache/tests/src/main/connect/network')
const {Engine}=require('../.cache/tests/src/main/connect/engine')
const {defaults}=require('../.cache/tests/src/shared/connect')
const {Client}=require('../.cache/tests/packages/sdk/client')
const {setTimeout:pause}=require('node:timers/promises')
const {proof}=require('../.cache/tests/packages/sdk')
const {nonce,verifySignature}=require('../.cache/tests/packages/sdk/node/keys')
const {randomUUID}=require('node:crypto')
const {spawn}=require('node:child_process')
const {createInterface}=require('node:readline')
const assert=require('node:assert/strict')
async function main(){
  const trust=await Trust.open(':memory:',{seal:s=>Buffer.from(s),open:b=>b.toString()},{name:'Fixture',type:'test',platform:'test',appVersion:'2.0.0-alpha.2'})
  const engine=new Engine(trust,{
    capabilities:()=>[],
    snapshot:(_,scope)=>({device:trust.local.identity.id,measured:Date.now(),stale:false,storageAt:null,mediaAt:null,
      cpuPercent:42,ramPercent:null,batteryPercent:null,charging:null,storageBytes:null,freeBytes:null,downBytesPerSecond:null,
      upBytesPerSecond:null,uptimeSeconds:null,playback:null,available:['system'],
      ...(scope?.audio?{audio:{level:15,muted:false}}:{})})
  })
  const listener=new Listener(engine)
  const tmp=require('node:net').createServer()
  await new Promise(r=>tmp.listen(0,'127.0.0.1',r))
  const port=tmp.address().port
  await new Promise(r=>tmp.close(r))
  await listener.start('127.0.0.1',{...defaults,port})
  const child=spawn('java',['-cp',process.env.ORBIT_INTEROP_CLASSES,'com.orbit.controlcenter.mobile.InteropMainKt'],{
    windowsHide:true,stdio:['pipe','pipe','inherit'],timeout:120000})
  let client
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]()
  try{
    const clientKey=(await lines.next()).value
    assert(clientKey)
    const {server,key,certificate,fingerprint}=listener.endpoint
    const challenge={server,serverKey:key,client:randomUUID(),clientKey,serverNonce:nonce(),clientNonce:nonce()}
    const host=proof('host',challenge),pair=proof('pair',challenge)
    child.stdin.write([key,host,await trust.local.sign(host),pair,port,certificate,fingerprint,''].join('\n'))
    assert(verifySignature(clientKey,pair,(await lines.next()).value))
    assert.equal((await lines.next()).value,'verified')
    assert.equal((await lines.next()).value,'open')
    const identity={id:challenge.client,key:clientKey,name:'Android fixture',platform:'android',type:'phone',
      version:1,created:Date.now(),appVersion:'2.0.0-alpha.2'}
    let receive,close,proofReady,valid,compare
    const pipe=async()=>{
      for await(const line of lines){
        if(line.startsWith('message '))receive(line.slice(8))
        else if(line==='valid')valid(true)
        else if(line.startsWith('proof '))proofReady(line.slice(6))
        else if(line==='closed')close?.()
        else throw Error('Unexpected JVM response')
      }
    }
    const until=async test=>{
      for(let i=0;i<400;i++){if(test())return;await pause(25)}
      throw Error('Interop timeout')
    }
    const keys={identity,
      verify:(actual,text,sig)=>new Promise(resolve=>{
        assert.equal(actual,key)
        valid=resolve
        child.stdin.write('verify '+sig+' '+text+'\n')
      }),
      sign:text=>new Promise(resolve=>{
        proofReady=resolve
        child.stdin.write('sign '+text+'\n')
      })}
    client=new Client(keys,async()=>({kind:'local',listen:(read,end)=>{receive=read;close=end},
      send:raw=>child.stdin.write('send '+raw+'\n'),close:()=>{}}),nonce,{
        state(value){console.log('JVM client',value)},compare:code=>{compare=code},message(){}
      })
    const stream=pipe()
    client.pair(JSON.stringify(trust.create(listener.endpoint)))
    await until(()=>trust.pending)
    assert.equal(trust.pending.code,compare)
    assert.equal(trust.authorized(identity),false)
    engine.approve(trust.pending.id,['telemetry.read'])
    await until(()=>client.state==='connected')
    client.subscribe(2)
    await until(()=>client.latest)
    assert.equal(client.latest.audio,undefined)
    engine.change(identity.id,'permissions',['telemetry.read','audio.control'])
    await until(()=>!client.latest)
    client.subscribe(2)
    await until(()=>client.latest)
    assert.equal(client.latest.audio.level,15)
    engine.change(identity.id,'revoke')
    await until(()=>client.state==='revoked')
    child.stdin.end()
    await stream
    console.log('PASS Kotlin/Node proofs, pinned TLS 1.3, WSS pairing, consent, scoped levels and revocation')
  }finally{
    client?.close()
    if(!child.stdin.writableEnded)child.stdin.end()
    listener.stop()
    trust.close()
  }
}
main().catch(error=>{console.error('Android interoperability check failed',error.name,error.stack?.match(/android-interop\.cjs:\d+/)?.[0]);process.exitCode=1})
