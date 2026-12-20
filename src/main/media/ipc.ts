import { powerMonitor, shell, type BrowserWindow } from 'electron'
import { MediaHistory } from './history'
import { Mixer } from './mixer'
import { channels } from '../../shared/ipc'
import type { WindowsHost } from '../system/windows'
import { MediaSessions } from './sessions'
import type { DatabaseSync } from 'node:sqlite'
import { MediaLibrary } from './library'
import { bindLocal } from './local'
import { bindCenter } from './center'

export function register(window: BrowserWindow, url: string) {
  const contents = window.webContents
  return (channel: string, count: number, handler: (value: unknown) => unknown) => {
    contents.ipc.handle(channel, (event, ...args: unknown[]) => {
      if (event.sender !== contents || !event.senderFrame || event.senderFrame !== contents.mainFrame ||
        event.senderFrame.url !== url || args.length !== count) throw new Error('Invalid ORBIT media request')
      return handler(args[0])
    })
  }
}

export function bindMedia(window: BrowserWindow, url: string, host: WindowsHost, db?: DatabaseSync) {
  const bind = register(window, url)
  const library = db && new MediaLibrary(db)
  if (library) {
    bindLocal(window, bind, library)
    const history = new MediaHistory(library)
    bind(channels.history, 1, input => history.handle(input))
    const stop = () => { try { history.stop() } catch { /* Storage may be unavailable at shutdown. */ } }
    powerMonitor.on('suspend', stop)
    window.on('close',event=>{if(!event.defaultPrevented)stop()})
    window.webContents.on('did-start-loading', stop)
    window.once('closed', () => powerMonitor.off('suspend', stop))
  }
  const mixer = new Mixer(host)
  bind(channels.mixer, 1, value => mixer.handle(value))
  bind(channels.soundSettings, 0, () => window.isFocused() && process.platform === 'win32'
    ? shell.openExternal('ms-settings:sound').then(() => true, () => false) : false)
  const send = (channel: string, value: unknown) => {
    const contents = window.webContents
    if (!window.isDestroyed() && !contents.isDestroyed() && contents.getURL() === url) contents.send(channel, value)
  }
  const service = new MediaSessions(host, value => send(channels.sessionsChanged, value),
    () => window.isMinimized() || !window.isVisible())
  host.onMediaChanged = service.changed
  bindCenter(window, url, library, service)
  bind(channels.sessions, 0, () => service.state)
  bind(channels.transport, 1, value => service.control(value))
  window.on('show', service.changed)
  window.on('restore', service.changed)
  window.once('closed', () => {
    host.onMediaChanged = undefined
    service.close()
  })
  void service.refresh()
  return { mixer, sessions: service }
}
