import { create } from 'zustand'
import type { Action, MediaSession } from '../../../shared/media'
import { notify } from '../store/tasks'

export const useMedia = create<{
  sessions: MediaSession[] | null
  selected: string
  preferred: string
}>(() => ({ sessions: null, selected: '', preferred: '' }))

export function selectedSession({ sessions, selected, preferred }: ReturnType<typeof useMedia.getState>) {
  return sessions?.find(s => s.id === selected) ?? sessions?.find(s => s.app === preferred) ?? sessions?.[0]
}

export function startMedia() {
  const receive = (sessions: MediaSession[] | null) => useMedia.setState({ sessions })
  const unsubscribe = window.orbit.onSessions(receive)
  void window.orbit.sessions().then(receive)
  return unsubscribe
}

export async function transport(action: Action, value?: number, session = selectedSession(useMedia.getState())) {
  if (!session) return false
  const ok = await window.orbit.transport({ id: session.id, action, value }).catch(() => false)
  if (!ok) notify('Playback control unavailable. Check the selected media session.')
  return ok
}
