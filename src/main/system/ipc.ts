import type { BrowserWindow } from 'electron'
import { channels } from '../../shared/ipc'
import type { SystemMonitor } from './monitor'
import type { PowerService } from './power'

export function bindSystemIpc(
  window: BrowserWindow, url: string, monitor: SystemMonitor, power: PowerService, version: () => string
) {
  const contents = window.webContents
  function bind(channel: string, arity: number, handler: (...args: unknown[]) => unknown) {
    contents.ipc.handle(channel, (event, ...args: unknown[]) => {
      if (event.sender !== contents || !event.senderFrame || event.senderFrame !== contents.mainFrame ||
          event.senderFrame.url !== url || args.length !== arity) {
        throw new Error('Invalid ORBIT request')
      }
      return handler(...args)
    })
  }

  bind(channels.version, 0, version)
  bind(channels.read, 0, () => monitor.snapshot)
  bind(channels.volume, 1, (value) => monitor.setAudio('volume', value))
  bind(channels.mute, 1, (value) => monitor.setAudio('mute', value))
  bind(channels.brightness, 2, (id, value) => monitor.setBrightness(id, value))
  bind(channels.power, 1, (action) => window.isFocused() ? power.request(action) : 'failed')
}
