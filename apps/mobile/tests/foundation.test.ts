import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {Conversation,decode} from '../../../packages/protocol'
import {back,tabs} from '../src/navigation'
import {palette} from '../src/theme'
test('Hermes port uses injected UUIDs and enforces UTF-8 byte ceiling',()=>{
  const a=randomUUID(),b=randomUUID()
  let calls=0
  const raw=new Conversation(a,b,Date.now,()=>{calls++;return randomUUID()}).send('heartbeat',{})
  assert.equal(decode(raw).target,b)
  assert.equal(calls,2)
  assert.throws(()=>decode('😀'.repeat(5000)),/size/)
})
test('tabs and nested back navigation have safe destinations',()=>{
  assert.equal(tabs.length,5)
  assert.equal(back('Compare'),'Devices')
  assert.equal(back('Access'),'Details')
  assert.equal(back('Panel'),'Home')
  assert.equal(back('Home'),null)
})
test('AMOLED, system and selected accents are independent',()=>{
  assert.equal(palette('AMOLED','Iris').bg,'#000000')
  assert(palette('System','Lagoon',true).light)
  assert.notEqual(palette('Dark','Iris').accent,palette('Dark','Apricot').accent)
})
