import { globalShortcut } from 'electron'
import { z } from 'zod'
import { failure, success, type ActionProposal, type ActionResult } from '../../shared/assistant/actions'
import type { AutomationRequest, AutomationState, Workflow } from '../../shared/assistant/workflow'
import type { AssistantService } from './service'
import { Launcher, registerTarget } from './launcher'
import { workflowSchema, WorkflowEngine, preview, triggerKey, type Signals } from './workflow'
import { isBreak } from '../../shared/productivity'
import { decision } from './registry'

export const automationInput = z.discriminatedUnion('type',[
  registerTarget,
  z.strictObject({ type: z.enum(['deleteWorkflow','forget']), id: z.uuid() }),
  z.strictObject({ type: z.enum(['saveWorkflow','testWorkflow']), workflow: workflowSchema }),
  z.strictObject({ type: z.enum(['pauseWorkflow','stopWorkflow']) })
])
const run = z.strictObject({ name: z.string(), at: z.number(), status: z.string(), automated: z.boolean() })
const lastRun = z.strictObject({ at: z.number(), slot: z.string() })

export class Automation {
  readonly engine = new WorkflowEngine()
  private interval?: NodeJS.Timeout
  private keys = new Set<string>()
  private conflicts: string[] = []
  private line = ''
  private closed = false
  private saving = false
  constructor(private service: AssistantService, readonly launcher: Launcher) {}
  get data() { return this.service.data }
  all(): Workflow[] { return this.data.items('workflow',workflowSchema) }
  find(name: string) { return this.all().find(w => w.name.toLowerCase() === name.toLowerCase()) }
  runs() { return z.array(run).safeParse(this.data.read('runs')).data ?? [] }
  snapshot(): AutomationState {
    return { ...this.launcher.snapshot(), workflows: this.all(), conflicts: this.conflicts, runs: this.runs() }
  }
  preview(w: Workflow) {
    return preview(w,this.data.rules(),a => {
      if (a.id === 'applications.launch') {
        const item = this.launcher.find(String(a.params.target))
        return !item ? 'Unregistered destination' : item.ask ? 'Launch confirmation required' : item.name
      }
      return this.service.available(a)
    })
  }
  signals(): Signals {
    const rules = this.data.rules()
    const battery = rules.system === 'Allow low risk' && this.service.monitor.snapshot.battery
    const timer = rules.tasks === 'Allow low risk' ? this.service.db.timer() : undefined
    return {
      ac: battery ? battery.ac ?? undefined : undefined, battery: battery ? battery.percent ?? undefined : undefined,
      focus: timer && timer.since !== null && !isBreak(timer.mode),
      completed: timer && timer.finished && !isBreak(timer.mode)
    }
  }
  private report = (line: string) => {
    this.line = line
    this.service.send({ type: 'workflow', progress: this.engine.paused ? 'Paused · ' + line : line })
  }
  async execute(w: Workflow, automated: boolean) {
    if (this.closed || this.engine.running || this.saving || !w.enabled) return failure('Workflow disabled or another operation is active.')
    const origin = automated ? 'trigger' : 'workflow'
    const result = await this.engine.run(w,() => this.signals(),async (a: ActionProposal,signal) => {
      if (decision(['workflows'],this.data.rules()) === 'deny' || (automated && this.data.rules().workflows !== 'Allow low risk'))
        return failure('Workflow permission revoked.')
      const outcome = await this.service.engine.execute(a,origin,signal)
      if (!this.closed) this.data.record(a.id,origin,outcome.status)
      return outcome
    },this.report)
    if (!this.closed) {
      this.data.save('runs',[{ name: w.name, automated, at: Date.now(), status: result.status },...this.runs()].slice(0,40))
      if (automated) this.data.record('workflows.run',origin,result.status)
      this.service.send({ type: 'workflow', progress: '', summary: automated ? result.message : undefined })
    }
    return result
  }
  private fire(w: Workflow, slot: string) {
    const now = Date.now()
    const key = 'last-' + w.id
    const last = lastRun.safeParse(this.data.read(key)).data
    if (last && (now - last.at < w.trigger.cooldown * 60000 || (w.trigger.kind === 'Schedule' && last.slot === slot))) return
    this.data.save(key,{ at: now, slot })
    if (this.data.rules().workflows !== 'Allow low risk' || this.service.busy || this.engine.running || this.saving) {
      this.data.record('workflows.run','trigger','blocked or busy')
      this.service.send({ type: 'workflow', progress: this.engine.running ? this.line : '', summary: w.name + ' skipped. Check workflow permissions or concurrent runs.' })
      return
    }
    void this.execute(w,true).catch(() => this.report(''))
  }
  configure() {
    this.release()
    const enabled = this.all().filter(w => w.enabled && w.trigger.enabled && w.trigger.kind !== 'Manual')
    this.conflicts = []
    for (const w of enabled.filter(w => w.trigger.kind === 'Shortcut')) {
      const key = 'Control+Alt+Shift+' + w.trigger.key
      try {
        if (!globalShortcut.isRegistered(key) && globalShortcut.register(key,() => {
          try { this.fire(w,'key') } catch { this.report('') }
        })) { this.keys.add(key); continue }
      } catch { /* Registration may be unavailable on this platform. */ }
      this.conflicts.push(key + ' unavailable for ' + w.name)
    }
    const timed = enabled.filter(w => w.trigger.kind !== 'Shortcut')
    if (!timed.length) return
    let previous: Signals | undefined
    const tick = () => {
      try {
        const current = this.signals()
        for (const w of timed) {
          const key = triggerKey(w.trigger,new Date(),current,previous)
          if (key) this.fire(w,key)
        }
        previous = current
      } catch { this.report('') }
    }
    this.interval = setInterval(tick,10000)
  }
  private release() {
    clearInterval(this.interval)
    for (const key of this.keys) globalShortcut.unregister(key)
    this.keys.clear()
  }
  close() { this.closed = true; this.release(); this.engine.stop() }

