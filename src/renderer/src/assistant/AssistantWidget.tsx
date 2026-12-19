import { useState } from 'react'
import { ArrowUp, ArrowUpRight } from 'lucide-react'
import { todayContext } from '../../../shared/assistant/context'
import { useWorkspace } from '../store/tasks'
import { useSystem } from '../store/system'
import { useNow } from '../productivity/Common'
import { IconButton } from '../components/IconButton'
import type { Page } from '../layout/navigation'
import { ask, request, useAssistant } from './store'
import { Core } from './AssistantPage'
import { VoiceButton } from './Speech'
import { useVoice } from './voice'

import type { WidgetConfiguration } from '../../../shared/personal/widgets'
import {usePersonal} from '../personal/store'
import {allowed} from '../../../shared/personal/preferences'
export function AssistantWidget({ navigate,config:options={} }: { navigate: (page: Page) => void;config?:WidgetConfiguration }) {
  const suggestions=usePersonal(s=>s.identity.suggestions)
  const prefs=usePersonal(s=>s.options)
  const { config, progress, busy, workflow } = useAssistant()
  const { preferences: p, rules, automation } = config
  const { speaking, listening, starting } = useVoice()
  const battery = useSystem(s => s.disconnected ? null : s.snapshot?.battery?.percent)
  const memory = useSystem(s => s.disconnected ? null : Math.floor(s.snapshot?.memory?.percent ?? 0))
  const workspace = useWorkspace()
  const now = useNow(60000)
  const { summary, suggestion } = todayContext({ rules, battery, memory, preferences: p, now, workspace: workspace.ready ? workspace : undefined })
  const [draft, set] = useState('')
  const recent = automation.runs[0]
  function send(text: string) { navigate('Assistant'); set(''); void ask(text) }
  function dismiss(minutes: number) {
    if (!suggestion) return
    const key = suggestion.category
    const next = minutes ? { snoozed: { ...p.snoozed, [key]: Date.now() + minutes * 60000 } } : { disabled: [...p.disabled,key] }
    void request({ type: 'preferences', value: { ...p,...next } })
  }
  const status = workflow || progress || (listening ? 'Listening' : starting ? 'Starting microphone' : speaking !== 'Ready' ? speaking : '')
  const shortcuts = suggestions.length?suggestions:['Give me today’s summary','What is my next deadline?',p.editor && 'Open ' + p.editor,
    p.workspace && 'Open ' + p.workspace,p.playlist && 'Play playlist ' + p.playlist,p.routine && 'Run workflow ' + p.routine]
  return <section className="suite suite-card mt-5" aria-label="Assistant overview">
    <header className="suite-line">
      <div className="suite-tools"><Core active={!!status && options.animate!==false} /><div>
        <strong>{p.display} · {status || 'Ready'}</strong>
        {summary && <p className="subtle">Today · {summary}</p>}
      </div></div>
      <button className="secondary-button" onClick={() => navigate('Assistant')}>Open Assistant<ArrowUpRight size={16} /></button>
    </header>
    <form className="assistant-composer" onSubmit={e => { e.preventDefault(); send(draft) }}>
      <VoiceButton open={() => navigate('Assistant')} />
      <input placeholder="Ask ORBIT or type a command…" aria-label="Quick command" value={draft} maxLength={2000} onChange={e => set(e.target.value)} />
      <IconButton type="submit" label="Review command" icon={ArrowUp} disabled={busy || !draft.trim()} />
    </form>
    <div className="suite-tools prompts">
      {options.commands!==false && [...new Set(shortcuts.filter(Boolean))].map(label => <button key={label} disabled={busy} onClick={() => send(label)}>{label}</button>)}
    </div>
    {allowed(prefs,'Assistant') && options.suggestions!==false && suggestion && <div className="suite-line flex-wrap gap-2">
      <span>{suggestion.text}</span>
      <div className="suite-tools prompts">
        <button onClick={() => navigate(suggestion.page)}>Open {suggestion.page}</button>
        <button onClick={() => dismiss(prefs.snooze)}>Snooze {prefs.snooze} min</button>
        <button onClick={() => dismiss(1440)}>Dismiss</button>
        <button onClick={() => dismiss(0)}>Disable {suggestion.category.toLowerCase()}</button>
      </div>
    </div>}
    {recent && <span className="subtle">Last workflow · {recent.name} · {recent.status} · {new Date(recent.at).toLocaleString(p.language)}</span>}
  </section>
}
