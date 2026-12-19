export const shortcuts = ['Toggle playback','Next track','Previous track','Toggle mute','Volume up','Volume down','Open mini player','Show or hide ORBIT'] as const
export type Shortcut = typeof shortcuts[number]
export const visuals = ['Off','Spectrum','Waveform','Minimal'] as const
export interface MediaPreferences {
  focus: { target: string; playlist: string; volume: number | null; start: boolean; resume: boolean; pause: boolean; breaks: boolean }
  pinned: boolean
  preferred: string
  visual: typeof visuals[number]
  keys: Partial<Record<Shortcut,string>>
}
export type SleepTimer = { target: string; name: string; deadline: number }
export interface ControlState {
  prefs: MediaPreferences
  sleep: SleepTimer | null
  conflicts: Shortcut[]
}
export interface MiniState {
  id: string; title: string; artist: string; art: string
  playing: boolean; toggle: boolean; next: boolean; previous: boolean; volume: number | null; muted: boolean
}
export type CenterRequest =
  | { type: 'read' | 'open' | 'cancel' }
  | { type: 'preferences'; prefs: MediaPreferences }
  | { type: 'snapshot'; data: MiniState }
  | { type: 'sleep'; target: string; name: string; minutes: number }
  | { type: 'extend'; minutes: number }
export type MiniRequest = { type: 'read' | 'expand' | 'close' } |
  { type: 'control'; id: string; action: 'Toggle playback' | 'Previous track' | 'Next track' | 'Toggle mute' | 'volume'; value?: number }

export type MediaEvent =
  | { type: 'state'; state: ControlState }
  | { type: 'pauseLocal' }
  | { type: 'message'; message: string }
  | { type: 'control'; action: Shortcut | 'volume'; id?: string; value?: number }

export const initialPrefs = (): MediaPreferences => ({
  pinned: false, preferred: '', visual: 'Off', keys: {},
  focus: { target: 'local', playlist: '', volume: null, start: false, resume: false, pause: false, breaks: false }
})
