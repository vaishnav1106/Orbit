export const actions = ['play','pause','toggle','next','previous','stop','seek','shuffle','repeat'] as const
export type Action = typeof actions[number]
export type PlaybackCapabilities = Action[]
export type PlaybackState = 'Playing' | 'Paused' | 'Stopped' | 'Opened' | 'Closed' | 'Changing' | 'Unavailable'
export type Repeat = 'None' | 'List' | 'Track'
export interface AudioSession { id: string; endpoint: string; name: string; volume: number; active: boolean; muted: boolean }
export interface AudioDevice { id: string; name: string; kind: string; current: boolean }
export interface MixerState { sessions: AudioSession[]; devices: AudioDevice[] }
export type MixRequest = { type: 'read' } | { type: 'volume'; id: string; level: number } | { type: 'mute'; id: string; muted: boolean }
export interface MediaMetadata {
  title: string
  artist: string
  album: string
  art: string
}
export interface MediaSession extends MediaMetadata {
  id: string
  app: string
  name: string
  icon: string
  capabilities: PlaybackCapabilities
  status: PlaybackState
  shuffle: boolean | null
  repeat: Repeat | ''
  position: number | null
  duration: number | null
  updated: number
  rate: number
}
export type ExternalRequest = { id: string; action: Action; value?: number }
export function resolveAction(session: MediaSession, action: Action): Action | undefined {
  const supported = session.capabilities
  if (supported.includes(action)) return action
  if (action === 'toggle') {
    if (session.status === 'Playing' && supported.includes('pause')) return 'pause'
    if (['Paused','Stopped','Opened'].includes(session.status) && supported.includes('play')) return 'play'
  }
}
export function positionAt(s: MediaSession, now: number) {
  if (s.position === null) return null
  const delta = s.status === 'Playing' && s.updated > 0 ? Math.max(0, now - s.updated) * s.rate / 1000 : 0
  return Math.max(0, Math.min(s.duration ?? Infinity, s.position + delta))
}
