import { dialog, protocol, type BrowserWindow } from 'electron'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { channels } from '../../shared/ipc'
import { available, extensions, streamFile, supported } from './files'
import { type MediaLibrary, libraryCommand } from './library'
import type { register } from './ipc'
import { TagReader } from './tags'

export function bindLocal(window: BrowserWindow, bind: ReturnType<typeof register>, library: MediaLibrary) {
  const reader = new TagReader()
  protocol.handle('orbit-media', request => streamFile(request, id => library.path(id))
    .catch(() => new Response(null, { status: 404 })))
  window.once('closed', () => {
    protocol.unhandle('orbit-media')
    reader.close()
  })
  bind(channels.queue, 1, value => library.save(value))
  bind(channels.artwork, 1, async value => {
    const path = library.path(value)
    return path && await available(path) ? reader.art(path) : ''
  })
  bind(channels.missing, 1, value => library.missing(value))
  let busy = false
  bind(channels.library, 1, async input => {
    const op = libraryCommand.parse(input)
    if (op.type === 'list') return library.list()
    if (op.type !== 'files' && op.type !== 'folder' && op.type !== 'relink') return library.edit(op)
    if (!window.isFocused() || busy) throw new Error('Library picker unavailable')
    busy = true
    try {
      const folder = op.type === 'folder'
      const result = await dialog.showOpenDialog(window, {
        title: folder ? 'Import audio in this folder' : op.type === 'relink' ? 'Locate replacement audio' : 'Add local audio',
        properties: folder ? ['openDirectory'] : op.type === 'files' ? ['openFile','multiSelections'] : ['openFile'],
        filters: folder ? undefined : [{ name: 'Audio', extensions }]
      })
      if (result.canceled || !result.filePaths.length) return library.list()
      const root = result.filePaths[0]
      const files = folder ? (await readdir(root, { withFileTypes: true }))
        .filter(item => item.isFile()).map(item => join(root, item.name)).filter(supported) : result.filePaths
      return await library.importFiles(files, reader, op.type === 'relink' ? op.id : undefined)
    } finally { busy = false }
  })
}
