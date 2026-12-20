// Exercise only a disposable profile. Never request microphone, power, launch or media actions.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { join, sep } = require('node:path')
const { setTimeout: wait } = require('node:timers/promises')
const root = join(__dirname,'..','.cache','smoke')

if (!process.versions.electron) {
  fs.mkdirSync(root,{recursive:true})
  const profile = fs.mkdtempSync(join(root,'personal-'))
  const env = {...process.env, APPDATA:profile, LOCALAPPDATA:profile, ORBIT_TEST_PROFILE:profile, CI:'true'}
  delete env.ELECTRON_RUN_AS_NODE
  delete env.ORBIT_RECOVERY
  for(const phase of ['fresh','restart','bypass','invalid']){
    if(phase==='invalid'){
      const db=new (require('node:sqlite').DatabaseSync)(join(profile,'productivity.sqlite'))
      db.prepare('UPDATE personalization SET body=? WHERE id=1').run(JSON.stringify({version:99}))
      db.close()
    }
    const args=[__filename,'--user-data-dir='+profile]
    if(phase==='bypass')args.push('--orbit-recovery')
    const child=require('node:child_process').spawnSync(require('electron'),args,{
      env:{...env,ORBIT_TEST_PHASE:phase},windowsHide:true,stdio:'inherit',timeout:280000
    })
    if(child.error)throw child.error
    if(child.status!==0)process.exit(child.status??1)
  }
  process.exit(0)
}
const {app,dialog,Notification,globalShortcut}=require('electron')
const profile=process.env.ORBIT_TEST_PROFILE
const phase=process.env.ORBIT_TEST_PHASE
assert(profile?.startsWith(root+sep+'personal-'))
app.setPath('userData',profile)
app.setPath('sessionData',profile)
app.commandLine.appendSwitch('mute-audio')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.disableHardwareAcceleration()
Notification.isSupported=()=>false
globalShortcut.register=()=>false
dialog.showMessageBox=async()=>({response:0})
const file=join(profile,'test.json')
dialog.showSaveDialog=async()=>({filePath:file})
dialog.showOpenDialog=async()=>({filePaths:[file]})

