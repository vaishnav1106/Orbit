import { ShieldCheck } from 'lucide-react'
import { levels, permissions, type Permission } from '../../../shared/assistant/actions'
import { Select } from '../productivity/Common'
import { request, useAssistant } from './store'

import { SpeechSettings } from './Speech'

import { Destinations } from './Destinations'

import { Providers } from './Providers'

import { Preferences } from './Preferences'

export function AssistantSettings({privacy=false}:{privacy?:boolean}) {
  const rules = useAssistant(s => s.config.rules)
  return <div className="suite assistant-settings">
    <div><h2>Assistant settings</h2><p className="subtle">Manage local capabilities and optional services.</p></div>
    <section className="suite-card">
      <h3><ShieldCheck size={17} />Assistant permissions</h3>
      <p className="subtle mb-3">Windows power actions always require confirmation. Background workflows skip actions that require a prompt.</p>
      {(Object.keys(permissions) as Permission[]).map(key => <label className="log-row" key={key}>{permissions[key]}
        <Select label={permissions[key]} options={levels} value={rules[key]}
          set={level => void request({ type: 'rules', rules: { ...rules, [key]: level } })} />
      </label>)}
    </section>
    <Preferences />
    {!privacy&&<><SpeechSettings /><Destinations /><Providers /></>}
  </div>
}
