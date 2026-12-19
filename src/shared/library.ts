import type { MediaMetadata, Repeat } from './media'

export interface LocalTrack extends MediaMetadata {
  id: string
  duration: number | null
  genre: string
  added: number
  favorite: boolean
}
export interface Playlist { id: string; name: string; tracks: string[] }
export type QueueItem = LocalTrack['id']
export interface Queue {
  items: QueueItem[]
  current: string
  shuffle: boolean
  repeat: Repeat
  volume: number
  muted: boolean
  restore: boolean
  position: number
}
export const emptyQueue = (): Queue => ({
  items: [], current: '', shuffle: false, repeat: 'None', volume: 65, muted: false, restore: false, position: 0
})
export type QueueChange =
  | { type: 'replace'; items: string[]; current?: string }
  | { type: 'play' | 'nextUp' | 'append' | 'remove'; id: string }
  | { type: 'move'; id: string; by: 1 | -1 }
  | { type: 'shuffle' | 'repeat' | 'clear' }
  | { type: 'next' | 'previous' | 'ended' }

export function move(items: string[], id: string, by: number) {
  const index = items.indexOf(id)
  if (index < 0 || index + by < 0 || index + by >= items.length) return items
  const result = [...items]
  result.splice(index, 1)
  result.splice(index + by, 0, id)
  return result
}

export function changeQueue(q: Queue, change: QueueChange, random = Math.random): Queue {
  const index = q.items.indexOf(q.current)
  const other = (id: string) => q.items.filter(t => t !== id)
  const select = (current: string, items = q.items) => ({ ...q, items, current, position: 0 })
  switch (change.type) {
    case 'replace': return select(change.current || change.items[0] || '', [...new Set(change.items)])
    case 'play': return select(change.id, q.items.includes(change.id) ? q.items : [...q.items, change.id])
    case 'append': return q.items.includes(change.id) ? q : { ...q, items: [...q.items, change.id] }
    case 'nextUp': {
      if (change.id === q.current) return q
      const items = other(change.id)
      items.splice(items.indexOf(q.current) + 1, 0, change.id)
      return { ...q, items }
    }
    case 'remove': {
      const items = other(change.id)
      return q.current === change.id ? select(items[index] ?? items.at(-1) ?? '', items) : { ...q, items }
    }
    case 'clear': return select('', [])
    case 'move': return { ...q, items: move(q.items, change.id, change.by) }
    case 'repeat': return { ...q, repeat: q.repeat === 'None' ? 'List' : q.repeat === 'List' ? 'Track' : 'None' }
    case 'shuffle': {
      if (q.shuffle) return { ...q, shuffle: false }
      const items = other(q.current)
      for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1))
        const temp = items[i]
        items[i] = items[j]
        items[j] = temp
      }
      if (q.current) items.unshift(q.current)
      return { ...q, items, shuffle: true }
    }
    case 'previous': return select(q.items[index - 1] ?? (q.repeat === 'List' ? q.items.at(-1) : q.current) ?? '')
    case 'ended':
    case 'next': {
      if (change.type === 'ended' && q.repeat === 'Track') return select(q.current)
      const next = q.items[index + 1] ?? (q.repeat === 'List' ? q.items[0] : '')
      return select(next || '')
    }
  }
}

export interface Library { tracks: LocalTrack[]; playlists: Playlist[]; queue: Queue; skipped?: number }
export type LibraryCommand =
  | { type: 'list' | 'files' | 'folder' }
  | { type: 'favorite' | 'remove' | 'relink' | 'deletePlaylist'; id: string }
  | { type: 'playlist'; id?: string; name: string; tracks: string[] }
