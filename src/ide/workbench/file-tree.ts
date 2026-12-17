import { DIR_INITIAL, dirReduce, type DirEvent, type DirState } from './dir-machine'
import { RefusalError, mapRefusal, type FileEntry, type FileStore, type RefusalState } from '../../source'

/** The tree loads 1000 entries per page (IDE-EDITOR-R001.6). */
export const PAGE_SIZE = 1000

interface Dir {
  entries: FileEntry[]
  /** The paging lifecycle as data, moved only by `dirReduce`. */
  machine: DirState
  /** The request in flight: a second caller waits for it instead of asking again. */
  pending?: Promise<void>
  expanded: boolean
}

export interface FileTreeDeps {
  files: FileStore
  isDemo: boolean
  onOpen(path: string): void
  onDelete(path: string): void
  /** A directory was expanded: the workbench opens a watch channel for it. */
  onExpand(dir: string): void
  onCollapse(dir: string): void
  onRefusal(state: RefusalState, path: string): void
}

const join = (dir: string, name: string): string => (dir === '' ? name : `${dir}/${name}`)

/**
 * The lazy, paged file tree. The root loads its first page when the tree starts. A directory loads its first page
 * only when a person expands it, and the next page only when a person asks for it.
 */
export class FileTree {
  readonly element: HTMLElement
  private readonly dirs = new Map<string, Dir>()
  private readonly deps: FileTreeDeps
  private focused = ''
  private active: string | null = null

  constructor(deps: FileTreeDeps) {
    this.deps = deps
    this.element = document.createElement('div')
    this.element.className = 'ide-tree'
    this.element.setAttribute('role', 'tree')
    this.element.setAttribute('aria-label', 'Files')
    this.dirs.set('', { entries: [], machine: DIR_INITIAL, expanded: true })
    this.element.addEventListener('keydown', (e) => this.onKey(e))
  }

  expandedDirs(): string[] {
    return [...this.dirs.entries()].filter(([, d]) => d.expanded).map(([p]) => p)
  }

  /** Every file entry of the directory pages loaded so far, as workspace paths. */
  loadedFiles(): string[] {
    const out: string[] = []
    for (const [dir, d] of this.dirs) for (const e of d.entries) if (e.kind !== 'dir') out.push(join(dir, e.name))
    return out
  }

  /** Load the next page of every directory that has one. Returns whether any page loaded. */
  async loadMorePages(): Promise<boolean> {
    const more = [...this.dirs].filter(([, d]) => d.machine.kind === 'Partial' || d.machine.kind === 'LoadingMore').map(([p]) => p)
    for (const p of more) await this.loadPage(p)
    return more.length > 0
  }

  loadedPages(path: string): number {
    const d = this.dirs.get(path)
    return d ? Math.ceil(d.entries.length / PAGE_SIZE) : 0
  }

  /** Load the first page of the root, or of any directory that has not loaded yet. */
  async start(): Promise<void> {
    await this.loadPage('')
  }

  /** Load the next page of one directory. A refusal is reported and leaves the pages already shown. */
  loadPage(path: string): Promise<void> {
    const dir = this.dirs.get(path)
    if (!dir) return Promise.resolve()
    if (dir.pending) return dir.pending
    if (!this.move(dir, { type: 'Fetch' })) return Promise.resolve() // a complete directory has no next page
    dir.pending = this.fetchPage(path, dir)
    return dir.pending
  }

  private move(dir: Dir, event: DirEvent): boolean {
    const result = dirReduce(dir.machine, event)
    if (result.ok) dir.machine = result.state
    return result.ok
  }

  private async fetchPage(path: string, dir: Dir): Promise<void> {
    const more = dir.machine.kind === 'LoadingMore'
    try {
      const page = await this.deps.files.list(path, dir.machine.kind === 'LoadingMore' ? dir.machine.cursor : null)
      dir.entries = more ? [...dir.entries, ...page.entries] : page.entries
      this.move(dir, page.next_cursor === null ? { type: 'PageLast' } : { type: 'PageOk', cursor: page.next_cursor })
    } catch (error) {
      const state = error instanceof RefusalError ? error.state : mapRefusal(error)
      this.move(dir, { type: 'PageFailed', refusal: state.code })
      this.deps.onRefusal(state, path)
    } finally {
      dir.pending = undefined
      this.render()
    }
  }

