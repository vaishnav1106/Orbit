import { z } from 'zod'
import { initialPrefs, shortcuts, visuals, type MediaPreferences, type Shortcut, type SleepTimer } from '../../shared/controls'

const id = z.string().regex(/^(local|[0-9a-f]{32})$/)
const level = z.int().min(0).max(100)
const text = z.string().max(500)
const minutes = z.int().min(1).max(1440)
const accelerator = z.string().regex(/^CommandOrControl\+Alt\+[A-Z0-9]$/)
export const preferences: z.ZodType<MediaPreferences> = z.strictObject({
  focus: z.strictObject({ target: text, playlist: z.uuid().or(z.literal('')), volume: level.nullable(),
    start: z.boolean(), resume: z.boolean(), pause: z.boolean(), breaks: z.boolean() }).default(initialPrefs().focus),
  pinned: z.boolean(), visual: z.enum(visuals), preferred: text, keys: z.partialRecord(z.enum(shortcuts), accelerator)
})
export const centerRequest = z.discriminatedUnion('type', [
  z.strictObject({ type: z.enum(['read','open','cancel']) }),
  z.strictObject({ type: z.literal('preferences'), prefs: preferences }),
  z.strictObject({ type: z.literal('sleep'), target: id, name: text, minutes }),
  z.strictObject({ type: z.literal('extend'), minutes }),
  z.strictObject({ type: z.literal('snapshot'), data: z.strictObject({
    id: id.or(z.literal('')), title: text, artist: text,
    art: z.string().max(710000).regex(/^(data:image\/(jpeg|png);base64,[a-zA-Z0-9+/=]+)?$/),
    playing: z.boolean(), toggle: z.boolean(), previous: z.boolean(), next: z.boolean(),
    volume: level.nullable(), muted: z.boolean()
  }) })
])
export const miniRequest = z.discriminatedUnion('type', [
  z.strictObject({ type: z.enum(['read','expand','close']) }),
  z.strictObject({ type: z.literal('control'), id, value: level.optional(),
    action: z.enum(['Toggle playback','Next track','Previous track','Toggle mute','volume']) })
])

export interface KeyHost {
  register(key: string, callback: () => void): boolean
  unregister(key: string): void
}
export class MediaKeys {
  private registered = new Map<Shortcut,string>()
  constructor(private host: KeyHost, private emit: (command: Shortcut) => void) {}
  apply(keys: MediaPreferences['keys']) {
    const conflicts: Shortcut[] = []
    for (const [command,key] of this.registered) {
      if (keys[command] !== key) { this.host.unregister(key); this.registered.delete(command) }
    }
    for (const command of shortcuts) {
      const key = keys[command]
      if (!key || this.registered.has(command)) continue
      try {
        if (accelerator.safeParse(key).success && !Array.from(this.registered.values()).includes(key) &&
            this.host.register(key, () => this.emit(command))) this.registered.set(command,key)
        else conflicts.push(command)
      } catch { conflicts.push(command) }
    }
    return conflicts
  }
  close() { this.apply({}) }
}

export class SleepClock {
  current: SleepTimer | null = null
  private timeout?: NodeJS.Timeout
  constructor(private expire: (target: string) => void, private now = Date.now) {}
  set(target: string, name: string, minutes: number) {
    this.current = { target, name, deadline: this.now() + minutes * 60000 }
    this.reconcile()
  }
  extend(minutes: number) {
    if (this.current) this.current.deadline += minutes * 60000
    this.reconcile()
  }
  reconcile = () => {
    clearTimeout(this.timeout)
    if (!this.current) return
    const { deadline, target } = this.current
    const left = deadline - this.now()
    if (left > 0) this.timeout = setTimeout(this.reconcile, Math.min(60000, left))
    else { this.current = null; this.expire(target) }
  }
  cancel() { clearTimeout(this.timeout); this.current = null }
}

export function visibleBounds(bounds: Electron.Rectangle, area: Electron.Rectangle) {
  const width = Math.min(area.width, Math.max(330, Math.min(640, bounds.width)))
  const height = Math.min(area.height, Math.max(160, Math.min(300, bounds.height)))
  return {
    width, height, x: Math.min(Math.max(area.x, bounds.x), area.x + area.width - width),
    y: Math.min(Math.max(area.y, bounds.y), area.y + area.height - height)
  }
}
