import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,randomBytes} from 'node:crypto'
import {discover} from '../../../packages/protocol'
import {validTarget,empty,remember,restore,forget} from '../src/profile'
const endpoint={server:randomUUID(),certificate:'a'.repeat(550),host:'192.168.0.1',port:47832,key:'b'.repeat(59),fingerprint:'0'.repeat(64)}
const invitation={v:1,endpoint,token:randomBytes(32).toString('base64url'),expires:Date.now()+65000}
test('manual and QR accept the same bounded private invitation',()=>{
  const text=JSON.stringify(invitation)
  assert.deepEqual(validTarget(discover(text).endpoint),endpoint)
  for(const host of ['127.0.0.1','0.0.0.0','https://example.org','8.8.8.8','100.128.0.1'])assert.throws(()=>validTarget({...endpoint,host}))
  assert.throws(()=>discover(text,invitation.expires))
  for(const raw of ['https://example.org',JSON.stringify({...invitation,v:2}),JSON.stringify({...invitation,extra:1})])assert.throws(()=>discover(raw))
})
test('only paired endpoints persist, never invite or session secrets',()=>{
  const p=remember(empty(),{label:'Desk',endpoint,permissions:[],features:[],last:0,revoked:false})
  assert(!JSON.stringify(p).includes(invitation.token))
  assert.deepEqual(restore(JSON.stringify(p)),p)
  assert.throws(()=>restore(JSON.stringify({...p,credential:'secret'})))
  assert.equal(forget(p,endpoint.server).peers.length,0)
  assert.throws(()=>restore('broken'))
})
