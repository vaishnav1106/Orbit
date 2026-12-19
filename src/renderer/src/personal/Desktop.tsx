import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { actions,availableKey,defaultKeys,keysSchema,personas,windowDefaults,type ShortcutAction } from '../../../shared/personal/desktop'
import { current } from '../../../shared/personal/profiles'
import { useCenter } from '../media/center'
import { MediaSettings } from '../media/Extras'
import { useAssistant } from '../assistant/store'
import { IconButton } from '../components/IconButton'
import { Select } from '../productivity/Common'
import { usePersonal,useDesktop,personal,save,updateProfile } from './store'
import { Color } from './Appearance'

export function Identity(){
  const {identity,profiles}=usePersonal()
  const [form,edit]=useState(identity)
  const [text,set]=useState(identity.suggestions.join('\n'))
  return <div className="suite suite-card preferences">
    <h3>Assistant appearance</h3>
    <div className="settings-grid">
      <label>Preferred greeting<input className="field" maxLength={70} value={form.greeting} onChange={e=>edit({...form,greeting:e.target.value})}/></label>
      <label>Assistant animation<Select label="Assistant style" options={personas} value={form.style} set={style=>edit({...form,style})}/></label>
      <Color label="Assistant accent" value={form.accent||'#8b9dff'} set={accent=>edit({...form,accent})}/>
      <label>Preferred workspace at launch<select className="field" value={profiles.preferred} onChange={e=>save({profiles:{...profiles,preferred:e.target.value}})}>
        <option value="">Last used</option>{profiles.list.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}
      </select></label>
    </div>
    <label>Quick command suggestions · one per line, up to eight<textarea className="field" style={{height:100}} value={text} maxLength={968} onChange={e=>set(e.target.value)}/></label>
    <button className="secondary-button" onClick={()=>save({identity:{...form,suggestions:[...new Set(text.split('\n').map(t=>t.trim()).filter(Boolean))]}},true)}>Save assistant appearance</button>
  </div>
}
export function WindowSettings(){
  const p=usePersonal(s=>s.window)
  const status=useDesktop()
  const patch=(change:Partial<typeof p>)=>save({window:{...p,...change}},true)
  return <section className="suite preferences suite-card">
    <h3>Window and system tray</h3>
    <div className="settings-grid">
      {([['size','Remember size'],['position','Remember position'],['maximize','Restore maximized state'],['compact','Compact window'],['pinned','Always on top'],
        ['tray','Enable system tray'],['minimize','Minimize to tray'],['close','Close to tray']] as const).map(([key,title])=>
        <label key={key}><span><input type="checkbox" checked={p[key]} disabled={!p.tray&&(key==='minimize'||key==='close')}
          onChange={e=>patch({[key]:e.target.checked,...(key==='tray'&&!e.target.checked?{minimize:false,close:false}:{})})}/> {title}</span></label>)}
      <label>Window opacity · {p.opacity}%<input type="range" min="80" max="100" value={p.opacity} onChange={e=>save({window:{...p,opacity:+e.target.value}})}/></label>
      <label><span><input type="checkbox" checked={status.login} disabled={!status.packaged}
        onChange={e=>void personal({type:'login',enabled:e.target.checked})}/> Launch at Windows sign-in</span></label>
    </div>
    <p className="subtle">Sign-in requires an installed build and confirmation. Tray mode keeps reminders, playback and automations running. Quit ORBIT from the tray to end the session.</p>
    {p.tray&&!status.tray&&<p role="alert">Tray unavailable. ORBIT will use normal window behavior.</p>}
    <button className="secondary-button" onClick={()=>{if(confirm('Reset window and tray behavior?'))patch(windowDefaults)}}>Reset window</button>
  </section>
}
export function stroke(e: Pick<KeyboardEvent,'ctrlKey'|'shiftKey'|'metaKey'|'altKey'|'key'>){
  return e.ctrlKey&&!e.metaKey&&!e.altKey?'Ctrl+'+(e.shiftKey?'Shift+':'')+e.key.toUpperCase():''
}
export function Shortcuts(){
  const {keys,profiles}=usePersonal()
  const profile=current(profiles)
  const [draft,set]=useState(profile.keys??keys)
  const [record,capture]=useState<ShortcutAction>()
  const [info,show]=useState('')
  const [local,scope]=useState(!!profile.keys)
  const desktop=useDesktop()
  const [global,assign]=useState(desktop.keys)
  const media=useCenter(s=>s.prefs.keys)
  const workflows=useAssistant(s=>s.config.automation.workflows)
  const conflict=!!global.assistant&&global.assistant===global.talk||Object.values(global).some(k=>k&&Object.values(media).includes('CommandOrControl+Alt+'+k))
  const valid=keysSchema.safeParse(draft).success
  function change(action:ShortcutAction,key:string){capture(undefined);show('');set({...draft,[action]:key})}
  return <section className="suite preferences">
    <div className="suite-card suite">
      <h2>Keyboard shortcuts</h2>
      <label><span><input type="checkbox" checked={local} onChange={e=>{scope(e.target.checked);set(e.target.checked?profile.keys??keys:keys)}}/> Override for {profile.name}</span></label>
      <p className="subtle">Choose Record and press Ctrl with a letter or digit, optionally adding Shift. Escape cancels. Backspace unbinds. Editing and reserved shortcuts stay available.</p>
      {actions.map(action=><div className="log-row" key={action}><span>{action}</span>
        <div className="suite-tools"><kbd>{draft[action]||'Unbound'}</kbd>
          <button className="secondary-button" data-record onBlur={()=>capture(undefined)} onClick={()=>capture(action)}
            onKeyDown={e=>{
              if(record!==action)return
              e.stopPropagation()
              if(e.key==='Escape'){capture(undefined);return}
              if(e.key==='Tab')return
              e.preventDefault()
              if(e.key==='Backspace')return change(action,'')
              if(['Control','Shift'].includes(e.key))return
              const key=stroke(e)
              if(!key||!availableKey(key)){show('Choose another combination. This shortcut is reserved.');return}
              change(action,key)
            }}>{record===action?'Press keys…':'Record'}</button>
          <IconButton label={'Reset '+action} icon={RotateCcw} onClick={()=>change(action,defaultKeys[action])}/>
        </div></div>)}
      {(info||!valid)&&<p role="alert">{info||'Resolve repeated or reserved shortcuts before saving.'}</p>}
      <div className="suite-tools">
        <button className="primary-button" disabled={!valid} onClick={()=>{
          if(local)updateProfile({keys:draft},true)
          else save({keys:draft,profiles:{...profiles,list:profiles.list.map(w=>w.id===profile.id?{...w,keys:undefined}:w)}},true)
          show('Saved')
        }}>Save application shortcuts</button>
        <button className="secondary-button" onClick={()=>set(defaultKeys)}>Reset all in editor</button>
      </div>
    </div>
    <section className="suite-card suite">
      <h3>Global assistant shortcuts</h3>
      <p className="subtle">Press the voice shortcut to start one command and again to finish. Microphone permission still applies. Select Off to unregister.</p>
      <div className="settings-grid">{(['assistant','talk'] as const).map(key=><label key={key}>{key==='talk'?'Voice input':'Open Assistant'} · Ctrl + Alt
        <select className="field" value={global[key]} onChange={e=>assign({...global,[key]:e.target.value})}>
          <option value="">Off</option>{'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').map(k=><option key={k}>{k}</option>)}
        </select></label>)}</div>
      {(conflict||desktop.conflicts.length>0)&&<p role="alert">{conflict?'Duplicate media or voice shortcut.':'Registration unavailable · '+desktop.conflicts.join(', ')}</p>}
      <button className="secondary-button" disabled={conflict} onClick={()=>void personal({type:'register',keys:global})}>Apply global shortcuts</button>
      <h3>Workflow shortcuts</h3>
      <p className="subtle">Configure approved shortcut triggers in Routines. Enabled shortcuts appear here.</p>
      {workflows.filter(w=>w.enabled&&w.trigger.enabled&&w.trigger.kind==='Shortcut').map(w=><p key={w.id}>{w.name} · Ctrl+Alt+Shift+{w.trigger.key}</p>)}
    </section>
    <MediaSettings/>
  </section>
}
