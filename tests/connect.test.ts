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
