// Development console only. No keys, addresses or invitations are persisted.
const {createInterface}=require('node:readline')
const {Client}=require('../.cache/tests/packages/sdk/client')
const {createIdentity,signer,nonce}=require('../.cache/tests/packages/sdk/node/keys')
const {dial}=require('../.cache/tests/packages/sdk/node/wss')
const {discover}=require('../.cache/tests/packages/protocol')
const keys=signer(createIdentity(),{name:'ORBIT Lab '+process.pid,platform:'test',type:'test',appVersion:require('../package.json').version})
let endpoint,port
const client=new Client(keys,async target=>port=await dial(target),nonce,{
  state:s=>console.log('State',s),
  compare:c=>console.log('Verify on desktop',c),
  stale:()=>console.log('Sample or request expired'),
  message:m=>{
    if(m.type==='session'||m.type==='permission.update')console.log('Permissions',m.type==='session'?m.payload.permissions:m.payload)
    if(m.type==='telemetry.snapshot'||m.type==='telemetry.update')console.log('Sample',new Date(m.payload.measured).toLocaleTimeString(),'CPU %',m.payload.cpuPercent,'RAM %',m.payload.ramPercent)
    if(m.type==='command.rejected'||m.type==='error')console.log('Rejected',m.payload.reason)
    if(m.type==='command.result')console.log('Result',m.payload.status,'Stale',m.payload.value.stale)
    if(m.type==='capabilities')console.table(m.payload.map(c=>({feature:c.id,state:c.state})))
  }
})
async function main(){
  const input=createInterface({input:process.stdin,terminal:!!process.stdin.isTTY,historySize:0})
  input.on('SIGINT',()=>input.close())
  console.log(keys.identity.name,'· Paste the temporary manual code and press Enter. Input stays hidden.')
  try{
    for await(const text of input){
      const line=text.trim()
      if(line==='quit')break
      try{
        if(line.startsWith('{')){
          endpoint=discover(line).endpoint
          client.pair(line)
          console.log('Hidden commands · watch, stop, read, features, drop, resume, quit')
        }else if(line==='watch')client.subscribe()
        else if(line==='stop')client.subscribe(0)
        else if(line==='read')client.command({action:'system.snapshot'})
        else if(line==='features')client.discoverCapabilities()
        else if(line==='drop')port?.close()
        else if(line==='resume'&&endpoint)client.resume(endpoint)
        else console.log('Paste an invitation or enter a command.')
      }catch{console.log('Invalid or expired code, offline device or unavailable command.')}
    }
  }finally{client.close();input.close()}
}
main().catch(()=>{console.error('Client unavailable');process.exitCode=1})
