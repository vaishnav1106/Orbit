import {useState} from 'react'
import {validHex} from '../../../shared/personal/theme'

export function Color({ label,value,set }: { label:string; value:string; set:(v:string)=>void }) {
  const [text,edit] = useState<string>()
  return <label className="color-row">{label}
    <input type="color" aria-label={label+' picker'} value={value} onChange={e=>{ edit(undefined);set(e.target.value) }} />
    <input className="field" aria-label={label+' HEX'} value={text??value} maxLength={7} aria-invalid={!validHex(text??value)}
      onBlur={()=>edit(undefined)} onChange={e=>{ edit(e.target.value);if(validHex(e.target.value)) set(e.target.value) }} />
  </label>
}
