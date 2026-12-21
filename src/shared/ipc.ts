import type { Operation as ConnectOperation, Status as ConnectStatus } from './connect'
import type { PowerAction, PowerResult, SystemSnapshot } from './system'
import type { ExternalRequest, MediaSession, MixRequest, MixerState } from './media'
import type { Library, LibraryCommand, Queue } from './library'
import type { HistoryCommand, HistorySummary } from './history'
import type { AssistantRequest, AssistantResponse, AssistantEvent } from './assistant/api'
import type { SpeechRequest, SpeechInfo, SpeechState } from './assistant/speech'
import type { CenterRequest, ControlState, MediaEvent, MiniRequest, MiniState } from './controls'
import type { Command, Result, NoteOutput, Workspace } from './productivity'

import type { PersonalRequest, PersonalReply, PersonalEvent } from './personal/schema'

export interface DueUpdate {
  workspace: Workspace
  notices: { title: string; body: string }[]
}

import type { Tool,ToolResult } from './release'
export const channels = {
  release:'orbit:release',
  personal: 'orbit:personal', personalEvent: 'orbit:personal-event', miniLook: 'orbit:mini-look',
  speech: 'orbit:speech',
  assistant: 'orbit:assistant',
  assistantEvent: 'orbit:assistant-event',
  history: 'orbit:listening',
  center: 'orbit:media-center',
  mediaEvent: 'orbit:media-event',
  mini: 'orbit:mini',
  miniUpdate: 'orbit:mini-update',
  library: 'orbit:library',
  queue: 'orbit:queue',
  artwork: 'orbit:artwork',
  missing: 'orbit:missing',
  sessions: 'orbit:media-sessions',
  sessionsChanged: 'orbit:media-sessions-changed',
  transport: 'orbit:transport',
  monitor: 'orbit:monitor',
  connect: 'orbit:connect',
  mixer: 'orbit:mixer',
  soundSettings: 'orbit:sound-settings',
  productivity: 'orbit:productivity',
  noteOutput: 'orbit:note-output',
  due: 'orbit:due',
  version: 'orbit:get-version',
  read: 'orbit:system-read',
  update: 'orbit:system-update',
  volume: 'orbit:set-volume',
  mute: 'orbit:set-mute',
  brightness: 'orbit:set-brightness',
  power: 'orbit:request-power'
} as const

export interface OrbitApi {
  release(action:Tool):Promise<ToolResult>
  personal(request: PersonalRequest): Promise<PersonalReply>
  onPersonal(callback: (event: PersonalEvent) => void): () => void
  speech(request: SpeechRequest): Promise<SpeechInfo | SpeechState>
  assistant(request: AssistantRequest): Promise<AssistantResponse>
  onAssistant(callback: (event: AssistantEvent) => void): () => void
  history(command: HistoryCommand): Promise<HistorySummary | null>
  center(command: CenterRequest): Promise<ControlState>
  onMediaEvent(callback: (event: MediaEvent) => void): () => void
  mini(command: MiniRequest): Promise<MiniState | null>
  onMini(callback: (data: MiniState) => void): () => void
  library(command: LibraryCommand): Promise<Library>
  saveQueue(queue: Queue): Promise<boolean>
  artwork(id: string): Promise<string>
  missing(ids: string[]): Promise<string[]>
  monitor(operation:import('./monitor').MonitorRequest):Promise<import('./monitor').MonitorState>
  connect(operation: ConnectOperation): Promise<ConnectStatus>
  mixer(request: MixRequest): Promise<MixerState | null>
  soundSettings(): Promise<boolean>
  sessions(): Promise<MediaSession[] | null>
  onSessions(callback: (sessions: MediaSession[] | null) => void): () => void
  transport(request: ExternalRequest): Promise<boolean>
  productivity(command: Command): Promise<Result>
  noteOutput(request: NoteOutput): Promise<boolean>
  onDue(callback: (update: DueUpdate) => void): () => void
  getVersion(): Promise<string>
  getSystem(): Promise<SystemSnapshot>
  onSystem(callback: (state: SystemSnapshot) => void): () => void
  setVolume(value: number): Promise<boolean>
  setMute(value: boolean): Promise<boolean>
  setBrightness(id: string, value: number): Promise<boolean>
  requestPower(action: PowerAction): Promise<PowerResult>
}
