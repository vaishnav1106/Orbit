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
