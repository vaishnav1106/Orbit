import {test} from 'node:test'
import assert from 'node:assert/strict'
import {metric,current,series} from '../packages/protocol/monitor'
import {difference,health,processShare,Scheduler} from '../src/main/monitor/schedule'
const row=metric.parse({version:1,device:'local',component:'cpu',category:'CPU',id:'cpu.load',name:'Processor',unit:'%',at:1000,ttl:8000,value:25,state:'available',source:'os',quality:'measured'})
test('measurement quality, missing values, units and expiry are explicit',()=>{
  assert(!metric.safeParse({...row,value:101}).success)
  assert(!metric.safeParse({...row,state:'unsupported'}).success)
  assert(!metric.safeParse({...row,value:NaN}).success)
  assert.equal(current(row,9000).value,null)
  assert.equal(current(row,9000).state,'stale')
  assert.equal(series([]).length,0)
})
test('counters, normalization and valid single-pack capacity',()=>{
  assert.equal(difference(30,28,100),null)
  assert.equal(difference(1,9,2000),4)
  assert.equal(difference(1,9,80000),null)
  assert.equal(processShare(100,2100,1000,4),50)
  assert.equal(health(0,100),null)
  assert.equal(health(8000,10000),80)
})
test('one shared collector uses deadlines, cancellation and bounded retry',async()=>{
  const scheduler=new Scheduler()
  let calls=0
  const tick=(at:number)=>scheduler.collect(at,'Balanced',false,['activity'],async()=>{calls++;return false})
  await Promise.all([tick(1),tick(2)]);await tick(10000)
  assert.equal(calls,1)
  await tick(31000);scheduler.close();await tick(70000)
  assert.equal(calls,2)
})
import {Hardware} from '../src/main/monitor/hardware'
import {emptySnapshot} from '../src/main/system/monitor'
test('matching DXGI adapter, busiest engine and dedicated VRAM stay distinct',()=>{
  const h=new Hardware('local'),s=emptySnapshot()
  h.accept('inventory',{adapters:[{name:'Fixture',token:'luid_1',dedicated:1500,shared:4096}]},s)
  h.accept('activity',{engines:{rows:[{Name:'luid_1_eng_0_engtype_3D',UtilizationPercentage:42},{Name:'luid_1_eng_1_engtype_Compute',UtilizationPercentage:36}]},graphics:{rows:[{Name:'luid_1',DedicatedUsage:1000,SharedUsage:100}]}},s)
  h.accept('sensors',{drives:{status:'denied'}},s)
  for(const m of h.metrics)metric.parse(m)
  const lookup=(id:string)=>h.metrics.find(m=>m.id===id)
  assert.equal(lookup('gpu.0.load')?.value,42)
  assert.equal(lookup('gpu.0.free')?.value,500)
  assert.equal(lookup('disk.sensors')?.state,'denied')
  assert.equal(lookup('cpu.temperature')?.value,null)
})
import {Processes} from '../src/main/monitor/pipeline'
test('process samples reject titles and argument metadata and cannot confuse a reused PID',()=>{
  const p=new Processes()
  const measure=(ticks:number,started:number)=>p.update({ticks,rows:[{pid:8,name:'Sample',cpu:ticks,started,threads:3,bytes:900,arguments:'private'}]},4,1000)
  measure(1000,100);measure(2000,100)
  assert.equal(p.rows[0].cpu,25)
  assert(!JSON.stringify(p.rows).includes('private'))
  measure(3000,200)
  assert.equal(p.rows[0].cpu,null)
  p.clear();assert.equal(p.rows.length,0)
})
