import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contrast, themes, tokens, resolveTheme, appearance } from '../src/shared/personal/theme'
import { defaults, personalSchema, recover, themeSchema } from '../src/shared/personal/schema'

test('themes reject executable fields and recover corrupt preferences',()=>{
  for(const t of themes) {
    assert.ok(themeSchema.safeParse(t).success)
    const styles=tokens(appearance,t)
    for (const text of ['primary','secondary','accent-ink','error','success','warning','muted'] as const)
      for(const surface of [t.tokens.bg,t.tokens.card,t.tokens.sidebar,styles['--color-hover']])
        assert.ok(contrast(styles[`--color-${text}`],surface)>=4.5,t.name+' '+text)
    assert.ok(contrast(styles['--accent-foreground'],styles['--color-accent'])>=4.5)
  }
  assert.ok(!themeSchema.safeParse({...themes[0],css:'@import url(x)'}).success)
  assert.ok(!themeSchema.safeParse({...themes[0],tokens:{...themes[0].tokens,card:'url(x)'}}).success)
  assert.deepEqual(recover({look:{size:1}}).look,defaults().look)
  assert.ok(!personalSchema.safeParse({...defaults(),look:{...appearance,custom:[themes[0]]}}).success)
  assert.ok(personalSchema.safeParse(defaults()).success)
})
test('Windows and scheduled theme switching honor local time and midnight',()=>{
  const a={...appearance,mode:'Windows' as const}
  assert.equal(resolveTheme(a,false).id,'Pure Light')
  assert.equal(resolveTheme(a,true).id,'Orbit Dark')
  assert.equal(resolveTheme({...a,mode:'Schedule'},false,new Date(2026,3,1,2)).id,'Orbit Dark')
  assert.equal(resolveTheme({...a,mode:'Schedule',sunrise:'16:00',sunset:'05:00'},false,new Date(2026,3,1,2)).id,'Pure Light')
})

