export const tabs=['Home','Devices','Media','Panel','Settings'] as const
export type Tab=typeof tabs[number]
export type Page=Tab|'Monitor'|'Welcome'|'Pair'|'Compare'|'Details'|'Access'|'Diagnostics'|'Editor'|'History'|'Security'|'About'
export function back(page:Page):Page|null{
  switch(page){
    case 'Home':case 'Welcome':return null
    case 'Access':case 'Diagnostics':return 'Details'
    case 'Details':case 'Compare':case 'Pair':return 'Devices'
    case 'Security':case 'History':case 'About':case 'Editor':return 'Settings'
    default:return 'Home'
  }
}
