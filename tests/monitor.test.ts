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
import {Archive} from '../src/main/monitor/history'
import {renderReport} from '../src/main/monitor/reports'
import {summarize} from '../packages/protocol/monitor'
test('v1 history is opt-in, isolated, de-duplicated and retains gaps and weighted buckets',()=>{
  const db=new Archive(':memory:'),now=Math.floor(Date.now()/60000)*60000
  const r={from:now,to:now+60000,metric:row.id}
  const m={...row,device:db.device,at:now}
  db.record([m],now)
  assert.deepEqual(db.range(r),[])
  db.save({...db.prefs,record:true,days:7})
  for(const [i,v] of [25,0,null,50].entries()){
    const at=now+i*10000
    const input=metric.parse({...m,at,value:v,state:v===null?'unavailable':'available'})
    db.record([input,input,{...m,device:'other',at:at+1}],at)
  }
  assert.equal(db.issue,'')
  const points=db.range(r)
  assert.equal(points.length,4)
  const totals=summarize(points)
  assert.equal(totals.missing,1);assert.equal(totals.avg,25);assert.equal(totals.min,0)
  assert.deepEqual(summarize(series(points,2)),totals)
  db.cleanup(now+2*86400000)
  assert.deepEqual(summarize(db.range(r,96,now+2*86400000)),totals)
  db.cleanup(now+9*86400000)
  assert.equal(db.range(r,96,now+9*86400000).length,0)
  assert.equal(db.db.prepare('PRAGMA user_version').get()?.user_version,1)
  assert.throws(()=>db.save({...db.prefs,budget:0}))
  db.clear();db.close()
})
test('report previews omit local names, escape markup and quote spreadsheet formulas',()=>{
  const r={from:1,to:5000,metric:row.id}
  const make=(f:'JSON'|'CSV'|'HTML')=>renderReport('Snapshot',f,r,[{...row,name:'=<script>'},{...row,id:'adapter.1.name',value:'Private fixture label'}],[],()=>[])
  assert(!make('JSON').includes('Private fixture label'));assert(!make('HTML').includes('<script>'));assert(make('CSV').includes("'="))
})
import {feed} from '../src/main/monitor/feed'
import {Pipeline} from '../src/main/monitor/pipeline'
import type {SystemMonitor} from '../src/main/system/monitor'
import type {NativeHost} from '../src/main/system/windows'
import {randomUUID} from 'node:crypto'
import {packet} from '../packages/protocol/monitor'
test('monitor pages authorize before pagination, restamp the source and enforce independent history access',()=>{
  const db=new Archive(':memory:'),id=randomUUID()
  const p=new Pipeline(db.device,{} as SystemMonitor,{} as NativeHost)
  const api=feed(p,db,new Map(),()=>[])
  p.hardware.basic({...emptySnapshot(),cpu:50,at:Date.now(),cores:Array(32).fill(20)}, {},12000)
  const basic=(scope:string)=>scope==='telemetry.read'
  const q={section:'CPU' as const,offset:0,seconds:2}
  const page=packet.parse(api.page(id,q,basic))
  assert.equal(page.items.length,10)
  assert(page.items.every(m=>m.device===id&&m.category==='CPU'))
  assert.equal(api.page(id,{...q,section:'Network'},basic).denied,true)
  assert.equal(api.page(id,{...q,section:'Processes'},()=>true).denied,true)
  assert.equal(api.page(id,{...q,section:'Hardware'},()=>true).denied,true)
  assert.equal(api.page(id,{...q,ids:['cpu.load']},basic).total,1)
  const r={metric:'network.down',from:1,to:5000}
  db.save({...db.prefs,remoteHistory:true})
  assert(api.history(id,r,k=>k!=='network.read').denied)
  assert(api.history(id,r,basic).denied)
  assert(!api.history(id,r,()=>true).denied)
  assert(api.page(id,q,()=>false).items.length===0)
  p.close();db.close()
})
import {AlertEngine} from '../src/main/monitor/alerts'
import {rule} from '../src/shared/monitor'
import type {Incident} from '../packages/protocol/monitor'
test('thresholds require sustained observations, latch until recovery and suppress cooldown repetitions',()=>{
  const r=rule.parse({id:randomUUID(),metric:row.id,device:row.device,threshold:80,operator:'above',recovery:60,duration:5,cooldown:30,severity:'Warning',enabled:true,notify:true})
  assert(!rule.safeParse({...r,recovery:90}).success)
  const saved:Incident[]=[],sent:Incident[]=[]
  const engine=new AlertEngine(a=>saved.push(a),a=>sent.push(a))
  engine.configure([r])
  const sample=(at:number,value:number,delay=0)=>engine.sample([r],[{...row,at,value}],at+delay)
  sample(1,85);sample(4001,70);sample(6000,91);sample(11500,95,9000)
  assert.equal(saved.length,0)
  sample(21000,92);sample(26000,88);sample(27000,72)
  assert.equal(saved.length,1)
  engine.action(saved[0].id,'Acknowledged',27000)
  sample(28000,60);sample(30000,91);sample(35000,99)
  assert.deepEqual(saved.map(a=>a.status),['Active','Acknowledged','Recovered'])
  sample(51000,95);sample(56000,80)
  assert.equal(sent.length,3)
  engine.action(saved.at(-1)!.id,'Snoozed',56000);sample(57000,50)
  assert.equal(sent.length,3)
  engine.interrupt()
  engine.sample([r],[{...row,device:'foreign',at:90000,value:99}],90000)
  assert.equal(sent.length,3)
})
import {incremental,expand,type Packet} from '../packages/protocol/monitor'
test('monitor deltas retain unchanged collection times and cannot cross devices or retain removed keys',()=>{
  const base:Packet={device:randomUUID(),at:1000,section:'CPU',total:1,offset:0,denied:false,tasks:[],items:[row],alerts:[]}
  const delta=incremental(base,{...base,at:1200})
  assert.equal(delta.items.length,0)
  assert.equal(expand(base,delta).items[0].at,1000)
  assert.throws(()=>expand({...base,device:randomUUID()},delta))
  assert.equal(incremental(base,{...base,items:[]}).delta,undefined)
})
test('active-page budget expires older samples and retains monitoring preferences',()=>{
  const db=new Archive(':memory:')
  db.save({...db.prefs,budget:16,record:true})
  db.db.prepare("INSERT INTO samples VALUES ('fixture',?,zeroblob(17000000),0,NULL)").run(Date.now()-8640000)
  assert(db.bytes>16*1048576)
  db.cleanup(Date.now())
  assert(db.bytes<16*1048576)
  assert(db.prefs.record)
  db.close()
})
