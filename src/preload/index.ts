import { contextBridge, ipcRenderer } from 'electron'
import { channels, type OrbitApi, type DueUpdate } from '../shared/ipc'
import type { SystemSnapshot } from '../shared/system'

// Chromium can skip Electron's will-navigate event for internal pages like about:blank.
window.navigation.addEventListener('navigate', (event) => {
  if (event.destination.url !== window.location.href) event.preventDefault()
})

function listen<T>(channel: string, callback: (value: T) => void) {
  const receive = (_event: Electron.IpcRendererEvent, value: T) => callback(value)
  ipcRenderer.on(channel, receive)
  return () => { ipcRenderer.removeListener(channel, receive) }
}

if (location.hash === '#mini') {
  ipcRenderer.on(channels.miniLook, (_event,vars: Record<string,string>) => {
    for (const [key,value] of Object.entries(vars)) document.documentElement.style.setProperty(key,value)
  })
}
const orbit: OrbitApi = {
  release:action=>ipcRenderer.invoke(channels.release,action),
  personal: request => ipcRenderer.invoke(channels.personal,request),
  onPersonal: callback => listen(channels.personalEvent,callback),
  speech: request => ipcRenderer.invoke(channels.speech, request),
  assistant: request => ipcRenderer.invoke(channels.assistant, request),
  onAssistant: callback => listen(channels.assistantEvent, callback),
  history: request => ipcRenderer.invoke(channels.history, request),
  center: request => ipcRenderer.invoke(channels.center, request),
  onMediaEvent: callback => listen(channels.mediaEvent, callback),
  mini: request => ipcRenderer.invoke(channels.mini, request),
  onMini: callback => listen(channels.miniUpdate, callback),
  library: command => ipcRenderer.invoke(channels.library, command),
  saveQueue: queue => ipcRenderer.invoke(channels.queue, queue),
  artwork: id => ipcRenderer.invoke(channels.artwork, id),
  missing: ids => ipcRenderer.invoke(channels.missing, ids),
  monitor: operation => ipcRenderer.invoke(channels.monitor, operation),
  connect: operation => ipcRenderer.invoke(channels.connect, operation),
  mixer: request => ipcRenderer.invoke(channels.mixer, request),
  soundSettings: () => ipcRenderer.invoke(channels.soundSettings),
  sessions: () => ipcRenderer.invoke(channels.sessions),
  onSessions: callback => listen(channels.sessionsChanged, callback),
  transport: request => ipcRenderer.invoke(channels.transport, request),
  productivity: command => ipcRenderer.invoke(channels.productivity, command),
  noteOutput: request => ipcRenderer.invoke(channels.noteOutput, request),
  onDue(callback) {
    const receive = (_event: Electron.IpcRendererEvent, update: DueUpdate) => callback(update)
    ipcRenderer.on(channels.due, receive)
    return () => { ipcRenderer.removeListener(channels.due, receive) }
  },
  getVersion: () => ipcRenderer.invoke(channels.version),
  getSystem: () => ipcRenderer.invoke(channels.read),
  onSystem(callback) {
    const receive = (_event: Electron.IpcRendererEvent, data: SystemSnapshot) => callback(data)
    ipcRenderer.on(channels.update, receive)
    return () => { ipcRenderer.removeListener(channels.update, receive) }
  },
  setVolume: (value) => ipcRenderer.invoke(channels.volume, value),
  setMute: (value) => ipcRenderer.invoke(channels.mute, value),
  setBrightness: (id, value) => ipcRenderer.invoke(channels.brightness, id, value),
  requestPower: (action) => ipcRenderer.invoke(channels.power, action)
}

contextBridge.exposeInMainWorld('orbit', location.hash === '#mini' ? { mini: orbit.mini, onMini: orbit.onMini } : orbit)
