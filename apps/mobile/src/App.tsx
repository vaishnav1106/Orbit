import React,{useState,useEffect} from 'react'
import {BackHandler,Pressable,View,StatusBar} from 'react-native'
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context'
import {House,PanelsTopLeft,Settings2,Music2,MonitorSmartphone} from 'lucide-react-native'
import {tabs,back,type Page} from './navigation'
import {Screen,T,styles,useColors} from './ui'
const icons={Home:House,Devices:MonitorSmartphone,Media:Music2,Panel:PanelsTopLeft,Settings:Settings2}
export default function App(){
  const [page,go]=useState<Page>('Home')
  const c=useColors()
  useEffect(()=>{
    const sub=BackHandler.addEventListener('hardwareBackPress',()=>{
      const last=back(page);if(last)go(last)
      return !!last
    })
    return ()=>sub.remove()
  },[page])
  return <SafeAreaProvider><SafeAreaView style={{flex:1,backgroundColor:c.bg}}>
    <StatusBar barStyle="light-content"/>
    <Screen title={page} sub="Your devices. Your universe."><T color={c.sub}>No computer connected</T></Screen>
    <View style={[styles.bar,{borderTopColor:c.border}]}>{tabs.map(tab=>{
      const Icon=icons[tab],color=tab===page?c.accent:c.sub
      return <Pressable accessibilityRole="tab" accessibilityState={{selected:tab===page}} key={tab} style={styles.tab} onPress={()=>go(tab)}>
        <Icon color={color} size={22}/><T color={color} size={12}>{tab}</T>
      </Pressable>
    })}</View>
  </SafeAreaView></SafeAreaProvider>
}
