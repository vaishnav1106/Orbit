import { app, clipboard, dialog, Notification, type BrowserWindow } from 'electron'
import { writeFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { channels } from '../../shared/ipc'
import { ProductivityDatabase } from './database'
import { output } from './validation'

export function bindProductivity(window: BrowserWindow, url: string) {
  const contents = window.webContents
  function bind(channel: string, handler: (value: unknown) => unknown) {
    contents.ipc.handle(channel, (event, ...args: unknown[]) => {
      if (args.length !== 1 || event.sender !== contents || !event.senderFrame ||
          event.senderFrame !== contents.mainFrame || event.senderFrame.url !== url) {
        throw new Error('Invalid ORBIT request')
      }
      return handler(args[0])
    })
  }

  let database: ProductivityDatabase
  try {
    database = new ProductivityDatabase(join(app.getPath('userData'), 'productivity.sqlite'))
  } catch (error) {
    console.error('Could not open ORBIT workspace', error)
    return
  }
  bind(channels.productivity, request => database.execute(request))
  bind(channels.noteOutput, async request => {
    const parsed = output.safeParse(request)
    if (!parsed.success || !window.isFocused()) return false
    const { action, format, title, content } = parsed.data
    if (action === 'copy') {
      clipboard.writeText(content)
      return true
    }
    const name = title.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 100) || 'Note'
    const result = await dialog.showSaveDialog(window, {
      title: 'Export note',
      defaultPath: name + '.' + format,
      filters: [{ name: format === 'md' ? 'Markdown' : 'Plain text', extensions: [format] }]
    })
    if (result.canceled || !result.filePath) return false
    if (extname(result.filePath).toLowerCase() !== '.' + format) throw new Error('Invalid file type')
    await writeFile(result.filePath, content, 'utf8')
    return true
  })

  const ticker = setInterval(() => {
    if (contents.isDestroyed() || contents.getURL() !== url || contents.isLoadingMainFrame()) return
    try {
      const update = database.tick()
      if (!update) return
      contents.send(channels.due, update)
      if (Notification.isSupported() && !window.isFocused()) {
        for (const notice of update.notices.slice(0, 3)) {
          const popup = new Notification(notice)
          popup.once('click', () => {
            if (!window.isDestroyed()) { window.show(); window.focus() }
          })
          popup.show()
        }
      }
    } catch (error) {
      console.error('Unable to process due items', error)
    }
  }, 1000)
  window.once('closed', () => {
    clearInterval(ticker)
    database.close()
  })
  return database.db
}
