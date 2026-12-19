import { z } from 'zod'
import { categories, defaults, type AssistantPreferences } from '../../shared/assistant/context'
import type { AssistantMessage } from '../../shared/assistant/api'
import type { AssistantData } from './data'
import { sensitive } from './provider'

const text = z.string().trim().max(120).regex(/^[^\u0000-\u001f]*$/).refine(t => !sensitive(t))
const schema = z.strictObject({
  name: text, display: text.refine(Boolean), language: z.enum(['en-US','en-GB','en-IN']),
  style: z.enum(['Concise','Detailed']), focus: z.int().min(1).max(180),
  editor: text, workspace: text, routine: text, playlist: text,
  history: z.boolean(), retention: z.int().min(1).max(90), goal: z.int().min(1).max(1440),
  battery: z.int().min(1).max(99), disabled: z.array(z.enum(categories)).max(7),
  snoozed: z.partialRecord(z.enum(categories),z.int().nonnegative())
})
export const contextInput = z.discriminatedUnion('type',[
  z.strictObject({ type: z.literal('preferences'), value: schema }),
  z.strictObject({ type: z.enum(['resetPreferences','clearChat']) })
])
export class Memory {
  constructor(private data: AssistantData) { this.prune() }
  get preferences(): AssistantPreferences {
    return schema.safeParse(this.data.read('preferences')).data ?? defaults
  }
  save(value?: AssistantPreferences) {
    if (value) this.data.save('preferences',schema.parse(value))
    else this.data.db.exec("DELETE FROM assistant_settings WHERE name='preferences'")
    this.prune()
  }
  clear() { this.data.db.exec('DELETE FROM assistant_messages') }
  prune() {
    const p = this.preferences
    const cutoff = Date.now() - p.retention * 86400000
    if (!p.history) this.clear()
    this.data.db.prepare('DELETE FROM assistant_messages WHERE at < ?').run(cutoff)
    this.data.db.prepare('DELETE FROM assistant_log WHERE at < ?').run(cutoff)
    const runs = z.array(z.object({ at: z.number() }).passthrough()).safeParse(this.data.read('runs')).data
    if (runs) this.data.save('runs',runs.filter(r => r.at >= cutoff))
  }
  append(role: AssistantMessage['role'],kind: AssistantMessage['kind'],text: string) {
    if (!this.preferences.history || sensitive(text)) return
    this.data.db.prepare('INSERT INTO assistant_messages VALUES (?,?,?,?)').run(Date.now(),role,kind,text.slice(0,4000))
    this.data.db.exec('DELETE FROM assistant_messages WHERE rowid NOT IN (SELECT rowid FROM assistant_messages ORDER BY rowid DESC LIMIT 80)')
  }
  history(): AssistantMessage[] {
    this.prune()
    if (!this.preferences.history) return []
    return this.data.db.prepare('SELECT * FROM assistant_messages ORDER BY rowid LIMIT 80').all() as unknown as AssistantMessage[]
  }
}
