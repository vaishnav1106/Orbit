import { contextBridge, ipcRenderer } from 'electron'
import { channels, type OrbitApi } from '../shared/ipc'
import type { SystemSnapshot } from '../shared/system'

// Chromium can skip Electron's will-navigate event for internal pages like about:blank.
window.navigation.addEventListener('navigate', (event) => {
  if (event.destination.url !== window.location.href) event.preventDefault()
})

const orbit: OrbitApi = {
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

contextBridge.exposeInMainWorld('orbit', orbit)