  async manage(op: AutomationRequest): Promise<ActionResult | undefined> {
    if (op.type === 'pauseWorkflow') { this.engine.pause(); this.report(this.line); return }
    if (op.type === 'stopWorkflow') { this.engine.stop(); return }
    if (op.type === 'testWorkflow') return success('Dry run only · No actions executed\n' + this.preview(op.workflow))
    if (this.engine.running || this.saving || this.service.busy) return failure('Wait for the current operation to finish.')
    this.saving = true
    try {
      if (op.type === 'register') return await this.launcher.register(op)
      if (op.type === 'forget' || op.type === 'deleteWorkflow') {
        const target = op.type === 'forget'
        const item = (target ? this.launcher.snapshot().targets : this.all()).find(i => i.id === op.id)
        if (!item || !await this.service.confirm('Remove from ORBIT?',item.name)) return failure('Removal cancelled.')
        this.data.remove(target ? 'target' : 'workflow',op.id)
        if (!target) this.data.db.prepare('DELETE FROM assistant_settings WHERE name=?').run('last-' + op.id)
      }
      if (op.type === 'saveWorkflow') {
        const w = op.workflow
        const other = this.find(w.name)
        if ((other && other.id !== w.id) || this.all().filter(i => i.id !== w.id).length >= 48)
          return failure('Use a unique workflow name. Limit 48 workflows.')
        if (w.enabled && w.trigger.enabled && w.trigger.kind !== 'Manual') {
          const text = [w.name,w.trigger.kind,JSON.stringify(w.trigger),this.preview(w)].join('\n')
          if (text.length > 4800 || !await this.service.confirm('Allow this automatic workflow while ORBIT is open?',text))
            return failure('Automatic workflow was not approved. Check the preview length and trigger.')
        }
        this.data.put('workflow',w.id,w)
      }
      this.configure()
      return success('Changes saved.')
    } finally { this.saving = false }
  }
}
