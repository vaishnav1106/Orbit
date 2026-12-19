import { useState } from 'react'
import { ArrowDown, ArrowUp, Book, Code, Copy, ListChecks, Moon, Orbit, Play, Sun, Trash2, Video } from 'lucide-react'
import { definitions, describe, fields, intents, type Intent, type Field } from '../../../shared/assistant/actions'
import { conditions, draft, step, templates, triggers, type AutomationTrigger, type Workflow, type WorkflowStep } from '../../../shared/assistant/workflow'
import { IconButton } from '../components/IconButton'
import { Select } from '../productivity/Common'
import { ask, request, useAssistant } from './store'

const icons = { Orbit, Code, Book, Sun, Moon, Video, List: ListChecks }
export function WorkflowControls() {
  const line = useAssistant(s => s.workflow)
  return line && <div className="suite-tools" role="status">{line}
    <button className="secondary-button" onClick={() => void request({ type: 'pauseWorkflow' })}>{line.startsWith('Paused') ? 'Resume workflow' : 'Pause workflow'}</button>
    <button className="secondary-button" onClick={() => void request({ type: 'stopWorkflow' })}>Stop workflow</button>
  </div>
}

function Step({ value, set }: { value: WorkflowStep; set: (v: WorkflowStep) => void }) {
  const { id, params } = value.action
  const def = definitions[id]
  function parameter(key: Field, raw: string) {
    const next = { ...params }
    if (!raw) delete next[key]
    else next[key] = ['level','minutes','delta'].includes(key) ? Number(raw) : raw
    set({ ...value, action: { id, params: next } })
  }
  return <div className="key-grid">
    <label>Action<select className="field" value={id} onChange={e => set(step(e.target.value as Intent))}>
      {intents.filter(k => k !== 'workflows.run').map(k => <option key={k} value={k}>{definitions[k].name}</option>)}
    </select></label>
    {[...def.fields,...def.optional].map(key => <label key={key}>{fields[key]} {def.optional.includes(key) && '(optional)'}
      {key === 'view' ? <select className="field" value={params.view ?? ''} onChange={e => parameter(key,e.target.value)}>
        <option value="">Choose view</option>{['today','priority','completed','unfinished','upcoming','all'].map(view => <option key={view}>{view}</option>)}
      </select> : <input className="field" value={params[key] ?? ''} type={key === 'date' || key === 'time' ? key :
        ['minutes','level','delta'].includes(key) ? 'number' : 'text'} onChange={e => parameter(key,e.target.value)} />}
    </label>)}
    <label>Run if<Select label="Condition" options={conditions} value={value.condition} set={condition => set({ ...value, condition })} /></label>
    <label>Delay in seconds<input className="field" type="number" min="0" max="60" value={value.delay}
      onChange={e => set({ ...value, delay: Number(e.target.value) })} /></label>
  </div>
}

function Trigger({ value: t, patch }: { value: AutomationTrigger; patch: (v: Partial<AutomationTrigger>) => void }) {
  return <div className="key-grid">
    <label>Trigger<Select label="Trigger" options={triggers} value={t.kind} set={kind => patch({ kind, enabled: false })} /></label>
    {t.kind !== 'Manual' && <>
      <label>Cooldown in minutes<input type="number" min="1" max="1440" className="field" value={t.cooldown} onChange={e => patch({ cooldown: +e.target.value })} /></label>
      <label><span><input type="checkbox" checked={t.enabled} onChange={e => patch({ enabled: e.target.checked })} /> Enable trigger</span></label>
    </>}
    {t.kind === 'Schedule' && <>
      <label>Local time<input type="time" className="field" value={t.time} onChange={e => patch({ time: e.target.value })} /></label>
      <div className="suite-tools">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((day,i) =>
        <label key={day}><input type="checkbox" checked={t.days.includes(i)}
          onChange={e => patch({ days: e.target.checked ? [...t.days,i] : t.days.filter(d => d !== i) })} />{day}</label>)}</div>
    </>}
    {t.kind === 'Shortcut' && <label>Ctrl + Alt + Shift +<input className="field" maxLength={1} value={t.key} onChange={e => patch({ key: e.target.value.toUpperCase() })} /></label>}
    {t.kind === 'Battery below' && <label>Battery %<input className="field" type="number" value={t.percent} onChange={e => patch({ percent: +e.target.value })} /></label>}
  </div>
}

