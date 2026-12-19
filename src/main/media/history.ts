import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Activity, HistorySummary, ListeningRecord, Observation } from '../../shared/history'
import type { MediaLibrary } from './library'

const text = z.string().max(500)
export const historyRequest = z.discriminatedUnion('type', [
  z.strictObject({ type: z.enum(['read','clear']) }),
  z.strictObject({ type: z.literal('enable'), enabled: z.boolean() }),
  z.strictObject({ type: z.literal('observe'), item: z.strictObject({
    id: z.string().regex(/^(local|[a-f0-9]{32})$/), track: z.uuid().or(z.literal('')),
    title: text, artist: text, album: text, source: text, playing: z.boolean(), ended: z.boolean()
  }).nullable() })
])

// Count only consecutive observations of a single source. Large gaps can mean
// system sleep or a suspended renderer, so never infer listening through them.
export class ListeningMeter {
  private record?: ListeningRecord
  private last = 0
  private saved = 0
  private identity = ''
  constructor(private persist: (record: ListeningRecord) => void, private now = Date.now) {}

  observe(item: Observation | null) {
    const now = this.now()
    const identity = item ? JSON.stringify([item.id, item.track, item.title, item.artist, item.album]) : ''
    const same = identity === this.identity
    if (this.record) {
      const delta = now - this.last
      if (delta > 0 && delta <= 12500) this.record.duration += delta
      const finished = !same || !item?.playing || item.ended
      this.record.complete = !!(same && item?.ended && item.id === 'local')
      if (this.record.duration && (finished || now - this.saved >= 15000)) {
        this.persist({ ...this.record })
        this.saved = now
      }
      if (finished) this.record = undefined
    }
    if (item?.playing && !item.ended && !this.record) {
      const { title, artist, album, source, track } = item
      this.record = { id: randomUUID(), start: now, duration: 0, complete: false, title, artist, album, source, track }
      this.saved = now
    }
    this.identity = identity
    this.last = now
  }

  flush() {
    if (this.record?.duration) this.persist({ ...this.record })
  }
}

export class MediaHistory {
  private meter: ListeningMeter
  enabled: boolean
  constructor(private lib: MediaLibrary) {
    this.enabled = lib.state('history') === true
    const write = lib.db.prepare(`INSERT INTO listening(id,start,duration,complete,title,artist,album,source,track)
      VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET duration=excluded.duration, complete=excluded.complete`)
    this.meter = new ListeningMeter(r => write.run(r.id, r.start, r.duration, Number(r.complete), r.title, r.artist, r.album, r.source, r.track))
  }

  stop = () => { if (this.enabled) this.meter.observe(null) }

  handle(input: unknown) {
    const op = historyRequest.parse(input)
    if (op.type === 'observe') {
      if (this.enabled) this.meter.observe(op.item)
      return null
    }
    if (op.type === 'enable') {
      if (!op.enabled) this.stop()
      this.lib.setState('history', op.enabled)
      this.enabled = op.enabled
    }
    if (op.type === 'clear') {
      this.stop()
      this.lib.db.exec('DELETE FROM listening')
    }
    return this.summary()
  }

  private summary(): HistorySummary {
    this.meter.flush()
    const db = this.lib.db
    const aggregate = (field: 'title' | 'artist' | 'source') =>
      db.prepare(`SELECT ${field} AS label, sum(duration) duration, count(*) plays FROM listening
        WHERE ${field} <> '' GROUP BY ${field}${field === 'title' ? ',artist' : ''}
        ORDER BY ${field === 'source' ? 'duration' : 'plays'} DESC, duration DESC LIMIT 12`).all() as Activity[]
    return {
      enabled: this.enabled,
      total: Number(db.prepare('SELECT sum(duration) total FROM listening').get()?.total ?? 0),
      recent: db.prepare('SELECT * FROM listening ORDER BY start DESC LIMIT 40').all()
        .map(row => ({ ...row, complete: !!row.complete }) as ListeningRecord),
      local: db.prepare("SELECT track FROM listening WHERE track <> '' GROUP BY track ORDER BY max(start) DESC LIMIT 100")
        .all().map(row => String(row.track)),
      tracks: aggregate('title'), artists: aggregate('artist'), apps: aggregate('source'),
      days: db.prepare(`SELECT date(start/1000,'unixepoch','localtime') label, sum(duration) duration, count(*) plays
        FROM listening GROUP BY label ORDER BY label DESC LIMIT 35`).all() as Activity[]
    }
  }
}
