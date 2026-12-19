import { PanelLeftClose, PanelLeftOpen, Search, Settings } from 'lucide-react'
import { IconButton } from '../components/IconButton'
import type { Page } from './navigation'

import { VoiceButton } from '../assistant/Speech'

import {WorkspacePicker} from '../personal/Profiles'

interface TopBarProps {
  current: Page
  collapsed: boolean
  onToggle: () => void
  onSearch: () => void
  onVoice: () => void
  onSettings: () => void
}

export function TopBar({ current, collapsed, onToggle, onSearch, onVoice, onSettings }: TopBarProps) {
  return (
    <header className="top-bar">
      <div className="flex items-center gap-3">
        <IconButton
          icon={collapsed ? PanelLeftOpen : PanelLeftClose}
          label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          aria-controls="sidebar"
          size={19}
          onClick={onToggle}
        />
        <h1 className="text-base font-semibold">{current}</h1>
      </div>
      <button
        type="button"
        className="search-trigger"
        onClick={onSearch}
        aria-label="Search or type a command"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+k"
      >
        <Search size={17} aria-hidden="true" />
        <span className="truncate">Search or type a command.</span>
        <kbd className="ml-auto">Ctrl + K</kbd>
      </button>
      <div className="flex items-center justify-end gap-2">
        <WorkspacePicker/>
        <VoiceButton open={onVoice} />
        <span className="h-5 w-px bg-line" />
        <IconButton icon={Settings} label="Open settings" onClick={onSettings} size={20} />
      </div>
    </header>
  )
}
