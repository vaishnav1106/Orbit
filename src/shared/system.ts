export type PowerAction = 'lock' | 'sleep' | 'restart' | 'shutdown'
export type PowerResult = 'cancelled' | 'sent' | 'failed'

export interface Hardware {
  manufacturer: string | null
  model: string | null
  windows: string
  architecture: string
  processor: string | null
  vendor: string | null
  cores: number | null
  gpu: string[]
  installed: number | null
  health: number | null
}

export interface AudioState { volume: number; muted: boolean }
export interface DisplayState {
  id: string
  name: string
  method: 'WMI' | 'DDC/CI'
  brightness: number
}

export interface Battery {
  present: boolean
  percent: number | null
  ac: boolean | null
  charging: boolean | null
  seconds: number | null
}

export type Network = { connected: false } | {
  connected: true
  name: string
  kind: string
  ip: string
  received: number | null
  sent: number | null
  down: number | null
  up: number | null
}

export interface Capacity { total: number; available: number; used: number; percent: number }
export interface Drive { id: string; label: string | null; capacity: Capacity | null }

export interface Sample {
  at: number
  cpu: number | null
  memory: number | null
  down: number | null
  up: number | null
}

export interface SystemSnapshot {
  at: number
  uptime: number | null
  hardware: Hardware | null
  cpu: number | null
  logical: number
  cores: (number | null)[]
  frequency: number | null
  memory: Capacity | null
  commit: { used: number; limit: number } | null
  battery: Battery | null
  network: Network | null
  drivesAt?: number
  drives: Drive[] | null
  audio: AudioState | null
  displays: DisplayState[] | null
  history: Sample[]
  nativeAvailable: boolean
}
