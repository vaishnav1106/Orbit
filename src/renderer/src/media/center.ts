import { create } from 'zustand'
import { initialPrefs, type CenterRequest, type ControlState, type MediaEvent, type MediaPreferences, type MiniState } from '../../../shared/controls'
import { resolveAction } from '../../../shared/media'
import { notify } from '../store/tasks'
import { useSystem } from '../store/system'
import { audio, settings, useLibrary } from './player'
import { selectedSession, transport, useMedia } from './store'

export const useCenter = create<ControlState>(() => ({ prefs: initialPrefs(), conflicts: [], sleep: null }))

function apply(state: ControlState) {
  useCenter.setState(state)
  useMedia.setState({ preferred: state.prefs.preferred })
}

export async function center(request: CenterRequest) {
  try { apply(await window.orbit.center(request)); return true }
  catch { notify('Media control unavailable. Check the selected session.'); return false }
}

export function prefer(patch: Partial<MediaPreferences>) {
  return center({ type: 'preferences', prefs: { ...useCenter.getState().prefs, ...patch } })
}

function volume() {
  return selectedSession(useMedia.getState())?.id === 'local' ? useLibrary.getState().queue : useSystem.getState().snapshot?.audio
}

export async function setAudio(key: 'volume' | 'muted', value: number | boolean) {
  if (selectedSession(useMedia.getState())?.id === 'local') {
    if (key === 'volume' && typeof value === 'number') settings({ volume: value })
    if (key === 'muted' && typeof value === 'boolean') settings({ muted: value })
  } else {
    const result = key === 'volume' ? await window.orbit.setVolume(Number(value)) : await window.orbit.setMute(Boolean(value))
    if (!result) notify('Windows audio control failed.')
  }
}

function receive(event: MediaEvent) {
  if (event.type === 'state') {
    if(useCenter.getState().sleep&&!event.state.sleep)void window.orbit.personal({type:'mediaEnded'})
    return apply(event.state)
  }
  if (event.type === 'message') return notify(event.message)
  if (event.type === 'pauseLocal') { audio.pause(); notify('Local sleep timer ended.'); return }
  const s = selectedSession(useMedia.getState())
  if (event.id && s?.id !== event.id) return
  const a = volume()
  switch (event.action) {
    case 'Toggle playback': return void transport('toggle')
    case 'Next track': return void transport('next')
    case 'Previous track': return void transport('previous')
    case 'Toggle mute': if (a) void setAudio('muted', !a.muted); break
    case 'Volume up':
    case 'Volume down':
    case 'volume':
      if (a) void setAudio('volume', event.value ?? Math.max(0, Math.min(100, a.volume + (event.action === 'Volume up' ? 5 : -5))))
      break
  }
}

function snapshot(): MiniState {
  const s = selectedSession(useMedia.getState())
  const a = volume()
  return {
    id: s?.id ?? '', title: s?.title || s?.name || 'No media selected', artist: s?.artist || s?.name || 'Open Music to get started',
    art: s?.art || '', playing: s?.status === 'Playing', toggle: !!s && !!resolveAction(s, 'toggle'),
    next: !!s?.capabilities.includes('next'), previous: !!s?.capabilities.includes('previous'),
    volume: a?.volume ?? null, muted: !!a?.muted
  }
}

export function startCenter() {
  let previous: MiniState | undefined
  function sync() {
    const data = snapshot()
    if (previous && (Object.keys(data) as (keyof MiniState)[]).every(k => previous![k] === data[k])) return
    previous = data
    void window.orbit.center({ type: 'snapshot', data }).catch(() => { previous = undefined })
  }
  const cleanup = [window.orbit.onMediaEvent(receive), useMedia.subscribe(sync), useLibrary.subscribe(sync), useSystem.subscribe(sync)]
  void center({ type: 'read' })
  sync()
  window.addEventListener('pagehide', () => cleanup.forEach(fn => fn()), { once: true })
}
