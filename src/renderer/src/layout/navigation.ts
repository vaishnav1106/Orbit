import {
  AudioLines, ChartNoAxesCombined, Clock3, House, ListChecks, Monitor, NotebookPen,
  Repeat2, Settings, SquareActivity
} from 'lucide-react'

export const pages = [
  { name: 'Home', icon: House },
  { name: 'Tasks', icon: ListChecks },
  { name: 'Music', icon: AudioLines },
  { name: 'Screen', icon: Monitor },
  { name: 'Time', icon: Clock3 },
  { name: 'System', icon: SquareActivity },
  { name: 'Insights', icon: ChartNoAxesCombined },
  { name: 'Routines', icon: Repeat2 },
  { name: 'Notes', icon: NotebookPen },
  { name: 'Settings', icon: Settings }
] as const

export type Page = typeof pages[number]['name']

export interface NavigationProps {
  current: Page
  onNavigate: (page: Page) => void
}
