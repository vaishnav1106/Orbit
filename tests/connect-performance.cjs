// Isolated production Electron build with real native services. No writes to hardware.
const {dialog}=require('electron')
const {setTimeout:wait}=require('node:timers/promises')
const assert=require('node:assert/strict')
const {Client}=require('../.cache/tests/packages/sdk/client')
const {createIdentity,signer,nonce}=require('../.cache/tests/packages/sdk/node/keys')
const {dial}=require('../.cache/tests/packages/sdk/node/wss')
const {fresh}=require('../.cache/tests/packages/protocol')
async function until(fn){
  for(let i=0;i<300;i++){if(await fn())return;await wait(30)}
  throw Error('Timed out waiting for Connect')
}
module.exports=async function benchmark(win,run){
  const clients=[]
  const request=op=>run('orbit.connect('+JSON.stringify(op)+')')
  const status=()=>request({type:'status'})
  let bytes=0,updates=0,monitorBytes=0,monitorUpdates=0
  async function measure(label){
    await wait(2500)
    const start=performance.now(),cpu=process.cpuUsage()
    bytes=updates=monitorBytes=monitorUpdates=0
    await wait(10000)
    const elapsed=performance.now()-start,used=process.cpuUsage(cpu)
    console.log('MEASURE',label,JSON.stringify({ms:Math.round(elapsed),cpuPercent:+((used.user+used.system)/elapsed/10).toFixed(2),
      rssMiB:+(process.memoryUsage().rss/1048576).toFixed(1),telemetryBytesPerSecond:Math.round(1000*bytes/elapsed),updates,monitorBytesPerSecond:Math.round(1000*monitorBytes/elapsed),monitorUpdates}))
    if(clients.length)assert(updates>=clients.length*3)
  }
  const first=await status()
  assert(!first.enabled&&first.identity)
  const server=require('node:net').createServer()
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  const port=server.address().port
  await new Promise(r=>server.close(r))
  win.isFocused=()=>true
  let expected
  dialog.showMessageBox=async(_win,opts)=>({response:opts.title==='ORBIT Connect'&&expected&&opts.detail.includes(expected)?1:0})
  async function pair(){
    const label={name:'Lab '+clients.length,type:'test',platform:'test',appVersion:'2.0.0-alpha.3'}
    const keys=signer(createIdentity(),label)
    const record={}
    const client=new Client(keys,async endpoint=>{
      const socket=record.socket=await dial(endpoint)
      return {...socket,listen(receive,end){socket.listen(raw=>{
        if(raw.includes('"type":"telemetry.update"')){updates++;bytes+=Buffer.byteLength(raw)}
        if(raw.includes('"type":"monitor.update"')){monitorUpdates++;monitorBytes+=Buffer.byteLength(raw)}
        receive(raw)
      },end)}}
    },nonce,{
      compare:value=>{expected=value},state:()=>{},
      message:frame=>{
        if(frame.type==='command.result'){record.finish=performance.now();record.request=frame.requestId}
      }
    },()=>[{id:'android.battery',state:'unavailable',permissions:[],available:false,operations:[],limitation:'Simulated test device'}])
    record.client=client
    clients.push(record)
    expected=undefined
    const {invite}=await request({type:'invite'})
    assert(invite)
    client.pair(JSON.stringify(invite))
    let pending
    await until(async()=>pending=(await status()).pending)
    assert(expected&&pending.code===expected)
    await request({type:'approve',id:pending.id,permissions:['telemetry.read']})
    await until(()=>client.state==='connected')
    client.subscribe(2)
    await until(()=>client.latest&&fresh(client.latest))
    return record
  }
  try{
    await measure('disabled')
    assert((await request({type:'start',address:'127.0.0.1',settings:{...first.settings,port,notifications:false}})).enabled)
    await measure('enabled')
    const a=await pair()
    await measure('one')
    await pair()
    await pair()
    assert.equal((await status()).clients,3)
    await measure('three')
    for(const record of clients)record.client.monitor({section:'CPU',seconds:2,offset:0})
    await measure('three plus CPU page')
    assert(monitorUpdates>=clients.length*3)
    for(const record of clients)record.client.monitor()
    const latency=[]
    for(let i=0;i<8;i++){
      const begin=performance.now()
      const id=a.client.command({action:'system.snapshot'})
      await until(()=>a.request===id)
      latency.push(+(a.finish-begin).toFixed(1))
    }
    const begin=performance.now()
    a.socket.close()
    await until(()=>a.client.state==='reconnecting')
    await until(()=>a.client.state==='connected'&&a.client.latest&&fresh(a.client.latest))
    console.log('MEASURE snapshot-ms',JSON.stringify(latency),'reconnect-ms',Math.round(performance.now()-begin))
    assert.equal((await status()).clients,3)
  }finally{
    clients.forEach(c=>c.client.close())
    await request({type:'stop'})
  }
  win.close()
}
