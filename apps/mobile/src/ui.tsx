import React,{createContext,useContext,type ReactNode} from 'react'
import {Text,View,Pressable,ScrollView,TextInput,Switch,StyleSheet,type ViewStyle,type TextInputProps} from 'react-native'
import {Check,ChevronRight,Orbit,type LucideIcon} from 'lucide-react-native'
import {palette} from './theme'

export const ThemeContext=createContext(palette('Dark','Iris'))
export const useColors=()=>useContext(ThemeContext)
export const row:ViewStyle={flexDirection:'row',alignItems:'center',gap:12}
export const wrap:ViewStyle={...row,flexWrap:'wrap',gap:9}
export const grow:ViewStyle={flex:1,minWidth:0}
export function T({children,size=15,color,bold,small=false}:{children?:ReactNode;size?:number;color?:string;bold?:boolean;small?:boolean}){
  const c=useColors()
  return <Text style={{fontSize:small?12:size,letterSpacing:small?1.1:0,fontWeight:bold?'700':small?'600':'400',color:color??c.text,fontVariant:['tabular-nums']}}>{children}</Text>
}
export function Heading({children}:{children:ReactNode}){
  const c=useColors()
  return <View style={{marginTop:8}}><T color={c.sub} small>{typeof children==='string'?children.toUpperCase():children}</T></View>
}
export function Screen({title,sub,children}:{title:string;sub?:string;children:ReactNode}){
  const c=useColors()
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingHorizontal:18,paddingTop:16,paddingBottom:32,gap:14,width:'100%',maxWidth:760,alignSelf:'center'}}>
    <View style={{...row,justifyContent:'space-between'}}><View style={grow}><T size={29} bold>{title}</T>{sub&&<T color={c.sub}>{sub}</T>}</View><Orbit size={31} color={c.accent}/></View>
    {children}
  </ScrollView>
}
export function Card({children,style}:{children:ReactNode;style?:ViewStyle}){
  const c=useColors()
  return <View style={{backgroundColor:c.card,borderColor:c.border,borderWidth:1,borderRadius:22,padding:16,gap:12,...style}}>{children}</View>
}
export function Button({title,icon:Icon,onPress,disabled=false,primary=false,danger=false,compact=false}:{title:string;icon?:LucideIcon;onPress:()=>void;disabled?:boolean;primary?:boolean;danger?:boolean;compact?:boolean}){
  const c=useColors(),color=primary?c.ink:danger?c.bad:c.accent
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    style={({pressed})=>({...row,gap:8,minWidth:48,flexShrink:1,minHeight:48,justifyContent:'center',paddingHorizontal:compact?12:15,paddingVertical:10,borderRadius:16,backgroundColor:primary?c.accent:c.raised,opacity:disabled?0.45:pressed?0.75:1})}>
    {Icon&&<Icon size={20} color={color}/>}{(!compact||!Icon)&&<Text style={{fontWeight:'600',fontSize:15,color,flexShrink:1,textAlign:'center'}}>{title}</Text>}
  </Pressable>
}
export function Item({title,detail,icon:Icon,onPress}:{title:string;detail?:string;icon?:LucideIcon;onPress?:()=>void}){
  const c=useColors()
  return <Pressable disabled={!onPress} accessibilityRole={onPress?'button':undefined} onPress={onPress}
    style={({pressed})=>({...row,minHeight:50,opacity:pressed?0.7:1})}>
    {Icon&&<Icon color={c.accent} size={22}/>}<View style={{...grow,gap:3}}><T bold>{title}</T>{!!detail&&<T size={14} color={c.sub}>{detail}</T>}</View>
    {onPress&&<ChevronRight color={c.muted} size={20}/>}
  </Pressable>
}
export function Field(props:TextInputProps){
  const c=useColors()
  return <TextInput placeholderTextColor={c.muted} autoCorrect={false} {...props} style={{fontSize:16,backgroundColor:c.bg,borderWidth:1,borderColor:c.border,color:c.text,borderRadius:14,padding:12,minHeight:50}}/>
}
export function Toggle({title,on,change}:{title:string;on:boolean;change:(value:boolean)=>void}){
  const c=useColors()
  return <View style={{...row,minHeight:48}}><View style={grow}><T>{title}</T></View><Switch accessibilityLabel={title} value={on} onValueChange={change} trackColor={{true:c.accent,false:c.muted}}/></View>
}
export function Choices<K extends string>({items,value,set}:{items:readonly K[];value:K;set:(value:K)=>void}){
  return <View style={wrap}>{items.map(k=><Button key={k} title={k} primary={k===value} icon={k===value?Check:undefined} onPress={()=>set(k)}/>)}</View>
}
export const styles=StyleSheet.create({bar:{...row,justifyContent:'space-around',gap:0,borderTopWidth:1,paddingVertical:5},tab:{minHeight:56,flex:1,gap:4,alignItems:'center',justifyContent:'center'}})
