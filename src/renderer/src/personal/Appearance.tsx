import { useState } from 'react'
import { Check, Palette } from 'lucide-react'
import { appearance, colors, densities, fonts, resolveTheme, themes, tokenLabels, validHex, warnings, type AppearancePreferences, type ThemeDefinition } from '../../../shared/personal/theme'
import { themeSchema } from '../../../shared/personal/schema'
import { Select } from '../productivity/Common'
import { personal,save,usePersonal } from './store'

export function Color({ label,value,set }: { label:string; value:string; set:(v:string)=>void }) {
  const [text,edit] = useState<string>()
  return <label className="color-row">{label}
    <input type="color" aria-label={label+' picker'} value={value} onChange={e=>{ edit(undefined);set(e.target.value) }} />
    <input className="field" aria-label={label+' HEX'} value={text??value} maxLength={7} aria-invalid={!validHex(text??value)}
      onBlur={()=>edit(undefined)} onChange={e=>{ edit(e.target.value);if(validHex(e.target.value)) set(e.target.value) }} />
  </label>
}
export function Appearance() {
  const {look:a,dark,error} = usePersonal()
  const [draft,edit] = useState<ThemeDefinition>()
  const all = [...themes,...a.custom]
  const theme = resolveTheme(a,dark)
  const patch = (p:Partial<AppearancePreferences>)=>save({look:{...a,...p}})
  const select = (t:ThemeDefinition) => patch({ selection:t.id,mode:'Manual',accent:'',radius:t.radius,density:t.density })
  const copy = () => edit({ ...theme,id:crypto.randomUUID(), name:theme.name.slice(0,55)+' copy',radius:a.radius,density:a.density,
    tokens:{ ...theme.tokens,accent:a.accent||theme.tokens.accent } })
  const valid = draft && themeSchema.safeParse(draft).success && !all.some(t=>t.id!==draft.id && t.name.toLowerCase()===draft.name.trim().toLowerCase())
  return <section className="suite preferences">
    <h2><Palette size={20} />Appearance</h2>
    {error && <p role="alert">{error}</p>}
    <div className="swatches">
      {all.map(t=><button key={t.id} aria-pressed={theme.id===t.id} onClick={()=>select(t)} style={{background:t.tokens.bg,color:t.tokens.primary}}>
        <span style={{background:t.tokens.sidebar}}><i style={{background:t.tokens.accent}} /><b style={{background:t.tokens.card}}><i style={{background:t.tokens.secondary}} /></b></span>
        {t.name}{theme.id===t.id && <Check size={16} />}</button>)}
    </div>
    <div className="suite-tools">
      <button className="secondary-button" onClick={copy} disabled={a.custom.length>=32}>Duplicate theme</button>
      {a.custom.some(t=>t.id===theme.id) && <>
        <button className="secondary-button" onClick={()=>edit(theme)}>Edit or rename</button>
        <button className="secondary-button" onClick={()=>{ if(confirm('Delete this theme? Profiles using it will fall back to Orbit Dark.'))
          patch({custom:a.custom.filter(t=>t.id!==theme.id),selection:themes[0].id,mode:'Manual',accent:'',day:a.day===theme.id?themes[1].id:a.day,night:a.night===theme.id?themes[0].id:a.night}) }}>Delete theme</button>
      </>}
      <button className="secondary-button" onClick={()=>void personal({type:'exportTheme',theme}).then(()=>{})}>Export theme</button>
      <button className="secondary-button" disabled={a.custom.length>=32} onClick={()=>void personal({type:'importTheme'}).then(r=>{if ('theme' in r && r.theme) edit(r.theme)})}>Import theme</button>
      <button className="secondary-button" onClick={()=>select(themes[0])}>Reset theme</button>
    </div>
    {draft && <section className="suite-card suite">
      <h3>Custom theme</h3>
      <label>Theme name<input className="field" maxLength={64} value={draft.name} onChange={e=>edit({...draft,name:e.target.value})}/></label>
      <div style={{background:draft.tokens.bg,color:draft.tokens.primary,border:'1px solid '+draft.tokens.line,borderRadius:draft.radius,padding:16}}>
        <div style={{background:draft.tokens.card,padding:draft.density==='Compact'?10:draft.density==='Spacious'?24:16,borderRadius:draft.radius}}>
          <strong>{draft.name}</strong><p style={{color:draft.tokens.secondary}}>Live preview · <span style={{color:draft.tokens.accent}}>Accent</span></p>
        </div>
      </div>
      <div className="settings-grid">{colors.map(key=><Color key={key} label={tokenLabels[key]} value={draft.tokens[key]} set={v=>edit({...draft,tokens:{...draft.tokens,[key]:v}})}/>)}
        <label>Corner radius<input type="range" min="0" max="28" value={draft.radius} onChange={e=>edit({...draft,radius:+e.target.value})}/></label>
        <label>Density<Select label="Theme density" value={draft.density} options={densities} set={density=>edit({...draft,density})}/></label>
      </div>
      {!!warnings(draft.tokens).length && <p role="alert">Low contrast · {warnings(draft.tokens).join(', ')}. Text colors are adjusted for readability.</p>}
      {!valid && <p>Use a unique name and primary text with at least 4.5∶1 contrast on each surface.</p>}
      <div className="suite-tools"><button className="primary-button" disabled={!valid} onClick={()=>{
        patch({custom:[...a.custom.filter(t=>t.id!==draft.id),draft],mode:'Manual',selection:draft.id,accent:'',radius:draft.radius,density:draft.density})
        edit(undefined)
      }}>Save theme</button><button className="secondary-button" onClick={()=>edit(undefined)}>Cancel</button></div>
    </section>}
    <section className="suite-card settings-grid">
      <label>Theme source<Select label="Theme source" options={['Manual','Windows','Schedule'] as const} value={a.mode} set={mode=>patch({mode})}/></label>
      {a.mode!=='Manual' && (['day','night'] as const).map(k=><label key={k}>{k==='day'?'Daytime':'Nighttime'}
        <select className="field" value={a[k]} onChange={e=>patch({[k]:e.target.value})}>{all.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>
      </label>)}
      {a.mode==='Schedule' && (['sunrise','sunset'] as const).map(k=><label key={k}>{k==='sunrise'?'Day starts':'Night starts'}
        <input type="time" className="field" value={a[k]} onChange={e=>e.target.value && patch({[k]:e.target.value})}/></label>)}
      <Color label="Custom accent" value={a.accent||theme.tokens.accent} set={accent=>patch({accent})}/>
      <label>System font<Select label="System font" options={fonts} value={a.font} set={font=>patch({font})}/></label>
      <label>Density<Select label="Density" options={densities} value={a.density} set={density=>patch({density})}/></label>
      <label>Animations<Select label="Animations" options={['Full','Subtle','Off'] as const} value={a.motion} set={motion=>patch({motion})}/></label>
      {([['size','Font size',13,18],['scale','Text scale %',90,150],['spacing','Widget gap',8,32],['radius','Card radius',0,28],['width','Sidebar width',184,300]] as const)
        .map(([key,label,min,max])=><label key={key}>{label} · {a[key]}<input type="range" min={min} max={max} value={a[key]} onChange={e=>patch({[key]:+e.target.value})}/></label>)}
    </section>
    <button className="secondary-button" onClick={()=>{if(confirm('Reset appearance and keep custom themes?'))patch({...appearance,custom:a.custom})}}>Reset appearance</button>
  </section>
}