  /** List a directory again from its first page (after a rescan event). */
  async refresh(path: string): Promise<void> {
    const dir = this.dirs.get(path)
    if (!dir) return
    await dir.pending
    this.move(dir, { type: 'Rescan' })
    dir.entries = []
    await this.loadPage(path)
    for (const [p, d] of this.dirs) if (p.startsWith(path === '' ? '' : `${path}/`) && p !== path && d.expanded && p.split('/').length === path.split('/').length + (path === '' ? 0 : 1)) await this.refresh(p)
  }

  async toggle(path: string): Promise<void> {
    let dir = this.dirs.get(path)
    if (!dir) {
      dir = { entries: [], machine: DIR_INITIAL, expanded: false }
      this.dirs.set(path, dir)
    }
    dir.expanded = !dir.expanded
    if (dir.expanded) {
      this.deps.onExpand(path)
      if (dir.machine.kind === 'Unloaded' || dir.machine.kind === 'Failed') await this.loadPage(path)
    } else this.deps.onCollapse(path)
    this.render()
  }

  setActive(path: string | null): void {
    this.active = path
    this.render()
  }

  private render(): void {
    const keep = this.element.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.path : undefined
    this.element.replaceChildren(this.renderDir('', 1))
    if (keep !== undefined) this.element.querySelector<HTMLElement>(`[data-path="${CSS.escape(keep)}"]`)?.focus()
  }

  private renderDir(path: string, level: number): HTMLElement {
    const dir = this.dirs.get(path)!
    const list = document.createElement('ul')
    list.setAttribute('role', 'group')
    for (const entry of dir.entries) {
      const full = join(path, entry.name)
      const item = document.createElement('li')
      item.setAttribute('role', 'treeitem')
      item.setAttribute('aria-level', String(level))
      const row = document.createElement('div')
      row.className = 'ide-tree-row'
      row.tabIndex = full === this.focused || (this.focused === '' && list.childElementCount === 0 && level === 1) ? 0 : -1
      row.dataset.path = full
      row.dataset.kind = entry.kind
      row.style.paddingInlineStart = `${level * 12}px`
      row.textContent = entry.kind === 'dir' ? `${this.dirs.get(full)?.expanded ? '\u25be' : '\u25b8'} ${entry.name}` : entry.name
      if (entry.kind === 'dir') item.setAttribute('aria-expanded', String(Boolean(this.dirs.get(full)?.expanded)))
      if (full === this.active) item.setAttribute('aria-selected', 'true')
      row.addEventListener('click', () => {
        this.focused = full
        if (entry.kind === 'dir') void this.toggle(full)
        else this.deps.onOpen(full)
      })
      item.append(row)
      if (entry.kind === 'dir' && this.dirs.get(full)?.expanded) item.append(this.renderDir(full, level + 1))
      list.append(item)
    }
    if (dir.machine.kind === 'Partial' || dir.machine.kind === 'LoadingMore') {
      const more = document.createElement('li')
      more.setAttribute('role', 'none')
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'ide-tree-more'
      button.textContent = 'Load more'
      button.addEventListener('click', () => void this.loadPage(path))
      more.append(button)
      list.append(more)
    }
    return list
  }

  private onKey(e: KeyboardEvent): void {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.ide-tree-row')
    if (!row) return
    const rows = [...this.element.querySelectorAll<HTMLElement>('.ide-tree-row')]
    const i = rows.indexOf(row)
    const path = row.dataset.path ?? ''
    const go = (n: number) => {
      const next = rows[Math.max(0, Math.min(rows.length - 1, n))]
      if (next) {
        this.focused = next.dataset.path ?? ''
        for (const r of rows) r.tabIndex = r === next ? 0 : -1
        next.focus()
      }
    }
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'ArrowRight' && row.dataset.kind === 'dir' && !this.dirs.get(path)?.expanded) void this.toggle(path)
    else if (e.key === 'ArrowLeft' && row.dataset.kind === 'dir' && this.dirs.get(path)?.expanded) void this.toggle(path)
    else if (e.key === 'Enter') row.click()
    else if (e.key === 'Delete' && row.dataset.kind === 'file') this.deps.onDelete(path)
    else return
    e.preventDefault()
  }

  dispose(): void {
    this.element.remove()
    this.dirs.clear()
  }
}
