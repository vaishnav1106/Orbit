import { setTimeout as delay } from 'node:timers/promises'
import { z } from 'zod'
import { dayKey } from '../../shared/productivity'
import { definitions, describe, failure, type ActionProposal, type ActionResult, type PermissionRule } from '../../shared/assistant/actions'
import { conditions, triggers, type Workflow, type WorkflowStep, type AutomationTrigger } from '../../shared/assistant/workflow'
import { decision, validate } from './registry'

export const label = z.string().trim().min(1).max(80).regex(/^[^\u0000-\u001f\u202a-\u202e\u2066-\u2069]+$/)
const stepSchema = z.strictObject({
  action: z.unknown().transform(validate).refine(a => !!a && a.id !== 'workflows.run').transform(a => a!),
  delay: z.int().min(0).max(60), condition: z.enum(conditions)
})
export const workflowSchema = z.strictObject({
  id: z.uuid(), name: label, description: z.string().max(500), icon: label, enabled: z.boolean(),
  failure: z.enum(['Stop','Continue']),
  steps: z.array(stepSchema).min(1).max(12),
  trigger: z.strictObject({
    kind: z.enum(triggers), enabled: z.boolean(), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    days: z.array(z.int().min(0).max(6)).min(1).max(7), key: z.string().regex(/^[A-Z]$/),
    percent: z.int().min(1).max(99), cooldown: z.int().min(1).max(1440)
  })
}).refine(w => w.steps.reduce((total,s) => total + s.delay,0) <= 180 &&
  (!w.trigger.enabled || w.trigger.kind === 'Manual' || w.steps.every(s =>
    definitions[s.action.id].risk !== 'high' && !s.action.id.startsWith('focus.'))))

export interface Signals { ac?: boolean; battery?: number; focus?: boolean; completed?: boolean }
export function matches(condition: WorkflowStep['condition'], s: Signals) {
  switch (condition) {
    case 'Always': return true
    case 'On AC': return s.ac === true
    case 'On battery': return s.ac === false
    case 'During focus': return s.focus === true
    case 'Outside focus': return s.focus === false
  }
}
export function triggerKey(t: AutomationTrigger, now: Date, current: Signals, previous?: Signals) {
  if (!t.enabled) return
  if (t.kind === 'Schedule') {
    for (const back of [0,1]) {
      const date = new Date(now)
      date.setDate(date.getDate() - back)
      const key = dayKey(date) + 'T' + t.time
      const age = now.getTime() - new Date(key).getTime()
      if (t.days.includes(date.getDay()) && age >= 0 && age < 900000) return key
    }
  }
  if (!previous) return
  switch (t.kind) {
    case 'Focus started': if (current.focus && previous.focus === false) return 'start'; break
    case 'Focus completed': if (current.completed && previous.completed === false) return 'finish'; break
    case 'Battery below': if (current.battery !== undefined && previous.battery !== undefined &&
      current.battery < t.percent && previous.battery >= t.percent) return 'battery'; break
    case 'AC connected': if (current.ac && previous.ac === false) return 'connected'; break
    case 'AC disconnected': if (previous.ac && current.ac === false) return 'disconnected'
  }
}

export function preview(w: Workflow, rules: PermissionRule, inspect: (a: ActionProposal) => string | undefined) {
  return w.steps.map(({ action, condition, delay },i) => {
    const def = definitions[action.id]
    const gate = decision(def.permission,rules,def.risk === 'high')
    return [String(i+1) + '. ' + describe(action),condition, delay ? delay + 's delay' : '',
      gate === 'ask' ? 'Confirmation required' : gate === 'deny' ? 'Disabled' : '',inspect(action)].filter(Boolean).join(' · ')
  }).join('\n')
}

export class WorkflowEngine {
  private controller?: AbortController
  paused = false
  get running() { return !!this.controller }
  pause() { if (this.running) this.paused = !this.paused }
  stop() { this.controller?.abort() }

  async run(w: Workflow, signals: () => Signals,
    dispatch: (a: ActionProposal, signal: AbortSignal) => Promise<ActionResult>,
    report: (line: string) => void): Promise<ActionResult> {
    if (!w.enabled || !workflowSchema.safeParse(w).success) return failure('Configure and enable this workflow first.')
    if (this.running) return failure('A workflow is already running.')
    const controller = this.controller = new AbortController()
    const { signal } = controller
    const limit = setTimeout(() => controller.abort(),300000)
    const results: string[] = []
    let failed = false
    try {
      for (const [i,s] of w.steps.entries()) {
        const title = (i+1) + '/' + w.steps.length + ' · ' + definitions[s.action.id].name
        report(title)
        let remaining = s.delay * 1000
        while (!signal.aborted && (remaining > 0 || this.paused)) {
          const waiting = this.paused
          await delay(200,undefined,{ signal }).catch(() => {})
          if (!waiting) remaining -= 200
        }
        if (signal.aborted) break
        const result: ActionResult = !matches(s.condition,signals()) ? { status: 'skipped', message: 'Condition unmet or unavailable.' }
          : await dispatch(s.action,signal).catch(() => failure('Step failed.'))
        results.push(title + ' · ' + result.status + ' · ' + result.message)
        if (!['success','skipped'].includes(result.status)) {
          failed = true
          if (w.failure === 'Stop' || result.status === 'cancelled') break
        }
      }
      const status = signal.aborted ? 'cancelled' : failed ? 'error' : 'success'
      const heading = status === 'cancelled' ? 'Stopped or timed out' : failed ? 'Finished with failures' : 'Finished'
      return { status, message: [w.name + ' · ' + heading,...results].join('\n') }
    } finally {
      clearTimeout(limit)
      this.controller = undefined
      this.paused = false
    }
  }
}
