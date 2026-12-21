import React,{useState} from 'react'
import {View} from 'react-native'
import Slider from '@react-native-community/slider'
import {Music2,Pause,Play,SkipBack,SkipForward,Sun,Volume2,VolumeX} from 'lucide-react-native'
import {type Command} from '../../../packages/protocol'
import {allowed} from './commands'
import {act,selected,useApp} from './store'
import {Button,Card,Heading,Screen,T,grow,row,useColors,wrap} from './ui'

export function Feedback(){
  const pending=useApp(s=>s.pending),outcome=useApp(s=>s.outcome),c=useColors()
  return pending&&pending.action!=='media.list'?<T color={c.warn}>{pending.accepted?'Accepted · waiting for result':'Sending request…'}</T>:
    outcome?<T color={outcome==='Completed'?c.ok:c.warn}>{outcome}</T>:null
}
function Level({value,submit,title,disabled}:{value:number;submit:(n:number)=>void;title:string;disabled:boolean}){
  const c=useColors()
  const [sliding,set]=useState<number>()
  return <View><View style={row}><View style={grow}><T bold>{title}</T></View><T color={c.accent}>{sliding??value}%</T></View>
    <Slider minimumValue={0} maximumValue={100} step={1} value={value} accessibilityLabel={title} disabled={disabled}
      minimumTrackTintColor={c.accent} maximumTrackTintColor={c.border} thumbTintColor={disabled?c.muted:c.accent}
      style={{height:48}} onValueChange={set} onSlidingComplete={n=>{set(undefined);if(n!==value)submit(n)}}/>
  </View>
}
export function Levels({kind}:{kind?:'volume'|'display'}){
  const peer=useApp(selected),sample=useApp(s=>s.sample),busy=useApp(s=>!!s.pending),c=useColors()
  const audio=sample?.audio,panels=sample?.brightness
  return <>
    {kind!=='display'&&(audio?<View style={row}>
      <View style={grow}><Level title="Volume" value={audio.level} disabled={busy||!allowed(peer,{action:'audio.volume',level:audio.level},sample)}
        submit={level=>act({action:'audio.volume',level})}/></View>
      <Button title={audio.muted?'Unmute':'Mute'} icon={audio.muted?VolumeX:Volume2} compact
        disabled={busy||!allowed(peer,{action:'audio.mute',muted:!audio.muted},sample)} onPress={()=>act({action:'audio.mute',muted:!audio.muted})}/>
    </View>:<T size={14} color={c.sub}>Volume unavailable · check audio access</T>)}
    {kind!=='volume'&&(panels?.length?panels.map((value,output)=><View key={output} style={row}>
      <Sun size={20} color={c.accent}/><View style={grow}><Level title={'Display '+(output+1)} value={value}
        disabled={busy||!allowed(peer,{action:'display.brightness',level:value,output},sample)} submit={level=>act({action:'display.brightness',level,output})}/></View>
    </View>):<T size={14} color={c.sub}>Brightness unavailable · requires a supported display</T>)}
  </>
}
const icons={previous:SkipBack,play:Play,pause:Pause,next:SkipForward}
export function Playback(){
  const c=useColors(),sessions=useApp(s=>s.sessions),busy=useApp(s=>!!s.pending),peer=useApp(selected)
  const [chosen,set]=useState('')
  const current=sessions?.find(s=>s.id===chosen)??sessions?.find(s=>s.status==='Playing')??sessions?.[0]
  if(!current)return <T color={c.sub}>{sessions?'No active Windows sessions':'Playback unavailable · check media and device access'}</T>
  return <>
    <View style={row}><Music2 color={c.accent} size={30}/><T size={20} bold>{current.status}</T></View>
    <View style={wrap}>{sessions?.map((s,i)=><Button title={'Session '+(i+1)} key={s.id} primary={s===current} onPress={()=>set(s.id)}/>)}</View>
    <View style={wrap}>{(Object.keys(icons) as Array<keyof typeof icons>).map(action=>{
      const cmd:Command={action:`media.${action}`,sessionId:current.id}
      return <Button key={action} title={action} icon={icons[action]} compact disabled={busy||!allowed(peer,cmd,undefined,sessions)} onPress={()=>act(cmd)}/>
    })}</View>
  </>
}
export default function Media(){
  const peer=useApp(selected),c=useColors()
  return <Screen title="Media" sub={peer?.label??'No computer selected'}>
    <Card><Playback/><Feedback/></Card>
    <Heading>Computer audio</Heading>
    <Card><Levels kind="volume"/></Card>
    <T size={14} color={c.sub}>Windows shares session controls and status. Track details, artwork, timing and seeking are unavailable in this protocol.</T>
  </Screen>
}
