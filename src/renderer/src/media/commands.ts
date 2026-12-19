import { AudioLines, Library, ListMusic, Moon, PictureInPicture2, Search, Volume2, type LucideIcon } from 'lucide-react'
import { resolveAction, type Action } from '../../../shared/media'
import type { NavigationProps } from '../layout/navigation'
import { useSystem } from '../store/system'
import { center, setAudio, useCenter } from './center'
import { useLibrary } from './player'
import { selectedSession, transport, useMedia, useMusicTab, type MusicTab } from './store'

export interface CommandOption { name: string; icon: LucideIcon; disabled?: boolean; execute: () => void }

export function useCommands(navigate: NavigationProps['onNavigate']): CommandOption[] {
  const s = useMedia(selectedSession)
  const sleep = useCenter(s => s.sleep)
  const windows = useSystem(s => s.snapshot?.audio)
  const queue = useLibrary(s => s.queue)
  const audio = s?.id === 'local' ? queue : windows
  const page = (tab: MusicTab, search = false) => () => {
    useMusicTab.setState({ tab, search: search ? Date.now() : 0 })
    navigate('Music')
  }
  function playback(name: string, action: Action) {
    return { name, icon: AudioLines, execute: () => void transport(action), disabled: !s || !resolveAction(s, action) }
  }
  return [
    playback('Play media','play'), playback('Pause media','pause'), playback('Toggle playback','toggle'),
    playback('Next track','next'), playback('Previous track','previous'),
    { name: 'Open Music', icon: AudioLines, execute: page('Now playing') },
    { name: 'Open audio mixer', icon: Volume2, execute: page('Audio mixer') },
    { name: 'Open mini player', icon: PictureInPicture2, execute: () => void center({ type: 'open' }) },
    { name: 'Mute audio', icon: Volume2, disabled: !audio || audio.muted, execute: () => void setAudio('muted', true) },
    { name: 'Unmute audio', icon: Volume2, disabled: !audio?.muted, execute: () => void setAudio('muted', false) },
    { name: 'Open music library', icon: Library, execute: page('Library') },
    { name: 'Search local tracks', icon: Search, execute: page('Library', true) },
    { name: 'Open playlists', icon: ListMusic, execute: page('Playlists') },
    { name: 'Start sleep timer · 30 minutes', icon: Moon, disabled: !!sleep || !s || (s.id !== 'local' && !s.capabilities.includes('pause')),
      execute: () => s && void center({ type: 'sleep', name: s.name, target: s.id, minutes: 30 }) },
    { name: 'Cancel sleep timer', icon: Moon, disabled: !sleep, execute: () => void center({ type: 'cancel' }) }
  ]
}
