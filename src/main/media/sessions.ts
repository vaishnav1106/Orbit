import { z } from 'zod'
import { actions, resolveAction, type MediaSession } from '../../shared/media'
import type { NativeHost } from '../system/windows'

const text = z.string().max(350)
const number = z.number()
const art = z.string().max(220000).nullable()
const raw = z.object({
  id: z.string().regex(/^[0-9a-f]{32}$/), app: text, name: text, icon: art,
  metadata: z.object({ title: text, artist: text, album: text, cover: art }).nullable(),
  capabilities: z.array(z.enum(actions)),
  status: z.enum(['Playing','Paused','Stopped','Opened','Closed','Changing','Unavailable']).catch('Unavailable'),
  repeat: z.enum(['None','List','Track','']).catch(''), shuffle: z.boolean().nullable(), rate: number.nullable(),
  timeline: z.object({ start: number, end: number, position: number, updated: number, min: number, max: number }).nullable()
})

function safeDimensions(width: number, height: number) {
  return width > 0 && height > 0 && width <= 4096 && height <= 4096 && width * height <= 8_000_000
}

function jpegSizeAllowed(bytes: Buffer) {
  let offset = 2
  while (offset + 9 < bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1]
    const length = bytes.readUInt16BE(offset + 2)
    if (length < 2 || length + offset + 2 > bytes.length) return false
    if ([0xc0, 0xc1, 0xc2].includes(marker) && length >= 8) {
      return safeDimensions(bytes.readUInt16BE(offset + 7), bytes.readUInt16BE(offset + 5))
    }
    offset += 2 + length
  }
  return false
}

export function imageData(bytes?: Uint8Array | null) {
  if (!bytes || bytes.length > 524288) return ''
  const data = Buffer.from(bytes)
  const signature = data.subarray(0, 8).toString('hex')
  const png = signature === '89504e470d0a1a0a' && data.length >= 33 && data.toString('ascii',12,16) === 'IHDR' &&
    safeDimensions(data.readUInt32BE(16), data.readUInt32BE(20)) && !data.includes('acTL')
  const type = png ? 'png' : signature.startsWith('ffd8ff') && jpegSizeAllowed(data) ? 'jpeg' : ''
  return type ? 'data:image/' + type + ';base64,' + data.toString('base64') : ''
}

export function sessions(value: unknown): MediaSession[] | null {
  if (!Array.isArray(value)) return null
  return value.flatMap(item => {
    const parsed = raw.safeParse(item)
    if (!parsed.success) return []
    const { id, app, name, metadata: m, icon, capabilities, status, repeat, shuffle, rate, timeline: t } = parsed.data
    const duration = t && t.end > t.start ? t.end - t.start : null
    const source = app.split('!').pop()?.replace(/\.exe$/i, '') ?? ''
    return [{
      id, app, name: name || source || 'Windows media', status, repeat, shuffle, rate: rate ?? 1,
      title: m?.title ?? '', artist: m?.artist ?? '', album: m?.album ?? '',
      art: imageData(m?.cover ? Buffer.from(m.cover, 'base64') : null),
      icon: imageData(icon ? Buffer.from(icon, 'base64') : null),
      capabilities: capabilities.filter(a => a !== 'seek' || !!duration),
      duration, position: t ? t.position - t.start : null, updated: t?.updated ?? 0
    }]
  })
}

const request = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{32}$/), action: z.enum(actions), value: number.nonnegative().max(31536000).optional()
})
export class MediaSessions {
  measured = 0
  state: MediaSession[] | null = null
  private reading = false
  private pending = false
  private closed = false
  private debounce?: NodeJS.Timeout
  private poll?: NodeJS.Timeout

  constructor(private host: NativeHost, private publish: (state: MediaSession[] | null) => void,
    private hidden: () => boolean) {}

  changed = () => {
    if (!this.closed && !this.debounce) this.debounce = setTimeout(() => {
      this.debounce = undefined
      void this.refresh()
    }, 220)
  }

  async refresh() {
    if (this.closed) return
    if (this.reading) { this.pending = true; return }
    this.reading = true
    clearTimeout(this.poll)
    try {
      const state = sessions(await this.host.request('media').catch(() => null))
      if (this.closed) return
      this.measured = Date.now()
      if (JSON.stringify(state) !== JSON.stringify(this.state)) {
        this.state = state
        this.publish(state)
      }
    } finally {
      this.reading = false
      if (!this.closed) this.poll = setTimeout(() => void this.refresh(), this.hidden() ? 45000 : 12000)
      if (this.pending) { this.pending = false; this.changed() }
    }
  }

  async control(input: unknown, signal?: AbortSignal) {
    const data = request.safeParse(input)
    if (this.closed || !data.success) return false
    const { id, action, value } = data.data
    const session = this.state?.find(s => s.id === id)
    const allowed = session && resolveAction(session, action)
    if (!allowed || (allowed === 'seek' && (value == null || value > (session.duration ?? 0)))) return false
    const result = await this.host.request(`media|${id}|${allowed}|${Math.round((value ?? 0) * 1000)}`, signal)
    this.changed()
    return result === true
  }

  close() {
    this.closed = true
    clearTimeout(this.poll)
    clearTimeout(this.debounce)
  }
}
