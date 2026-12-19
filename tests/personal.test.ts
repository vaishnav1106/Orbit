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
  assert.deepEqual(recover({look:{size:1}}),defaults())
  assert.ok(personalSchema.safeParse(defaults()).success)
})
test('Windows and scheduled theme switching honor local time and midnight',()=>{
  const a={...appearance,mode:'Windows' as const}
  assert.equal(resolveTheme(a,false).id,'Pure Light')
  assert.equal(resolveTheme(a,true).id,'Orbit Dark')
  assert.equal(resolveTheme({...a,mode:'Schedule'},false,new Date(2026,3,1,2)).id,'Orbit Dark')
  assert.equal(resolveTheme({...a,mode:'Schedule',sunrise:'16:00',sunset:'05:00'},false,new Date(2026,3,1,2)).id,'Pure Light')
})
