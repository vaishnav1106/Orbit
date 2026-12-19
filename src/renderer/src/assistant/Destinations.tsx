import { useState } from 'react'
import { FolderOpen, Trash2 } from 'lucide-react'
import { IconButton } from '../components/IconButton'
import { Select } from '../productivity/Common'
import type { Destination } from '../../../shared/assistant/workflow'
import { request, useAssistant } from './store'

export function Destinations() {
  const { installed, targets } = useAssistant(s => s.config.automation)
  const [kind, choose] = useState<Destination['kind']>('Application')
  const [source, select] = useState('')
  const [name, label] = useState('')
  const [aliases, alias] = useState('')
  const [ask, prompt] = useState(true)
  const [info, show] = useState('')
  async function add() {
    const result = await request({ type: 'register', source, target: { kind, name, ask, aliases: aliases.split(',').map(t => t.trim()).filter(Boolean) } })
    show(result?.result?.message ?? 'Registration unavailable.')
    if (result?.result?.status === 'success') { label(''); select(''); alias('') }
  }
  return <section className="suite-card builder">
    <h3><FolderOpen size={17} />Approved destinations</h3>
    <p className="subtle">Choose a supported Windows installation, local folder or HTTPS address. Verify the exact location in the Windows prompt. No arguments or scripts.</p>
    {targets.map(t => <div key={t.id} className="log-row">
      <span>{t.icon && <img src={t.icon} alt="" className="inline mr-2" />}{t.name} · {t.kind} · {t.ask ? 'Always ask' : 'Use launch permission'} {t.aliases.join(', ')}</span>
      <IconButton label={'Forget ' + t.name} icon={Trash2} onClick={() => void request({ type: 'forget', id: t.id })} />
    </div>)}
    <div className="key-grid my-4">
      <label>Type<Select label="Destination type" options={['Application','Folder','Website'] as const} value={kind}
        set={k => { choose(k); select(''); label('') }} /></label>
      {kind === 'Application' && <label>Installed application<select className="field" value={source} onChange={e => { select(e.target.value); label(e.target.value) }}>
        <option value="">Choose an app</option>{installed.map(app => <option key={app}>{app}</option>)}</select></label>}
      {kind === 'Website' && <label>HTTPS website<input className="field" value={source} onChange={e => select(e.target.value)} /></label>}
      <label>Destination name<input className="field" value={name} onChange={e => label(e.target.value)} /></label>
      <label>Aliases, separated by commas<input className="field" value={aliases} onChange={e => alias(e.target.value)} /></label>
    </div>
    <div className="suite-tools">
      <label><input type="checkbox" checked={ask} onChange={e => prompt(e.target.checked)} /> Confirm every launch</label>
      <button className="secondary-button" disabled={!name || (!source && kind !== 'Folder')} onClick={() => void add()}>{kind === 'Folder' ? 'Choose folder' : 'Review destination'}</button>
      <span role="status">{info}</span>
    </div>
  </section>
}
