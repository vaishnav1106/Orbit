// Runs only inside the isolated Electron smoke harness. The app is unaware of the fixture.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {join}=require('node:path')
const {setTimeout:wait}=require('node:timers/promises')
const {dialog}=require('electron')
const {Client}=require('../.cache/tests/packages/sdk/client')
const {createIdentity,signer,nonce}=require('../.cache/tests/packages/sdk/node/keys')
const {dial}=require('../.cache/tests/packages/sdk/node/wss')
const {fresh}=require('../.cache/tests/packages/protocol')

async function until(test,label){
  for(let i=0;i<200;i++){if(test())return;await wait(100)}
  throw Error('Timeout '+label)
}
module.exports=async function test(win,{run,click,check},profile){
  const original=win.isFocused,confirm=dialog.showMessageBox
  const server=require('node:net').createServer()
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  const port=server.address().port
  await new Promise(r=>server.close(r))
  const label={name:'ORBIT test client',platform:'test',type:'test',appVersion:'1.0.0'}
  let code,reply,credential
  const client=new Client(signer(createIdentity(),label),dial,nonce,{
    compare:value=>{code=value},state:()=>{},message:frame=>{
      if(frame.type==='session')credential=frame.payload.credential
      if(frame.type==='command.result')reply=frame.payload.value
    }
  })
  try{
    win.isFocused=()=>true
    await check("!!button('Enable access')",'Connect initialization')
    assert.equal(await run("orbit.connect({type:'status'}).then(s=>s.enabled)"),false)
    await run("fill('.connected input[type=number]','"+port+"');true")
    await click('Enable access')
    await click('Pair new device')
    await check("document.querySelector('.connect-dialog img')?.naturalWidth>0",'QR')
    const invite=await run("document.querySelector('.connect-dialog textarea').value")
    const endpoint=JSON.parse(invite).endpoint
    const tls=require('node:tls')
    const {pinned}=require('../.cache/tests/packages/sdk/node/wss')
    await new Promise((resolve,reject)=>{
      const conn=tls.connect({...pinned(endpoint),host:endpoint.host,port:endpoint.port},()=>{conn.end();resolve()})
      conn.on('error',err=>reject(Error(err.code??'TLS failed')))
    })
    client.pair(invite)
    await check("!!document.querySelector('[data-compare]')",'approval')
    assert(code&&code===await run("document.querySelector('[data-compare]').textContent"))
    assert(!credential)
    assert.equal(await run("document.querySelectorAll('dialog input:checked').length"),0)
    await run("document.querySelectorAll('dialog input')[1].click();true")
    dialog.showMessageBox=async(_win,opts)=>({response:opts.title==='ORBIT Connect'&&opts.detail.includes(code)?1:0})
    await click('Approve device')
    await until(()=>client.state==='connected','connection')
    client.subscribe()
    await until(()=>client.latest&&fresh(client.latest),'live system sample')
    client.command({action:'system.snapshot'})
    await until(()=>reply?.device===client.latest?.device&&!!reply,'command')
    assert(!('hardware' in reply))
    await check("!!button('Revoke access')",'online card')
    assert(await run("document.querySelector('.connected').scrollWidth<=document.querySelector('.connected').clientWidth+1"))
    await click('Revoke access')
    await until(()=>client.state==='revoked','revocation')
    await click('Disable access')
    await check("!!button('Enable access')",'shutdown')
    const db=Buffer.concat(fs.readdirSync(profile).filter(f=>f.startsWith('connect.sqlite')).map(f=>fs.readFileSync(join(profile,f))))
    for(const secret of [credential,JSON.parse(invite).token,'PRIVATE KEY'])assert(!db.includes(secret))
    console.log('PASS · secure storage, opt-in listener, QR, approval, live sample, command, revocation and shutdown')
  }finally{
    client.close()
    dialog.showMessageBox=confirm
    win.isFocused=original
  }
}
