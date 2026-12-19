// Runs the built app with an isolated profile, a silent fixture and no real shortcuts.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { join } = require('node:path')
const { setTimeout: wait } = require('node:timers/promises')

if (!process.versions.electron) {
  const root = join(__dirname, '..', '.cache', 'smoke')
  fs.mkdirSync(root, { recursive: true })
  const profile = fs.mkdtempSync(join(root, 'media-'))
  const env = { ...process.env, APPDATA: profile, LOCALAPPDATA: profile, ORBIT_TEST_PROFILE: profile, CI: 'true' }
  delete env.ELECTRON_RUN_AS_NODE
  const child = require('node:child_process').spawnSync(require('electron'), [__filename, '--user-data-dir=' + profile],
    { env, windowsHide: true, stdio: 'inherit', timeout: 150000 })
  if (child.error) throw child.error
  process.exit(child.status ?? 1)
}

const { app, BrowserWindow, dialog, globalShortcut, Notification } = require('electron')
const profile = process.env.ORBIT_TEST_PROFILE
assert(profile && profile.startsWith(join(__dirname, '..', '.cache', 'smoke') + require('node:path').sep))
app.setPath('userData', profile)
app.setPath('sessionData', profile)
app.commandLine.appendSwitch('mute-audio')
app.disableHardwareAcceleration()
app.commandLine.appendSwitch('disable-renderer-backgrounding')
Notification.isSupported = () => false
globalShortcut.register = () => false
dialog.showMessageBox = async () => ({ response: 0 })

const file = join(profile, 'Silence.wav')
const data = Buffer.alloc(44 + 8000 * 2 * 90)
data.write('RIFF')
data.writeUInt32LE(data.length - 8, 4)
data.write('WAVEfmt ', 8)
data.writeUInt32LE(16, 16)
data.writeUInt16LE(1, 20)
data.writeUInt16LE(1, 22)
data.writeUInt32LE(8000, 24)
data.writeUInt32LE(16000, 28)
data.writeUInt16LE(2, 32)
data.writeUInt16LE(16, 34)
data.write('data', 36)
data.writeUInt32LE(data.length - 44, 40)
fs.writeFileSync(file, data, { flag: 'wx' })
dialog.showOpenDialog = async () => ({ filePaths: [file, file], canceled: false })

async function until(check, label) {
  for (let i = 0; i < 100; i++) {
    if (await check()) return
    await wait(150)
  }
  throw new Error('Timed out waiting for ' + label)
}

async function test(win) {
  const c = win.webContents
  const execute = code => c.executeJavaScript(code, true)
  const prefs = c.getLastWebPreferences()
  assert(prefs.contextIsolation && prefs.sandbox && !prefs.nodeIntegration)
  win.focus()
  await execute(`
    window.button = name => [...document.querySelectorAll('button')].find(b =>
      b.checkVisibility() && !b.disabled && (b.innerText.trim() === name || b.getAttribute('aria-label') === name))
    const originalPlay = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      window.testAudio = this
      return originalPlay.call(this)
    }
    true
  `)
  async function click(name) {
    const text = JSON.stringify(name)
    await until(() => execute('!!button(' + text + ')'), name)
    await execute('button(' + text + ').click(); true')
  }
  await click('Music')
  await click('Library')
  await click('Add files')
  await until(() => execute("!!button('Play Silence')"), 'track import')
  const library = await execute("orbit.library({type:'list'})")
  assert.equal(library.tracks.length, 1)
  assert.equal(library.tracks[0].duration, 90)
  assert(!('path' in library.tracks[0]))
  await click('Play Silence')
  await click('Now playing')
  await until(() => execute('window.testAudio?.currentTime > 0'), 'local playback')
  await execute('testAudio.currentTime = 28; true')
  await until(() => execute('testAudio.currentTime > 28.05'), 'seek')
  assert(await execute("document.querySelector('.record-face').innerText.includes('ORBIT local')"))
  await click('Pause media')
  await until(() => execute('testAudio.paused'), 'pause')
  await click('Mini player')
  const getMini = () => BrowserWindow.getAllWindows().find(w => w !== win)
  await until(() => getMini()?.isVisible(), 'mini player')
  const mini = getMini()
  const miniRun = code => mini.webContents.executeJavaScript(code, true)
  await until(() => miniRun("document.body.innerText.includes('Silence')"), 'mini snapshot')
  await until(() => miniRun("document.documentElement.style.getPropertyValue('--color-base-bg')==='#0C1017'"), 'mini theme')
  assert.deepEqual(await miniRun('Object.keys(orbit).sort()'), ['mini','onMini'])
  await miniRun("document.querySelector('[aria-label=Play]').click();true")
  await until(() => execute('!testAudio.paused'), 'mini resume')
  await click('Pause media')
  await until(() => miniRun("!!document.querySelector('[aria-label=Play]')"), 'synchronized pause')
  mini.close()
  assert.equal(await execute("orbit.history({type:'read'}).then(s=>s.total)"), 0)
  console.log('PASS · isolated local media, file import, seek, privacy and mini synchronization')
  win.close()
}

const fail = error => { console.error(error); app.exit(1) }
setTimeout(() => fail(new Error('Media smoke test timed out')), 120000)
app.once('browser-window-created', (_event, window) => {
  window.webContents.once('did-finish-load', () => test(window).catch(fail))
})
require('../out/main/index.js')
