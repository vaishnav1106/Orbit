import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { changeQueue, emptyQueue, type Library, type LibraryCommand, type LocalTrack, type Queue } from '../../shared/library'
import { available } from './files'
import type { TagReader } from './tags'

const id = z.uuid()
const items = z.array(id).max(100000).refine(ids => new Set(ids).size === ids.length)
export const libraryCommand: z.ZodType<LibraryCommand> = z.discriminatedUnion('type', [
  z.strictObject({ type: z.enum(['list','files','folder']) }),
  z.strictObject({ type: z.enum(['favorite','remove','relink','deletePlaylist']), id }),
  z.strictObject({ type: z.literal('playlist'), id: id.optional(), name: z.string().trim().min(1).max(120), tracks: items })
])
const queueSchema = z.strictObject({
  current: id.or(z.literal('')), items, position: z.number().nonnegative(), muted: z.boolean(),
  volume: z.int().min(0).max(100), shuffle: z.boolean(), restore: z.boolean(), repeat: z.enum(['None','List','Track'])
}).refine(q => !q.current || q.items.includes(q.current))

export class MediaLibrary {
  constructor(readonly db: DatabaseSync) {}

  transaction<T>(fn: () => T) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  path(input: unknown) {
    if (!id.safeParse(input).success) return
    const row = this.db.prepare('SELECT path FROM media_tracks WHERE id=?').get(String(input))
    return row ? String(row.path) : undefined
  }

  state(key: string) {
    const row = this.db.prepare('SELECT value FROM media_state WHERE key=?').get(key)
    return row ? JSON.parse(String(row.value)) as unknown : null
  }

  setState(key: string, value: unknown) {
    this.db.prepare('INSERT OR REPLACE INTO media_state(key,value) VALUES (?,?)').run(key, JSON.stringify(value))
  }

  private valid(ids: string[]) {
    const known = new Set(this.db.prepare('SELECT id FROM media_tracks').all().map(row => row.id))
    return ids.every(item => known.has(item))
  }

  queue(): Queue {
    return queueSchema.safeParse(this.state('queue')).data ?? emptyQueue()
  }

  save(input: unknown) {
    const parsed = queueSchema.safeParse(input)
    if (!parsed.success || !this.valid(parsed.data.items)) return false
    const q = parsed.data
    this.setState('queue', { ...q, position: q.restore ? q.position : 0 })
    return true
  }

  list(): Library {
    const tracks = this.db.prepare('SELECT id, metadata, favorite, added FROM media_tracks ORDER BY added DESC').all()
      .map(row => ({ ...JSON.parse(String(row.metadata)), id: row.id, art: '', favorite: !!row.favorite, added: row.added }) as LocalTrack)
    const playlists = this.db.prepare('SELECT * FROM media_playlists ORDER BY name COLLATE NOCASE').all()
      .map(row => ({ id: String(row.id), name: String(row.name), tracks: JSON.parse(String(row.tracks)) as string[] }))
    return { tracks, playlists, queue: this.queue() }
  }

  async importFiles(paths: string[], reader: Pick<TagReader,'read'>, relink?: string) {
    let skipped = 0
    const exists = this.db.prepare('SELECT id FROM media_tracks WHERE path=?')
    const add = this.db.prepare('INSERT OR IGNORE INTO media_tracks(id,path,metadata,added) VALUES(?,?,?,?)')
    const replace = this.db.prepare('UPDATE OR IGNORE media_tracks SET path=?, metadata=? WHERE id=?')
    for (const file of paths) {
      if (!(await available(file)) || (!relink && exists.get(file))) { skipped++; continue }
      const metadata = JSON.stringify(await reader.read(file))
      const result = relink ? replace.run(file, metadata, relink) : add.run(randomUUID(), file, metadata, Date.now())
      if (!result.changes) skipped++
    }
    return { ...this.list(), skipped }
  }

  edit(input: unknown) {
    const op = libraryCommand.parse(input)
    this.transaction(() => {
      switch (op.type) {
        case 'favorite':
          this.db.prepare('UPDATE media_tracks SET favorite = 1 - favorite WHERE id=?').run(op.id)
          break
        case 'remove': {
          this.db.prepare('DELETE FROM media_tracks WHERE id=?').run(op.id)
          this.setState('queue', changeQueue(this.queue(), { type: 'remove', id: op.id }))
          const update = this.db.prepare('UPDATE media_playlists SET tracks=? WHERE id=?')
          for (const row of this.db.prepare('SELECT * FROM media_playlists').all()) {
            const tracks = JSON.parse(String(row.tracks)) as string[]
            if (tracks.includes(op.id)) update.run(JSON.stringify(tracks.filter(t => t !== op.id)), row.id)
          }
          break
        }
        case 'playlist': {
          if (!this.valid(op.tracks)) throw new Error('Track no longer available')
          const row = op.id ? this.db.prepare('UPDATE media_playlists SET name=?, tracks=? WHERE id=?')
            : this.db.prepare('INSERT INTO media_playlists(name,tracks,id) VALUES(?,?,?)')
          if (!row.run(op.name, JSON.stringify(op.tracks), op.id ?? randomUUID()).changes) throw new Error('Playlist unavailable')
          break
        }
        case 'deletePlaylist': this.db.prepare('DELETE FROM media_playlists WHERE id=?').run(op.id); break
      }
    })
    return this.list()
  }

  async missing(input: unknown) {
    const ids = z.array(id).max(100).parse(input)
    const absent = await Promise.all(ids.map(async key => {
      const path = this.path(key)
      return path && await available(path) ? '' : key
    }))
    return absent.filter(Boolean)
  }
}
