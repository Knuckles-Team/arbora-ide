/**
 * The one adapter of the terminal emulator (IDE-PACKAGE-R001.5): every `@xterm/*` import lives here.
 * No part type crosses an exported signature.
 */
import { Terminal } from '@xterm/xterm'

export interface TerminalView {
  readonly element: HTMLElement
  /** Draw bytes from the host. */
  write(data: Uint8Array | string): void
  /** Forget the screen (a reattach replays the scrollback into a clean screen). */
  reset(): void
  /** Fit the grid to the element and report the new size. */
  fit(): { cols: number; rows: number }
  size(): { cols: number; rows: number }
  focus(): void
  onInput(listener: (data: string) => void): () => void
  onResize(listener: (size: { cols: number; rows: number }) => void): () => void
  dispose(): void
}

let live = 0
/** Count of terminal instances not yet disposed. */
export function liveTerminals(): number {
  return live
}

const FONT_SIZE = 13
const CELL_WIDTH = 8
const CELL_HEIGHT = 17
const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n))

export function createTerminalView(parent: HTMLElement, options: { label?: string } = {}): TerminalView {
  const term = new Terminal({ fontSize: FONT_SIZE, scrollback: 10000, convertEol: false, cursorBlink: true, allowProposedApi: false })
  const holder = document.createElement('div')
  holder.className = 'ide-terminal-screen'
  holder.setAttribute('role', 'group')
  holder.setAttribute('aria-label', options.label ?? 'Terminal')
  parent.appendChild(holder)
  term.open(holder)
  live += 1
  let disposed = false
  const offs: (() => void)[] = []

  return {
    element: holder,
    write: (data) => term.write(data),
    reset: () => term.reset(),
    fit() {
      const width = holder.clientWidth
      const height = holder.clientHeight
      const cols = clamp(Math.floor(width / CELL_WIDTH) || term.cols, 1, 1000)
      const rows = clamp(Math.floor(height / CELL_HEIGHT) || term.rows, 1, 500)
      if (cols !== term.cols || rows !== term.rows) term.resize(cols, rows)
      return { cols: term.cols, rows: term.rows }
    },
    size: () => ({ cols: term.cols, rows: term.rows }),
    focus: () => term.focus(),
    onInput(listener) {
      const d = term.onData(listener)
      offs.push(() => d.dispose())
      return () => d.dispose()
    },
    onResize(listener) {
      const d = term.onResize((e) => listener({ cols: e.cols, rows: e.rows }))
      offs.push(() => d.dispose())
      return () => d.dispose()
    },
    dispose() {
      if (disposed) return
      disposed = true
      live -= 1
      for (const off of offs.splice(0)) off()
      term.dispose()
      holder.remove()
    },
  }
}
