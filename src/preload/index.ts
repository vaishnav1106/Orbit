import { contextBridge, ipcRenderer } from 'electron'
import { getVersionChannel, type OrbitApi } from '../shared/ipc'

// Chromium can skip Electron's will-navigate event for internal pages like about:blank.
window.navigation.addEventListener('navigate', (event) => {
  if (event.destination.url !== window.location.href) event.preventDefault()
})

const orbit: OrbitApi = {
  getVersion: () => ipcRenderer.invoke(getVersionChannel)
}

contextBridge.exposeInMainWorld('orbit', orbit)
