import {test} from 'node:test'
import assert from 'node:assert/strict'
import {phoneSchema,monitorSubscribe,metric} from '../../../packages/protocol/monitor'
import {layout,metrics,panelSchema,defaults} from '../src/widgets'
test('public Android and iOS phone fixtures omit missing values and reject sensitive extras',()=>{
  const ios={model:'iPad',app:'alpha',version:'test',network:'Wi-Fi',thermal:'Fair'}
  const android={...ios,model:'phone',temperature:29,battery:42,uptime:154,charging:false,received:900}
  assert.equal(phoneSchema.parse(ios).battery,undefined)
  assert.equal(phoneSchema.parse(android).temperature,29)
  assert(!phoneSchema.safeParse({...android,serial:'x'}).success)
  assert(!phoneSchema.safeParse({...ios,battery:-1}).success)
  assert(!metric.safeParse({value:NaN}).success)
})
test('performance preset fits the filtered monitor channel with bounded refresh',()=>{
  const tiles=layout('Performance')
  panelSchema.parse({...defaults,preset:'Performance',custom:tiles})
  const ids=tiles.flatMap(item=>metrics[item.id as keyof typeof metrics]??[])
  const filter={section:'Overview',seconds:2,offset:0,ids}
  assert(monitorSubscribe.safeParse(filter).success)
  assert(!monitorSubscribe.safeParse({...filter,seconds:1}).success)
})
