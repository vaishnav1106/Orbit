export interface SpeechPreferences {
  language: string; voice: string; rate: number; volume: number; mode: 'Off' | 'Voice only' | 'All responses'
}
export const initialSpeech: SpeechPreferences = { language: 'en-US', voice: '', rate: 0, volume: 65, mode: 'Off' }
export type SpeechRequest = { type: 'info' | 'listen' | 'finish' | 'cancel' | 'quiet' | 'pause' | 'resume' | 'status' } |
  { type: 'save'; settings: SpeechPreferences } | { type: 'say'; text: string }
export interface SpeechState {
  listening: boolean; text: string; confidence: number; error: string; speaking: 'Ready' | 'Speaking' | 'Paused'
}
export interface SpeechInfo {
  languages: string[]
  voices: { name: string; language: string }[]
  settings: SpeechPreferences
}
export const quiet: SpeechState = { listening: false, text: '', confidence: 0, error: '', speaking: 'Ready' }
