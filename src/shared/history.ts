export interface Observation {
  id: string; track: string; title: string; artist: string; album: string; source: string
  playing: boolean; ended: boolean
}
export interface ListeningRecord {
  id: string; title: string; artist: string; album: string; source: string; track: string
  start: number; duration: number; complete: boolean
}
export type Activity = { label: string; duration: number; plays: number }
export interface HistorySummary {
  enabled: boolean
  total: number
  recent: ListeningRecord[]
  local: string[]
  tracks: Activity[]
  artists: Activity[]
  apps: Activity[]
  days: Activity[]
}
export type HistoryCommand = { type: 'read' | 'clear' } | { type: 'enable'; enabled: boolean } |
  { type: 'observe'; item: Observation | null }
