// Run against a production build. No personal profile, paid calls or device writes.
const fs=require('node:fs')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const child=require('node:child_process')
const {setTimeout:delay}=require('node:timers/promises')
const root=join(__dirname,'..','.cache','smoke')
if(!process.versions.electron){
  fs.mkdirSync(root,{recursive:true})
  const path=fs.mkdtempSync(join(root,'perf-'))
  const env={...process.env,CI:'true',APPDATA:path,LOCALAPPDATA:path,ORBIT_PROFILE:path}
  delete env.ELECTRON_RUN_AS_NODE
  for(const phase of ['fresh','warm']){
    const p=child.spawnSync(require('electron'),[__filename,'--user-data-dir='+path],{stdio:'inherit',windowsHide:true,env:{...env,ORBIT_PHASE:phase},timeout:180000})
    if(p.status!==0)process.exit(1)
  }
  process.exit(0)
}
const {app,globalShortcut,dialog,Notification}=require('electron')
const dir=process.env.ORBIT_PROFILE
assert(dir?.startsWith(join(root,'perf-')))
app.setPath('userData',dir)
app.setPath('sessionData',dir)
app.disableHardwareAcceleration()
app.commandLine.appendSwitch('mute-audio')
globalShortcut.register=()=>false
Notification.isSupported=()=>false
dialog.showMessageBox=async()=>({response:0})
const spawn=child.spawn, samples={sample:[],media:[]}
let helper
child.spawn=function(file,...args){
  const p=spawn.call(this,file,...args)
  if(file.endsWith('Orbit.Windows.exe')){
    helper=p
    const write=p.stdin.write
    p.stdin.write=function(line,...rest){
      const kind=line.toString().trim()
      if(Object.hasOwn(samples,kind)){
        const start=performance.now()
        p.stdout.once('data',()=>samples[kind].push(performance.now()-start))
      }
      return write.call(this,line,...rest)
    }
  }
  return p
}
function native(){
  if(!helper?.pid||helper.exitCode!==null)return [0,0]
  return JSON.parse(child.execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
    '$p=Get-Process -Id '+helper.pid+'; ConvertTo-Json -Compress -InputObject @($p.CPU,$p.WorkingSet64)'],{windowsHide:true,encoding:'utf8'}))
}
const round=n=>+n.toFixed(2)
const mean=a=>a.length?round(a.reduce((s,n)=>s+n,0)/a.length):null
async function measure(label){
  const a=native(),start=performance.now()
  app.getAppMetrics()
  const cpu=[],mem=[]
  for(let i=0;i<5;i++){
    await delay(1000)
    const m=app.getAppMetrics()
    cpu.push(m.reduce((s,p)=>s+p.cpu.percentCPUUsage,0))
    mem.push(m.reduce((s,p)=>s+p.memory.workingSetSize/1024,0))
  }
  const b=native()
  console.log(label,{cpu:round(mean(cpu)+(b[0]-a[0])*100000/(performance.now()-start)/require('os').cpus().length),
    workingSetMiB:round(mean(mem)+(a[1]+b[1])/2097152),helperMiB:round(b[1]/1048576)})
}
async function run(win){
  const evalUI=js=>win.webContents.executeJavaScript(js,true)
  for(let n=0;!await evalUI("!!document.querySelector('.clock-widget time')");n++){assert(n<400);await delay(50)}
  console.log(process.env.ORBIT_PHASE,'Home ms',Math.round(process.uptime()*1000))
  if(process.env.ORBIT_PHASE==='fresh'){
    await delay(2200)
    await measure('visible')
    win.hide()
    await measure('hidden')
    console.log('native first response ms',Object.entries(samples).map(([k,a])=>[k,a.length,mean(a)]))
  }
  win.close()
}
app.once('browser-window-created',(_,win)=>win.webContents.once('did-finish-load',()=>run(win).catch(e=>{console.error(e);app.exit(1)})))
require('../out/main/index.js')
