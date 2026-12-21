import React,{useEffect,useRef,useState} from 'react'
import {AppState,Linking,PermissionsAndroid,Platform,View} from 'react-native'
import {Camera,KeyRound,Monitor,ShieldCheck,Smartphone} from 'lucide-react-native'
import {name} from '../../../packages/protocol'
import {Button,Card,Choices,Field,Heading,Item,Screen,T,useColors} from './ui'
import {disconnect,get,go,pair,patch,settings,useApp} from './store'
import {native} from './adapter'

export function Welcome(){
  const prefs=useApp(s=>s.profile.prefs),c=useColors()
  const [label,setLabel]=useState(prefs.name)
  const [mode,setMode]=useState(prefs.mode)
  function finish(pairNow:boolean){
    const valid=name.safeParse(label)
    if(!valid.success){patch({error:'Enter a name with 1–48 letters, numbers, spaces or simple punctuation.'});return}
    settings({completed:true,name:valid.data,mode})
    go(pairNow?'Pair':mode==='Panel'?'Panel':'Home')
  }
  return <Screen title="Welcome to ORBIT" sub="Your devices. Your universe.">
    <Card style={{padding:22,gap:16}}>
      <View style={{alignSelf:'flex-start',borderRadius:20,padding:15,backgroundColor:c.raised}}><Smartphone size={34} color={c.accent}/></View>
      <T size={22} bold>One phone. Two ways to connect.</T>
      <T color={c.sub}>Use a handheld remote for your computer or place the phone sideways for a live desk display.</T>
      <Heading>This phone</Heading>
      <Field accessibilityLabel="Phone name" maxLength={48} value={label} onChangeText={setLabel}/>
      <Choices items={['Remote','Panel'] as const} value={mode} set={setMode}/>
    </Card>
    <Item icon={ShieldCheck} title="You choose what to share" detail="Use a trusted local or private network. Approve each permission on your computer. ORBIT stops the connection when you leave the app."/>
    <Button title="Pair a computer" primary onPress={()=>finish(true)}/>
    <Button title="Explore without pairing" onPress={()=>finish(false)}/>
  </Screen>
}
let cameraAsked=false
export function Pairing(){
  const c=useColors(),[manual,setManual]=useState(''),[scanning,setScanning]=useState(false)
  const [denied,setDenied]=useState(false)
  const lock=useRef(false)
  // The scanner activity may return its result before the main window resumes.
  const pendingScan=useRef<string|null>(null)
  useEffect(()=>{
    const listener=AppState.addEventListener('change',state=>{
      if(state==='active'&&pendingScan.current){
        const text=pendingScan.current
        pendingScan.current=null
        if(get().page==='Pair')pair(text)
      }
    })
    return ()=>{pendingScan.current=null;listener.remove()}
  },[])
  async function scan(){
    if(lock.current)return
    lock.current=true;setScanning(true)
    try{
      const permission=PermissionsAndroid.PERMISSIONS.CAMERA
      if(Platform.OS==='android'&&!await PermissionsAndroid.check(permission)){
        if(cameraAsked){setDenied(true);return}
        cameraAsked=true
        if(await PermissionsAndroid.request(permission)!=='granted'){setDenied(true);return}
      }
      const text=await native.scan()
      if(text&&get().page==='Pair'){
        if(AppState.currentState==='active')pair(text)
        else pendingScan.current=text
      }
    }catch{patch({error:'The camera is unavailable. Use the manual code below.'})}
    finally{lock.current=false;setScanning(false)}
  }
  return <Screen title="Pair new device" sub="Use the temporary code from ORBIT Desktop.">
    <Card>
      <Item icon={Monitor} title="1   Connect to the same network" detail="Choose a trusted Wi-Fi or an existing private network on both devices."/>
      <Item icon={KeyRound} title="2   Open Devices on your computer" detail="Select your network adapter, allow it and enable access. Choose Pair new device. This computer is for loopback only."/>
      <Item icon={Camera} title="3   Scan the invitation" detail="Camera access is used only to read the QR code. No images are saved."/>
      <Button icon={Camera} title="Scan QR code" primary disabled={scanning} onPress={scan}/>
      {denied&&<Button title="Open app settings" onPress={()=>void Linking.openSettings()}/>}
    </Card>
    <Heading>Manual pairing</Heading>
    <Card>
      <T color={c.sub}>Paste the complete temporary invitation. It includes the approved address and certificate. Do not share it with anyone else.</T>
      <Field placeholder="Temporary invitation" accessibilityLabel="Manual code" autoCapitalize="none" secureTextEntry
        importantForAutofill="no" maxLength={3501} value={manual} onChangeText={setManual}/>
      <Button title="Verify invitation" disabled={!manual||scanning} onPress={()=>{const text=manual;setManual('');pair(text)}}/>
    </Card>
  </Screen>
}
export function Compare(){
  const code=useApp(s=>s.code),state=useApp(s=>s.state),c=useColors()
  return <Screen title="Compare codes" sub="Keep both screens open.">
    <Card><ShieldCheck color={c.accent} size={38}/>
      <T size={code?32:21} bold>{code??'Verifying desktop…'}</T>
      <T color={c.sub}>{code?'Check that both codes match exactly. Select permissions on the desktop and confirm there. Cancel if they differ.':state}</T>
      <Button title="Cancel pairing" onPress={()=>{disconnect();go('Devices')}}/>
    </Card>
  </Screen>
}
