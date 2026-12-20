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
function store(file=':memory:',now=Date.now){
  // Vault fixture stores only random handles on disk. Key material lives in this test process.
  const secrets=new Map<string,string>()
  const vault:Vault={
    seal(value){const key=crypto.randomUUID();secrets.set(key,value);return Buffer.from(key)},
    open(bytes){return secrets.get(bytes.toString())!}
  }
  const open=()=>new Trust(file,vault,label,now)
  return {trust:open(),open}
}
test('isolated identity and schema persist, approval is explicit, revocation and expiry fail closed',async()=>{
  mkdirSync('.cache/smoke',{recursive:true})
  const file=join(mkdtempSync('.cache/smoke/connect-'),'registry.sqlite')
  let now=Date.now()
  const {trust,open}=store(file,()=>now)
  const local=trust.local.identity
  const client=signer(createIdentity(),label)
  const remote=client.identity
  const endpoint={host:'127.0.0.1',port:47832,certificate:'a'.repeat(230),server:local.id,key:local.key}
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
  const next=open()
  assert.deepEqual(next.local.identity,local)
  assert(!next.authorized(remote))
  assert(next.get(remote.id)?.revoked)
  next.change(remote.id,'remove')
  assert.equal(next.list().length,0)
  next.close()
  const db=new DatabaseSync(file)
  db.exec('PRAGMA user_version=99')
  db.close()
  assert.throws(open)
})
