import { z } from 'zod'
import type { NativeHost } from '../system/windows'
import { initialSpeech, quiet, type SpeechInfo, type SpeechPreferences, type SpeechState } from '../../shared/assistant/speech'

const settings = z.strictObject({
  language: z.string().regex(/^en-[A-Za-z]{2,6}$/), voice: z.string().max(160), rate: z.int().min(-10).max(10),
  volume: z.int().min(0).max(100), mode: z.enum(['Off','Voice only','All responses'])
})
const input = z.discriminatedUnion('type', [
  z.strictObject({ type: z.enum(['info','listen','finish','cancel','quiet','pause','resume','status']) }),
  z.strictObject({ type: z.literal('save'), settings }),
  z.strictObject({ type: z.literal('say'), text: z.string().min(1).max(1200) })
])
const state = z.object({
  text: z.string().max(4000), confidence: z.number(), listening: z.boolean(), error: z.string(),
  speaking: z.enum(['Ready','Speaking','Paused'])
})
const choices = z.object({
  languages: z.array(z.string()), voices: z.array(z.object({ name: z.string(), language: z.string() }))
})
const encode = (value: string) => Buffer.from(value).toString('base64')

export class SpeechService {
  get enabled() { return this.prefs.mode !== 'Off' }
  private active = false
  private version = 0
  private prefs: SpeechPreferences
  constructor(private host: NativeHost, prefs: unknown, private persist: (value: SpeechPreferences) => void,
    private permit: () => Promise<boolean>, private focused: () => boolean) {
    this.prefs = settings.safeParse(prefs).data ?? initialSpeech
  }

  async handle(value: unknown): Promise<SpeechInfo | SpeechState> {
    const op = input.parse(value)
    if (op.type === 'info') {
      const info = choices.safeParse(await this.host.request('speech|info'))
      return { languages: [], voices: [], ...info.data, settings: this.prefs }
    }
    let command: string = op.type
    if (op.type === 'save') {
      if (!this.focused()) return { ...quiet, error: 'Open Settings to change speech.' }
      this.persist(op.settings)
      this.prefs = op.settings
      if (op.settings.mode !== 'Off') return quiet
      command = 'quiet'
    }
    if (op.type === 'listen') {
      const version = ++this.version
      if (this.active || !this.focused() || !(await this.permit()) || !this.focused() || version !== this.version)
        return { ...quiet, error: 'Listening was cancelled or denied. Review microphone access in Settings.' }
      this.active = true
      command = 'listen|' + this.prefs.language
    }
    if (op.type === 'cancel') { this.version++; this.active = false }
    if (op.type === 'say') {
      if (this.active || this.prefs.mode === 'Off') return quiet
      command = ['say',encode(this.prefs.voice),this.prefs.rate,this.prefs.volume,encode(op.text)].join('|')
    }
    const result = state.safeParse(await this.host.request(`speech|${command}`).catch(() => null))
    if (!result.success) {
      if (this.active) void this.cancel()
      return { ...quiet, error: 'Speech unavailable. Check the installed Windows speech components, microphone and privacy settings.' }
    }
    this.active = result.data.listening
    return result.data
  }

  cancel() {
    if (this.active) {
      this.version++
      this.active = false
      return this.host.request('speech|cancel')
    }
  }
}
