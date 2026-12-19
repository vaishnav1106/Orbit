import { BrowserWindow, globalShortcut, powerMonitor, screen } from 'electron'
import { join } from 'node:path'
import { z } from 'zod'
import { channels } from '../../shared/ipc'
import { initialPrefs, type ControlState, type MediaEvent, type MiniState } from '../../shared/controls'
import { centerRequest, MediaKeys, miniRequest, preferences, SleepClock, visibleBounds } from './controls'
import type { MediaLibrary } from './library'
import type { MediaSessions } from './sessions'
import { register } from './ipc'

const rect = z.object({ x: z.int(), y: z.int(), width: z.int(), height: z.int() })

export function bindCenter(main: BrowserWindow, url: string, library: MediaLibrary | undefined, sessions: MediaSessions) {
  let mini: BrowserWindow | undefined
  let snapshot: MiniState | null = null
  let prefs = preferences.safeParse(library?.state('preferences')).data ?? initialPrefs()
  const emit = (event: MediaEvent) => {
    if (!main.isDestroyed() && main.webContents.getURL() === url) main.webContents.send(channels.mediaEvent, event)
  }
  function reveal() {
    if (main.isMinimized()) main.restore()
    main.show()
    main.focus()
  }
  const keys = new MediaKeys(globalShortcut, action => {
    if (action === 'Open mini player') openMini()
    else if (action === 'Show or hide ORBIT') {
      if (main.isVisible() && !main.isMinimized()) main.hide()
      else reveal()
    } else emit({ type: 'control', action })
  })
  let conflicts = keys.apply(prefs.keys)
  const sleep = new SleepClock(target => {
    if (target === 'local') emit({ type: 'pauseLocal' })
    else void sessions.control({ id: target, action: 'pause' }).then(ok => {
      if (!ok) emit({ type: 'message', message: 'Sleep target unavailable. No other session was paused.' })
    })
    emit({ type: 'state', state: read() })
  })
  const read = (): ControlState => ({ prefs, sleep: sleep.current, conflicts })
  powerMonitor.on('resume', sleep.reconcile)
  const miniUrl = url + '#mini'
  function constrain() {
    if (!mini || mini.isDestroyed()) return
    const bounds = mini.getBounds()
    mini.setBounds(visibleBounds(bounds, screen.getDisplayMatching(bounds).workArea))
  }
  function openMini() {
    if (mini) { constrain(); mini.show(); mini.focus(); return }
    const saved = rect.safeParse(library?.state('miniBounds')).data
    const area = screen.getDisplayMatching(saved ?? main.getBounds()).workArea
    const bounds = visibleBounds(saved ?? { x: area.x + area.width - 452, y: area.y + 36, width: 420, height: 188 }, area)
    const win = new BrowserWindow({
      ...bounds, frame: false, minWidth: 330, minHeight: 160, maxWidth: 640, maxHeight: 300,
      backgroundColor: '#171d29', title: 'ORBIT Mini Player', show: false, alwaysOnTop: prefs.pinned,
      webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
    })
    mini = win
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', e => e.preventDefault())
    win.webContents.on('will-redirect', e => e.preventDefault())
    register(win, miniUrl)(channels.mini, 1, value => {
      const op = miniRequest.parse(value)
      if (op.type === 'read') return snapshot
      if (op.type === 'expand') reveal()
      if (op.type === 'close') win.close()
      if (op.type === 'control' && snapshot?.id === op.id) emit(op)
      return null
    })
    const remember = () => {
      try { library?.setState('miniBounds', win.getBounds()) } catch { /* Keep the mini player usable on storage failure. */ }
    }
    win.on('moved', remember)
    win.on('resized', remember)
    win.once('closed', () => { mini = undefined })
    win.once('ready-to-show', () => win.show())
    void win.loadURL(miniUrl).catch(() => {
      if (!win.isDestroyed()) win.close()
      emit({ type: 'message', message: 'Could not open the mini player.' })
    })
  }
  screen.on('display-removed', constrain)
  screen.on('display-metrics-changed', constrain)
  register(main, url)(channels.center, 1, input => {
    const op = centerRequest.parse(input)
    switch (op.type) {
      case 'snapshot':
        snapshot = op.data
        if (mini && !mini.isDestroyed() && mini.webContents.getURL() === miniUrl) mini.webContents.send(channels.miniUpdate, snapshot)
        break
      case 'open': openMini(); break
      case 'preferences':
        library?.setState('preferences', op.prefs)
        prefs = op.prefs
        mini?.setAlwaysOnTop(prefs.pinned)
        conflicts = keys.apply(prefs.keys)
        break
      case 'sleep':
        if (!snapshot || snapshot.id !== op.target || (op.target !== 'local' &&
          !sessions.state?.some(s => s.id === op.target && s.capabilities.includes('pause')))) throw new Error('Session unavailable')
        sleep.set(op.target, [op.name, snapshot.title].filter(Boolean).join(' · '), op.minutes)
        break
      case 'extend': sleep.extend(op.minutes); break
      case 'cancel': sleep.cancel(); break
    }
    return read()
  })
  main.once('closed', () => {
    screen.off('display-removed', constrain)
    screen.off('display-metrics-changed', constrain)
    powerMonitor.off('resume', sleep.reconcile)
    sleep.cancel()
    keys.close()
    mini?.close()
  })
}
