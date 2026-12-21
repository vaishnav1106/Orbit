import React,{useEffect,useState} from 'react'
import {Alert,Linking,PermissionsAndroid,Platform} from 'react-native'
import {History,Info,Monitor,ShieldCheck,Wifi} from 'lucide-react-native'
import {name} from '../../../packages/protocol'
import {Card,T,Toggle,Item,Button,Screen,Choices,Heading,Field,useColors} from './ui'
import {DisplaySettings} from './Panel'
import {bytes,percent,uptime} from './live'
import {native} from './adapter'
import {disconnect,go,patch,persist,resetIdentity,settings,useApp} from './store'
import {accents,type Accent} from './theme'
import {defaults} from './profile'
import {version} from '../package.json'

function confirm(title:string,detail:string,run:()=>void){
  Alert.alert(title,detail,[{text:'Cancel'},{text:'Confirm',style:'destructive',onPress:run}])
}
function About(){
  const [phone,show]=useState<Awaited<ReturnType<typeof native.phone>>>()
  const id=useApp(s=>s.publicId)
  useEffect(()=>{void native.phone().then(show).catch(()=>patch({error:'Device information unavailable.'}))},[])
  return <Screen title="ORBIT Mobile" sub="Your devices. Your universe.">
    <Card>
      <Item title="ORBIT Connect" detail={version+' · protocol v1 · personal alpha'}/>
      <Item title="This phone" detail={id}/>
      <Item title={phone?.model??'Device'} detail={phone?(Platform.OS==='ios'?'iOS ':'Android ')+phone.version+' · '+phone.network:'Unavailable'}/>
      <Item title="Battery" detail={percent(phone?.battery)+(phone?.charging?' · Charging':'')}/>
      <Item title="Available memory" detail={bytes(phone?.memory)}/>
      <Item title="Usable storage" detail={bytes(phone?.storage)}/>
      <Item title="Uptime" detail={uptime(phone?.uptime)}/>
      <Item title="Thermal state" detail={phone?.thermal??'Unavailable'}/><Item title="Battery temperature" detail={phone?.temperature!=null?phone.temperature+' °C':'Unavailable'}/>
      <Item title="Received / sent since boot" detail={bytes(phone?.received)+' / '+bytes(phone?.sent)}/>
    </Card>
    <T>Readings stay here unless you enable sharing for a paired computer. ORBIT Mobile makes outgoing connections to approved computers. This version cannot receive remote phone commands.</T>
  </Screen>
}
function Security(){
  const p=useApp(s=>s.profile)
  return <Screen title="Security" sub="Manage trust on this phone.">
    <Card><Item title="Protected identity" icon={ShieldCheck} detail="Device-protected storage secures your key. A reset requires fresh desktop approval."/>
      <Item title="Permissions" detail="Camera scans pairing codes. Optional notifications report connection changes. No microphone, contacts, location or notification-listener access."/>
      <Button title="App settings" onPress={()=>void Linking.openSettings()}/>
    </Card>
    <Heading>Privacy & local data</Heading>
    <Card><T>Encrypted device profiles and up to 50 recent events stay on this phone. Telemetry history is held only in memory.</T>
      <Button title="Clear history" onPress={()=>confirm('Clear local history?','Removes the connection event list.',()=>persist({...p,events:[]}))}/>
      <Button title="Reset preferences" onPress={()=>confirm('Restore default settings?','Identity, paired devices and history stay intact.',()=>settings({...defaults,name:p.prefs.name,completed:true}))}/>
      <Button title="Forget all computers" danger onPress={()=>confirm('Forget all computers?','Also remove this phone from each desktop registry before pairing again.',()=>{
        disconnect();persist({...p,peers:[],preferred:undefined})
      })}/>
      <Button title="Reset mobile identity" danger onPress={()=>confirm('Erase this phone’s ORBIT data?','Removes credentials, paired computers, settings and history. Revoke this phone on every desktop first.',()=>void resetIdentity())}/>
    </Card>
  </Screen>
}
let requested=false
async function notifications(on:boolean){
  if(on&&Platform.OS==='android'&&Number(Platform.Version)>=33){
    const code=PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
    if(!await PermissionsAndroid.check(code)){
      if(requested){patch({error:'Enable notifications in Android app settings first.'});return}
      requested=true
      if(await PermissionsAndroid.request(code)!=='granted'){patch({error:'Notifications stay off. You can enable them in Android settings.'});return}
    }
  }
  settings({notices:on})
}
export default function Settings(){
  const page=useApp(s=>s.page),p=useApp(s=>s.profile.prefs),c=useColors()
  const [label,set]=useState(p.name)
  if(page==='Security')return <Security/>
  if(page==='About')return <About/>
  return <Screen title="Settings" sub="Personalize your companion.">
    <Heading>General</Heading>
    <Card><T>Device name · applies on next connection</T>
      <Field accessibilityLabel="Phone display name" value={label} maxLength={48} onChangeText={set}/>
      <Button title="Save name" disabled={label===p.name||!name.safeParse(label).success} onPress={()=>settings({name:name.parse(label)})}/>
      <T>Start in</T>
      <Choices items={['Remote','Panel'] as const} value={p.mode} set={mode=>settings({mode})}/>
      <Item icon={Monitor} title="Connected devices" detail="The computer you select becomes your preferred device." onPress={()=>go('Devices')}/>
      <Button title="Reopen onboarding" onPress={()=>go('Welcome')}/>
    </Card>
    <Heading>Connection</Heading>
    <Card><Toggle title="Reconnect automatically" on={p.auto} change={auto=>settings({auto})}/>
      <T>Refresh interval in seconds</T>
      <Choices items={['2','4','6','8'] as const} value={String(p.seconds)} set={n=>settings({seconds:Number(n)})}/>
      <Item icon={Wifi} title="Diagnostics" onPress={()=>go('Diagnostics')}/>
    </Card>
    <Heading>Appearance</Heading>
    <Card>
      <Choices items={['Dark','Light','AMOLED','System'] as const} value={p.theme} set={theme=>settings({theme})}/>
      <T>Accent</T><Choices items={Object.keys(accents) as Accent[]} value={p.accent} set={accent=>settings({accent})}/>
      <Toggle title="Reduce motion" on={p.reducedMotion} change={reducedMotion=>settings({reducedMotion})}/>
    </Card>
    <Heading>Desk Panel</Heading><DisplaySettings/>
    <Heading>Notifications</Heading>
    <Card><T color={c.sub}>Local pairing, connection and revocation notices while the app is active.</T>
      <Toggle title="Connection notices" on={p.notices} change={on=>void notifications(on)}/>
      <Item icon={History} title="Notification history" onPress={()=>go('History')}/></Card>
    <Heading>Battery & performance</Heading>
    <Card><Toggle title="Low power · 8 second refresh" on={p.lowPower} change={lowPower=>settings({lowPower})}/>
      <T color={c.sub}>Connections stop in the background. Turn off keep-awake between desk sessions.</T></Card>
    <Card><Item icon={ShieldCheck} title="Security & privacy" onPress={()=>go('Security')}/>
      <Item icon={Info} title="About & phone information" onPress={()=>go('About')}/></Card>
  </Screen>
}
