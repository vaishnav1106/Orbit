export const tokenLabels = {
  bg: 'Background', sidebar: 'Sidebar', card: 'Cards', accent: 'Accent', primary: 'Primary text',
  secondary: 'Secondary text', line: 'Borders', success: 'Success', warning: 'Warning', error: 'Error'
}
export type ColorKey = keyof typeof tokenLabels
export type ThemeTokens = Record<ColorKey,string>
export const colors = Object.keys(tokenLabels) as ColorKey[]
export const densities = ['Compact','Comfortable','Spacious'] as const
export const fonts = ['Segoe UI Variable','Segoe UI','Arial','Verdana'] as const
export type Density = typeof densities[number]
export interface ThemeDefinition { id: string; name: string; tokens: ThemeTokens; radius: number; density: Density }
function preset(name: string, palette: string): ThemeDefinition {
  const values = palette.split(' ')
  const tokens = Object.fromEntries(colors.map((key,i) => [key,'#'+values[i]])) as ThemeTokens
  return { id: name, name, tokens, radius: 12, density: 'Comfortable' }
}
export const themes = [
  preset('Orbit Dark','0C1017 0F131C 171D29 8B9DFF F4F6FF A1AABA 272E3B 65CBA3 F5B971 F87171'),
  preset('Pure Light','EDF0F5 E2E7EF FFFFFF 4F63C9 192333 596579 B8C3D6 116447 8A4704 B52940'),
  preset('AMOLED','000000 080808 101010 BB9AFF F5F5F5 A6A6B0 333338 7AE5AE FAD171 FF8288'),
  preset('Cyberpunk','100D1C 160F24 20162F F15DCE F7E8FF C1ACD0 483459 44DFBF FFC377 FF8185'),
  preset('Ocean','071923 0A202C 102B38 38C8E7 E3F8FF 9FC0CF 295061 78E1B4 FFCD85 FF9394'),
  preset('Forest','101C16 14231A 1C3025 70D99C EAF8EE A7C2AE 3B5544 84E09A FFD081 F99B90')
]
export const validHex = (color: string) => /^#[0-9a-f]{6}$/i.test(color)
function rgb(hex: string) { return [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)) }
function lum(hex: string) {
  const [r,g,b] = rgb(hex).map(c => c/255 <= 0.04045 ? c/3294.6 : ((c/255+0.055)/1.055)**2.4)
  return r*0.2126 + g*0.7152 + b*0.0722
}
export function contrast(a: string, b: string) {
  const x = lum(a), y = lum(b)
  return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)
}
export function mix(a: string,b: string,amount: number) {
  const end = rgb(b)
  return '#' + rgb(a).map((c,i) => Math.round(c+(end[i]-c)*amount).toString(16).padStart(2,'0')).join('')
}
function foreground(bg: string) { return lum(bg) > 0.179 ? '#000000' : '#ffffff' }
export function readable(value: string, surfaces: string[], ratio=4.5) {
  const end = foreground(surfaces[0])
  for (let i=0;i<=100;i+=2) {
    const color = i ? mix(value,end,i/100) : value
    if (surfaces.every(s => contrast(s,color) >= ratio)) return color
  }
  return end
}
export function warnings(t: ThemeTokens) {
  return (['primary','secondary','accent','success','warning','error'] as const).flatMap(key => {
    const r = Math.min(...[t.card,t.sidebar,t.bg].map(surface => contrast(surface,t[key])))
    return r < 4.5 ? [tokenLabels[key] + ' · ' + r.toFixed(2) + '∶1'] : []
  })
}
export interface AppearancePreferences {
  selection: string; mode: 'Manual' | 'Windows' | 'Schedule'; day: string; night: string; sunrise: string; sunset: string
  custom: ThemeDefinition[]; accent: string; radius: number; density: Density; spacing: number; width: number
  font: typeof fonts[number]; size: number; scale: number; motion: 'Full' | 'Subtle' | 'Off'; highContrast: boolean
}
export const appearance: AppearancePreferences = {
  selection: 'Orbit Dark', mode: 'Manual', day: 'Pure Light', night: 'Orbit Dark', sunrise: '07:00', sunset: '19:00',
  custom: [], accent: '', radius: 12, density: 'Comfortable', spacing: 18, width: 208, font: fonts[0],
  size: 14, scale: 100, motion: 'Full', highContrast: false
}
export function inRange(time: string, from: string, to: string) {
  return from < to ? time >= from && time < to : from !== to && (time >= from || time < to)
}
export function resolveTheme(a: AppearancePreferences, dark: boolean, now = new Date(), override = '') {
  const day = a.mode === 'Schedule' ? inRange(now.toTimeString().slice(0,5),a.sunrise,a.sunset) : !dark
  const chosen = override || (a.mode === 'Manual' ? a.selection : day ? a.day : a.night)
  return [...themes,...a.custom].find(t => t.id === chosen) ?? themes[0]
}
export function tokens(a: AppearancePreferences, source: ThemeDefinition, forced = false) {
  const high = a.highContrast || forced
  const t = high ? { ...themes[2].tokens, primary: '#ffffff', secondary: '#ffffff', line: '#ffffff', accent: '#ffff00' } : source.tokens
  const dark = lum(t.card)<0.18
  const surfaces = [t.card,t.bg,t.sidebar]
  const hover = mix(t.card,t.primary,0.075)
  const text = (value: string) => readable(value,[...surfaces,hover])
  const accent = readable(high ? t.accent : a.accent || t.accent,surfaces)
  const factor = a.density === 'Compact' ? 0.82 : a.density === 'Spacious' ? 1.18 : 1
  return {
    '--color-base-bg': t.bg, '--color-sidebar': t.sidebar, '--color-card': t.card, '--color-elevated': mix(t.card,t.primary,.035),
    '--color-hover':hover, '--color-active':mix(t.sidebar,accent,.13), '--color-line':t.line,
    '--color-primary':text(t.primary), '--color-secondary':text(t.secondary), '--color-muted':text(mix(t.secondary,t.card,.18)),
    '--color-accent':accent, '--color-accent-ink':text(accent), '--accent-foreground':foreground(accent),
    '--color-success':text(t.success),'--color-error':text(t.error),'--color-warning':text(t.warning),
    '--color-info':text(dark ? '#8DCBFF' : '#21548A'), '--chart-alt':text(dark ? '#B19BFA' : '#6942A2'),
    '--focus-ring':text(accent), '--shadow':'0 16px 60px '+(dark ? '#0006' : '#17213526'),
    '--track':high ? t.line : mix(t.card,t.primary,.19), '--radius-card':a.radius+'px','--gap':Math.round(a.spacing*factor)+'px',
    '--sidebar-size':a.width+'px','--pad':Math.round(18*factor)+'px','--control':Math.max(32,Math.round(36*factor))+'px',
    '--font-sans':'"'+a.font+'", "Segoe UI", system-ui, sans-serif','--type-size':(16*a.size/14*a.scale/100)+'px',
    'color-scheme':dark ? 'dark' : 'light'
  }
}
