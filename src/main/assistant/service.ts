import { randomUUID } from 'node:crypto'
import { dialog, type BrowserWindow } from 'electron'
import { z } from 'zod'
import { channels } from '../../shared/ipc'
import { definitions, describe, failure, type ActionProposal, type ActionResult, type Origin, type Permission } from '../../shared/assistant/actions'
import type { AssistantEvent, AssistantResponse, Plan } from '../../shared/assistant/api'
import type { SystemMonitor } from '../system/monitor'
import type { PowerService } from '../system/power'
import type { ProductivityDatabase } from '../productivity/database'
import type { Mixer } from '../media/mixer'
import { register } from '../media/ipc'
import { AssistantData, rulesSchema } from './data'
import { ActionEngine, decision } from './registry'
import { recognize } from './recognize'
import { productivity } from './productivity'
import { mixAction, systemAction } from './system'
import type { NativeHost } from '../system/windows'
import { SpeechService } from './speech'

const token = z.uuid()
const request = z.discriminatedUnion('type', [
  z.strictObject({ type: z.enum(['read','cancel','clear']) }),
  z.strictObject({ type: z.literal('plan'), text: z.string().trim().min(1).max(2000), voice: z.boolean() }),
  z.strictObject({ type: z.literal('execute'), token }),
  z.strictObject({ type: z.literal('rules'), rules: rulesSchema }),
  z.strictObject({ type: z.literal('response'), token, result: z.strictObject({
    status: z.enum(['success','denied','error','clarify','cancelled','skipped']), message: z.string().max(8000)
  }) })
])

export class AssistantService {
  readonly data: AssistantData
  readonly engine: ActionEngine
  private plan?: Plan
  private expires = 0
  private active?: AbortController
  private responses = new Map<string,(value: ActionResult) => void>()

  constructor(readonly window: BrowserWindow, readonly url: string, readonly db: ProductivityDatabase,
    readonly monitor: SystemMonitor, readonly power: PowerService, readonly mixer: Mixer, host: NativeHost) {
    this.data = new AssistantData(db.db)
    this.engine = new ActionEngine({
      rules: () => this.data.rules(), available: action => this.available(action),
      confirm: detail => this.confirm('Allow this assistant action?',detail),
      dispatch: (action,origin) => this.dispatch(action,origin)
    })
    register(window,url)(channels.assistant,1, input => this.handle(input))
    const speech = new SpeechService(host,this.data.read('speech'),prefs => this.data.save('speech',prefs),
      () => this.permitted('microphone','Listen locally to one English command for up to 15 seconds. No audio is saved.'),
      () => !window.isDestroyed() && window.isFocused())
    register(window,url)(channels.speech,1, value => speech.handle(value))
    window.on('blur', () => { void speech.cancel() })
    window.webContents.on('did-start-loading', () => { void speech.cancel() })
    window.once('closed', () => {
      this.active?.abort()
      for (const reply of this.responses.values()) reply(failure('Window closed.'))
    })
  }

  send = (event: AssistantEvent) => {
    if (!this.window.isDestroyed() && this.window.webContents.getURL() === this.url) this.window.webContents.send(channels.assistantEvent,event)
  }

  async confirm(message: string, detail: string) {
    if (this.window.isDestroyed() || !this.window.isFocused() || this.window.webContents.getURL() !== this.url) return false
    const answer = await dialog.showMessageBox(this.window, {
      title: 'ORBIT Assistant', message, detail: detail.slice(0,5000), type: 'question', buttons: ['Cancel','Allow once'], defaultId: 0, cancelId: 0
    })
    return answer.response === 1 && !this.window.isDestroyed() && this.window.webContents.getURL() === this.url
  }

  async permitted(permission: Permission, detail: string) {
    const gate = decision([permission],this.data.rules())
    return gate === 'allow' || (gate === 'ask' && await this.confirm('Allow this request?',detail))
  }

  private available(action: ActionProposal) {
    if (action.id.startsWith('system.power.') && !this.window.isFocused()) return 'Bring ORBIT to the foreground first.'
    if (action.id.startsWith('system.volume.') && !this.monitor.snapshot.audio) return 'Windows volume is unavailable.'
    if (action.id.startsWith('system.brightness.') && !this.monitor.snapshot.displays?.length) return 'No supported display detected.'
  }

  private client(action: ActionProposal) {
    return new Promise<ActionResult>(resolve => {
      const key = randomUUID()
      const timer = setTimeout(() => reply(failure('No playback confirmation arrived. Check the player.')),12000)
      const reply = (result: ActionResult) => { clearTimeout(timer); this.responses.delete(key); resolve(result) }
      this.responses.set(key,reply)
      this.send({ type: 'client', token: key, action })
    })
  }

  async dispatch(action: ActionProposal, _origin: Origin): Promise<ActionResult> {
    const id = action.id
    if (id.startsWith('system.') || id === 'time.get') return systemAction(action,this.monitor,this.power)
    if (['media.volume','media.mute','media.unmute'].includes(id)) return mixAction(action,this.mixer)
    if (id.startsWith('media.')) return this.client(action)
    if (id === 'applications.launch' || id === 'workflows.run') return failure('Register an approved destination or workflow first.')
    return productivity(action,this.db,this.send,45)
  }

  snapshot() {
    return { rules: this.data.rules(), log: this.data.log() }
  }

  propose(action: ActionProposal, origin: Origin) {
    const definition = definitions[action.id]
    this.expires = Date.now() + 90000
    this.plan = { token: randomUUID(), action, origin, detail: describe(action),
      asks: decision(definition.permission,this.data.rules(),origin === 'ai' || definition.risk === 'high') === 'ask' }
    return this.plan
  }

  async handle(input: unknown): Promise<AssistantResponse> {
    const parsed = request.safeParse(input)
    if (!parsed.success) return { result: failure('Invalid assistant request.') }
    const op = parsed.data
    if (op.type === 'response') { this.responses.get(op.token)?.(op.result); return {} }
    if (op.type === 'cancel') { this.active?.abort(); this.plan = undefined; return {} }
    if (op.type === 'rules') {
      if (!this.window.isFocused()) return { result: failure('Bring Settings to the foreground.') }
      this.data.save('rules',op.rules)
    }
    if (op.type === 'clear') this.db.db.exec('DELETE FROM assistant_log')
    if (op.type === 'plan') {
      this.plan = undefined
      const intent = recognize(op.text)
      if (intent.status !== 'recognized') return { result: { status: 'clarify', message: intent.message } }
      const plan = this.propose(intent.action,op.voice ? 'voice' : 'text')
      return { plan }
    }
    if (op.type === 'execute') {
      const plan = this.plan
      if (!plan || op.token !== plan.token || Date.now() > this.expires || this.active || !this.window.isFocused()) {
        return { result: failure('This preview expired or is unavailable. Ask again with ORBIT in front.') }
      }
      this.plan = undefined
      const controller = this.active = new AbortController()
      try {
        const result = await this.engine.execute(plan.action,plan.origin,controller.signal)
        this.data.record(plan.action.id,plan.origin,result.status)
        return { result, state: this.snapshot() }
      } finally { this.active = undefined }
    }
    return { state: this.snapshot() }
  }
}
