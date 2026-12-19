import {useState} from 'react'
import {formats} from '../../../shared/personal/preferences'
import {personas} from '../../../shared/personal/desktop'
import {densities,themes} from '../../../shared/personal/theme'
import {current,profile,templates,type Template} from '../../../shared/personal/profiles'
import {Editor,Select} from '../productivity/Common'
import {request,useAssistant} from '../assistant/store'
import {save,settings,usePersonal} from './store'

export function Welcome({reopen=false}:{reopen?:boolean}){
  const {text}=formats(usePersonal(s=>s.options))
  const show=usePersonal(s=>s.ready&&!s.onboarded)
  const [open,set]=useState(false)
  if(!show&&!reopen)return null
  return <div className={reopen?'suite-tools':'suite-card suite-tools mb-4'}>
    {!reopen&&<><strong>{text('welcome')}</strong><span className="subtle">Make this space yours. No account needed.</span></>}
    <button className="primary-button" onClick={()=>set(true)}>{reopen?'Reopen setup':'Start setup'}</button>
    {!reopen&&<button className="secondary-button" onClick={()=>save({onboarded:true},true)}>{text('skip')}</button>}
    {open&&<Setup close={()=>set(false)}/>}
  </div>
}
function Setup({close}:{close:()=>void}){
  const {look,profiles,identity,options}=settings()
  const {text}=formats(options)
  const prefs=useAssistant(s=>s.config.preferences)
  const [name,edit]=useState(prefs.name)
  const [selection,choose]=useState('')
  const [style,pick]=useState(identity.style)
  const [density,size]=useState(look.density)
  const [workspace,select]=useState(profiles.preferred)
  const available=Object.keys(templates) as Template[]
  return <Editor name={text('welcome')} close={close} saveLabel={text('finish')} submit={async()=>{
    if(name!==prefs.name&&(await request({type:'preferences',value:{...prefs,name}}))?.state?.preferences.name!==name.trim())return false
    const next={...profiles}
    if(workspace){
      if(available.includes(workspace as Template)){
        const added=profile(workspace as Template)
        next.list=[...profiles.list,added]
        next.active=added.id
      }else next.active=workspace
      next.preferred=next.active
    }else next.preferred=''
    if(selection)next.list=next.list.map(w=>w.id===next.active?{...w,theme:''}:w)
    save({onboarded:true,profiles:next,identity:{...identity,style},look:selection?{...look,density,selection,mode:'Manual',accent:''}:{...look,density}},true)
    return true
  }}>
    <p>Personalize your local desktop. Every choice is optional.</p>
    <div className="settings-grid">
      <label>Display name<input className="field" maxLength={80} value={name} onChange={e=>edit(e.target.value)}/></label>
      <label>Theme<select className="field" value={selection} onChange={e=>choose(e.target.value)}>
        <option value="">Keep current appearance</option>{[...themes,...look.custom].map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
      </select></label>
      <label>Default workspace<select className="field" value={workspace} onChange={e=>select(e.target.value)}>
        <option value="">Last used · {current(profiles).name}</option>{profiles.list.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}
        {profiles.list.length<16&&available.filter(k=>!profiles.list.some(w=>w.name.toLowerCase()===k.toLowerCase()+' workspace')).map(k=><option key={k} value={k}>Create {k} Workspace</option>)}
      </select></label>
      <label>Density<Select label="Interface density" value={density} options={densities} set={size}/></label>
      <label>Assistant appearance<Select label="Assistant appearance" value={style} options={personas} set={pick}/></label>
    </div>
    <p>Tray mode keeps reminders running with the window closed. Launch at login starts ORBIT with Windows. Review these options in Window settings.</p>
    <p>Microphone access lets you issue voice commands. Cloud AI can send approved context to a provider. Review Privacy and security before opting in. Setup leaves permissions, login and global keys unchanged.</p>
  </Editor>
}
