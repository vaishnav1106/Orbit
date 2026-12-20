import {workspaceApi} from '../store/tasks'
import { useEffect, useRef, useState } from 'react'
import { Copy, Download, FileText, Maximize2, Minimize2, Pin, Plus, Star, Trash2 } from 'lucide-react'
import type { Note, NoteOutput } from '../../../shared/productivity'
import { IconButton } from '../components/IconButton'
import { editNote, flushNotes, notify, trash, useWorkspace } from '../store/tasks'
import { Empty, SearchBox, Select } from './Common'
import { plainText, renderNote } from './markdown'

const sections = ['All notes', 'Recently edited', 'Favorites', 'Pinned'] as const

async function output(request: NoteOutput) {
  try {
    if (await workspaceApi.noteOutput(request)) notify(request.action === 'copy' ? 'Copied to clipboard' : 'Note exported')
  } catch {
    notify('Couldn’t ' + request.action + ' this note. Your original is unchanged.')
  }
}

function Preview({ body }: { body: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = ref.current!
    try { root.replaceChildren(renderNote(body)) }
    catch { root.textContent = 'Unable to preview this note. The Markdown is still available in Write.' }
  }, [body])
  return <div className="markdown" ref={ref} onClick={e => {
    const link = (e.target as Element).closest('a')
    if (!link) return
    e.preventDefault()
    void output({ action: 'copy', format: 'txt', title: '', content: link.href })
  }} />
}

