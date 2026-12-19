// Runs the built app with an isolated profile, mock confirmation dialogs and blocked external writes.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { join } = require('node:path')
const { setTimeout: wait } = require('node:timers/promises')

if (!process.versions.electron) {
  const root = join(__dirname, '..', '.cache', 'smoke')
  fs.mkdirSync(root, { recursive: true })
  const profile = fs.mkdtempSync(join(root, 'assistant-'))
  const env = { ...process.env, APPDATA: profile, LOCALAPPDATA: profile, ORBIT_TEST_PROFILE: profile, CI: 'true' }
  delete env.ELECTRON_RUN_AS_NODE
  const child = require('node:child_process').spawnSync(require('electron'), [__filename, '--user-data-dir=' + profile],
    { env, windowsHide: true, stdio: 'inherit', timeout: 150000 })
  if (child.error) throw child.error
  process.exit(child.status ?? 1)
}

const { app, dialog, globalShortcut, Notification } = require('electron')
const profile = process.env.ORBIT_TEST_PROFILE
assert(profile && profile.startsWith(join(__dirname, '..', '.cache', 'smoke') + require('node:path').sep))
app.setPath('userData', profile)
app.setPath('sessionData', profile)
app.commandLine.appendSwitch('mute-audio')
app.disableHardwareAcceleration()
app.commandLine.appendSwitch('disable-renderer-backgrounding')
Notification.isSupported = () => false
globalShortcut.register = () => false

dialog.showMessageBox = async (_win, options) => ({
  response: options.title === 'ORBIT Assistant' && /^(Create task|Create note|Set reminder|Run workflow)/.test(options.detail) ? 1 : 0
})

async function until(check, name) {
  for (let i = 0; i < 120; i++) {
    if (await check()) return
    await wait(100)
  }
  throw Error('Timed out waiting for ' + name)
}
async function test(win) {
  console.log('Loaded isolated renderer')
  const { safeStorage } = require('electron')
  assert.ok(await safeStorage.isAsyncEncryptionAvailable())
  const marker = 'synthetic test marker'
  const encrypted = await safeStorage.encryptStringAsync(marker)
  assert.ok(!encrypted.includes(marker))
  assert.equal((await safeStorage.decryptStringAsync(encrypted)).result,marker)
  console.log('Windows encryption round trip passed')
  const c = win.webContents
  const run = code => c.executeJavaScript(code,true)
  const errors = []
  c.on('console-message', event => { if (event.level === 'error') errors.push(event.message.slice(0,120)) })
  win.focus()
  await run(`
    window.findButton = label => [...document.querySelectorAll('button')].find(b =>
      b.checkVisibility() && !b.disabled && (b.innerText.trim() === label || b.getAttribute('aria-label') === label))
    window.enter = (s,v) => {
      const input=document.querySelector(s)
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),'value').set.call(input,v)
      input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}))
    }
    true
  `)
  const click = async label => {
    const query = 'findButton(' + JSON.stringify(label) + ')'
    await until(() => run('!!' + query),label)
    await run(query + '.click();true')
    await wait(100)
  }
  console.log('Checking assistant interactions')
  await click('Assistant')
  const config = await run("orbit.assistant({type:'read'})")
  assert.equal(config.state.preferences.history,false)
  assert.equal(config.state.ai.provider,'Off')
  await run("orbit.assistant({type:'preferences',value:{..." + JSON.stringify(config.state.preferences) + ",history:true}})")
  const cmd = async text => {
    await run('enter(".assistant-panel .assistant-composer input",' + JSON.stringify(text) + ');true')
    await click('Preview command')
    await click('Run action')
    await until(() => run("!document.querySelector('.plan') && !!document.querySelector('.conversation article:last-of-type[data-kind=result]')"),text)
  }
  await cmd('Create a task Test report tomorrow')
  await cmd('Create a note QA: draft')
  await cmd('Remind me to test in 30 minutes')
  const data = await run("orbit.productivity({type:'load',legacy:[]})")
  assert(data.workspace.tasks.some(t => t.title === 'Test report'))
  assert(data.notes.some(n => n.title === 'QA'))
  assert(data.workspace.appointments.some(a => a.title === 'test'))
  const restored = await run("orbit.assistant({type:'read'})")
  assert.ok(restored.messages.some(m => m.text.includes('Test report')))
  assert.ok(!restored.messages.some(m => m.text.includes('QA')))
  await click('Clear conversation')
  assert.equal((await run("orbit.assistant({type:'read'})")).messages.length,0)
  const timings = await run(`(async()=>{
    const values=[]
    for(let i=0;i<15;i++){
      const started=performance.now()
      const preview=await orbit.assistant({type:'plan',text:'What time is it?',voice:false})
      const result=await orbit.assistant({type:'execute',token:preview.plan.token})
      if(result.result.status!=='success')throw Error(result.result.message)
      values.push(performance.now()-started)
    }
    return values.sort((a,b)=>a-b)
  })()`)
  console.log('Local plan and execution median / maximum ms',timings[7],timings[14])
  const disabled = await run("orbit.assistant({type:'askAI',text:'time'})")
  assert.equal(disabled.result.status,'error')
  assert.equal((await run("orbit.assistant({type:'read'})")).state.hasKey,false)
  await click('Settings')
  assert(await run("document.body.innerText.includes('Assistant permissions')"))
  await click('Assistant')
  await run("window.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true}));true")
  await until(() => run("!!document.querySelector('[role=combobox]')"),'palette')
  await run("enter('[role=combobox]','Check battery status');true")
  await wait(200)
  await run("document.querySelector('[role=combobox]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));true")
  await until(() => run("!!document.querySelector('.plan')"),'palette preview')
  await click('Cancel')
  await click('Routines')
  await click('Morning Routine')
  await click('Dry run')
  await until(() => run("document.body.innerText.includes('No actions executed')"),'safe dry run')
  await click('Cancel')
  await click('New workflow')
  await run("enter('.builder .key-grid input','Time check');true")
  await wait(150)
  await click('Save workflow')
  await click('Enable')
  await click('Preview Time check')
  await click('Run action')
  await until(() => run("document.body.innerText.includes('Time check · Finished')"),'manual workflow')
  await click('Home')
  await run("enter('[aria-label=\\\"Quick command\\\"]','What is my next deadline?');true")
  await click('Review command')
  await until(() => run("!!document.querySelector('.plan')"),'Home command')
  await click('Cancel')
  assert.equal(errors.length,0,errors.join(' '))
  console.log('PASS · isolated assistant command, permission, productivity and palette workflow')
  win.close()
}
const fail = error => { console.error(error); app.exit(1) }
setTimeout(() => fail(new Error('Timed out')),120000)
app.once('browser-window-created', (_event,window) => {
  window.webContents.once('dom-ready', () => console.log('DOM ready'))
  window.webContents.once('render-process-gone', (_event,details) => fail(new Error(details.reason)))
  window.webContents.once('did-fail-load', (_event,code) => fail(new Error('Page load ' + code)))
  window.webContents.once('did-finish-load', () => test(window).catch(fail))
})
require('../out/main/index.js')
