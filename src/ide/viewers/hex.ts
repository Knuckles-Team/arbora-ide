import { RefusalError, mapRefusal } from '../../source'
import type { BuiltinViewer } from './types'

/** The hex view pages 64 KiB per request. */
export const HEX_PAGE = 64 * 1024
const BYTES_PER_ROW = 16

function decodeBase64(text: string): Uint8Array {
  const bin = atob(text)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** One page of rows: offset, 16 hex bytes, printable ASCII. */
export function hexRows(bytes: Uint8Array, base: number): string {
  const rows: string[] = []
  for (let i = 0; i < bytes.length; i += BYTES_PER_ROW) {
    const slice = bytes.subarray(i, i + BYTES_PER_ROW)
    const hex = [...slice].map((b) => b.toString(16).padStart(2, '0')).join(' ')
    const ascii = [...slice].map((b) => (b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '.')).join('')
    rows.push(`${(base + i).toString(16).padStart(8, '0')}  ${hex.padEnd(BYTES_PER_ROW * 3 - 1)}  ${ascii}`)
  }
  return rows.join('\n')
}

/** The hex view of a binary file. No binary content enters a text buffer. */
export const hexViewer: BuiltinViewer = (container, ctx) => {
  const root = document.createElement('div')
  root.className = 'ide-viewer-hex'
  const bar = document.createElement('div')
  bar.className = 'ide-viewer-bar'
  const prev = document.createElement('button')
  prev.type = 'button'
  prev.textContent = 'Previous'
  const next = document.createElement('button')
  next.type = 'button'
  next.textContent = 'Next'
  const where = document.createElement('span')
  where.className = 'ide-viewer-where'
  const pre = document.createElement('pre')
  pre.className = 'ide-viewer-rows'
  pre.tabIndex = 0
  pre.setAttribute('aria-label', `Hex view of ${ctx.path}`)
  bar.append(prev, next, where)
  root.append(bar, pre)
  container.append(root)

  let offset = 0
  let gone = false
  const show = async (to: number): Promise<void> => {
    try {
      const read = await ctx.files.read(ctx.path, { offset: to, length: HEX_PAGE })
      if (gone) return
      offset = to
      const bytes = read.encoding === 'base64' ? decodeBase64(read.content) : new TextEncoder().encode(read.content)
      pre.textContent = hexRows(bytes, to)
      where.textContent = `${to}-${to + bytes.length} of ${ctx.size}`
      prev.disabled = to === 0
      next.disabled = read.next_offset === null
    } catch (error) {
      if (gone) return
      const state = error instanceof RefusalError ? error.state : mapRefusal(error)
      pre.textContent = `${state.code}: ${state.message}`
    }
  }
  prev.addEventListener('click', () => void show(Math.max(0, offset - HEX_PAGE)))
  next.addEventListener('click', () => void show(offset + HEX_PAGE))
  void show(0)
  return {
    dispose() {
      gone = true
      root.remove()
    },
  }
}
