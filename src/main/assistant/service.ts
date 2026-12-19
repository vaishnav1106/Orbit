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

import { Automation, automationInput } from './automation'
import { Launcher } from './launcher'

import { AIService } from './ai'
import { aiInput } from './provider'

import { Memory, contextInput } from './memory'
import { sensitive } from './provider'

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
  readonly memory: Memory
  readonly speech: SpeechService
  readonly ai: AIService
  readonly automation: Automation
  get busy() { return !!this.active }
  readonly data: AssistantData
  readonly engine: ActionEngine
  private plan?: Plan
  private expires = 0
  private active?: AbortController
  private responses = new Map<string,(value: ActionResult) => void>()

  constructor(readonly window: BrowserWindow, readonly url: string, readonly db: ProductivityDatabase,
    readonly monitor: SystemMonitor, readonly power: PowerService, readonly mixer: Mixer, host: NativeHost, private onWorkflow?:()=>void) {
    this.data = new AssistantData(db.db)
    this.engine = new ActionEngine({
      rules: () => this.data.rules(), available: action => this.available(action),
      confirm: detail => this.confirm('Allow this assistant action?',detail),
      dispatch: (action,origin) => this.dispatch(action,origin)
    })
    this.memory = new Memory(this.data)
    this.ai = new AIService(this,host)
    this.automation = new Automation(this,new Launcher(this.data,host,window,this.confirm.bind(this)))
    this.automation.configure()
    register(window,url)(channels.assistant,1, input => this.handle(input))
    const speech = this.speech = new SpeechService(host,this.data.read('speech'),prefs => this.data.save('speech',prefs),
      () => this.permitted('microphone','Listen locally to one English command for up to 15 seconds. No audio is saved.'),
      () => !window.isDestroyed() && window.isFocused())
    register(window,url)(channels.speech,1, value => speech.handle(value))
    window.on('blur', () => { void speech.cancel() })
    window.webContents.on('did-start-loading', () => { void speech.cancel() })
    window.once('closed', () => {
      this.ai.cancel()
      this.automation.close()
      this.active?.abort()
      for (const reply of this.responses.values()) reply(failure('Window closed.'))
    })
  }

  send = (event: AssistantEvent) => {
    if(event.type==='workflow'&&event.summary)this.onWorkflow?.()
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

  available(action: ActionProposal) {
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
    if (id === 'applications.launch') return this.automation.launcher.launch(String(action.params.target),_origin === 'trigger')
    if (id === 'workflows.run') {
      const w = this.automation.find(String(action.params.target))
      return w ? this.automation.execute(w,false) : failure('No matching workflow. Check Routines.')
    }
    return productivity(action,this.db,this.send,this.memory.preferences.focus)
  }

  snapshot() {
    return { preferences: this.memory.preferences, speechEnabled: this.speech.enabled, ai: this.ai.config, hasKey: this.ai.hasKey, automation: this.automation.snapshot(), rules: this.data.rules(), log: this.data.log() }
  }

  propose(action: ActionProposal, origin: Origin) {
    if (action.id === 'focus.start' && action.params.minutes == null) action = { ...action, params: { minutes: this.memory.preferences.focus } }
    const definition = definitions[action.id]
    this.expires = Date.now() + 90000
    const workflow = action.id === 'workflows.run' && this.automation.find(String(action.params.target))
    const detail = describe(action) + (workflow ? '\n' + this.automation.preview(workflow) : '')
    this.plan = { token: randomUUID(), action, origin, detail,
      asks: decision(definition.permission,this.data.rules(),origin === 'ai' || definition.risk === 'high') === 'ask' }
    return this.plan
  }

  async handle(input: unknown): Promise<AssistantResponse> {
    const parsed = request.safeParse(input)
    if (!parsed.success) {
      const context = contextInput.safeParse(input).data
      if (context && this.window.isFocused()) {
        if (context.type === 'clearChat') { this.plan = undefined; this.memory.clear(); return { messages: [] } }
        const value = context.type === 'preferences' ? context.value : undefined
        this.memory.save(value)
        return { state: this.snapshot(), ...(!value?.history ? { messages: [] } : {}) }
      }
      const ai = aiInput.safeParse(input)
      if (ai.success) { this.plan = undefined; return this.ai.handle(ai.data) }
      const automation = automationInput.safeParse(input)
      if (!automation.success || !this.window.isFocused()) return { result: failure('Check the fields and limits. Automatic triggers cannot control focus or Windows power.') }
      if (!['pauseWorkflow','stopWorkflow','testWorkflow'].includes(automation.data.type)) this.plan = undefined
      const result = await this.automation.manage(automation.data)
      return { result, state: this.snapshot() }
    }
    const op = parsed.data
    if (op.type === 'response') { this.responses.get(op.token)?.(op.result); return {} }
    if (op.type === 'cancel') { this.ai.cancel(); if (this.active) this.automation.engine.stop(); this.active?.abort(); this.plan = undefined; return {} }
    if (op.type === 'rules') {
      if (!this.window.isFocused()) return { result: failure('Bring Settings to the foreground.') }
      this.ai.cancel()
      if (op.rules.microphone === 'Disabled') await this.speech.cancel()
      this.data.save('rules',op.rules)
    }
    if (op.type === 'clear') {
      this.db.db.exec('DELETE FROM assistant_log')
      this.data.save('runs',[])
    }
    if (op.type === 'read') return { messages: this.memory.history(), state: this.snapshot() }
    if (op.type === 'plan') {
      this.plan = undefined
      if (sensitive(op.text)) return { result: failure('Keep credentials out of chat. Use the masked prompt in Settings.') }
      const intent = recognize(op.text)
      if (intent.status !== 'recognized') return { result: { status: 'clarify', message: intent.message } }
      if (!intent.action.id.startsWith('notes.')) this.memory.append('user','text',op.text)
      const plan = this.propose(intent.action,op.voice ? 'voice' : 'text')
      return { plan }
    }
    if (op.type === 'execute') {
      const plan = this.plan
      if (!plan || op.token !== plan.token || Date.now() > this.expires || this.active || this.automation.engine.running || !this.window.isFocused()) {
        return { result: failure('This preview expired or is unavailable. Ask again with ORBIT in front.') }
      }
      this.plan = undefined
      const controller = this.active = new AbortController()
      try {
        const result = await this.engine.execute(plan.action,plan.origin,controller.signal)
        this.data.record(plan.action.id,plan.origin,result.status)
        if (plan.origin !== 'ai' && !plan.action.id.startsWith('notes.') && plan.action.id !== 'workflows.run')
          this.memory.append('assistant',result.status === 'success' ? 'result' : 'error',result.message)
        return { result, state: this.snapshot() }
      } finally { this.active = undefined }
    }
    return { state: this.snapshot() }
  }
}
