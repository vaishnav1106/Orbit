import { create } from 'zustand'
import type { Action, MediaSession } from '../../../shared/media'
import { notify } from '../store/tasks'

export const tabs = ['Now playing', 'Library', 'Playlists', 'Queue', 'Audio mixer', 'History', 'Preferences'] as const
export type MusicTab = typeof tabs[number]
export const useMusicTab = create<{ tab: MusicTab; search: number }>(() => ({ tab: 'Now playing', search: 0 }))

export const useMedia = create<{
  sessions: MediaSession[] | null
  local?: MediaSession
  selected: string
  preferred: string
}>(() => ({ sessions: null, selected: '', preferred: '' }))

export function selectedSession({ sessions, selected, preferred, local }: ReturnType<typeof useMedia.getState>) {
  if (selected === 'local') return local
  return sessions?.find(s => s.id === selected) ?? (preferred === 'local' ? local : undefined) ??
    sessions?.find(s => s.app === preferred) ?? sessions?.[0] ?? local
}

export const localControls: { send?: (action: Action, value?: number) => Promise<boolean> } = {}

export function startMedia() {
  const receive = (sessions: MediaSession[] | null) => useMedia.setState({ sessions })
  const unsubscribe = window.orbit.onSessions(receive)
  void window.orbit.sessions().then(receive)
  return unsubscribe
}

export async function transport(action: Action, value?: number, session = selectedSession(useMedia.getState())) {
  if (!session) return false
  if (session.id === 'local') return localControls.send?.(action, value) ?? false
  const ok = await window.orbit.transport({ id: session.id, action, value }).catch(() => false)
  if (!ok) notify('Playback control unavailable. Check the selected media session.')
  return ok
}
