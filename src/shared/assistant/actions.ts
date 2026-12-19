export const permissions = {
  system: 'Read system information', audio: 'Modify audio settings', brightness: 'Modify brightness',
  media: 'Control media', tasks: 'Read tasks and activity', editTasks: 'Modify tasks, habits and focus',
  notes: 'Read notes', createNotes: 'Create notes', calendar: 'Read calendar', events: 'Create events and reminders',
  launch: 'Launch approved destinations', workflows: 'Run approved workflows', power: 'Windows power operations',
  microphone: 'Use microphone', cloud: 'Use cloud AI', share: 'Share selected context'
} as const
export type Permission = keyof typeof permissions
export const levels = ['Disabled','Ask every time','Allow low risk'] as const
export type PermissionRule = Record<Permission, typeof levels[number]>
export function defaultRules(): PermissionRule {
  return Object.fromEntries(Object.keys(permissions).map(key => [key,
    ['microphone','cloud','share'].includes(key) ? levels[0] :
    ['system','tasks','calendar'].includes(key) ? levels[2] : levels[1]])) as PermissionRule
}

export const fields = {
  title: 'Title', query: 'Search text', target: 'Exact name', level: 'Percent (0–100)', delta: 'Change in percentage points',
  minutes: 'Minutes', date: 'Local date', time: 'Local time', view: 'Task view', body: 'Note text'
} as const
export type Field = keyof typeof fields
export type Parameters = Partial<Record<Field,string | number>>
export interface ActionDefinition {
  name: string
  description: string
  permission: Permission[]
  fields: Field[]
  optional: Field[]
  risk: 'low' | 'high'
  confirmation: 'always' | 'permission'
  capability: string
  failure: string
}
function define(name: string, access: Permission | Permission[], params: Field[] = [], optional: Field[] = [], hint = ''): ActionDefinition {
  const permission = Array.isArray(access) ? access : [access]
  const high = access === 'power'
  return { name, description: hint || name, permission, fields: params, optional, capability: permission.map(p => permissions[p]).join(' · '),
    risk: high ? 'high' : 'low', confirmation: high ? 'always' : 'permission', failure: name + ' could not be completed.' }
}

export const definitions = {
  'system.volume.get': define('Read Windows volume','system'),
  'system.volume.set': define('Set Windows volume','audio',['level']),
  'system.volume.adjust': define('Adjust Windows volume','audio',['delta']),
  'system.volume.mute': define('Mute Windows','audio'),
  'system.volume.unmute': define('Unmute Windows','audio'),
  'system.brightness.get': define('Read display brightness','system'),
  'system.brightness.set': define('Set brightness','brightness',['level'],['target']),
  'system.brightness.adjust': define('Adjust brightness','brightness',['delta'],['target']),
  'system.cpu.get': define('Check CPU usage','system'),
  'system.memory.get': define('Check memory usage','system'),
  'system.storage.get': define('Check free storage','system'),
  'system.network.get': define('Check network activity','system'),
  'system.battery.get': define('Check battery','system'),
  'system.hardware.get': define('Show hardware information','system'),
  'system.uptime.get': define('Check system uptime','system'),
  'system.power.lock': define('Lock Windows','power'),
  'system.power.sleep': define('Put Windows to sleep','power'),
  'system.power.shutdown': define('Shut down Windows','power'),
  'system.power.restart': define('Restart Windows','power'),
  'time.get': define('Show local date and time','system'),
  'tasks.create': define('Create task','editTasks',['title'],['date','time']),
  'tasks.list': define('List tasks','tasks',['view']),
  'tasks.search': define('Search tasks','tasks',['query']),
  'tasks.complete': define('Complete one task',['tasks','editTasks'],['target']),
  'tasks.next': define('Show next deadline','tasks'),
  'tasks.recommend': define('Recommend a task for today','tasks'),
  'projects.create': define('Create project','editTasks',['title']),
  'notes.create': define('Create note','createNotes',['title'],['body']),
  'notes.search': define('Search notes','notes',['query']),
  'focus.start': define('Start focus session','editTasks',[],['minutes']),
  'focus.pause': define('Pause focus session','editTasks'),
  'focus.resume': define('Resume focus session','editTasks'),
  'focus.stop': define('Finish focus session','editTasks'),
  'calendar.tomorrow': define('Show tomorrow’s schedule','calendar'),
  'calendar.list': define('List upcoming events','calendar',[],['date']),
  'calendar.create': define('Create event','events',['title','date','time']),
  'reminders.create': define('Set reminder','events',['title','date','time']),
  'routines.progress': define('Check daily routine progress','tasks'),
  'habits.complete': define('Check off one habit',['tasks','editTasks'],['target']),
  'activity.stats': define('Summarize productivity','tasks'),
  'daily.summary': define('Summarize today',['tasks','calendar']),
  'media.play': define('Play selected media','media'),
  'media.pause': define('Pause selected media','media'),
  'media.next': define('Next track','media'),
  'media.previous': define('Previous track','media'),
  'media.current': define('Show current track','media'),
  'media.select': define('Select media source','media',['target']),
  'media.playlist': define('Start local playlist','media',['target']),
  'media.search': define('Search local tracks','media',['query']),
  'media.mini': define('Open mini player','media'),
  'media.timer': define('Start media sleep timer','media',['minutes']),
  'media.cancelTimer': define('Cancel media sleep timer','media'),
  'media.volume': define('Set application volume','audio',['target','level']),
  'media.mute': define('Mute application','audio',['target']),
  'media.unmute': define('Unmute application','audio',['target']),
  'applications.launch': define('Open approved destination','launch',['target']),
  'workflows.run': define('Run workflow','workflows',['target'])
} satisfies Record<string,ActionDefinition>

export type Intent = keyof typeof definitions
export const intents = Object.keys(definitions) as Intent[]
export type ActionProposal = { id: Intent; params: Parameters }
export type Origin = 'text' | 'voice' | 'ai' | 'workflow' | 'trigger'
export type CommandIntent =
  | { status: 'recognized'; action: ActionProposal }
  | { status: 'clarify' | 'unknown'; message: string }
export type ActionResult = { status: 'success' | 'denied' | 'error' | 'clarify' | 'cancelled' | 'skipped'; message: string }
export const success = (message: string): ActionResult => ({ status: 'success', message })
export const failure = (message: string): ActionResult => ({ status: 'error', message })
export const clarify = (message: string): ActionResult => ({ status: 'clarify', message })

export function describe({ id, params }: ActionProposal) {
  return [definitions[id].name, ...Object.entries(params).map(([key,value]) =>
    fields[key as Field] + ' · ' + value)].join(' — ')
}
