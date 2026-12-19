import type { ActionProposal, Intent, Parameters } from './actions'

export const triggers = ['Manual','Schedule','Shortcut','Focus started','Focus completed','Battery below','AC connected','AC disconnected'] as const
export const conditions = ['Always','On AC','On battery','During focus','Outside focus'] as const
export interface WorkflowStep {
  action: ActionProposal
  delay: number
  condition: typeof conditions[number]
}
export interface AutomationTrigger {
  kind: typeof triggers[number]
  enabled: boolean
  time: string
  days: number[]
  percent: number
  key: string
  cooldown: number
}
export interface Workflow {
  id: string
  name: string
  icon: string
  description: string
  enabled: boolean
  trigger: AutomationTrigger
  steps: WorkflowStep[]
  failure: 'Stop' | 'Continue'
}
export interface Destination {
  id: string
  name: string
  icon: string
  aliases: string[]
  kind: 'Application' | 'Folder' | 'Website'
  ask: boolean
}
export interface AutomationExecution { name: string; at: number; status: string; automated: boolean }
export interface AutomationState {
  targets: Destination[]
  installed: string[]
  workflows: Workflow[]
  conflicts: string[]
  runs: AutomationExecution[]
}
export const emptyAutomation: AutomationState = { targets: [], installed: [], workflows: [], conflicts: [], runs: [] }
export type AutomationRequest =
  | { type: 'register'; target: Omit<Destination,'icon' | 'id'>; source: string }
  | { type: 'forget' | 'deleteWorkflow'; id: string }
  | { type: 'saveWorkflow' | 'testWorkflow'; workflow: Workflow }
  | { type: 'pauseWorkflow' | 'stopWorkflow' }

export function step(id: Intent, params: Parameters = {}): WorkflowStep {
  return { action: { id, params }, delay: 0, condition: 'Always' }
}
export function draft(name = '', icon = 'Orbit', description = '', ...steps: WorkflowStep[]): Workflow {
  return { id: crypto.randomUUID(), name, description, icon, failure: 'Stop', enabled: false,
    trigger: { kind: 'Manual', enabled: false, time: '09:00', days: [1,2,3,4,5], percent: 20, key: 'J', cooldown: 5 },
    steps: steps.length ? steps : [step('time.get')] }
}
const launch = (target: string) => step('applications.launch',{ target })
const volume = (level: number) => step('system.volume.set',{ level })
const tasks = (view: string) => step('tasks.list',{ view })
export function templates() {
  return [
    draft('Coding Mode','Code','Choose your editor and workspace aliases. Add a playlist step for music.',
      launch('Visual Studio Code'),launch('My coding workspace'),volume(35),tasks('today'),step('focus.start',{ minutes: 45 })),
    draft('Study Mode','Book','Choose your study app and notes query. Add a media pause step if needed.',
      launch('Study app'),step('focus.start'),step('notes.search',{ query: 'Study' })),
    draft('Morning Routine','Sun','Review your day.',step('time.get'),step('calendar.list'),tasks('priority'),step('system.battery.get'),step('system.cpu.get')),
    draft('Night Mode','Moon','Adjust the levels for your display and speakers.',step('system.brightness.set',{ level: 25 }),
      volume(20),step('media.pause'),step('calendar.tomorrow')),
    draft('Meeting Mode','Video','Choose your meeting app alias.',step('media.pause'),volume(50),launch('Meeting app')),
    draft('End-of-Day Review','List','Review completed tasks, focus and habits.',step('activity.stats'),tasks('unfinished'))
  ]
}