export function Builder({ open }: { open: () => void }) {
  const { workflows, conflicts, runs } = useAssistant(s => s.config.automation)
  const rules = useAssistant(s => s.config.rules)
  const [form, edit] = useState<Workflow>()
  const [info, show] = useState('')
  function start(w?: Workflow) { edit(w); show('') }
  function patch(v: Partial<Workflow>) { if (form) edit({ ...form,...v }); show('') }
  function launch(name: string) { open(); void ask('Run workflow ' + name) }
  async function save(workflow: Workflow, test = false, run = false) {
    const reply = await request({ type: test ? 'testWorkflow' : 'saveWorkflow', workflow })
    show(reply?.result?.message ?? 'Unable to save changes.')
    if (!test && reply?.result?.status === 'success') {
      edit(undefined)
      if (run) launch(workflow.name)
    }
  }
  return <section className="suite suite-card builder mt-5">
    <div className="suite-line"><h3><Orbit size={18} />Automation workflows</h3>
      {!form && <button className="primary-button" onClick={() => start(draft())}>New workflow</button>}</div>
    <p className="subtle">Checklists stay separate. Enabled workflows can run by name. Triggers need ORBIT open and low-risk permissions. Schedules catch up for 15 minutes.</p>
    <WorkflowControls />
    {conflicts.map(c => <p className="text-warning" key={c}>{c}</p>)}
    {!form ? <>
      {workflows.map(w => {
        const Icon = icons[w.icon as keyof typeof icons] ?? Orbit
        return <div key={w.id} className="log-row flex-wrap gap-2">
          <div><strong><Icon size={16} className="inline mr-2 text-accent" />{w.name}</strong>
            <p className="subtle">{w.steps.length} steps · {w.trigger.enabled ? w.trigger.kind : 'Manual'} · {w.enabled ? 'Enabled' : 'Disabled'}</p></div>
          <div className="suite-tools">
            <button className="secondary-button" onClick={() => start(w)}>Edit</button>
            <button className="secondary-button" onClick={() => void save({ ...w, enabled: !w.enabled })}>{w.enabled ? 'Disable' : 'Enable'}</button>
            <IconButton icon={Play} label={'Preview ' + w.name} disabled={!w.enabled} onClick={() => launch(w.name)} />
            <IconButton icon={Copy} label="Duplicate workflow" onClick={() => start({ ...w, name: w.name + ' copy', id: crypto.randomUUID(), enabled: false })} />
            <IconButton icon={Trash2} label="Delete workflow" onClick={() => void request({ type: 'deleteWorkflow', id: w.id })} />
          </div>
        </div>
      })}
      <h4>Start from a disabled template</h4>
      <div className="suite-tools prompts">{templates().map(w => <button key={w.name} onClick={() => start(w)}>{w.name}</button>)}</div>
      {!!runs.length && <details><summary>Run history</summary>{runs.map((r,i) => <p key={i}>{new Date(r.at).toLocaleString()} · {r.name} · {r.automated ? 'Trigger' : 'Manual'} · {r.status}</p>)}</details>}
    </> : <>
      <div className="key-grid">
        <label>Name<input className="field" maxLength={80} value={form.name} onChange={e => patch({ name: e.target.value })} /></label>
        <label>Icon<Select label="Workflow icon" options={Object.keys(icons)} value={form.icon} set={icon => patch({ icon })} /></label>
        <label>Description<input className="field" value={form.description} onChange={e => patch({ description: e.target.value })} /></label>
        <label>On failure<Select label="Failure policy" options={['Stop','Continue'] as const} value={form.failure} set={failure => patch({ failure })} /></label>
      </div>
      <Trigger value={form.trigger} patch={v => patch({ trigger: { ...form.trigger,...v } })} />
      <p className="subtle">Up to 12 steps, 60 seconds per delay, 180 seconds total delay. Background triggers cannot control focus or power. Conditions use allowed context only.</p>
      {form.steps.map((s,i) => {
        const steps = [...form.steps]
        const def = definitions[s.action.id]
        const move = (j: number) => { steps.splice(i,1); steps.splice(j,0,s); patch({ steps }) }
        return <div className="suite-card" key={i}>
          <div className="suite-line"><span>{i+1}. {describe(s.action)} · {def.risk === 'high' || def.permission.some(p => rules[p] !== 'Allow low risk') ? 'Check permissions' : 'Allowed'}</span>
            <div className="suite-tools">
              <IconButton label="Move earlier" icon={ArrowUp} disabled={!i} onClick={() => move(i-1)} />
              <IconButton label="Move later" icon={ArrowDown} disabled={i === steps.length-1} onClick={() => move(i+1)} />
              <IconButton label="Remove step" icon={Trash2} disabled={steps.length === 1} onClick={() => patch({ steps: steps.filter((_,j) => i !== j) })} />
            </div>
          </div>
          <Step value={s} set={value => { steps[i] = value; patch({ steps }) }} />
        </div>
      })}
      <div className="suite-tools">
        <button className="secondary-button" disabled={form.steps.length >= 12} onClick={() => patch({ steps: [...form.steps,step('time.get')] })}>Add step</button>
        <button className="secondary-button" onClick={() => void save(form,true)}>Dry run</button>
        <label><input type="checkbox" checked={form.enabled} onChange={e => patch({ enabled: e.target.checked })} /> Enabled</label>
        <button className="primary-button" onClick={() => void save(form)}>Save workflow</button>
        <button className="secondary-button" disabled={!form.enabled} onClick={() => void save(form,false,true)}>Save and review run</button>
        <button className="secondary-button" onClick={() => start()}>Cancel</button>
      </div>
    </>}
    {info && <p role="status" className="whitespace-pre-line">{info}</p>}
  </section>
}
