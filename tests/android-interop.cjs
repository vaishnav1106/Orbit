const {Trust}=require('../.cache/tests/src/main/connect/trust')
const {Listener}=require('../.cache/tests/src/main/connect/network')
const {Engine}=require('../.cache/tests/src/main/connect/engine')
const {defaults}=require('../.cache/tests/src/shared/connect')
const {proof}=require('../.cache/tests/packages/sdk')
const {nonce,verifySignature}=require('../.cache/tests/packages/sdk/node/keys')
const {randomUUID}=require('node:crypto')
const {spawn}=require('node:child_process')
const {createInterface}=require('node:readline')
const assert=require('node:assert/strict')
async function main(){
  const trust=await Trust.open(':memory:',{seal:s=>Buffer.from(s),open:b=>b.toString()},{name:'Fixture',type:'test',platform:'test',appVersion:'2.0.0-alpha.2'})
  const listener=new Listener(new Engine(trust,{}))
  const tmp=require('node:net').createServer()
  await new Promise(r=>tmp.listen(0,'127.0.0.1',r))
  const port=tmp.address().port
  await new Promise(r=>tmp.close(r))
  await listener.start('127.0.0.1',{...defaults,port})
  const child=spawn('java',['-cp',process.env.ORBIT_INTEROP_CLASSES,'com.orbit.controlcenter.mobile.InteropMainKt'],{
    windowsHide:true,stdio:['pipe','pipe','inherit'],timeout:120000})
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]()
  try{
    const clientKey=(await lines.next()).value
    assert(clientKey)
    const {server,key,certificate,fingerprint}=listener.endpoint
    const challenge={server,serverKey:key,client:randomUUID(),clientKey,serverNonce:nonce(),clientNonce:nonce()}
    const host=proof('host',challenge),pair=proof('pair',challenge)
    child.stdin.end([key,host,await trust.local.sign(host),pair,port,certificate,fingerprint,''].join('\n'))
    assert(verifySignature(clientKey,pair,(await lines.next()).value))
    assert.equal((await lines.next()).value,'verified')
    console.log('PASS Android Kotlin and Node Ed25519 proofs in both directions and pinned TLS 1.3 health')
  }finally{
    listener.stop()
    trust.close()
  }
}
main().catch(()=>{console.error('Android interoperability check failed');process.exitCode=1})