export function NotesPage() {
  const { notes, saving, saveFailed } = useWorkspace()
  const [selected, select] = useState('')
  const [query, search] = useState('')
  const [section, filter] = useState<typeof sections[number]>('All notes')
  const [folder, setFolder] = useState('')
  const [preview, showPreview] = useState(false)
  const [quiet, writing] = useState(false)
  const [format, setFormat] = useState<NoteOutput['format']>('md')
  const folders = [...new Set(notes.map(n => n.folder.trim()).filter(Boolean))].sort()
  const list = notes.filter(n => (!folder || folder === n.folder.trim()) &&
    (section !== 'Favorites' || n.favorite) && (section !== 'Pinned' || n.pinned) &&
    [n.title, n.tags, n.folder, n.body].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => (section !== 'Recently edited' && Number(b.pinned) - Number(a.pinned)) ||
      (b.modified || Infinity) - (a.modified || Infinity))
  const note = notes.find(n => n.id === selected) ?? list[0]
  const update = (fields: Partial<Note>) => {
    if (!note) return
    select(note.id)
    editNote({ ...note, ...fields })
  }

  useEffect(() => () => { void flushNotes() }, [])
  useEffect(() => {
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') writing(false) }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [])

  function create() {
    const id = crypto.randomUUID()
    editNote({ id, title: '', body: '', folder, tags: '', favorite: false, pinned: false, created: 0, modified: 0 })
    select(id); search(''); filter('All notes'); showPreview(false)
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.note-title')?.focus())
  }

  function send(action: NoteOutput['action']) {
    if (!note) return
    try {
      const prefix = note.title.trim() ? (format === 'md' ? '# ' : '') + note.title + '\n\n' : ''
      void output({ action, format, title: note.title, content: prefix + (format === 'md' ? note.body : plainText(note.body)) })
    } catch { notify('Plain text conversion failed. Export as Markdown to keep your original.') }
  }

  return <section className="suite notes-layout" data-quiet={quiet}>
    {!quiet && <aside className="suite-card note-library">
      <div className="suite-line"><h3><FileText size={16} />Library</h3>
        <button data-create className="primary-button" onClick={create}><Plus size={15} />New note</button></div>
      <SearchBox label="Search notes and tags" value={query} set={search} />
      <div className="field-pair">
        <Select label="Note collection" options={sections} value={section} set={filter} />
        <select aria-label="Filter by folder" className="field" value={folder} onChange={e => setFolder(e.target.value)}>
          <option value="">All folders</option>{folders.map(f => <option key={f}>{f}</option>)}
        </select>
      </div>
      <div className="note-list">
        {list.map(item => <button key={item.id} aria-pressed={item.id === note?.id}
          onClick={() => { select(item.id); showPreview(false) }}>
          <span className="flex items-center gap-2">
            {item.pinned && <Pin size={13} />}{item.favorite && <Star size={13} className="text-warning" />}
            <strong className="truncate">{item.title || 'Untitled'}</strong>
          </span>
          <span className="truncate subtle">{item.body.trim() || 'Empty note'}</span>
          <span className="truncate text-xs text-muted">{item.modified ? new Date(item.modified).toLocaleDateString() : 'New'}
            {item.folder && ' · ' + item.folder}</span>
        </button>)}
        {!list.length && <p className="subtle p-2">{notes.length ? 'No matching notes' : 'Your notes will appear here.'}</p>}
      </div>
    </aside>}
    {note ? <section key={note.id} className="suite-card writing">
      <div className="suite-tools">
        <div className="suite-switch">
          <button aria-pressed={!preview} onClick={() => showPreview(false)}>Write</button>
          <button aria-pressed={preview} onClick={() => showPreview(true)}>Preview</button>
        </div>
        <span className="subtle mr-auto" role="status">{saveFailed ? 'Unsaved' : saving ? 'Saving…' : 'Saved'}</span>
        {!quiet && <>
          <IconButton icon={Pin} label="Pin note" aria-pressed={note.pinned} onClick={() => update({ pinned: !note.pinned })} />
          <IconButton icon={Star} label="Favorite note" aria-pressed={note.favorite} onClick={() => update({ favorite: !note.favorite })} />
          <IconButton icon={Trash2} label="Delete note" onClick={async () => {
            if (await trash('note', note.id)) { select(''); setFolder('') }
          }} />
        </>}
        <IconButton icon={quiet ? Minimize2 : Maximize2} label={quiet ? 'Exit writing mode' : 'Writing mode'} onClick={() => writing(!quiet)} />
      </div>
      <input className="note-title" aria-label="Note title" placeholder="Untitled" value={note.title} maxLength={240}
        onChange={e => update({ title: e.target.value })} />
      {!quiet && <div className="field-pair">
        <input list="folders" className="field" aria-label="Folder" placeholder="Folder" maxLength={100}
          value={note.folder} onChange={e => update({ folder: e.target.value })} />
        <datalist id="folders">{folders.map(f => <option key={f}>{f}</option>)}</datalist>
        <input className="field" aria-label="Note tags" placeholder="Tags, separated by commas" maxLength={1000}
          value={note.tags} onChange={e => update({ tags: e.target.value })} />
      </div>}
      {preview ? <Preview body={note.body} /> :
        <textarea className="note-body" aria-label="Markdown editor" value={note.body} maxLength={1000000}
          placeholder="Start writing in Markdown…" onChange={e => update({ body: e.target.value })} />}
      {!quiet && <div className="suite-tools">
        <div className="mr-auto text-xs text-muted">{!!note.created && <>
          Created {new Date(note.created).toLocaleString()}<br />Edited {new Date(note.modified).toLocaleString()}
        </>}</div>
        <select className="field" aria-label="Note format" value={format} onChange={e => setFormat(e.target.value === 'txt' ? 'txt' : 'md')}>
          <option value="md">Markdown</option><option value="txt">Plain text</option></select>
        <IconButton label="Copy note" icon={Copy} onClick={() => send('copy')} />
        <IconButton label="Export note" icon={Download} onClick={() => send('export')} />
      </div>}
    </section> : <section className="suite-card grid place-content-center"><Empty icon={FileText}>
      <span>Choose a note or start a new one.</span><button className="secondary-button text-accent" onClick={create}>Create note</button>
    </Empty></section>}
  </section>
}
