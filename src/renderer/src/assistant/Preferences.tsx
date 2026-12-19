import { useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { categories, defaults, type AssistantPreferences } from '../../../shared/assistant/context'
import { Select } from '../productivity/Common'
import { request, useAssistant } from './store'

export function Preferences() {
  const { preferences, automation } = useAssistant(s => s.config)
  const [form, edit] = useState(preferences)
  const [info, show] = useState('')
  function patch(value: Partial<AssistantPreferences>) { edit({ ...form,...value }); show('') }
  async function save(reset = false) {
    const r = await request(reset ? { type: 'resetPreferences' } : { type: 'preferences', value: form })
    if (r?.state) {
      edit(r.state.preferences)
      show(reset ? 'Personal preferences reset.' : 'Preferences saved.')
    } else show('Check the names, limits and retention period.')
  }
  return <section className="suite-card builder">
    <h3><SlidersHorizontal size={17} />Personal preferences</h3>
    <p className="subtle">Use nicknames and approved destination names only. Leave optional fields empty to remove them.</p>
    <div className="key-grid my-4">
      {([['name','Preferred name'],['display','Assistant display name'],['editor','Coding application'],['workspace','Workspace folder'],
        ['playlist','Favorite playlist'],['routine','Preferred workflow']] as const).map(([key,label]) =>
        <label key={key}>{label}<input className="field" maxLength={120} value={form[key]} list={'pref-' + key}
          onChange={e => patch({ [key]: e.target.value })} />
          <datalist id={'pref-' + key}>{(key === 'routine' ? automation.workflows : key === 'editor' || key === 'workspace' ? automation.targets : [])
            .map(t => <option key={t.id} value={t.name} />)}</datalist></label>)}
      <label>English locale<Select label="English locale" value={form.language} options={['en-US','en-GB','en-IN'] as const} set={language => patch({ language })} /></label>
      <label>Responses<Select label="Response style" value={form.style} options={['Concise','Detailed'] as const} set={style => patch({ style })} /></label>
      {([['focus','Default focus minutes',180],['goal','Daily focus goal in minutes',1440],['battery','Low battery %',99],['retention','History retention in days',90]] as const)
        .map(([key,label,max]) => <label key={key}>{label}<input className="field" type="number" min="1" max={max} value={form[key]}
          onChange={e => patch({ [key]: +e.target.value })} /></label>)}
    </div>
    <label><input type="checkbox" checked={form.history} onChange={e => patch({ history: e.target.checked })} /> Save recent commands and results locally</label>
    <p className="subtle">Up to 80 messages in local SQLite. Disabling history or resetting preferences clears saved messages. Action logs use the same retention period.</p>
    <h4 className="mt-4">Home suggestions</h4>
    <div className="suite-tools my-3">
      {categories.map(c => <label key={c}><input type="checkbox" checked={!form.disabled.includes(c)}
        onChange={e => patch({ disabled: e.target.checked ? form.disabled.filter(v => c !== v) : [...form.disabled,c] })} /> {c}</label>)}
    </div>
    <div className="suite-tools">
      <button className="primary-button" onClick={() => void save()}>Save preferences</button>
      <button className="secondary-button" onClick={() => void save(true)}>Reset personal preferences</button>
      <button className="secondary-button" onClick={() => patch({ snoozed: defaults.snoozed })}>Restore dismissed suggestions</button>
      <p role="status">{info}</p>
    </div>
  </section>
}