async function test(win){
  const c=win.webContents
  const errors=[]
  c.on('console-message',e=>{if(e.level==='error')errors.push(e.message.slice(0,110))})
  const run=code=>c.executeJavaScript(code,true)
  const check=async (test,name=test)=>{
    for(let n=0;n<140;n++){
      if(await run(test))return
      await wait(100)
    }
    throw Error('Timeout waiting for '+name)
  }
  const ready=label=>'button('+JSON.stringify(label)+')'
  const click=async label=>{
    await check('!!'+ready(label),label)
    await run(ready(label)+'.click();true')
    await wait(60)
  }
  const read=()=>run("orbit.personal({type:'read'})")
  const nav=async name=>{
    await run('go('+JSON.stringify(name)+');true')
    await check('document.querySelector("main").ariaLabel==='+JSON.stringify(name))
  }
  const key=async (keyCode,modifiers=[])=>{
    for(const type of ['keyDown','keyUp'])c.sendInputEvent({type,keyCode,modifiers})
    await wait(110)
  }
  const elapsed=async code=>run('(async()=>{const t=performance.now();'+code+';await frame();return Math.round(performance.now()-t)})()')
  const idle=async()=>{
    app.getAppMetrics()
    const values=[]
    for(let n=0;n<5;n++){
      await wait(1000)
      const list=app.getAppMetrics()
      values.push([list.reduce((s,p)=>s+p.cpu.percentCPUUsage,0),list.reduce((s,p)=>s+p.memory.workingSetSize,0)/1024])
    }
    console.log('Home idle mean summed CPU % / working set MiB',...[0,1].map(i=>+(values.reduce((s,v)=>s+v[i],0)/values.length).toFixed(2)))
  }
  await run(`
    window.nodes=s=>Array.from(document.querySelectorAll(s)).filter(n=>n.checkVisibility())
    window.button=label=>nodes('button').find(b=>!b.disabled&&(b.innerText.trim()===label||b.ariaLabel===label))
    window.go=name=>document.querySelector('#sidebar [aria-label="'+name+'"]').click()
    window.frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))
    window.choose=(s,v)=>{
      const input=nodes(s)[0]
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),'value').set.call(input,v)
      input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}))
    }
    true
  `)
  await check("!!button('Edit dashboard') && !!nodes('.dashboard .tile').length")
  console.log(phase,'process to Home ms',Math.round(process.uptime()*1000))
  win.show()
  win.focus()
  const tasks=()=>run("orbit.productivity({type:'load',legacy:[]}).then(r=>r.workspace.tasks.map(t=>t.title))")
  if(phase!=='fresh'){
    const reply=await read()
    assert.equal(reply.recovered,phase!=='restart')
    assert.equal(reply.value.onboarded,true)
    assert.equal((await tasks())[0],'Kept across workspaces')
    assert.equal(await run("!!button('Start setup')"),false)
    if(phase==='restart'){
      const p=reply.value
      assert.equal(p.look.custom.length,1)
      assert.equal(p.profiles.list.find(w=>w.id===p.profiles.active).name,'Study Workspace')
      assert.equal(p.profiles.list[0].layout.length,8)
    }else{
      assert.equal(reply.value.look.selection,'Orbit Dark')
      await nav('Settings')
      await check("!!button('Reopen setup')")
      if(phase==='invalid'){
        await click('Backup and restore')
        await run('window.confirm=()=>true;true')
        await click('Reset all personalization')
        await check("orbit.personal({type:'read'}).then(r=>!r.recovered)")
        assert.equal((await tasks()).length,1)
      }
    }
    console.log('PASS',phase)
    win.close()
    return
  }
  assert.equal((await read()).value.onboarded,false)
  await click('Start setup')
  await click('Finish setup')
  await check("!button('Start setup')")
  await run("orbit.productivity({type:'load',legacy:[{id:'phase-seven',title:'Kept across workspaces',done:false}]})")
  await idle()
  // Simulate the clock resuming at each boundary without changing Windows time.
  for(const [hour,scene] of [[4,'moonlight'],[5,'sunrise'],[11,'sunrise'],[12,'daylight'],[16,'daylight'],[17,'sunset'],[19,'sunset'],[20,'moonlight']]){
    const background=await run(`(async()=>{
      const ActualDate=window.Date
      try{
        window.Date=class extends ActualDate { getHours(){return ${hour}} }
        document.dispatchEvent(new Event('visibilitychange'))
        await frame()
        return getComputedStyle(nodes('.clock-widget')[0]).backgroundImage
      }finally{
        window.Date=ActualDate
        document.dispatchEvent(new Event('visibilitychange'))
      }
    })()`)
    assert.ok(background.includes('clock-'+scene), 'Clock scene at '+hour)
  }
  await run('document.activeElement.blur();true')
  await key('2',['control'])
  await check("document.querySelector('main').ariaLabel==='Tasks'",'keyboard Tasks')
  await key('Tab')
  assert(await run("document.activeElement!==document.body"))
  await key('K',['control'])
  await check("!!nodes('[role=combobox]').length",'palette')
  await key('Escape')
  await check("!nodes('[role=combobox]').length")
  await nav('Home')
  const editing=await elapsed("button('Edit dashboard').click()")
  await click('Duplicate Focus')
  await click('Cancel')
  assert.equal(await run("nodes('.dashboard>.tile').length"),7)
  await click('Edit dashboard')
  await click('Duplicate Focus')
  await click('Earlier Focus')
  await click('Save layout')
  await check("nodes('.dashboard>.tile').length===8")
  await nav('Settings')
  await check("!!button('Dashboard')")
  const panels=await run(`(async()=>{
    const categories=nodes('nav[aria-label="Settings categories"] button')
    for(const panel of categories){
      panel.click()
      await frame()
      const main=document.querySelector('main')
      if(main.scrollWidth>main.clientWidth+1)throw Error('Settings overflow '+panel.innerText)
    }
    return categories.length
  })()`)
  assert.equal(panels,16)
  await click('Dashboard')
  await click('Study template')
  await click('Save and switch')
  const names=(await read()).value.profiles.list
  assert.equal(names.length,2)
  await nav('Home')
  const select=id=>elapsed("choose('.workspace-picker select',"+JSON.stringify(id)+")")
  const switching=await select(names[0].id)
  assert.equal((await tasks())[0],'Kept across workspaces')
  await nav('Settings')
  await click('Appearance')
  await click('Duplicate theme')
  await click('Save theme')
  await wait(450)
  assert.equal((await read()).value.look.custom.length,1)
  await click('Export theme')
  await check("orbit.personal({type:'read'}).then(r=>!!r.value)")
  await wait(260)
  assert.equal(JSON.parse(fs.readFileSync(file)).format,'orbit-theme')
  await click('Import theme')
  await check("!!button('Save theme')")
  await click('Cancel')
  await click('Backup and restore')
  await click('Export workspace')
  await check("document.body.innerText.includes('Workspace exported.')")
  await click('Preview import')
  await check("!!button('Apply import')")
  await click('Cancel')
  assert.equal((await read()).value.profiles.list.length,2)
  const unsafe=JSON.parse(fs.readFileSync(file))
  unsafe.data.permissions=true
  fs.writeFileSync(file,JSON.stringify(unsafe))
  assert.match((await run("orbit.personal({type:'importConfig'})")).error,/format/)
  await click('Appearance')
  const palettes={'Orbit Dark':'#0C1017','Pure Light':'#EDF0F5',AMOLED:'#000000',Cyberpunk:'#100D1C',Ocean:'#071923',Forest:'#101C16'}
  const times=[],overflow=[]
  let views=0
  for(const [w,h] of [[1024,640],[1280,800],[1920,1080]]){
    win.setContentSize(w,h)
    await wait(300)
    console.log('Viewport',await run('[innerWidth,innerHeight]'))
    for(const [name,color] of Object.entries(palettes)){
      await check('!!'+ready(name))
      times.push(await elapsed(ready(name)+'.click()'))
      assert.equal(await run("document.documentElement.style.getPropertyValue('--color-base-bg').trim().toUpperCase()"),color)
      if(name==='Pure Light'&&w===1024)fs.writeFileSync(join(profile,'appearance.png'),(await c.capturePage()).toPNG())
      const result=await run(`(async()=>{
        const pages=nodes('#sidebar .nav-item').map(b=>b.ariaLabel)
        const problems=[]
        for(const page of pages){
          go(page)
          await frame()
          const m=document.querySelector('main')
          if(m.ariaLabel!==page||!m.innerText.trim())throw Error('Missing '+page)
          if(m.scrollWidth>m.clientWidth+1)problems.push([page,m.scrollWidth-m.clientWidth])
          if(page==='Home'){
            const rects=nodes('.dashboard>.tile').map(el=>el.getBoundingClientRect())
            if(rects.length!==8||rects.some((a,i)=>rects.slice(i+1).some(b=>a.x<b.right-1&&b.x<a.right-1&&a.y<b.bottom-1&&b.y<a.bottom-1)))throw Error('Dashboard grid')
          }
        }
        return {count:pages.length,problems}
      })()`)
      assert.equal(result.count,15)
      views+=result.count
      overflow.push(...result.problems.map(p=>[w,name,...p]))
      await click('Appearance')
    }
  }
  times.sort((a,b)=>a-b)
  console.log('Views',views,'theme ms (median, max)',times[9],times.at(-1),'edit dashboard ms',editing,'switch workspace ms',switching)
  assert.deepEqual(overflow,[])
  win.setContentSize(1024,640)
  await click('Accessibility')
  await run("choose('.preferences input[type=range]','150');true")
  await wait(300)
  assert.equal(await run("getComputedStyle(document.documentElement).fontSize"),'24px')
  await run("nodes('.preferences input[type=checkbox]').forEach(el=>el.click());true")
  await wait(300)
  assert.equal(await run("document.documentElement.dataset.contrast"),'true')
  await nav('Home')
  assert.equal(await run("getComputedStyle(nodes('.clock-widget')[0]).backgroundImage"),'none')
  assert.equal(await run("document.querySelector('main').scrollWidth-document.querySelector('main').clientWidth"),0)
  await nav('Settings')
  await click('Accessibility')
  await run("nodes('.preferences input[type=checkbox]').forEach(el=>el.click());true")
  await wait(120)
  await run("choose('.preferences input[type=range]','100');true")
  await wait(350)
  await select(names[1].id)
  await wait(400)
  assert.deepEqual(errors,[])
  console.log('PASS keyboard, onboarding, customization, import, layout, switching and route matrix')
  win.close()
}
const fail=e=>{console.error(e);app.exit(1)}
setTimeout(()=>fail(Error('UI timeout')),260000)
app.once('browser-window-created',(_event,win)=>{
  win.webContents.once('did-finish-load',()=>test(win).catch(fail))
  win.webContents.once('render-process-gone',()=>fail(Error('Renderer stopped')))
})
require('../out/main/index.js')
