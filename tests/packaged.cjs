// Exercise the real executables without a debugging port or privileged test IPC.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const {resolve,join} = require('node:path')
const {spawn,execFileSync} = require('node:child_process')
const {once} = require('node:events')
const {DatabaseSync} = require('node:sqlite')
const {setTimeout:delay} = require('node:timers/promises')
const {version} = require('../package.json')
const root = resolve('.cache/smoke')
fs.mkdirSync(root,{recursive:true})
const dir = fs.mkdtempSync(join(root,'packed-'))
const env = {...process.env,APPDATA:dir,LOCALAPPDATA:dir,TEMP:dir,TMP:dir,CI:'true'}
for (const key of ['ELECTRON_RUN_AS_NODE','PORTABLE_EXECUTABLE_FILE','ELECTRON_RENDERER_URL']) delete env[key]
function ps(source) {
  return execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',source],
    {env,windowsHide:true,encoding:'utf8',timeout:100000}).trim()
}
async function launch(portable, iteration) {
  const profile = portable ? join(dir,'Portable') : dir
  const launcher = resolve(portable ? 'release/ORBIT-Portable-'+version+'-x64.exe' : 'release/win-unpacked/ORBIT.exe')
  const log = join(profile,'diagnostics','orbit.log')
  const file = join(profile,'productivity.sqlite')
  const start = Date.now()
  const child = spawn(launcher,['--user-data-dir='+dir,'--mute-audio'],{env,windowsHide:true,stdio:'ignore'})
  const done = once(child,'exit')
  const logs = () => fs.existsSync(log) ? fs.readFileSync(log,'utf8').trim().split('\n').map(l=>JSON.parse(l)) : []
  const observed = () => logs().filter(r=>r.event==='initialization'&&r.level==='info').length
  while(child.exitCode===null && observed()<iteration && Date.now()-start<135000) await delay(500)
  if(!portable && iteration===1 && observed()===1){
    const duplicate=spawn(launcher,['--user-data-dir='+dir,'--mute-audio'],{env,windowsHide:true,stdio:'ignore'})
    const [code]=await Promise.race([once(duplicate,'exit'),delay(45000,null,{ref:false}).then(()=>{throw Error('Duplicate instance timeout')})])
    assert.equal(code,0)
    assert.equal(observed(),1)
    console.log('PASS single instance lock')
  }
  // Inspect and close only our own process tree.
  const target = portable
    ? "Get-CimInstance Win32_Process -Filter \"ParentProcessId="+child.pid+" AND Name='ORBIT.exe'\" | Select-Object -First 1 -ExpandProperty ProcessId"
    : String(child.pid)
  const stats = ps(`
    $procId = ${target}
    if (!$procId) { throw 'Missing ORBIT process' }
    & .\\tests\\close-window.ps1 -ProcessId $procId
  `)
  const info = JSON.parse(stats)
  if(!info.closed)child.unref()
  assert.equal(info.closed,true)
  const [status] = await Promise.race([done,delay(35000,null,{ref:false}).then(()=>{throw Error('Exit timeout')})])
  assert.equal(status,0)
  assert.equal(observed(),iteration)
  assert.ok(info.helper,'Native helper process')
  assert(!ps('Get-Process -Id '+info.helper+' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name; exit 0'))
  assert.equal(logs().at(-1).event,'shutdown')
  assert.ok(!logs().some(item=>item.level==='error'))
  const db = new DatabaseSync(file,{readOnly:true})
  try {
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.equal(db.prepare('PRAGMA user_version').get().user_version,4)
    assert.ok(db.prepare("SELECT body FROM personalization_device WHERE key='bounds'").get())
    assert.equal(db.prepare("SELECT count(*) AS n FROM imported").get().n,iteration-1)
  } finally { db.close() }
  if (!portable && iteration===1) {
    const seed = new DatabaseSync(file)
    seed.prepare('INSERT INTO imported VALUES (?)').run('persistence-marker')
    seed.close()
  }
  console.log('PASS',portable?'Portable':'Unpacked',iteration,'window, native process, shutdown, schema and profile',Date.now()-start,'ms')
}
async function test(){
  await launch(false,1)
  await launch(false,2)
  if(!process.argv.includes('--unpacked'))await launch(true,1)
}
test().catch(error=>{console.error(error);process.exitCode=1})
