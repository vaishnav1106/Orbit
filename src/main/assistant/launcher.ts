import { app, dialog, shell, type BrowserWindow } from 'electron'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { z } from 'zod'
import type { NativeHost } from '../system/windows'
import { failure, success, type ActionResult } from '../../shared/assistant/actions'
import type { Destination } from '../../shared/assistant/workflow'
import { approvedPath, localPath, website } from './paths'
import { label } from './workflow'
import type { AssistantData } from './data'

const targetSchema = z.strictObject({ name: label, aliases: z.array(label).max(8), ask: z.boolean(),
  kind: z.enum(['Application','Folder','Website']) })
export const registerTarget = z.strictObject({ type: z.literal('register'), target: targetSchema, source: z.string().max(2048) })
const stored = targetSchema.extend({ id: z.uuid(), path: z.string(), icon: z.string() })
type Target = z.infer<typeof stored>

function discovery() {
  const map = new Map<string,{ path: string; publisher: string }>()
  const add = (name: string, root: string | undefined, file: string, publisher = 'Microsoft Corporation') => {
    if (!root || map.has(name)) return
    const path = join(root,file)
    if (localPath(path) && existsSync(path)) map.set(name,{ path,publisher })
  }
  const env = process.env
  add('Calculator',env.SystemRoot,'System32/calc.exe','Microsoft Windows')
  add('File Explorer',env.SystemRoot,'explorer.exe','Microsoft Windows')
  add('Notepad',env.SystemRoot,'System32/notepad.exe','Microsoft Windows')
  for (const root of [env.ProgramFiles,env['ProgramFiles(x86)'],env.LOCALAPPDATA]) {
    add('Chrome',root,'Google/Chrome/Application/chrome.exe','Google LLC')
    add('Edge',root,'Microsoft/Edge/Application/msedge.exe')
    add('Firefox',root,'Mozilla Firefox/firefox.exe','Mozilla Corporation')
    add('Visual Studio Code',root,root === env.LOCALAPPDATA ? 'Programs/Microsoft VS Code/Code.exe' : 'Microsoft VS Code/Code.exe')
    add('Zoom',root,'Zoom/bin/Zoom.exe','Zoom Communications, Inc.')
  }
  return map
}

export class Launcher {
  private apps = discovery()
  constructor(private db: AssistantData, private host: NativeHost, private window: BrowserWindow,
    private confirm: (message: string, detail: string) => Promise<boolean>) {}

  private list() { return this.db.items('target',stored) }
  snapshot() {
    const targets: Destination[] = this.list().map(({ path: _,...target }) => target)
    return { targets, installed: [...this.apps.keys()] }
  }
  find(name: string) {
    return this.list().find(t => [t.name,...t.aliases].some(n => n.toLowerCase() === name.toLowerCase()))
  }
  private async valid(t: Target) {
    if (t.kind === 'Website') return website(t.path) === t.path
    if (!localPath(t.path)) return false
    const actual = await realpath(t.path)
    if (t.kind === 'Folder') return actual.toLowerCase() === t.path.toLowerCase() && (await stat(actual)).isDirectory()
    const known = [...this.apps.values()].find(app => app.path === t.path)
    if (!known || !approvedPath(t.path,actual,[known.path])) return false
    const publisher = await this.host.request(`publisher|${Buffer.from(t.path).toString('base64')}`)
    return publisher === known.publisher || (known.publisher === 'Microsoft Windows' && publisher === 'Windows protected file')
  }
  async register({ target, source }: z.infer<typeof registerTarget>): Promise<ActionResult> {
    if (this.list().length >= 48 || [target.name,...target.aliases].some(n => this.find(n))) return failure('Use unique names and aliases. Limit 48 destinations.')
    let path = ''
    if (target.kind === 'Application') path = this.apps.get(source)?.path ?? ''
    if (target.kind === 'Website') path = website(source) ?? ''
    if (target.kind === 'Folder') path = (await dialog.showOpenDialog(this.window,{ properties: ['openDirectory'] })).filePaths[0] ?? ''
    const entry = { ...target, path, icon: '', id: randomUUID() }
    if (!path || !await this.valid(entry).catch(() => false)) return failure('Select a supported Windows application, local folder or public HTTPS website.')
    if (!await this.confirm('Approve this destination?', [target.name,...target.aliases,path,
      target.ask ? 'Confirm each launch' : 'Follow launch permissions, including automation'].join('\n'))) return failure('Registration cancelled.')
    if (target.kind === 'Application') entry.icon = await app.getFileIcon(path,{ size: 'small' }).then(icon => icon.toDataURL(),() => '')
    this.db.put('target',entry.id,entry)
    return success('Approved ' + target.name)
  }
  async launch(name: string, automatic: boolean): Promise<ActionResult> {
    const item = this.find(name)
    if (!item) return failure('Register this destination in Settings first.')
    if (item.ask && (automatic || !await this.confirm('Open ' + item.name + '?',item.path))) return failure('Launch requires explicit approval.')
    if (await this.host.request('standardUser') !== true) return failure('Launch requires a non-elevated Windows session.')
    if (!await this.valid(item).catch(() => false) || this.find(name)?.id !== item.id) return failure('Target missing or untrusted. Register it again.')
    if (item.kind === 'Website') await shell.openExternal(item.path)
    else if (item.kind === 'Folder') {
      if (await shell.openPath(item.path)) return failure('Windows could not open this folder.')
    } else await new Promise<void>((resolve,reject) => {
      const child = spawn(item.path,[],{ shell: false, stdio: 'ignore', detached: true })
      child.once('error',reject)
      child.once('spawn',() => { child.unref(); resolve() })
    })
    return success('Windows accepted the launch request for ' + item.name + '.')
  }
}
