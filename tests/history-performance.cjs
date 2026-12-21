const {Archive}=require('../.cache/tests/src/main/monitor/history')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {join}=require('node:path')
const dir=fs.mkdtempSync(join(__dirname,'../.cache/monitor-'))
const path=join(dir,'fixture.sqlite')
const db=new Archive(path)
const metrics=Array.from({length:48},(_,i)=>({version:1,id:'demo.'+i,component:'demo',device:db.device,
  name:'Load',category:'CPU',unit:'%',quality:'derived',state:'available',ttl:15000,source:'synthetic'}))
const end=Date.now(),start=end-3600000
db.save({...db.prefs,budget:16,record:true})
const base=db.bytes,times=[]
for(let i=0;i<360;i++){
  const at=start+10000*i
  const before=performance.now()
  db.record(metrics.map((m,k)=>({...m,at,value:(k+i)%100})),at)
  times.push(performance.now()-before)
}
times.sort((a,b)=>a-b)
assert(!db.issue)
const range={from:start,to:end,metric:metrics[0].id}
assert.equal(db.range(range).reduce((s,b)=>s+b.count,0),360)
db.db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
console.log('SYNTHETIC 48 gauges · 360 batches',JSON.stringify({base,used:db.bytes,file:fs.statSync(path).size,meanMs:times.reduce((x,y)=>x+y)/360,p95Ms:times[341]}))
db.close()
const reopened=new Archive(path)
assert.equal(reopened.device,db.device)
assert.equal(reopened.prefs.record,true)
assert.equal(reopened.range(range).length>0,true)
reopened.cleanup(end+366*86400000)
assert.equal(reopened.range(range).length,0)
reopened.close()
