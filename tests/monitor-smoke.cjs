// Isolated smoke profile. Print only aggregate counts and timings.
const {app,dialog,powerMonitor}=require('electron')
const assert=require('node:assert/strict')
const {setTimeout:wait}=require('node:timers/promises')
const {join}=require('node:path')
const fs=require('node:fs')
module.exports=async function monitor(win,{run,check,click}){
  win.isFocused=()=>true
  const read=(op={type:'read'})=>run('orbit.monitor('+JSON.stringify(op)+')')
  await click('System')
  await check("!!button('CPU')",'monitor tabs')
  const s=await read()
  assert(!s.prefs.processes&&!s.prefs.record)
  await read({type:'save',prefs:{...s.prefs,processes:true,record:true,remoteHistory:true}})
  const start=performance.now()
  await run("button('CPU').click();true")
  await check("!!document.querySelector('.mon-reading')",'component cards')
  const render=Math.round(performance.now()-start)
  await click('Processes')
  await check("!!document.querySelector('.mon tbody tr')",'running processes')
  await wait(2000)
  const a=await read({type:'read',processes:true})
  assert(a.tasks.length)
  await click('History')
  await check("!!document.querySelector('.trace svg')",'chart')
  const sample=[],mem=[]
  app.getAppMetrics()
  for(let i=0;i<12;i++){
    await wait(1000)
    const all=app.getAppMetrics()
    sample.push(all.reduce((n,p)=>n+p.cpu.percentCPUUsage,0))
    mem.push(all.reduce((n,p)=>n+p.memory.workingSetSize/1024,0))
  }
  const range={metric:'cpu.load',from:Date.now()-3600000,to:Date.now()}
  const b=await read({type:'read',range})
  assert(b.points.length&&b.items.some(m=>m.id==='memory.load'&&m.value!=null))
  assert(!b.issue)
  const report={type:'report',range,report:'History',format:'JSON',save:false}
  assert(JSON.parse((await read(report)).preview).rows.length)
  dialog.showSaveDialog=async()=>({filePath:join(app.getPath('userData'),'monitor.pdf')})
  await read({...report,format:'PDF',save:true})
  assert(fs.statSync(join(app.getPath('userData'),'monitor.pdf')).size>100)
  const mean=list=>+(list.reduce((n,x)=>n+x,0)/list.length).toFixed(2)
  console.log('MONITOR',JSON.stringify({renderMs:render,electronCPU:mean(sample),electronWSMiB:mean(mem),processes:a.tasks.length,
    elapsed:Math.round(performance.now()-start),points:b.points.length,activeBytes:b.bytes,live:b.items.filter(m=>m.value!=null).length}))
  powerMonitor.emit('suspend');powerMonitor.emit('resume')
  assert((await read()).events.some(e=>e.message==='System resumed'))
  assert.equal((await read({type:'clear'})).bytes>=0,true)
  assert.equal((await read()).sessions.length,0)
  console.log('PASS · real process list, desktop chart, local history, PDF, simulated resume, confirmed monitoring-only clear')
  win.close()
}
