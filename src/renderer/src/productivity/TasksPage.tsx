import { useState, type DragEvent } from 'react'
import {
  Archive, ArchiveRestore, ArrowDown, ArrowUp, BookOpen, Briefcase, CalendarDays, CheckCheck,
  Columns3, Folder, GripVertical, Heart, House, List, ListChecks, Pencil, Plus, Repeat2, Rocket
} from 'lucide-react'
import { dayKey, dueAt, priorities, shiftDay, statuses, type Project, type Status, type Task } from '../../../shared/productivity'
import { archive, run, toggleTask, useWorkspace } from '../store/tasks'
import { IconButton } from '../components/IconButton'
import { ProgressBar } from '../components/ProgressBar'
import { displayDay, duration, Empty, SearchBox, Select, useNow } from './Common'
import { ProjectEditor, TaskEditor } from './TaskEditor'

const views = ['Inbox', 'Today', 'Upcoming', 'Overdue', 'Completed', 'All tasks', 'Projects', 'Archived'] as const
type View = typeof views[number]
const projectIcons = { Folder, BookOpen, Briefcase, Heart, House, Rocket }
const sortOptions = ['Manual order', 'Due date', 'Priority', 'Newest', 'Title'] as const
const priorityOptions = ['All priorities', ...priorities] as const

function Projects({ selected, select }: { selected?: Project; select: (id: string) => void }) {
  const { projects, tasks } = useWorkspace()
  const [editor, edit] = useState<Project | 'new'>()
  const [archived, showArchived] = useState(false)
  const visible = projects.filter(p => p.archived === archived)
  return <div className="grid gap-3">
    <div className="suite-line">
      <button className="secondary-button" onClick={() => { showArchived(!archived); select('') }}>
        <Archive size={15} />{archived ? 'Active projects' : 'Archived projects'}</button>
      <button className="secondary-button text-accent" onClick={() => edit('new')}><Plus size={16} />New project</button>
    </div>
    <div className="project-grid">
      {visible.map(p => {
        const Icon = projectIcons[p.icon]
        const items = tasks.filter(t => t.project === p.id && !t.archived)
        const done = items.filter(t => t.status === 'Completed').length
        return <section className="project-tile" key={p.id} data-color={p.color} data-chosen={selected?.id === p.id}>
          <div className="suite-line">
            <button className="project-name" aria-pressed={selected?.id === p.id} onClick={() => select(selected?.id === p.id ? '' : p.id)}>
              <Icon size={17} /><span className="truncate">{p.name}</span>
            </button>
            <div className="flex">
              <IconButton icon={Pencil} size={15} label={'Edit ' + p.name} onClick={() => edit(p)} />
              <IconButton icon={archived ? ArchiveRestore : Archive} size={16}
                label={(archived ? 'Restore ' : 'Archive ') + p.name}
                onClick={() => { void archive('project', p.id, !archived); select('') }} />
            </div>
          </div>
          {p.description && <p className="line-clamp-2 wrap-anywhere">{p.description}</p>}
          <div className="suite-line text-xs text-secondary"><span>{done} of {items.length} done</span>
            <span>Created {new Date(p.created).toLocaleDateString()}</span></div>
          <ProgressBar value={done} max={items.length || 1} label={p.name + ' completion'} />
        </section>
      })}
    </div>
    {!visible.length && <Empty icon={Folder}>{archived ? 'No archived projects' : 'Create a project to group related tasks.'}</Empty>}
    {editor && <ProjectEditor project={editor === 'new' ? undefined : editor} close={() => edit(undefined)} />}
  </div>
}

function matches(t: Task, view: View, today: string, now: number, project?: Project) {
  if (view === 'Archived') return t.archived
  if (t.archived) return false
  switch (view) {
    case 'Inbox': return !t.project && t.status !== 'Completed'
    case 'Today': return t.date === today
    case 'Upcoming': return t.date > today && t.status !== 'Completed'
    case 'Overdue': return dueAt(t) < now && t.status !== 'Completed'
    case 'Completed': return t.status === 'Completed'
    case 'Projects': return project?.id === t.project
    case 'All tasks': return true
  }
}

