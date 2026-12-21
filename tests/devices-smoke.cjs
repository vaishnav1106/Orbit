// Isolated desktop and secure loopback web profiles. Real WebRTC, storage and offline service worker.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {join,extname,sep,resolve}=require('node:path')
const {setTimeout:wait}=require('node:timers/promises')
const root=join(__dirname,'..','.cache','smoke')
if(!process.versions.electron){
  fs.mkdirSync(root,{recursive:true})
  const test=fs.mkdtempSync(join(root,'devices-'))
  const env={...process.env,ORBIT_MONITOR:process.argv.includes('--monitor')?'yes':'no',ORBIT_BENCH:process.argv.includes('--connect-performance')?'yes':'no',APPDATA:test,LOCALAPPDATA:test,ORBIT_TEST_PROFILE:test,CI:'true'}
  delete env.ELECTRON_RUN_AS_NODE
  const result=require('node:child_process').spawnSync(require('electron'),[__filename,'--user-data-dir='+test],
    {env,windowsHide:true,stdio:'inherit',timeout:195000})
  if(result.error)throw result.error
  process.exit(result.status??1)
}
const {app,BrowserWindow,dialog,Notification,globalShortcut}=require('electron')
const profile=process.env.ORBIT_TEST_PROFILE
assert(profile?.startsWith(join(root,'devices-')))
app.setPath('userData',profile)
app.setPath('sessionData',profile)
app.disableHardwareAcceleration()
app.commandLine.appendSwitch('mute-audio')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
globalShortcut.register=()=>false
Notification.isSupported=()=>false
dialog.showMessageBox=async()=>({response:0})
const folder=join(__dirname,'..','out','mobile')
const server=require('node:http').createServer((req,res)=>{
  const path=resolve(folder,req.url==='/'?'index.html':req.url.slice(1))
  if(!path.startsWith(folder+sep)||!fs.existsSync(path)||!fs.statSync(path).isFile()){
    res.writeHead(404);res.end();return
  }
  const mime={'.js':'text/javascript','.html':'text/html','.wasm':'application/wasm','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp'}
  res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'})
  fs.createReadStream(path).pipe(res)
})
async function browser(window){
  const w=window.webContents
  const run=code=>w.executeJavaScript(code,true)
  const check=async(code,label)=>{
    for(let i=0;i<240;i++){
      if(await run(code))return
      await wait(125)
    }
    const err=await run("document.querySelector('[role=alert]')?.textContent||[...document.querySelectorAll('.devices [role=status]')].map(n=>n.textContent).join(' ')||document.querySelector('h2')?.textContent")
    throw Error('Timeout '+label+' · '+err)
  }
  const setup=()=>run(`
    window.button=s=>[...document.querySelectorAll('button')].find(b=>b.checkVisibility()&&(b.textContent.trim()===s||b.ariaLabel===s)&&!b.disabled)
    window.fill=(sel,v)=>{
      const el=document.querySelector(sel)
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,v)
      el.dispatchEvent(new Event('input',{bubbles:true}))
    };true`)
  const click=async label=>{
    const code='button('+JSON.stringify(label)+')'
    await check('!!'+code,label)
    await run(code+'.click();true')
    await wait(160)
  }
  await setup()
  return {check,run,click,setup,w}
}
async function test(desktop){
  if(process.env.ORBIT_MONITOR==='yes')return require('./monitor-smoke.cjs')(desktop,await browser(desktop))
  if(process.env.ORBIT_BENCH==='yes')return require('./connect-performance.cjs')(desktop,(await browser(desktop)).run)
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  const base='http://127.0.0.1:'+server.address().port+'/'
  const laptop=await browser(desktop)
  await laptop.click('Devices')
  await require('./connect-smoke.cjs')(desktop,laptop,profile)
  await laptop.click('Quick share')
  const phone=new BrowserWindow({width:390,height:844,useContentSize:true,show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}})
  phone.webContents.on('console-message',e=>{if(e.level==='error')console.log('Web app error',e.message.slice(0,160))})
  await phone.loadURL(base)
  const mobile=await browser(phone)
  await mobile.check("!!button('Tasks')",'mobile initialization')
  await mobile.check("!!document.querySelector('.clock-widget')",'initial Home')
  await wait(1200)
  fs.writeFileSync(join(profile,'mobile.png'),(await phone.webContents.capturePage(undefined,{stayHidden:true})).toPNG())
  for(const page of ['Home','Tasks','Notes','More','Calendar','More','Focus','More','Habits','More','Routines','More','Insights','More','Music','More','Appearance','More','Reminders','Devices']){
    await mobile.click(page)
    await mobile.check('document.querySelector("main").ariaLabel==='+JSON.stringify(page),page)
    const overflow=await mobile.run("document.querySelector('main').scrollWidth-document.querySelector('main').clientWidth")
    assert(overflow<=1,page+' overflow '+overflow)
  }
  await mobile.check("document.body.innerText.includes('Offline ready')",'offline cache')
  await laptop.click('Create invitation')
  async function exchange(from,to){
    await from.check("!!document.querySelector('.pair-code textarea')",'pairing code')
    const text=await from.run("document.querySelector('.pair-code textarea').value")
    assert(text.startsWith('ORBIT1.'))
    if(from===laptop){
      const image=await from.run(`(async()=>{
        const qr=document.querySelector('.pair-code img')
        await qr.decode()
        const canvas=document.createElement('canvas')
        canvas.width=canvas.height=1240
        canvas.getContext('2d').drawImage(qr,0,0,1240,1240)
        return canvas.toDataURL()
      })()`)
      await to.run(`(async()=>{
        const qr=new File([await (await fetchImage()).arrayBuffer()],'qr.png',{type:'image/png'})
        function fetchImage(){return new Response(Uint8Array.from(atob('${image.split(',')[1]}'),c=>c.charCodeAt(0)))}
        const list=new DataTransfer()
        list.items.add(qr)
        const el=document.querySelector('.devices input[type=file]')
        el.files=list.files
        el.dispatchEvent(new Event('change',{bubbles:true}))
        return true
      })()`)
      await to.check("!!button('Join device')",'QR import')
      assert.equal(await to.run("document.querySelector('[aria-label=\"Other device code\"]').value=== "+JSON.stringify(text)),true)
      return
    }
    await to.run("fill('[aria-label=\"Other device code\"]',"+JSON.stringify(text)+");true")
  }
  await exchange(laptop,mobile)
  await mobile.click('Join device')
  await exchange(mobile,laptop)
  await laptop.click('Connect reply')
  for(const side of [laptop,mobile])await side.check("!!button('Codes match · approve')",'connection')
  const readCode=s=>s.run("document.querySelector('.devices strong').textContent")
  assert.equal(await readCode(laptop),await readCode(mobile))
  await mobile.click('Codes match · approve')
  assert.equal(await mobile.run("!!button('Start focus')"),false)
  await laptop.click('Codes match · approve')
  await mobile.check("!!button('Start focus')",'status')
  const running=()=>laptop.run("orbit.productivity({type:'load',legacy:[]}).then(v=>v.workspace.timer.since!==null)")
  await mobile.click('Start focus')
  await laptop.click('Decline')
  await mobile.check("document.body.innerText.includes('Declined')",'decline')
  assert.equal(await running(),false)
  for(const op of ['Start focus','Pause focus']){
    await mobile.click(op)
    await laptop.click('Allow once')
    await mobile.check("document.body.innerText.includes('Approved')",op)
    assert.equal(await running(),op==='Start focus')
  }
  await mobile.run("fill('[aria-label=\"Task for host\"]','Device test');true")
  await mobile.click('Request task')
  await laptop.check("!!button('Allow once')",'task approval')
  const count=()=>laptop.run("orbit.productivity({type:'load',legacy:[]}).then(v=>v.workspace.tasks.length)")
  assert.equal(await count(),0)
  await laptop.click('Allow once')
  await mobile.check("document.body.innerText.includes('Device test')",'approved task')
  assert.equal(await count(),1)
  await mobile.run(`const list=new DataTransfer();list.items.add(new File(['Hello'],'Example.txt'));const el=document.querySelector('.devices input[type=file]');el.files=list.files;el.dispatchEvent(new Event('change',{bubbles:true}));true`)
  await laptop.click('Receive file')
  await laptop.check("!!button('Save Example.txt')",'file transfer')
  await mobile.click('Disconnect')
  await laptop.check("!!button('Create invitation')",'session close')
  await mobile.click('More')
  await mobile.click('Assistant')
  await mobile.run("window.confirm=()=>true;fill('[aria-label=\"Local command\"]','Add task Mobile persistence');true")
  await mobile.click('Run local command')
  await mobile.check("document.body.innerText.includes('Added to Tasks')",'local task')
  await mobile.click('Home')
  await mobile.check("document.querySelector('main').ariaLabel==='Home' && !!document.querySelector('.clock-widget')",'Home visible')

  server.close()
  server.closeAllConnections()
  await phone.loadURL(base)
  await mobile.setup()
  await mobile.check("document.body.innerText.includes('Mobile persistence')",'offline reload')
  console.log('PASS · mobile layout, two-party approval, real WebRTC, QR import, declined and approved focus, task, file and offline reload')
  phone.destroy()
  desktop.close()
}
const fail=e=>{console.error(e);app.exit(1)}
setTimeout(()=>fail(Error('Timeout')),185000)
app.once('browser-window-created',(_,win)=>win.webContents.once('did-finish-load',()=>test(win).catch(fail)))
require('../out/main/index.js')
