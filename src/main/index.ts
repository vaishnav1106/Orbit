import { app, BrowserWindow, dialog, protocol, session } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { channels } from '../shared/ipc'
import { SystemMonitor } from './system/monitor'
import { PowerService, performPower } from './system/power'
import { WindowsHost } from './system/windows'
import { bindSystemIpc } from './system/ipc'
import { bindProductivity } from './productivity/ipc'
import { bindMedia } from './media/ipc'
import { AssistantService } from './assistant/service'

import { bindPreferences } from './personal/settings'

declare const __WINDOWS_HELPER_SHA256__: string

protocol.registerSchemesAsPrivileged([{ scheme: 'orbit-media', privileges: {
  standard: true, secure: true, stream: true, corsEnabled: true, supportFetchAPI: true
} }])

function getRendererUrl(): string {
  if (import.meta.env.DEV && process.env.ELECTRON_RENDERER_URL) {
    const url = new URL(process.env.ELECTRON_RENDERER_URL)
    if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1') {
      throw new Error('Expected a local Vite server')
    }
    return url.href
  }

  return pathToFileURL(join(__dirname, '../renderer/index.html')).href
}

async function createWindow(): Promise<void> {
  const rendererUrl = getRendererUrl()
  const window = new BrowserWindow({
    title: 'ORBIT Control Center',
    width: 1280,
    height: 800,
    minWidth: 460,
    minHeight: 380,
    backgroundColor: '#0C1017',
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  window.removeMenu()
  const contents = window.webContents
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  contents.on('will-navigate', (event) => event.preventDefault())
  contents.on('will-redirect', (event) => event.preventDefault())

  const host = new WindowsHost(__WINDOWS_HELPER_SHA256__)
  let personal:ReturnType<typeof bindPreferences>|undefined
  const monitor = new SystemMonitor(host, (snapshot) => {
    if (!contents.isDestroyed() && contents.getURL() === rendererUrl) {
      contents.send(channels.update, snapshot)
      personal?.notices.sample(snapshot)
    }
  }, () => window.isMinimized() || !window.isVisible())
  const power = new PowerService(
    async (options) => (await dialog.showMessageBox(window, options)).response,
    (action) => window.isDestroyed() ? Promise.resolve(false) : performPower(action, host)
  )
  bindSystemIpc(window, rendererUrl, monitor, power, () => app.getVersion())
  const db = bindProductivity(window, rendererUrl,()=>personal?.notices)
  if (db) personal=bindPreferences(window,rendererUrl,db)
  monitor.performance=()=>personal?.get().options.performance??'Balanced'
  const mixer = bindMedia(window, rendererUrl, host, db?.db)
  if (db) new AssistantService(window, rendererUrl, db, monitor, power, mixer, host,()=>personal?.notices.publish('Automation','Workflow finished','Review the workflow result in Assistant.'))
  const refresh = () => monitor.refresh()
  window.on('restore', refresh)
  window.on('show', refresh)
  window.once('closed', () => {
    window.off('restore', refresh)
    window.off('show', refresh)
    monitor.stop()
  })

  window.once('ready-to-show', () => window.show())
  await window.loadURL(rendererUrl)
  if (!window.isDestroyed()) monitor.start()
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionCheckHandler(() => false)
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, respond) => respond(false))
  return createWindow()
}).catch((error) => {
  console.error('ORBIT failed to start', error)
  app.exit(1)
})

app.on('window-all-closed', () => app.quit())
