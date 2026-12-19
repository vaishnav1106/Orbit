import { create } from 'zustand'
import { changeQueue, emptyQueue, type Library, type LibraryCommand, type Queue, type QueueChange } from '../../../shared/library'
import type { Action, MediaSession } from '../../../shared/media'
import { notify } from '../store/tasks'
import { localControls, useMedia } from './store'

export const useLibrary = create<Library & { busy: boolean; error: string; ready: boolean }>(() => ({
  tracks: [], playlists: [], queue: emptyQueue(), busy: false, error: '', ready: false
}))
const { getState, setState } = useLibrary
export const audio = new Audio()
audio.crossOrigin = 'anonymous'
audio.preload = 'metadata'
let loaded = ''
let art = ''
let lastSave = 0
let stalled = false

function publish() {
  const { queue: q, tracks } = getState()
  const track = tracks.find(t => t.id === q.current)
  if (!track) { useMedia.setState({ local: undefined }); return }
  const duration = Number.isFinite(audio.duration) ? audio.duration : track.duration
  const playing = !audio.paused && !stalled && !audio.ended
  const capabilities: Action[] = [playing ? 'pause' : 'play', 'toggle', 'stop', 'repeat', 'shuffle']
  if (duration && !audio.error) capabilities.push('seek')
  if (q.items.indexOf(q.current) < q.items.length - 1 || q.repeat === 'List') capabilities.push('next')
  capabilities.push('previous')
  const local: MediaSession = {
    id: 'local', app: 'local', name: 'ORBIT local', icon: '', art, capabilities, duration,
    title: track.title, artist: track.artist, album: track.album, shuffle: q.shuffle, repeat: q.repeat,
    position: audio.currentTime || 0, rate: audio.playbackRate, updated: Date.now(),
    status: audio.error ? 'Unavailable' : playing ? 'Playing' : stalled && !audio.paused ? 'Changing' : 'Paused'
  }
  useMedia.setState({ local })
}

function save() {
  const { queue, ready } = getState()
  if (!ready) return
  lastSave = Date.now()
  const position = audio.readyState && !audio.ended ? audio.currentTime : queue.position
  void window.orbit.saveQueue({ ...queue, position }).catch(() => false).then(ok => {
    if (!ok) notify('Could not save the playback queue.')
  })
}

function load(q: Queue, force = false) {
  setState({ queue: q })
  audio.volume = q.volume / 100
  audio.muted = q.muted
  if (loaded !== q.current || force) {
    audio.pause()
    loaded = q.current
    art = ''
    stalled = false
    setState({ error: '' })
    if (loaded) {
      audio.src = 'orbit-media://library/' + loaded
      void window.orbit.artwork(loaded).then(data => {
        if (loaded === q.current) { art = data; publish() }
      }).catch(() => {})
    } else {
      audio.removeAttribute('src')
      audio.load()
      if (useMedia.getState().selected === 'local') useMedia.setState({ selected: '' })
    }
  }
  publish()
}

export async function library(command: LibraryCommand) {
  if (getState().busy) return false
  setState({ busy: true })
  try {
    const result = await window.orbit.library(command)
    const initial = !getState().ready
    setState({ ready: true, tracks: result.tracks, playlists: result.playlists })
    const q = initial ? result.queue : command.type === 'remove'
      ? changeQueue(getState().queue, { type: 'remove', id: command.id }) : getState().queue
    load(q, command.type === 'relink' && command.id === loaded)
    if (result.skipped) notify(result.skipped + ' duplicate or unavailable files skipped.')
    return true
  } catch {
    notify('Unable to update the music library. Check file access and the local database.')
    return false
  } finally { setState({ busy: false }) }
}

async function play() {
  if (!loaded) return false
  if (audio.error) audio.load()
  try {
    await audio.play()
    return true
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
      setState({ error: 'Unable to play this file. Check its format or relink it in Library.' })
    }
    return false
  }
}

export function settings(patch: Partial<Pick<Queue, 'restore' | 'muted' | 'volume'>>) {
  load({ ...getState().queue, ...patch })
  save()
}

export async function enqueue(change: QueueChange, start = false) {
  const q = changeQueue(getState().queue, change)
  if (!q.current && (change.type === 'ended' || change.type === 'next')) {
    publish()
    save()
    return false
  }
  if (start && q.current === loaded && audio.readyState) audio.currentTime = 0
  load(q)
  save()
  if (start) {
    if (change.type !== 'ended') useMedia.setState({ selected: 'local' })
    return play()
  }
  return true
}

async function dispatch(action: Action, value?: number): Promise<boolean> {
  switch (action) {
    case 'toggle': return audio.paused ? play() : dispatch('pause')
    case 'play': return play()
    case 'pause': audio.pause(); break
    case 'stop': audio.pause(); audio.currentTime = 0; save(); break
    case 'seek':
      if (value === undefined || !Number.isFinite(value) || value < 0 || value > audio.duration) return false
      audio.currentTime = value
      break
    case 'shuffle':
    case 'repeat': return enqueue({ type: action })
    case 'next':
    case 'previous': return enqueue({ type: action }, true)
  }
  return true
}

export function startLocal() {
  localControls.send = dispatch
  audio.onloadedmetadata = () => {
    const q = getState().queue
    if (q.restore && q.position && q.position < audio.duration) audio.currentTime = q.position
    publish()
  }
  audio.onwaiting = () => { stalled = true; publish() }
  audio.onplaying = () => { stalled = false; setState({ error: '' }); publish() }
  audio.onpause = () => { publish(); save() }
  audio.onseeked = () => { publish(); save() }
  audio.ontimeupdate = () => {
    const last = useMedia.getState().local?.updated ?? 0
    if (Date.now() - last > 2000) publish()
    if (getState().queue.restore && Date.now() - lastSave > 8000) save()
  }
  audio.onended = () => void enqueue({ type: 'ended' }, true)
  window.addEventListener('beforeunload', save)
  audio.onerror = () => {
    if (!loaded) return
    setState({ error: 'File unavailable, corrupted or unsupported. Select Relink in Library to choose a replacement.' })
    publish()
  }
  window.addEventListener('pagehide', save)
  void library({ type: 'list' })
}