import { initialLayout,kinds,layoutSchema,move,span,widget } from '../src/shared/personal/widgets'
test('widget options, bounds, reordering and responsive grid flow',()=>{
  for(const kind of kinds) assert.ok(layoutSchema.safeParse([widget(kind)]).success,kind)
  const list=initialLayout()
  assert.equal(move(list,0,3)[3].id,list[0].id)
  assert.ok(!layoutSchema.safeParse([list[0],list[0]]).success)
  assert.ok(!layoutSchema.safeParse([widget('Focus',{seconds:true})]).success)
  assert.ok(!layoutSchema.safeParse([widget('Focus',{duration:200})]).success)
  assert.ok(!layoutSchema.safeParse([{...list[0],width:7}]).success)
  assert.deepEqual([480,800,1200].map(w=>span(2,w)),[6,3,2])
  assert.deepEqual(recover({version:1,look:appearance,onboarded:true,layout:list}).profiles.list[0].layout,list)
})
import { current,initialProfiles,profile,profileSet,removeProfile,templates,visible,type Template } from '../src/shared/personal/profiles'
test('workspace templates, switching, navigation guards and deletion preserve a fallback',()=>{
  const p=initialProfiles()
  const first=current(p)
  for(const template of Object.keys(templates) as Template[]) p.list.push(profile(template))
  assert.ok(profileSet.safeParse(p).success)
  p.active=p.preferred=p.list[2].id
  assert.equal(current(p).name,'Coding Workspace')
  const next=removeProfile(p,p.active)
  assert.equal(next.preferred,'')
  assert.equal(current(next).id,first.id)
  first.nav.hidden=['Music']
  first.nav.pinned=['Notes']
  assert.equal(visible(first.nav)[0],'Notes')
  assert.ok(!visible(first.nav).includes('Music'))
  first.nav.hidden.push('Settings')
  assert.ok(!profileSet.safeParse(next).success)
})
import {availableKey,DesktopKeys,defaultKeys,keysSchema,desktopSchema,windowDefaults,fit} from '../src/shared/personal/desktop'
test('keyboard conflicts and shutdown only release owned accelerators',()=>{
  assert.ok(keysSchema.safeParse(defaultKeys).success)
  assert.ok(!keysSchema.safeParse({...defaultKeys,Home:'Ctrl+K'}).success)
  for(const key of ['Ctrl+C','Win+R','Ctrl+Shift+I','Alt+F4'])assert.ok(!availableKey(key))
  const released:string[]=[]
  const owner=new DesktopKeys({register:key=>key.endsWith('A'),unregister:key=>released.push(key)},()=>{})
  assert.equal(owner.apply({assistant:'A',talk:'B'}).length,1)
  owner.close();owner.close()
  assert.deepEqual(released,['CommandOrControl+Alt+A'])
})
test('window placement recovers an absent monitor and rejects unreadable opacity',()=>{
  const area={x:0,y:0,width:1024,height:640}
  assert.deepEqual(fit({x:-2500,y:1800,width:1920,height:1080},area),area)
  assert.ok(!desktopSchema.safeParse({...windowDefaults,opacity:0}).success)
  assert.ok(!desktopSchema.safeParse({...windowDefaults,login:true}).success)
})
import { allowed,options,optionsSchema,translate,formats } from '../src/shared/personal/preferences'
test('notifications observe quiet hours crossing midnight and opt-outs',()=>{
  const o={...options,quiet:true}
  assert.ok(!allowed(o,'Focus',new Date(2026,11,19,1)))
  assert.ok(allowed(o,'Focus',new Date(2026,11,19,10)))
  assert.ok(!allowed(o,'Battery',new Date(2026,11,19,10)))
  assert.ok(!optionsSchema.safeParse({...o,snooze:0}).success)
  assert.ok(!optionsSchema.safeParse({...o,performance:'Unbounded'}).success)
})
test('accessibility settings and localization have safe bounds and English fallback',()=>{
  const p=defaults()
  assert.ok(!personalSchema.safeParse({...p,look:{...p.look,scale:1}}).success)
  assert.ok(personalSchema.safeParse({...p,look:{...p.look,highContrast:true,motion:'Off'}}).success)
  assert.equal(translate('today','ml'),'Today')
  assert.match(formats(options).relative(-5),/5 minutes/)
})
import {archive,checked,pack,merge,reset,themeFile,uniqueName} from '../src/shared/personal/backup'
test('JSON round trips theme, custom appearance, layout and onboarding without cloning app data',()=>{
  const original=defaults(false)
  const custom={...themes[1],id:crypto.randomUUID(),name:'Dawn'}
  const file={format:'orbit-theme',version:1,theme:custom}
  original.look.custom=[themeFile.parse(JSON.parse(JSON.stringify(file))).theme]
  original.look.selection=custom.id
  current(original.profiles).layout=[widget('Focus',{goal:true,duration:35})]
  const next=merge(defaults(),archive.parse(JSON.parse(JSON.stringify(pack(original,'Configuration')))))
  assert.deepEqual(next,{...original,onboarded:true})
  assert.equal(recover(JSON.parse(JSON.stringify(next))).onboarded,true)
  assert.equal(recover(original).onboarded,false)
  assert.equal(merge(defaults(),pack(original,'Layout')).profiles.list[0].layout[0].config.duration,35)
  const renamed=uniqueName('ORBIT',['ORBIT'])
  assert.equal(current(merge(next,pack(original,'Workspace'),renamed).profiles).name,renamed)
  assert.throws(()=>merge(next,pack(original,'Workspace'),'ORBIT'))
})
test('archive rejects unknown version, permissions, scripts, device state and paths',()=>{
  const file=pack(defaults(),'Configuration')
  for(const field of ['apiKey','permissions','login','microphone','globalKeys','script','__proto__']){
    assert.ok(!archive.safeParse({...file,data:{...file.data,[field]:true}}).success)
  }
  assert.ok(!archive.safeParse({...file,version:2}).success)
  assert.throws(()=>checked('alert(1)'))
  const v=defaults()
  current(v.profiles).description='/private/path'
  assert.throws(()=>pack(v,'Workspace'))
  assert.ok(!('profiles' in pack(v,'Settings').data))
})
test('selective resets are isolated from other preferences',()=>{
  const p=defaults()
  p.look.selection='Forest'
  current(p.profiles).nav.hidden=['Notes']
  const a=reset(p,'Appearance')
  assert.equal(a.look.selection,'Orbit Dark')
  assert.deepEqual(current(a.profiles).nav.hidden,['Notes'])
  assert.equal(reset(p,'Navigation').look.selection,'Forest')
  assert.deepEqual(current(reset(p,'All personalization').profiles).nav.hidden,[])
  assert.equal(p.look.selection,'Forest')
})
