import { fuzzyScore } from './fuzzy'
import { quickOpen, type QuickOpenSources } from './quick-open'
import type { Command, CommandRegistry } from './registry'

export type PaletteMode = 'commands' | 'files' | 'line' | 'symbol'

export interface PaletteDeps {
  container: HTMLElement
  commands: CommandRegistry
  sources: QuickOpenSources
  openFile(path: string): void
  goToLine(line: number): void
  /** The outline of the active editor. */
  symbols(): { label: string; kind: string; line: number }[]
  /** Load the next page of every directory that has one and report whether any loaded. */
  loadMoreFiles(): Promise<boolean>
  /** Where focus returns when the palette closes. */
  restoreFocus(): void
}

/** Quick open follows at most this many further pages per keystroke. */
const MAX_EXTRA_PAGES = 20

const PREFIX: Record<PaletteMode, string> = { commands: '>', files: '', line: ':', symbol: '@' }

interface Row {
  label: string
  detail?: string
  disabled?: boolean
  run(): void
}

/**
 * The command palette and quick open in one dialog. `>` lists commands, plain text lists files, `:` goes to a line and
 * `@` goes to a symbol of the file. It opens with one synchronous render.
 */
export class Palette {
  readonly element: HTMLElement
  private readonly input: HTMLInputElement
  private readonly list: HTMLElement
  private readonly status: HTMLElement
  private rows: Row[] = []
  private index = 0
  private isOpen = false
  private seq = 0
  private readonly deps: PaletteDeps

  constructor(deps: PaletteDeps) {
    this.deps = deps
    this.element = document.createElement('div')
    this.element.className = 'ide-palette'
    this.element.hidden = true
    this.element.setAttribute('role', 'dialog')
    this.element.setAttribute('aria-modal', 'true')
    this.element.setAttribute('aria-label', 'Command palette')
    this.input = document.createElement('input')
    this.input.type = 'text'
    this.input.className = 'ide-palette-input'
    this.input.setAttribute('role', 'combobox')
    this.input.setAttribute('aria-expanded', 'true')
    this.input.setAttribute('aria-controls', 'ide-palette-list')
    this.input.setAttribute('aria-label', 'Type a command, a file name, : for a line or @ for a symbol')
    this.list = document.createElement('ul')
    this.list.id = 'ide-palette-list'
    this.list.className = 'ide-palette-list'
    this.list.setAttribute('role', 'listbox')
    this.status = document.createElement('div')
    this.status.className = 'ide-palette-status'
    this.status.setAttribute('role', 'status')
    this.element.append(this.input, this.list, this.status)
    deps.container.append(this.element)
    this.input.addEventListener('input', () => void this.refresh())
    this.input.addEventListener('keydown', (e) => this.onKey(e))
    this.element.addEventListener('mousedown', (e) => {
      if (e.target === this.element) this.close()
    })
  }

  get open(): boolean {
    return this.isOpen
  }

  /** The mode the text selects: its prefix picks it. */
  static modeOf(text: string): PaletteMode {
    if (text.startsWith('>')) return 'commands'
    if (text.startsWith(':')) return 'line'
    if (text.startsWith('@')) return 'symbol'
    return 'files'
  }

  show(mode: PaletteMode): void {
    this.isOpen = true
    this.element.hidden = false
    this.input.value = PREFIX[mode]
    this.index = 0
    this.input.focus()
    void this.refresh()
  }

  close(): void {
    if (!this.isOpen) return
    this.isOpen = false
    this.element.hidden = true
    this.seq++
    this.deps.restoreFocus()
  }

  /** The visible row labels, for tests and the host's accessibility checks. */
  labels(): string[] {
    return this.rows.map((r) => r.label)
  }

  private async refresh(): Promise<void> {
    const mine = ++this.seq
    const text = this.input.value
    const mode = Palette.modeOf(text)
    const query = text.slice(PREFIX[mode].length).trim()
    this.status.textContent = ''
    if (mode === 'commands') {
      this.rows = this.deps.commands.search(query).map((c: Command) => ({ label: c.title, detail: c.chord, disabled: c.enabled ? !c.enabled() : false, run: () => void this.deps.commands.run(c.id) }))
    } else if (mode === 'line') {
      const n = Number.parseInt(query, 10)
      this.rows = Number.isFinite(n) && n > 0 ? [{ label: `Go to line ${n}`, run: () => this.deps.goToLine(n) }] : [{ label: 'Type a line number', disabled: true, run: () => undefined }]
    } else if (mode === 'symbol') {
      this.rows = this.deps.symbols().flatMap((s) => (fuzzyScore(query, s.label) === null ? [] : [{ label: s.label, detail: `${s.kind}, line ${s.line}`, run: () => this.deps.goToLine(s.line) }]))
      if (this.rows.length === 0) this.status.textContent = 'This file has no symbols.'
    } else {
      this.rows = quickOpen(this.deps.sources, query).map((h) => ({ label: h.path, detail: h.recent ? 'recent' : undefined, run: () => this.deps.openFile(h.path) }))
      this.render()
      // Further pages of the loaded directories join the list, one page of 1000 entries per request.
      for (let pages = 0; pages < MAX_EXTRA_PAGES && mine === this.seq && (await this.deps.loadMoreFiles()); pages++) {
        if (mine !== this.seq) return
        this.rows = quickOpen(this.deps.sources, query).map((h) => ({ label: h.path, detail: h.recent ? 'recent' : undefined, run: () => this.deps.openFile(h.path) }))
        this.render()
      }
      return
    }
    this.render()
  }

  private render(): void {
    this.index = Math.min(this.index, Math.max(0, this.rows.length - 1))
    this.list.replaceChildren(
      ...this.rows.map((row, i) => {
        const li = document.createElement('li')
        li.id = `ide-palette-row-${i}`
        li.className = 'ide-palette-row'
        li.setAttribute('role', 'option')
        li.setAttribute('aria-selected', String(i === this.index))
        if (row.disabled) li.setAttribute('aria-disabled', 'true')
        li.textContent = row.label
        if (row.detail) {
          const d = document.createElement('span')
          d.className = 'ide-palette-detail'
          d.textContent = row.detail
          li.append(d)
        }
        li.addEventListener('mousedown', (e) => {
          e.preventDefault()
          this.index = i
          this.accept()
        })
        return li
      }),
    )
    this.input.setAttribute('aria-activedescendant', this.rows.length ? `ide-palette-row-${this.index}` : '')
  }

  private accept(): void {
    const row = this.rows[this.index]
    if (!row || row.disabled) return
    this.close()
    row.run()
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      this.close()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const n = this.rows.length
      if (n > 0) this.index = (this.index + (e.key === 'ArrowDown' ? 1 : n - 1)) % n
      this.render()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      this.accept()
    }
  }

  dispose(): void {
    this.seq++
    this.element.remove()
  }
}
