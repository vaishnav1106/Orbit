import { z } from 'zod'
import type { NativeHost } from '../system/windows'
import type { MixerState } from '../../shared/media'

const id = z.string().regex(/^[A-F0-9]{64}$/)
const level = z.int().min(0).max(100)
const name = z.string().max(512)
const request = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('read') }),
  z.strictObject({ type: z.literal('volume'), id, level }),
  z.strictObject({ type: z.literal('mute'), id, muted: z.boolean() })
])
const snapshot = z.object({
  devices: z.array(z.object({ name, id, current: z.boolean(), kind: name })),
  sessions: z.array(z.object({ name, id, endpoint: id, active: z.boolean(), volume: level, muted: z.boolean() }))
})
export class Mixer {
  private state: MixerState | null = null
  constructor(private host: NativeHost) {}
  async handle(value: unknown) {
    const parsed = request.safeParse(value)
    if (!parsed.success) return null
    const op = parsed.data
    if (op.type !== 'read' && !this.state?.sessions.some(s => s.id === op.id)) return null
    const result = await this.host.request(op.type === 'read' ? 'mixer' :
      `mixer|${op.type}|${op.type === 'mute' ? Number(op.muted) : op.level}|${op.id}`)
    const state = snapshot.safeParse(result)
    this.state = state.success ? state.data : null
    return this.state
  }
}
