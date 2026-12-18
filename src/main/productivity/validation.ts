import { z } from 'zod'
import { colors, icons, modes, priorities, repeats, statuses, type Command, type NoteOutput } from '../../shared/productivity'

const id = z.string().min(1).max(128).regex(/^[a-zA-Z0-9_.:-]+$/)
const title = z.string().trim().min(1).max(180)
const date = z.iso.date().refine(day => day >= '0001-01-01' && day <= '9999-12-31')
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const empty = z.literal('')
const description = z.string().max(8000)
const edit = { id: id.optional() }
const taskFields = z.strictObject({
  title, description, priority: z.enum(priorities), date: date.or(empty), time: time.or(empty),
  project: id.or(empty), tags: z.array(z.string().trim().min(1).max(80)).max(100),
  subtasks: z.array(z.strictObject({ title, done: z.boolean() })).max(200),
  estimate: z.int().min(0).max(99999), repeat: z.enum(repeats)
}).refine(fields => !!fields.date || (!fields.time && fields.repeat === 'Never'))

export const legacyTask = z.strictObject({ id, title, done: z.boolean() })
const noteTitle = z.string().max(240)
export const command: z.ZodType<Command> = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('load'), legacy: z.array(legacyTask).max(100000) }),
  z.strictObject({ type: z.literal('task'), ...edit, fields: taskFields }),
  z.strictObject({
    type: z.literal('move'), id, status: z.enum(statuses).optional(),
    target: id.optional(), after: z.boolean().optional()
  }),
  z.strictObject({ type: z.literal('duplicate'), id }),
  z.strictObject({
    type: z.literal('archive'), kind: z.enum(['task', 'project']), id, archived: z.boolean()
  }),
  z.strictObject({
    type: z.literal('trash'), kind: z.enum(['task', 'note', 'appointment', 'tracker']), id, deleted: z.boolean()
  }),
  z.strictObject({
    type: z.literal('project'), ...edit, fields: z.strictObject({
      name: title, description, color: z.enum(colors), icon: z.enum(icons)
    })
  }),
  z.strictObject({
    type: z.literal('note'), version: z.int().nonnegative(),
    note: z.strictObject({
      id, title: noteTitle, body: z.string().max(1_000_000), folder: z.string().max(100),
      tags: z.string().max(1000), pinned: z.boolean(), favorite: z.boolean()
    })
  }),
  z.strictObject({ type: z.literal('timer'), action: z.enum(['start', 'pause', 'finish', 'reset']) }),
  z.strictObject({
    type: z.literal('configure'), mode: z.enum(modes), minutes: z.int().min(1).max(180), taskId: id.or(empty)
  }),
  z.strictObject({
    type: z.literal('appointment'), ...edit,
    fields: z.strictObject({ title, date, time, reminder: z.boolean(), done: z.boolean() })
  }),
  z.strictObject({ type: z.literal('tracker'), ...edit, title, habit: z.boolean() }),
  z.strictObject({ type: z.literal('check'), id, day: date })
])

export const output: z.ZodType<NoteOutput> = z.strictObject({
  action: z.enum(['export', 'copy']), format: z.enum(['md', 'txt']),
  title: noteTitle, content: z.string().max(4_000_000)
})
