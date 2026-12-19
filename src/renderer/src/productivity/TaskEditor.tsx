import { useState } from 'react'
import { Archive, ArchiveRestore, Copy, Plus, Trash2, X } from 'lucide-react'
import { colors, icons, newTask, priorities, repeats, type Project, type Task, type TaskFields } from '../../../shared/productivity'
import { IconButton } from '../components/IconButton'
import { archive, run, trash, useWorkspace } from '../store/tasks'
import { duration, Editor, Select } from './Common'

import {usePersonal} from '../personal/store'
export function ProjectEditor({ project, close }: { project?: Project; close: () => void }) {
  const [name, setName] = useState(project?.name ?? '')
  const [description, setDescription] = useState(project?.description ?? '')
  const [color, setColor] = useState<Project['color']>(project?.color ?? 'Iris')
  const [icon, setIcon] = useState<Project['icon']>(project?.icon ?? 'Folder')
  return <Editor name={project ? 'Edit project' : 'New project'} close={close}
    submit={() => run({ type: 'project', id: project?.id, fields: { name, description, color, icon } })}>
    <label>Name<input className="field" required maxLength={180} value={name} onChange={e => setName(e.target.value)} /></label>
    <label>Description<textarea className="field" rows={3} maxLength={8000} value={description} onChange={e => setDescription(e.target.value)} /></label>
    <div className="field-pair">
      <label>Color<Select label="Color" value={color} options={colors} set={setColor} /></label>
      <label>Icon<Select label="Icon" value={icon} options={icons} set={setIcon} /></label>
    </div>
  </Editor>
}

interface Props {
  task?: Task
  date?: string
  project?: string
  close: () => void
}

export function TaskEditor({ task, date, project, close }: Props) {
  const projects = useWorkspace(s => s.projects)
  const [draft, set] = useState<TaskFields>(() => {
    if (!task) return {...newTask('',date,project),priority:usePersonal.getState().options.priority}
    const { title, date: due, time, project: group, description, repeat, estimate, priority, tags, subtasks } = task
    return { title, date: due, time, project: group, description, repeat, estimate, priority, tags, subtasks }
  })
  const [tags, setTags] = useState(draft.tags.join(', '))
  function change(fields: Partial<TaskFields>) { set(prev => ({ ...prev, ...fields })) }
  function update(index: number, fields: Partial<Task['subtasks'][number]>) {
    change({ subtasks: draft.subtasks.map((item, i) => i === index ? { ...item, ...fields } : item) })
  }
  const mustDate = draft.repeat !== 'Never' || !!draft.time
  return <Editor wide name={task ? 'Edit task' : 'New task'} close={close}
    submit={() => run({ type: 'task', id: task?.id, fields: {
      ...draft, tags: [...new Set(tags.split(',').map(t => t.trim()).filter(Boolean))],
      subtasks: draft.subtasks.filter(item => item.title.trim())
    } }, task ? undefined : 'Task created')}
    actions={task && <>
      <IconButton icon={Copy} label="Duplicate task" onClick={async () => {
        if (await run({ type: 'duplicate', id: task.id }, 'Task duplicated')) close()
      }} />
      <IconButton icon={task.archived ? ArchiveRestore : Archive} label={task.archived ? 'Restore task' : 'Archive task'}
        onClick={async () => { if (await archive('task', task.id, !task.archived)) close() }} />
      <IconButton icon={Trash2} label="Delete task" onClick={async () => { if (await trash('task', task.id)) close() }} />
    </>}>
    <label>Title<input className="field" required maxLength={180} value={draft.title}
      placeholder="What needs doing?" onChange={e => change({ title: e.target.value })} /></label>
    <label>Description<textarea className="field" rows={2} maxLength={8000} value={draft.description}
      onChange={e => change({ description: e.target.value })} /></label>
    <div className="field-pair">
      <label>Project<select className="field" value={draft.project} onChange={e => change({ project: e.target.value })}>
        <option value="">Inbox</option>
        {projects.filter(p => !p.archived || p.id === draft.project).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
      <label>Priority<Select label="Priority" options={priorities} value={draft.priority} set={priority => change({ priority })} /></label>
      <label>Due date<input className="field" type="date" required={mustDate} max="9999-12-31"
        value={draft.date} onChange={e => change({ date: e.target.value })} /></label>
      <label>Due time<input className="field" type="time" value={draft.time} onChange={e => change({ time: e.target.value })} /></label>
      <label>Repeat<Select label="Repeat" options={repeats} value={draft.repeat} set={repeat => change({ repeat })} /></label>
      <label>Estimate (minutes)<input className="field" type="number" min={0} max={99999} value={draft.estimate || ''}
        onChange={e => change({ estimate: Number(e.target.value) })} /></label>
    </div>
    <label>Tags<input className="field" value={tags} placeholder="Separate with commas" onChange={e => setTags(e.target.value)} /></label>
    <div className="grid gap-2">
      <div className="suite-line">Subtasks
        <button type="button" disabled={draft.subtasks.length >= 200} className="secondary-button"
          onClick={() => change({ subtasks: [...draft.subtasks, { title: '', done: false }] })}>
          <Plus size={15} />Add subtask
        </button>
      </div>
      {draft.subtasks.map((item, i) => <div className="flex items-center gap-3" key={i}>
        <input type="checkbox" aria-label={'Complete subtask ' + (i + 1)} checked={item.done}
          onChange={e => update(i, { done: e.target.checked })} />
        <input className="field flex-1" aria-label={'Subtask ' + (i + 1)} value={item.title} maxLength={180}
          onChange={e => update(i, { title: e.target.value })} />
        <IconButton icon={X} label={'Remove subtask ' + (i + 1)}
          onClick={() => change({ subtasks: draft.subtasks.filter((_, index) => i !== index) })} />
      </div>)}
    </div>
    {task && <p className="text-xs text-secondary">
      Created {new Date(task.created).toLocaleString()} · Focus {duration(task.focus)}
      {task.completed && ' · Completed ' + new Date(task.completed).toLocaleString()}
    </p>}
  </Editor>
}
