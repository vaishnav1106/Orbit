export const palettes={
  Dark:{bg:'#0C1017',card:'#171D29',raised:'#20283A',border:'#272E3B',text:'#F4F6FF',sub:'#A1AABA',muted:'#8490A6',ok:'#65CBA3',warn:'#F5B971',bad:'#F87171'},
  Light:{bg:'#F1F4FA',card:'#FFFFFF',raised:'#E4EBF7',border:'#D0D7E4',text:'#141D32',sub:'#475473',muted:'#52617C',ok:'#12714B',warn:'#865000',bad:'#AF2532'},
  AMOLED:{bg:'#000000',card:'#0A0B0E',raised:'#15171C',border:'#292A32',text:'#F4F6FF',sub:'#B1BACA',muted:'#9098AF',ok:'#65CBA3',warn:'#F5B971',bad:'#F87171'}
}
export const accents={Iris:['#8B9DFF','#344DAF'],Lagoon:['#65D8D1','#066768'],Apricot:['#FFB680','#903E15'],Lilac:['#C7A4FF','#6741A9']}
export type Theme=keyof typeof palettes|'System'
export type Accent=keyof typeof accents
export function palette(theme:Theme,accent:Accent,light=false){
  const key=theme==='System'?(light?'Light':'Dark'):theme
  return {...palettes[key],accent:accents[accent][key==='Light'?1:0],ink:key==='Light'?'#FFFFFF':'#080B16',light:key==='Light'}
}
