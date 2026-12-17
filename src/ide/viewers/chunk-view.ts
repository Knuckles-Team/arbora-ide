import { CHUNK_BYTES } from '../buffer/buffer-store'
import { RefusalError, mapRefusal } from '../../source'
import type { BuiltinViewer } from './types'

/** Resident text is one 64 KiB page: a file over 10 MiB never sits in memory as a whole. */
export const chunkViewer: BuiltinViewer = (container, ctx) => {
  const root = document.createElement('div')
  root.className = 'ide-viewer-chunks'
  const bar = document.createElement('div')
  bar.className = 'ide-viewer-bar'
  const prev = document.createElement('button')
  prev.type = 'button'
  prev.textContent = 'Previous'
  const next = document.createElement('button')
  next.type = 'button'
  next.textContent = 'Next'
  const slider = document.createElement('input')
  slider.type = 'range'
  slider.min = '0'
  slider.max = String(Math.max(0, Math.ceil(ctx.size / CHUNK_BYTES) - 1))
  slider.value = '0'
  slider.setAttribute('aria-label', 'Position in the file')
  const where = document.createElement('span')
  where.className = 'ide-viewer-where'
  const pre = document.createElement('pre')
  pre.className = 'ide-viewer-text'
  pre.tabIndex = 0
  pre.setAttribute('aria-label', `Read-only view of ${ctx.path}`)
  pre.setAttribute('aria-readonly', 'true')
  bar.append(prev, next, slider, where)
  root.append(bar, pre)
  container.append(root)

  let index = 0
  let gone = false
  let seq = 0
  const show = async (to: number): Promise<void> => {
    const mine = ++seq
    try {
      const read = await ctx.files.read(ctx.path, { offset: to * CHUNK_BYTES, length: CHUNK_BYTES })
      if (gone || mine !== seq) return
      index = to
      pre.textContent = read.content
      slider.value = String(to)
      where.textContent = `${read.offset}-${read.offset + read.length} of ${ctx.size}`
      prev.disabled = to === 0
      next.disabled = read.next_offset === null
    } catch (error) {
      if (gone) return
      const state = error instanceof RefusalError ? error.state : mapRefusal(error)
      pre.textContent = `${state.code}: ${state.message}`
    }
  }
  prev.addEventListener('click', () => void show(Math.max(0, index - 1)))
  next.addEventListener('click', () => void show(index + 1))
  slider.addEventListener('change', () => void show(Number(slider.value)))
  void show(0)
  return {
    dispose() {
      gone = true
      root.remove()
    },
  }
}
