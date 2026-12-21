import { app, BrowserWindow, dialog, protocol, session } from 'electron'
import { configureLogs,log } from './release/log'
import { bindRelease,portable,restart,selectBackup } from './release/service'
import { restoreClosed } from './release/backups'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { channels } from '../shared/ipc'
import { SystemMonitor } from './system/monitor'
import { PowerService, performPower } from './system/power'
import { WindowsHost } from './system/windows'
import { bindSystemIpc } from './system/ipc'
import { bindProductivity } from './productivity/ipc'
import { bindMonitoring } from './monitor/service'
import { bindConnect } from './connect/desktop'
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

app.setAppUserModelId('com.orbit.controlcenter')
const logs=()=>join(app.getPath('userData'),'diagnostics')
let primary:BrowserWindow|undefined
async function createWindow(): Promise<void> {
  const rendererUrl = getRendererUrl()
  const window = new BrowserWindow({
    title: 'ORBIT Control Center',
    icon: app.isPackaged ? join(process.resourcesPath,'icon.png') : join(app.getAppPath(),'build/icon.png'),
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

  primary=window
  window.removeMenu()
  const contents = window.webContents
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))
  contents.on('will-navigate', (event) => event.preventDefault())
  contents.on('will-redirect', (event) => event.preventDefault())

  contents.on('render-process-gone',async()=>{
    log('renderer','error')
    if(window.isDestroyed())return
    const choice=await dialog.showMessageBox(window,{type:'error',message:'The workspace stopped responding.',
      detail:'Unsaved changes may have been lost. Reopen the workspace or restart with default appearance.',
      buttons:['Quit','Reload','Recovery'],cancelId:0,defaultId:1})
    if(choice.response===1&&!window.isDestroyed())contents.reload()
    else if(choice.response===2)restart(true)
    else app.quit()
  })
  const host = new WindowsHost(__WINDOWS_HELPER_SHA256__)
  let personal:ReturnType<typeof bindPreferences>|undefined
  let monitoring = () => false
  const monitor = new SystemMonitor(host, (snapshot) => {
    if (!contents.isDestroyed() && contents.getURL() === rendererUrl) {
      contents.send(channels.update, snapshot)
      personal?.notices.sample(snapshot)
    }
  }, () => !monitoring() && (window.isMinimized() || !window.isVisible()))
  const power = new PowerService(
    async (options) => (await dialog.showMessageBox(window, options)).response,
    (action) => window.isDestroyed() ? Promise.resolve(false) : performPower(action, host)
  )
  bindSystemIpc(window, rendererUrl, monitor, power, () => app.getVersion())
  const db = bindProductivity(window, rendererUrl,()=>personal?.notices)
  if(!db)throw Error('Workspace unavailable')
  bindRelease(window,rendererUrl,db.db,logs())
  personal=bindPreferences(window,rendererUrl,db)
  monitor.performance=()=>personal?.get().options.performance??'Balanced'
  const { mixer, sessions } = bindMedia(window, rendererUrl, host, db?.db)
  const hub=bindMonitoring(window,rendererUrl,monitor,new WindowsHost(__WINDOWS_HELPER_SHA256__),
    (title,body)=>personal?.notices.publish('System',title,body))
  monitoring = bindConnect(window, rendererUrl, monitor, sessions,hub)
  new AssistantService(window, rendererUrl, db, monitor, power, mixer, host,()=>personal?.notices.publish('Automation','Workflow finished','Review the workflow result in Assistant.'))
  const refresh = () => monitor.refresh()
  window.on('restore', refresh)
  window.on('show', refresh)
  window.once('closed', () => {
    window.off('restore', refresh)
    window.off('show', refresh)
    monitor.stop()
    hub.close()
  })

  window.once('ready-to-show', () => window.show())
  await window.loadURL(rendererUrl)
  if (!window.isDestroyed()) monitor.start()
  log('initialization')
}

if(portable&&app.isPackaged){
  const portableDir=join(app.getPath('userData'),'Portable')
  app.setPath('userData',portableDir)
  app.setPath('sessionData',portableDir)
}
if(!app.requestSingleInstanceLock()){
  app.quit()
}else{
  configureLogs(logs())
  log('startup')
  process.on('uncaughtExceptionMonitor',err=>log('unhandled','error',err))
  process.on('unhandledRejection',err=>log('unhandled','error',err))
  app.on('second-instance',()=>{
    if(!primary||primary.isDestroyed())return
    if(primary.isMinimized())primary.restore()
    primary.show()
    primary.focus()
  })
  app.whenReady().then(() => {
    session.defaultSession.setPermissionCheckHandler(() => false)
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, respond) => respond(false))
    return createWindow()
  }).catch(async error=>{
    log('initialization','error',error)
    const result=await dialog.showMessageBox({type:'error',message:'ORBIT could not open your workspace.',
      detail:'Check local storage, permissions and the database version. Recovery bypasses appearance settings. No data is automatically erased.',
      buttons:['Quit','Open logs','Recovery','Restore private backup'],cancelId:0,defaultId:0})
    if(result.response===1)await import('electron').then(e=>e.shell.openPath(logs()))
    if(result.response===2)return restart(true)
    if(result.response===3)try{
      const file=await selectBackup()
      if(file){
        app.once('will-quit',()=>{
          try{restoreClosed(app.getPath('userData'),file)}
          catch{dialog.showErrorBox('Restore failed','Keep the original database and inspect its permissions.')}
        })
        return restart()
      }
    }catch{dialog.showErrorBox('Restore failed','Choose a compatible private snapshot.')}
    app.quit()
  })
  app.on('will-quit',()=>log('shutdown'))
  app.on('window-all-closed', () => app.quit())
}
