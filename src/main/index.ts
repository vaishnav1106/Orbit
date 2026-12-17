import { app, BrowserWindow, session } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { getVersionChannel } from '../shared/ipc'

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

  // Scope the handler to this window and its original top-level document.
  contents.ipc.handle(getVersionChannel, ({ senderFrame }) => {
    if (senderFrame !== contents.mainFrame || senderFrame.url !== rendererUrl) {
      throw new Error('Unexpected IPC sender')
    }
    return app.getVersion()
  })

  window.once('ready-to-show', () => window.show())
  await window.loadURL(rendererUrl)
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
