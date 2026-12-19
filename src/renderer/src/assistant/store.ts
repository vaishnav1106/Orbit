import { create } from 'zustand'
import { defaultRules, failure, type ActionResult } from '../../../shared/assistant/actions'
import type { AssistantMessage, AssistantRequest, AssistantState, Plan } from '../../../shared/assistant/api'
import { useWorkspace } from '../store/tasks'
import { mediaAction } from './media'

import { emptyAutomation } from '../../../shared/assistant/workflow'

import { off } from '../../../shared/assistant/ai'

import { defaults } from '../../../shared/assistant/context'

interface State {
  workflow: string
  config: AssistantState
  messages: AssistantMessage[]
  plan?: Plan
  busy: boolean
  progress: string
  draft: string
}

export const useAssistant = create<State>(() => ({
  workflow: '', config: { preferences: defaults, speechEnabled: false, ai: off, hasKey: false, automation: emptyAutomation, rules: defaultRules(), log: [] }, messages: [], busy: false, progress: '', draft: ''
}))
const { getState, setState } = useAssistant
export function message(kind: AssistantMessage['kind'], text: string, user = false) {
  const item: AssistantMessage = { role: user ? 'user' : 'assistant', kind, text, at: Date.now() }
  setState(s => ({ messages: [...s.messages.slice(-79),item] }))
}

export async function request(input: AssistantRequest) {
  try {
    const reply = await window.orbit.assistant(input)
    if (reply.messages && input.type === 'clearChat') setState({ messages: [] })
    if (reply.state) setState({ config: reply.state, ...(input.type === 'read' && reply.messages &&
      !getState().messages.length ? { messages: reply.messages } : {}) })
    if (reply.plan) setState({ plan: reply.plan })
    if (reply.result) result(reply.result)
    return reply
  } catch {
    message('error','The assistant service is unavailable. Check the local database and try again.')
  }
}

function result(value: ActionResult) {
  message(value.status === 'success' || value.status === 'skipped' ? 'result' : value.status, value.message)
}

export async function ask(text: string, voice = false) {
  if (!text.trim() || getState().busy) return
  if (/\bsk-[a-z0-9_-]{16,}/i.test(text)) {
    setState({ draft: '', plan: undefined })
    message('error','Use the masked prompt in Settings for credentials.')
    return
  }
  message('text',text,true)
  setState({ draft: '', plan: undefined, busy: true, progress: 'Recognizing command' })
  await request({ type: 'plan', text, voice })
  setState({ busy: false, progress: '' })
}

export async function askAI() {
  const { draft, busy } = getState()
  if (!draft.trim() || busy) return
  setState({ plan: undefined, busy: true, progress: 'Requesting AI proposal' })
  const response = await request({ type: 'askAI', text: draft })
  setState({ busy: false, progress: '', draft: response?.plan ? '' : draft })
}

export async function execute() {
  const { plan, busy } = getState()
  if (!plan || busy) return
  setState({ plan: undefined, busy: true, progress: plan.asks ? 'Awaiting permission' : 'Executing action' })
  message('preview',plan.detail)
  await request({ type: 'execute', token: plan.token })
  setState({ busy: false, progress: '' })
}

export function cancel() {
  setState({ plan: undefined })
  void request({ type: 'cancel' })
}

export function startAssistant() {
  const unsubscribe = window.orbit.onAssistant(event => {
    if (event.type === 'workspace') {
      if (event.workspace) useWorkspace.setState(event.workspace)
      const note = event.note
      if (note) useWorkspace.setState(s => ({ notes: [note,...s.notes.filter(n => n.id !== note.id)] }))
    }
    if (event.type === 'workflow') {
      setState({ workflow: event.progress })
      if (event.summary) { message('workflow',event.summary); void request({ type: 'read' }) }
    }
    if (event.type === 'progress') setState({ progress: event.message })
    if (event.type === 'client') {
      void mediaAction(event.action).catch(() => failure('Player unavailable.'))
        .then(result => window.orbit.assistant({ type: 'response', token: event.token, result }))
    }
  })
  void request({ type: 'read' })
  window.addEventListener('pagehide', unsubscribe, { once: true })
}
