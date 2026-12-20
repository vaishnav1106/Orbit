import {
  Smartphone, AudioLines, ChartNoAxesCombined, Clock3, House, ListChecks, Monitor, NotebookPen,
  Repeat2, Settings, SquareActivity, CalendarDays, Bell, Flame, Orbit
} from 'lucide-react'

export const pages = [
  { name: 'Home', icon: House },
  { name: 'Assistant', icon: Orbit },
  { name: 'Tasks', icon: ListChecks },
  { name: 'Notes', icon: NotebookPen },
  { name: 'Focus', icon: Clock3 },
  { name: 'Calendar', icon: CalendarDays },
  { name: 'Reminders', icon: Bell },
  { name: 'Routines', icon: Repeat2 },
  { name: 'Habits', icon: Flame },
  { name: 'Insights', icon: ChartNoAxesCombined },
  { name: 'Music', icon: AudioLines },
  { name: 'Screen', icon: Monitor },
  { name: 'Devices', icon: Smartphone },
  { name: 'System', icon: SquareActivity },
  { name: 'Settings', icon: Settings }
] as const

export type Page = typeof pages[number]['name']

export interface NavigationProps {
  current: Page
  onNavigate: (page: Page) => void
}
