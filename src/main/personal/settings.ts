import { app, BrowserWindow, dialog, nativeTheme, powerMonitor } from 'electron'
import { open, writeFile } from 'node:fs/promises'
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

import {archive,checked,kinds,pack,themeFile,uniqueName} from '../../shared/personal/backup'

async function readJson(path:string,limit:number) {
  if (extname(path).toLowerCase()!=='.json') throw Error()
  const f=await open(path,'r')
  try {
    const stat=await f.stat()
    if(!stat.isFile()||stat.size>limit) throw Error()
    const buffer=Buffer.alloc(stat.size)
    if((await f.read(buffer)).bytesRead!==stat.size)throw Error()
    return JSON.parse(buffer.toString('utf8')) as unknown
  } finally {await f.close()}
}

const operation = z.discriminatedUnion('type',[
  z.strictObject({ type:z.enum(['read','importTheme','importConfig','normalBounds']) }),
  z.strictObject({type:z.enum(['alerts','clearAlerts','mediaEnded'])}),
  z.strictObject({type:z.literal('snooze'),id:z.string().max(160)}),
  z.strictObject({type:z.literal('login'),enabled:z.boolean()}),
  z.strictObject({type:z.literal('register'),keys:globalKeys}),
  z.strictObject({type:z.literal('exportConfig'),kind:z.enum(kinds)}),
  z.strictObject({ type:z.literal('exportTheme'), theme:themeSchema }),
  z.strictObject({ type:z.literal('save'), value:personalSchema })
])
export function bindPreferences(win: BrowserWindow,url: string,db: ProductivityDatabase) {
  const row = db.db.prepare('SELECT body FROM personalization WHERE id=1').get()
  const recovery=process.argv.includes('--orbit-recovery') || process.env.ORBIT_RECOVERY==='1'
  let stored:ReturnType<typeof restore>
  if(!recovery&&row)try {stored=restore(JSON.parse(String(row.body)))}catch{ /* Recover with a usable Settings page. */ }
  let value = stored ?? defaults()
  if(value.profiles.preferred) value.profiles.active=value.profiles.preferred
  let recovered = !stored
  const emit = (event: PersonalEvent) => {
    if (!win.isDestroyed() && win.webContents.getURL() === url) win.webContents.send(channels.personalEvent,event)
  }
  const notices=new Notices(win,db,()=>value.options,alert=>emit({type:'alert',alert}))
  const system=desktop(win,db.db,()=>value,emit,recovered)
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
    system.dispose()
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
        db.db.prepare('INSERT OR REPLACE INTO personalization(id,body) VALUES(1,?)').run(JSON.stringify(op.value))
        const previous=value.window
        const refreshDesktop=JSON.stringify(previous)!==JSON.stringify(op.value.window) ||
          value.profiles.active!==op.value.profiles.active ||
          value.profiles.list.map(w=>w.name).join('\0')!==op.value.profiles.list.map(w=>w.name).join('\0')
        value = op.value
        if(refreshDesktop)system.apply(previous)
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
      if(op.type==='normalBounds'){system.normal();return {}}
      const filters = [{ name:'ORBIT personalization', extensions:['json'] }]
      if (op.type === 'exportTheme'||op.type==='exportConfig') {
        const data=op.type==='exportTheme'?checked(themeFile.parse({format:'orbit-theme',version:1,theme:op.theme})):pack(value,op.kind)
        const defaultPath='orbit-'+(op.type==='exportTheme'?'theme':op.kind.toLowerCase())+'.json'
        const { filePath } = await dialog.showSaveDialog(win,{filters,defaultPath})
        if (!filePath) return {}
        if (extname(filePath).toLowerCase() !== '.json') return { error:'Select a JSON file.' }
        await writeFile(filePath,JSON.stringify(data,null,2),'utf8')
        return {exported:true}
      }
      const path = (await dialog.showOpenDialog(win,{ filters,properties:['openFile'] })).filePaths[0]
      if (!path) return {}
      if(op.type==='importConfig')return {file:checked(archive.parse(await readJson(path,2*1024*1024)))}
      const {theme}=checked(themeFile.parse(await readJson(path,32768)))
      return {theme:{...theme,id:crypto.randomUUID(),name:uniqueName(theme.name,[...themes,...value.look.custom].map(t=>t.name))}}
    } catch { return { error:'Unable to read or save these preferences. Check the format and available disk space.' } }
  })
  return {get:()=>value,notices}
}
