import { useEffect, useState } from 'react'
import { Check, Search, Orbit, ListChecks, NotebookPen, Mic } from 'lucide-react'
import { useWorkspace } from '../store/tasks'
import { ask, useAssistant } from '../assistant/store'
import { Dialog } from '../components/Dialog'
import { pages, type NavigationProps } from './navigation'
import { useCommands, type CommandOption } from '../media/commands'

import { listen } from '../assistant/voice'

interface PaletteProps extends NavigationProps {
  onClose: () => void
}

export function CommandPalette({ current, onNavigate, onClose }: PaletteProps) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const term = query.trim().toLowerCase()
  const data = useWorkspace()
  const { rules, automation } = useAssistant(s => s.config)
  function assistant(text: string) {
    onNavigate('Assistant')
    void ask(text)
  }
  const options: CommandOption[] = [
    ...pages.map(page => ({ ...page, execute: () => onNavigate(page.name) })),
    ...useCommands(onNavigate),
    { name: 'Voice input', icon: Mic, disabled: rules.microphone === 'Disabled', execute: () => { onNavigate('Assistant'); listen() } }
  ]
  const results = options.filter(({ name }) => name.toLowerCase().includes(term))
  if (term.length > 1) {
    const suggestions = ['Check battery status','Check CPU usage','Read volume','Read brightness','Show upcoming events',
      'Show today’s tasks','What is my next deadline?','Give me today’s summary','Start a 25 minute focus session','What music is playing?']
    for (const text of suggestions.filter(s => s.toLowerCase().includes(term)).slice(0,4))
      results.push({ name: 'Preview · ' + text, icon: Orbit, execute: () => assistant(text) })
    for (const item of automation.targets.filter(t => [t.name,...t.aliases].some(n => n.toLowerCase().includes(term)))) {
      results.push({ name: 'Open · ' + item.name, icon: Orbit, execute: () => assistant('Open ' + item.name) })
    }
    for (const w of automation.workflows.filter(w => w.enabled && w.name.toLowerCase().includes(term))) {
      results.push({ name: 'Workflow · ' + w.name, icon: Orbit, execute: () => assistant('Run workflow ' + w.name) })
    }
    if (rules.tasks === 'Allow low risk') for (const task of data.tasks.filter(t => !t.archived && t.title.toLowerCase().includes(term)).slice(0,4)) {
      results.push({ name: 'Task · ' + task.title, icon: ListChecks, execute: () => assistant('Search tasks for ' + task.title) })
    }
    if (rules.notes === 'Allow low risk') for (const note of data.notes.filter(n => n.title.toLowerCase().includes(term)).slice(0,4)) {
      results.push({ name: 'Note · ' + note.title, icon: NotebookPen, execute: () => assistant('Search notes for ' + note.title) })
    }
  }
  if (term) results.push({ name: 'Ask ORBIT · ' + query.trim(), icon: Orbit, execute: () => assistant(query) })
  function execute(index: number) {
    if (results[index]?.disabled || !results[index]) return
    results[index].execute()
    onClose()
  }

  useEffect(() => {
    document.getElementById(`command-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active, query])

  return (
    <Dialog label="Command palette" onClose={onClose}>
      <div className="flex items-center gap-3 border-b border-line px-4 text-secondary">
        <Search size={18} aria-hidden="true" />
        <input
          type="text"
          role="combobox"
          aria-label="Search pages and commands"
          maxLength={500}
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls="commands"
          aria-activedescendant={results.length ? `command-${active}` : undefined}
          className="min-w-0 flex-1 py-4 text-primary"
          placeholder="Search or type a command."
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActive(0)
          }}
          onKeyDown={(event) => {
            if (!results.length || event.nativeEvent.isComposing) return
            if (event.key === 'Enter') {
              event.preventDefault()
              execute(active)
            } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              const delta = event.key === 'ArrowDown' ? 1 : -1
              setActive((active + delta + results.length) % results.length)
            }
          }}
        />
        <kbd>Esc</kbd>
      </div>
      <div id="commands" role="listbox" aria-label="Pages" className="max-h-[55vh] overflow-y-auto p-2">
        {results.map(({ name, icon: Icon, disabled }, index) => (
          <div
            key={name + index}
            role="option"
            id={`command-${index}`}
            aria-selected={index === active}
            aria-disabled={!!disabled}
            onClick={() => execute(index)}
            onPointerMove={() => setActive(index)}
            className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 aria-selected:bg-hover aria-disabled:opacity-45"
          >
            <Icon size={17} className="text-accent" aria-hidden="true" />
            <span className="truncate">{name}</span>
            {name === current && <Check size={16} className="ml-auto text-accent" aria-label="Current page" />}
          </div>
        ))}
      </div>
      {!results.length && <p role="status" className="pb-6 text-center text-secondary">No matching pages or commands</p>}
    </Dialog>
  )
}
