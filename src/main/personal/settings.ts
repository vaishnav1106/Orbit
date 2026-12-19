import { app, BrowserWindow, dialog, nativeTheme, powerMonitor } from 'electron'
import { readFile, writeFile, stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { z } from 'zod'
import { channels } from '../../shared/ipc'
import { register } from '../media/ipc'
import { restore, defaults, personalSchema, themeSchema, type PersonalReply, type PersonalEvent } from '../../shared/personal/schema'
import type { ProductivityDatabase } from '../productivity/database'
import { themes, tokens, resolveTheme } from '../../shared/personal/theme'

import { desktop } from './desktop'
import { globalKeys } from '../../shared/personal/desktop'
import {Notices} from './notifications'
import {release} from 'node:os'

const operation = z.discriminatedUnion('type',[
  z.strictObject({ type:z.enum(['read','importTheme']) }),
  z.strictObject({type:z.enum(['alerts','clearAlerts','mediaEnded'])}),
  z.strictObject({type:z.literal('snooze'),id:z.string().max(160)}),
  z.strictObject({type:z.literal('login'),enabled:z.boolean()}),
  z.strictObject({type:z.literal('register'),keys:globalKeys}),
  z.strictObject({ type:z.literal('exportTheme'), theme:themeSchema }),
  z.strictObject({ type:z.literal('save'), value:personalSchema })
])
const archive = z.strictObject({ format:z.literal('orbit-theme'), version:z.literal(1), theme:themeSchema })
export function bindPreferences(win: BrowserWindow,url: string,db: ProductivityDatabase) {
  const row = db.db.prepare('SELECT body FROM personalization WHERE id=1').get()
  const stored = restore(row && JSON.parse(String(row.body)))
  let value = stored ?? defaults()
  if(value.profiles.preferred) value.profiles.active=value.profiles.preferred
  let recovered = !stored
  const emit = (event: PersonalEvent) => {
    if (!win.isDestroyed() && win.webContents.getURL() === url) win.webContents.send(channels.personalEvent,event)
  }
  const notices=new Notices(win,db,()=>value.options,alert=>emit({type:'alert',alert}))
  const system=desktop(win,db.db,()=>value,emit)
  const update = () => {
    const dark = nativeTheme.shouldUseDarkColors, high = nativeTheme.shouldUseHighContrastColors
    emit({ type:'appearance', dark, high })
    const look = value.look
    const styles = tokens(look,resolveTheme(look,dark,new Date(),value.profiles.list.find(w=>w.id===value.profiles.active)?.theme),high)
    win.setBackgroundColor(styles['--color-base-bg'])
    for (const other of BrowserWindow.getAllWindows()) if (other.webContents.getURL() === url+'#mini')
      other.webContents.send(channels.miniLook,styles)
  }
  const auxiliary = (_event: Electron.Event,other: BrowserWindow) => {
    other.webContents.once('did-finish-load',update)
  }
  app.on('browser-window-created',auxiliary)
  const tick = setInterval(() => { if (value.look.mode === 'Schedule') update() },30000)
  nativeTheme.on('updated',update)
  powerMonitor.on('resume',update)
  win.once('closed',() => {
    clearInterval(tick)
    app.off('browser-window-created',auxiliary)
    nativeTheme.off('updated',update)
    powerMonitor.off('resume',update)
  })
  register(win,url)(channels.personal,1,async (input): Promise<PersonalReply> => {
    try {
      const op = operation.safeParse(input).data
      if (!op) return { error:'Unsupported preference or invalid value.' }
      if(op.type==='read'){
        update()
        return {value,recovered,desktop:system.status(),about:{app:app.getVersion(),electron:process.versions.electron,os:process.platform+' '+release()}}
      }
      if(op.type==='mediaEnded'){
        notices.publish('Media','Media sleep timer','The playback timer expired.','media-'+Math.floor(Date.now()/60000))
        return {}
      }
      if(op.type==='snooze')notices.snooze(op.id)
      if(op.type==='clearAlerts')notices.clear()
      if(op.type==='alerts'||op.type==='clearAlerts'||op.type==='snooze')return {history:notices.history}
      if (op.type === 'save') {
        db.db.prepare('UPDATE personalization SET body=? WHERE id=1').run(JSON.stringify(op.value))
        const previous=value.window
        value = op.value
        system.apply(previous)
        recovered = false
        update()
        return { value,desktop:system.status() }
      }
      if (!win.isFocused()) return { error:'Bring ORBIT to the foreground.' }
      if(op.type==='login'||op.type==='register'){
        if(op.type==='login')await system.login(op.enabled)
        else await system.register(op.keys)
        return {desktop:system.status()}
      }
      const filters = [{ name:'ORBIT theme', extensions:['json'] }]
      if (op.type === 'exportTheme') {
        const { filePath } = await dialog.showSaveDialog(win,{ filters,defaultPath:'orbit-theme.json' })
        if (!filePath) return {}
        if (extname(filePath).toLowerCase() !== '.json') return { error:'Select a JSON file.' }
        await writeFile(filePath,JSON.stringify({ format:'orbit-theme', version:1, theme:op.theme },null,2),'utf8')
        return {}
      }
      const path = (await dialog.showOpenDialog(win,{ filters,properties:['openFile'] })).filePaths[0]
      if (!path) return {}
      if (extname(path).toLowerCase() !== '.json' || (await stat(path)).size>32768) throw Error()
      const result = archive.parse(JSON.parse(await readFile(path,'utf8')))
      const theme = { ...result.theme, id:crypto.randomUUID() }
      if ([...themes,...value.look.custom].some(t => t.name===theme.name)) theme.name = theme.name.slice(0,54)+' copy'
      return { theme }
    } catch { return { error:'Unable to read or save these preferences. Check the format and available disk space.' } }
  })
  return {get:()=>value,notices}
}
