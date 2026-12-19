import { z } from 'zod'
import {
  definitions, describe, failure, intents, type ActionDefinition, type ActionProposal, type ActionResult,
  type Field, type Intent, type Origin, type Permission, type PermissionRule
} from '../../shared/assistant/actions'

const phrase = z.string().trim().min(1).max(180).regex(/^[^\u0000-\u001f]+$/)
const types: Record<Field, z.ZodType> = {
  title: phrase, query: phrase, target: phrase, level: z.int().min(0).max(100),
  delta: z.int().min(-100).max(100).refine(n => n !== 0), minutes: z.int().min(1).max(180),
  date: z.iso.date(), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  view: z.enum(['today','upcoming','completed','unfinished','all','priority']),
  body: z.string().trim().min(1).max(4000)
}

function schema(id: Intent, definition: ActionDefinition) {
  const shape: Record<string,z.ZodType> = {}
  for (const key of definition.fields) shape[key] = types[key]
  for (const key of definition.optional) shape[key] = types[key].optional()
  if (id === 'media.timer') shape.minutes = z.int().min(1).max(1440)
  return z.strictObject(shape).refine(p => !p.time || !!p.date)
}

export interface Environment {
  rules: () => PermissionRule
  available: (action: ActionProposal) => string | undefined
  confirm: (detail: string, permissions: Permission[]) => Promise<boolean>
  dispatch: (action: ActionProposal, origin: Origin) => Promise<ActionResult>
}
const envelope = z.strictObject({ id: z.enum(intents as [Intent,...Intent[]]), params: z.record(z.string(),z.unknown()) })
export const registry = new Map(intents.map(id => {
  const definition = definitions[id]
  return [id, { ...definition, id, schema: schema(id, definition),
    handle: (env: Environment, action: ActionProposal, origin: Origin) => env.dispatch(action, origin) }]
}))

export function validate(input: unknown): ActionProposal | undefined {
  const parsed = envelope.safeParse(input)
  if (!parsed.success) return
  const { id, params } = parsed.data
  const result = registry.get(id)!.schema.safeParse(params)
  if (result.success) return { id, params: result.data as ActionProposal['params'] }
}

export function decision(permissions: Permission[], rules: PermissionRule, mandatory = false) {
  if (permissions.some(p => !rules[p] || rules[p] === 'Disabled')) return 'deny'
  if (mandatory || permissions.some(p => rules[p] !== 'Allow low risk')) return 'ask'
  return 'allow'
}

export function adjusted(current: number, delta: number) {
  if (![current,delta].every(Number.isInteger) || current < 0 || current > 100 || Math.abs(delta) > 100) return
  return Math.min(100, Math.max(0, current + delta))
}

export class ActionEngine {
  constructor(private env: Environment) {}
  async execute(input: unknown, origin: Origin, signal?: AbortSignal): Promise<ActionResult> {
    const action = validate(input)
    if (!action) return failure('Unknown action or invalid parameters. Check the command and its values.')
    const definition = registry.get(action.id)!
    const denied = (message: string): ActionResult => ({ status: 'denied', message })
    const cancelled: ActionResult = { status: 'cancelled', message: 'Cancelled before execution.' }
    try {
      if (signal?.aborted) return cancelled
      const problem = this.env.available(action)
      if (problem) return failure(problem)
      if (origin === 'trigger' && definition.risk === 'high') return denied('Power actions require a manual request.')
      if (origin === 'ai' && (definition.risk === 'high' || action.id === 'applications.launch'))
        return denied('This action requires a direct command.')
      if (action.id === 'workflows.run' && ['trigger','workflow','ai'].includes(origin)) return denied('Nested or model-selected workflows are blocked.')
      const rule = decision(definition.permission, this.env.rules(), definition.confirmation === 'always' || origin === 'ai')
      if (rule === 'deny') return denied('Permission disabled. Review Assistant permissions in Settings.')
      if (rule === 'ask') {
        if (origin === 'trigger') return denied('Unattended actions cannot answer permission requests.')
        if (!await this.env.confirm(describe(action), definition.permission)) return cancelled
      }
      if (signal?.aborted) return cancelled
      if (decision(definition.permission, this.env.rules()) === 'deny') return denied('Permission changed.')
      return await definition.handle(this.env, action, origin)
    } catch { return failure(definition.failure) }
  }
}
