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
import {history,interval,reading} from '../src/live'
test('desktop samples must be fresh, correctly addressed, and bounded',()=>{
  const sample={device:endpoint.server,measured:100000,stale:false,storageAt:null,mediaAt:null,cpuPercent:7,ramPercent:null,
    batteryPercent:null,charging:null,storageBytes:null,freeBytes:null,downBytesPerSecond:null,upBytesPerSecond:null,
    uptimeSeconds:500,playback:null,available:[]}
  assert(!reading(sample,randomUUID(),100001))
  assert(!reading(sample,endpoint.server,111000))
  const ok=reading(sample,endpoint.server,100001)!
  assert.equal(ok.cpuPercent,7)
  assert.equal(history(Array(400).fill(ok),{...ok,measured:100020}).length,30)
  assert.equal(interval('Settings',2),0)
  assert.equal(interval('Panel',1),2)
})
import {allowed} from '../src/commands'
import type {Peer} from '../src/profile'
test('controls require a current readback and target grant and session support',()=>{
  const peer:Peer={endpoint,label:'Test',permissions:['audio.control'],features:[{id:'audio',state:'ready',available:true,permissions:['audio.control'],operations:['audio.mute'],limitation:''}],last:0,revoked:false}
  const cmd={action:'audio.mute',muted:true} as const
  assert(!allowed(peer,cmd))
  const sample=reading({device:endpoint.server,measured:100000,stale:false,storageAt:null,mediaAt:null,cpuPercent:7,ramPercent:null,
    batteryPercent:null,charging:null,storageBytes:null,freeBytes:null,downBytesPerSecond:null,upBytesPerSecond:null,
    uptimeSeconds:500,playback:null,available:[],audio:{level:22,muted:false}},endpoint.server,100001)
  assert(allowed(peer,cmd,sample))
  assert(!allowed({...peer,permissions:[]},cmd,sample))
  assert(!allowed({...peer,revoked:true},cmd,sample))
  assert(!allowed(peer,{action:'audio.volume',level:101},sample))
  assert(!allowed(peer,{action:'media.play',sessionId:'a'.repeat(32)},sample,[]))
})
import {layout,move,panelSchema} from '../src/widgets'
test('Panel keeps custom layout across restart and refuses duplicate widgets',()=>{
  const p=empty()
  p.prefs.panel={...p.prefs.panel,preset:'Custom',custom:move(layout('System Monitor'),1,-1)}
  const r=restore(JSON.stringify(p))
  assert.equal(r.prefs.panel.custom[0].id,'RAM')
  assert(!panelSchema.safeParse({...r.prefs.panel,custom:Array(2).fill(r.prefs.panel.custom[0])}).success)
})
