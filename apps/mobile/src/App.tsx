import React,{useEffect} from 'react'
import {BackHandler,Pressable,View,StatusBar,useColorScheme,Alert} from 'react-native'
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context'
import {House,PanelsTopLeft,Settings2,Music2,MonitorSmartphone} from 'lucide-react-native'
import {tabs,back} from './navigation'
import {Screen,T,styles,useColors,Button,ThemeContext} from './ui'
import {Welcome,Pairing,Compare} from './Pairing'
import {boot,disconnect,go,lifecycle,resetIdentity,useApp} from './store'
import {palette} from './theme'
const icons={Home:House,Devices:MonitorSmartphone,Media:Music2,Panel:PanelsTopLeft,Settings:Settings2}
export default function App(){
  const prefs=useApp(s=>s.profile.prefs)
  const light=useColorScheme()==='light'
  useEffect(()=>{void boot();return lifecycle()},[])
  return <SafeAreaProvider><ThemeContext.Provider value={palette(prefs.theme,prefs.accent,light)}><Shell/></ThemeContext.Provider></SafeAreaProvider>
}
function Shell(){
  const page=useApp(s=>s.page),ready=useApp(s=>s.ready),blocked=useApp(s=>s.blocked),error=useApp(s=>s.error)
  const c=useColors()
  useEffect(()=>{
    const sub=BackHandler.addEventListener('hardwareBackPress',()=>{
      if(page==='Compare')disconnect()
      const last=back(page);if(last)go(last)
      return !!last
    })
    return ()=>sub.remove()
  },[page])
  function route(){
    if(!ready)return <Screen title="ORBIT" sub="Your devices. Your universe."><T>Opening secure profile…</T></Screen>
    if(blocked)return <Screen title="Storage unavailable"><T>Unlock your phone and restart ORBIT. Only reset if you cannot recover the encrypted profile.</T>
      <Button danger title="Reset this phone" onPress={()=>Alert.alert('Erase this phone’s ORBIT data?','This permanently removes keys, connections, settings and history.',[{text:'Cancel'},{text:'Erase',style:'destructive',onPress:()=>void resetIdentity()}])}/></Screen>
    if(['Settings','About','Security'].includes(page)){
      const Settings=require('./Settings').default
      return <Settings/>
    }
    if(page==='Panel'||page==='Editor'){
      const module=require('./Panel')
      const PageView=page==='Panel'?module.default:module.Editor
      return <PageView/>
    }
    if(page==='Monitor'){
      const Monitor=require('./Monitor').default
      return <Monitor/>
    }
    if(page==='Media'){
      const Media=require('./Controls').default
      return <Media/>
    }
    if(page==='Home'){
      const Home=require('./Home').default
      return <Home/>
    }
    if(['Devices','Details','Access','Diagnostics','History'].includes(page)){
      const Devices=require('./Devices').default
      return <Devices/>
    }
    if(page==='Welcome')return <Welcome/>
    if(page==='Pair')return <Pairing/>
    if(page==='Compare')return <Compare/>
    return <Screen title={page}><Button title="Pair new device" primary onPress={()=>go('Pair')}/></Screen>
  }
  return <SafeAreaView style={{flex:1,backgroundColor:c.bg}}>
    <StatusBar barStyle={c.light?'dark-content':'light-content'}/>
    {error&&<View accessibilityRole="alert" style={{padding:12}}><T color={c.warn}>{error}</T></View>}
    <View style={{flex:1}}>{route()}</View>
    {ready&&!blocked&&page!=='Panel'&&page!=='Welcome'&&page!=='Compare'&&<View style={[styles.bar,{borderTopColor:c.border}]}>{tabs.map(tab=>{
      const Icon=icons[tab],color=tab===page?c.accent:c.sub
      return <Pressable accessibilityRole="tab" accessibilityState={{selected:tab===page}} key={tab} style={styles.tab} onPress={()=>go(tab)}>
        <Icon color={color} size={22}/><T color={color} size={12}>{tab}</T>
      </Pressable>
    })}</View>}
  </SafeAreaView>
}
