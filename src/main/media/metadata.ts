import { parentPort } from 'node:worker_threads'
import { parseFile } from 'music-metadata'

parentPort?.on('message', async (file: string) => {
  try {
    const { common, format } = await parseFile(file, { skipPostHeaders: true })
    const cover = common.picture?.[0]?.data
    parentPort!.postMessage({
      title: common.title, album: common.album, artist: common.artist ?? common.albumArtist,
      genre: common.genres?.join(', '), duration: format.duration,
      cover: cover && cover.byteLength <= 524288 ? cover : undefined
    })
  } catch { parentPort!.postMessage({}) }
})