export function TasksPage() {
  const { tasks, projects } = useWorkspace()
  const now = useNow()
  const today = dayKey(new Date(now))
  const [view, setView] = useState<View>('All tasks')
  const [board, setBoard] = useState(false)
  const [sort, setSort] = useState<typeof sortOptions[number]>('Manual order')
  const [priority, filter] = useState<typeof priorityOptions[number]>('All priorities')
  const [query, search] = useState('')
  const [editing, edit] = useState<Task | 'new'>()
  const [projectId, select] = useState('')
  const [dragging, drag] = useState('')
  const project = view === 'Projects' ? projects.find(p => p.id === projectId) : undefined
  const scope = tasks.filter(t => matches(t, view, today, now, project))
  const done = scope.filter(t => t.status === 'Completed').length
  const visible = scope.filter(t => (priority === 'All priorities' || priority === t.priority) &&
    [t.title, t.description, ...t.tags, ...t.subtasks.map(s => s.title), projects.find(p => p.id === t.project)?.name]
      .join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  if (sort === 'Due date') visible.sort((a, b) => dueAt(a) - dueAt(b))
  if (sort === 'Priority') visible.sort((a, b) => priorities.indexOf(b.priority) - priorities.indexOf(a.priority))
  if (sort === 'Newest') visible.sort((a, b) => b.created - a.created)
  if (sort === 'Title') visible.sort((a, b) => a.title.localeCompare(b.title))
  const manual = sort === 'Manual order'
  const showTasks = view !== 'Projects' || !!project

  function drop(e: DragEvent, status?: Status, target?: string) {
    e.preventDefault()
    e.stopPropagation()
    if (dragging && dragging !== target) {
      const rect = e.currentTarget.getBoundingClientRect()
      void run({ type: 'move', id: dragging, status, target: manual ? target : undefined, after: e.clientY > rect.y + rect.height / 2 })
    }
    drag('')
  }

  function items(group: Task[]) {
    return group.map((task, index) => {
      const { id, title, status, subtasks } = task
      const project = projects.find(p => p.id === task.project)
      return <article key={id} className="work-item" data-dragging={dragging === id} draggable={manual || board}
        onDragStart={e => { e.dataTransfer.setData('text/plain', id); drag(id) }}
        onDragEnd={() => drag('')} onDragOver={e => e.preventDefault()} onDrop={e => drop(e, board ? status : undefined, id)}>
        <div className="item-main">
          {(manual || board) && <GripVertical className="drag-grip" size={15} />}
          <input type="checkbox" aria-label={'Complete ' + title} checked={status === 'Completed'} onChange={() => void toggleTask(task)} />
          <button className="item-title" onClick={() => edit(task)} title="Edit task">
            <strong className={status === 'Completed' ? 'text-muted line-through' : ''}>{title}</strong>
            <span className="item-meta">
              <span data-priority={task.priority}>{task.priority}</span>
              {task.date && <span className={dueAt(task) < now && status !== 'Completed' ? 'text-error' : ''}>
                <CalendarDays size={13} />{displayDay(task.date)} {task.time}</span>}
              {task.repeat !== 'Never' && <span><Repeat2 size={13} />{task.repeat}</span>}
              {project && <span data-color={project.color}><Folder size={13} />{project.name}</span>}
              {!!subtasks.length && <span><CheckCheck size={14} />{subtasks.filter(s => s.done).length}/{subtasks.length}</span>}
              {!!(task.estimate || task.focus) && <span>{duration(task.focus)}{task.estimate ? ' / ' + task.estimate + 'm' : ''}</span>}
              {task.tags.map(tag => <span key={tag}>#{tag}</span>)}
            </span>
          </button>
        </div>
        <div className="item-actions">
          <Select label={'Status of ' + title} options={statuses} value={status} set={status => void run({ type: 'move', id, status })} />
          {manual && <>
            <IconButton size={14} icon={ArrowUp} label={'Move up ' + title} disabled={!index}
              onClick={() => void run({ type: 'move', id, target: group[index - 1].id })} />
            <IconButton size={14} icon={ArrowDown} label={'Move down ' + title} disabled={index === group.length - 1}
              onClick={() => void run({ type: 'move', id, target: group[index + 1].id, after: true })} />
          </>}
          <IconButton icon={Pencil} size={15} label={'Edit ' + title} onClick={() => edit(task)} />
        </div>
      </article>
    })
  }

  return <section className="suite">
    <div className="suite-line">
      <div className="min-w-0"><h2>{project?.name || view}</h2>
        <p className="subtle">{view === 'Projects' && !project ? 'Select a project to see its tasks.' :
          scope.length + (scope.length === 1 ? ' task' : ' tasks') + ' · ' + done + ' completed'}</p>
      </div>
      <button data-create className="primary-button" onClick={() => edit('new')}><Plus size={17} />New task</button>
    </div>
    <nav className="suite-tabs" aria-label="Task views">
      {views.map(name => <button key={name} aria-pressed={view === name}
        onClick={() => { setView(name); search(''); filter('All priorities') }}>{name}</button>)}
    </nav>
    {view === 'Projects' && <Projects selected={project} select={select} />}
    {showTasks && <>
      <div className="suite-tools">
        <SearchBox value={query} set={search} label="Search tasks and tags" />
        <Select label="Filter priority" options={priorityOptions} value={priority} set={filter} />
        <Select label="Sort tasks" options={sortOptions} value={sort} set={setSort} />
        <div className="suite-switch">
          <IconButton icon={List} label="List view" aria-pressed={!board} onClick={() => setBoard(false)} />
          <IconButton icon={Columns3} label="Kanban board" aria-pressed={board} onClick={() => setBoard(true)} />
        </div>
      </div>
      {board ? <div className="kanban">{statuses.map(status => {
        const group = visible.filter(task => task.status === status)
        return <section key={status} className="lane" data-status={status}
          onDragOver={e => e.preventDefault()} onDrop={e => drop(e, status)}>
          <h3>{status}<span>{group.length}</span></h3>
          {items(group)}
          {!group.length && <div className="lane-empty">Drop tasks here</div>}
        </section>
      })}</div> : <div className="work-list">{items(visible)}
        {!visible.length && <Empty icon={ListChecks}>{scope.length ? 'No tasks match these filters.' : 'No tasks in this view.'}</Empty>}
      </div>}
    </>}
    {editing && <TaskEditor task={editing === 'new' ? undefined : editing} project={project?.id}
      date={view === 'Today' ? today : view === 'Upcoming' ? shiftDay(today, 1) : ''} close={() => edit(undefined)} />}
  </section>
}
