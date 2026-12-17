import { useEffect, useState } from 'react'
import { Check, Search } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import { pages, type NavigationProps } from './navigation'

interface PaletteProps extends NavigationProps {
  onClose: () => void
}

export function CommandPalette({ current, onNavigate, onClose }: PaletteProps) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const term = query.trim().toLowerCase()
  const results = pages.filter(({ name }) => name.toLowerCase().includes(term))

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
          aria-label="Search pages"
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
              onNavigate(results[active].name)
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
        {results.map(({ name, icon: Icon }, index) => (
          <div
            key={name}
            role="option"
            id={`command-${index}`}
            aria-selected={index === active}
            onClick={() => onNavigate(name)}
            onPointerMove={() => setActive(index)}
            className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 aria-selected:bg-hover"
          >
            <Icon size={17} className="text-accent" aria-hidden="true" />
            {name}
            {name === current && <Check size={16} className="ml-auto text-accent" aria-label="Current page" />}
          </div>
        ))}
      </div>
      {!results.length && <p role="status" className="pb-6 text-center text-secondary">No matching pages</p>}
    </Dialog>
  )
}
