import { RefusalError, describeRefusal, mapRefusal, refusalState, type Channel, type FileStore, type Workspace, type WorkspaceSource } from '../../source'
import { createEditor, type EditorHandle } from '../adapters/editor-core'
import type { Buffer, BufferStore, BufferStoreEvent } from '../buffer/buffer-store'
import type { ContextInput } from '../context-publisher'
import { ENCODING_LABEL, EOL_LABEL } from '../editor/detect'
import type { IdeEmitter } from '../events'
import type { ShellRuntime } from '../shell'
import type { TerminalPanel } from '../terminal/panel'
import type { ConnectionState, IdeSnapshot, KeymapProfile, PlatformInfo } from '../types'
import type { ConfirmBroker } from './confirm'
import { KEY_ROW_KEYS, keyLabel } from '../fallbacks'
import { watchFocusExit } from '../focus'
import { chordOf, isReserved, mergeReserved } from '../keys'
import { CONNECTION_INITIAL, connectionReduce, type ConnectionEvent, type ConnectionMachineState } from '../connection-machine'
import { Palette, type PaletteMode } from '../commands/palette'
import type { CommandRegistry } from '../commands/registry'
import { LANGUAGE_NAMES, languageOf, type GrammarRegistry } from '../syntax/grammar-registry'
import { chunkViewer } from '../viewers/chunk-view'
import type { ViewerRegistry } from '../viewers/registry'
import { FileTree } from './file-tree'
import { DEFAULT_SIZES, loadLayout, saveLayout, type LayoutRecord } from './layout'
import { createMergeView } from './merge-view'

export const COMPACT_BELOW_PX = 768

export interface WorkbenchDeps {
  container: HTMLElement
  source: WorkspaceSource
  workspace: Workspace
  files: FileStore
  store: BufferStore
  terminals: TerminalPanel
  shell: ShellRuntime
  viewers: ViewerRegistry
  grammars: GrammarRegistry
  commands: CommandRegistry
  /** The key binding profiles the served capabilities list. */
  keymapProfiles: string[]
  emitter: IdeEmitter
  confirm: ConfirmBroker
  layout: 'auto' | 'wide' | 'compact'
  platform?: PlatformInfo
  cspNonce?: string
  keymap?: KeymapProfile
  /** The active file, the selection or the open set changed: the context publisher listens. */
  onContextChange(): void
}

interface Open {
  editor: EditorHandle | null
  host: HTMLElement
  merge: HTMLElement | null
  offs: (() => void)[]
}

/**
 * The workbench (IDE-EDITOR-R001.6): a lazy, paged file tree, tabs, the editor area, the Terminal panel and a status
 * line. It reads and writes only through the source. `mountIde` builds it with the buffer store and the terminal panel.
 */
export class Workbench {
  readonly root: HTMLElement
  private readonly deps: WorkbenchDeps
  private readonly tree: FileTree
  private readonly tabs: HTMLElement
  private readonly editors: HTMLElement
  private readonly banner: HTMLElement
  private readonly statusLine: HTMLElement
  private readonly panelHost: HTMLElement
  private readonly open = new Map<string, Open>()
  private readonly order: string[] = []
  /** Files in the order they were last active, most recent first. */
  private readonly recent: string[] = []
  private readonly palette: Palette
  private readonly watchers = new Map<string, { count: number; channel: Channel | null }>()
  private readonly offs: (() => void)[] = []
  private layoutRecord: LayoutRecord
  private active: string | null = null
  private panel: string | null = null
  private theme = 'light'
  /** The connection lifecycle as data, moved only by `connectionReduce`. */
  private connectionMachine: ConnectionMachineState = CONNECTION_INITIAL
  private dirtyKey = ''
  private resizeObserver: ResizeObserver | null = null
  private disposed = false

  constructor(deps: WorkbenchDeps) {
    this.deps = deps
    this.layoutRecord = { schema_version: 1, workspace_id: deps.workspace.id, panel_sizes: { ...DEFAULT_SIZES }, open_paths: [], keymap_profile: deps.keymap?.profile ?? 'default' }
    this.root = document.createElement('div')
    this.root.className = 'ide'
    this.root.dataset.layout = deps.layout === 'compact' ? 'compact' : 'wide'
    this.root.dataset.demo = String(deps.source.isDemo)

    this.tree = new FileTree({
      files: deps.files,
      isDemo: deps.source.isDemo,
      onOpen: (p) => void this.openFile(p),
      onDelete: (p) => void this.deleteFile(p),
      onExpand: (d) => void this.watchDir(d),
      onCollapse: (d) => this.unwatchDir(d),
      onRefusal: (state, path) => this.showRefusal(state, path),
    })
    const side = document.createElement('aside')
    side.className = 'ide-side'
    side.append(this.tree.element)
    const splitterX = this.splitter('tree')

    this.tabs = document.createElement('div')
    this.tabs.className = 'ide-tabs'
    this.tabs.setAttribute('role', 'tablist')
    this.banner = document.createElement('div')
    this.banner.className = 'ide-banner'
    this.banner.setAttribute('role', 'status')
    this.banner.setAttribute('aria-live', 'polite')
    this.editors = document.createElement('div')
    this.editors.className = 'ide-editors'
    this.panelHost = document.createElement('div')
    this.panelHost.className = 'ide-panel'
    this.panelHost.hidden = true
    const splitterY = this.splitter('panel')
    splitterY.hidden = true
    splitterY.dataset.for = 'panel'
    this.panelHost.append(deps.terminals.element)
    const main = document.createElement('main')
    main.className = 'ide-main'
    this.notices = document.createElement('div')
    this.notices.className = 'ide-notices'
    this.notices.setAttribute('role', 'status')
    main.append(this.tabs, this.banner, this.notices, this.editors, splitterY, this.panelHost)

    this.statusLine = document.createElement('footer')
    this.statusLine.className = 'ide-status'
    this.root.append(side, splitterX, main, this.statusLine)
    deps.container.append(this.root)

    this.palette = new Palette({
      container: this.root,
      commands: deps.commands,
      sources: { recent: () => [...this.recent], loaded: () => this.tree.loadedFiles() },
      openFile: (p) => void this.openFile(p),
      goToLine: (n) => this.goToLine(n),
      symbols: () => (this.active ? (this.editorOf(this.active)?.outline() ?? []) : []),
      loadMoreFiles: () => this.tree.loadMorePages(),
      restoreFocus: () => this.focusActive(),
    })
    this.offs.push(() => this.palette.dispose(), ...this.registerCommands())
    this.offs.push(deps.store.subscribe((e) => this.onBuffer(e)))
    const key = (e: KeyboardEvent) => this.onKey(e)
    this.root.addEventListener('keydown', key)
    this.offs.push(() => this.root.removeEventListener('keydown', key))
    this.offs.push(watchFocusExit(this.root, deps.container))
    if (deps.layout === 'auto' && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        const width = entries[0]?.contentRect.width ?? 0
        if (width > 0) {
          this.root.dataset.layout = width < COMPACT_BELOW_PX ? 'compact' : 'wide'
          if (this.root.dataset.layout === 'compact' && !this.deps.shell.has('keyRow')) this.deps.shell.noteFallback('keyRow')
        }
      })
      this.resizeObserver.observe(deps.container)
    }
    this.offs.push(
      deps.shell.onFallback((capability, notice) => {
        // Each fallback notice stays visible: the banner shows only the latest message.
        const line = document.createElement('p')
        line.className = 'ide-notice'
        line.dataset.capability = capability
        line.textContent = notice
        this.notices.append(line)
      }),
    )
    this.keyRow = this.buildKeyRow()
    this.root.append(this.keyRow.element)
    this.offs.push(() => this.keyRow.dispose())
    this.renderStatus()
  }

  private readonly notices: HTMLElement
  /** The commands of the workbench in the one registry (IDE-EDITOR-R001.5). */
  private registerCommands(): (() => void)[] {
    const reg = (id: string, title: string, run: () => void | Promise<void>, chord?: string, enabled?: () => boolean): (() => void) =>
      this.deps.commands.register({ id, title, run, chord, enabled })
    const hasFile = (): boolean => this.active !== null
    const editor = (): EditorHandle | null => (this.active ? this.editorOf(this.active) : null)
    const offs = [
      reg('palette.commands', 'Show all commands', () => this.palette.show('commands'), 'Mod-Shift-p'),
      reg('file.quickOpen', 'Go to file', () => this.palette.show('files'), 'Mod-p'),
      reg('editor.goToLine', 'Go to line', () => this.palette.show('line'), 'Mod-g', hasFile),
      reg('editor.goToSymbol', 'Go to symbol in file', () => this.palette.show('symbol'), 'Mod-Shift-o', hasFile),
      reg('file.save', 'Save file', () => this.save(), 'Mod-s', hasFile),
      reg('file.close', 'Close file', async () => void (this.active && (await this.closeFile(this.active))), undefined, hasFile),
      reg('editor.find', 'Find and replace', () => void editor()?.run('openFind'), undefined, () => editor() !== null),
      reg('editor.foldAll', 'Fold all', () => void editor()?.run('foldAll'), undefined, () => editor() !== null),
      reg('editor.unfoldAll', 'Unfold all', () => void editor()?.run('unfoldAll'), undefined, () => editor() !== null),
      reg('editor.toggleWrap', 'Toggle word wrap', () => {
        this.wrapOn = !this.wrapOn
        editor()?.setWrap(this.wrapOn)
      }, undefined, () => editor() !== null),
      reg('terminal.toggle', 'Show terminal', () => void this.showPanel('terminal')),
      reg('workspace.copyPath', 'Copy path of the file', () => this.deps.shell.copyText(this.active ?? ''), undefined, hasFile),
    ]
    for (const profile of this.deps.keymapProfiles) {
      offs.push(
        reg(`keymap.profile.${profile}`, `Keymap profile: ${profile}`, () => {
          this.layoutRecord.keymap_profile = profile
          this.persist()
          this.say(profile === 'default' ? 'Keymap profile: default.' : `Keymap profile ${profile} is recorded. This build applies the default bindings.`, false)
        }),
      )
    }
    return offs
  }

  private wrapOn = false

  /** Move the cursor of the active editor to a 1-based line. */
  goToLine(line: number): void {
    const editor = this.active ? this.editorOf(this.active) : null
    editor?.goToLine(line)
    this.focusActive()
    this.renderStatus()
  }

  focusActive(): void {
    if (this.active) this.editorOf(this.active)?.focus()
  }

  /** The palette, for tests and the host: open it in a mode. */
  showPalette(mode: PaletteMode): void {
    this.palette.show(mode)
  }

  private keyRow!: { element: HTMLElement; dispose(): void }

  /** The in-page key row of the compact layout, or the host one when the shell declares `keyRow`. */
  private buildKeyRow(): { element: HTMLElement; dispose(): void } {
    const element = document.createElement('div')
    element.className = 'ide-keyrow'
    element.setAttribute('role', 'toolbar')
    element.setAttribute('aria-label', 'Keys')
    const press = (key: string): void => {
      const content = this.active ? this.editorOf(this.active)?.element.querySelector('.cm-content') : null
      content?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    }
    if (this.deps.shell.has('keyRow')) {
      element.hidden = true
      const bridge = this.deps.shell.use('keyRow')
      bridge.show({ schema_version: 1, keys: [...KEY_ROW_KEYS] })
      const off = bridge.onKey(press)
      return { element, dispose: () => (off(), bridge.hide()) }
    }
    for (const key of KEY_ROW_KEYS) {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = keyLabel(key)
      b.dataset.key = key
      b.addEventListener('mousedown', (e) => e.preventDefault()) // keep the editor focus
      b.addEventListener('click', () => press(key))
      element.append(b)
    }
    // Declared fallback: only the compact layout shows it (css) and reports the notice.
    if (this.root.dataset.layout === 'compact') this.deps.shell.noteFallback('keyRow')
    return { element, dispose: () => element.remove() }
  }

  private splitter(which: 'tree' | 'panel'): HTMLElement {
    const el = document.createElement('div')
    el.className = `ide-splitter ide-splitter-${which}`
    el.setAttribute('role', 'separator')
    el.setAttribute('aria-orientation', which === 'tree' ? 'vertical' : 'horizontal')
    el.tabIndex = 0
    el.addEventListener('pointerdown', (down) => {
      const start = which === 'tree' ? down.clientX : down.clientY
      const from = this.layoutRecord.panel_sizes[which]
      const move = (e: PointerEvent) => {
        const delta = (which === 'tree' ? e.clientX : e.clientY) - start
        this.setPanelSize(which, which === 'tree' ? from + delta : from - delta)
      }
      const up = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
    })
    el.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 16 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -16 : 0
      if (!step) return
      this.setPanelSize(which, this.layoutRecord.panel_sizes[which] + (which === 'tree' ? step : -step))
      e.preventDefault()
    })
    return el
  }

  /** Resize the tree (width) or the panel (height) in CSS pixels and keep it for this workspace. */
  setPanelSize(which: 'tree' | 'panel', px: number): void {
    const [lo, hi] = which === 'tree' ? [120, 2000] : [80, 2000]
    this.layoutRecord.panel_sizes[which] = Math.round(Math.max(lo, Math.min(hi, px)))
    this.applySizes()
    this.persist()
  }

  panelSizes(): { tree: number; panel: number } {
    return { ...this.layoutRecord.panel_sizes }
  }

  private applySizes(): void {
    this.root.style.setProperty('--ide-tree-width', `${this.layoutRecord.panel_sizes.tree}px`)
    this.root.style.setProperty('--ide-panel-height', `${this.layoutRecord.panel_sizes.panel}px`)
  }

  private persist(): void {
    this.layoutRecord.open_paths = [...this.order]
    void saveLayout(this.deps.shell, this.layoutRecord)
  }

  /** Load the saved layout, list the first page of the root and reopen the saved tabs. */
  async start(): Promise<void> {
    this.layoutRecord = await loadLayout(this.deps.shell, this.deps.workspace.id, this.deps.keymap?.profile)
    this.applySizes()
    void this.watchDir('')
    await this.tree.start()
    for (const path of this.layoutRecord.open_paths) {
      if (this.disposed) return
      await this.openFile(path)
    }
  }

  // ---- files and tabs ----

  async openFile(path: string): Promise<void> {
    if (this.disposed) return
    try {
      const buffer = await this.deps.store.open(path)
      this.ensureEditor(buffer)
      this.activate(path)
      const slash = path.lastIndexOf('/')
      void this.watchDir(slash < 0 ? '' : path.slice(0, slash))
      if (buffer.truncated) this.say('The file is over 10 MiB. It opens read-only.', false)
      this.persist()
    } catch (error) {
      this.showRefusal(error instanceof RefusalError ? error.state : mapRefusal(error), path)
    }
  }

  /** The whole file of a binary buffer, read in 4 MiB ranges (it is 100 MiB or less). */
  private async loadBytes(buffer: Buffer): Promise<Uint8Array> {
    if (buffer.bytes) return buffer.bytes
    const out = new Uint8Array(buffer.size)
    const RANGE = 4 * 1024 * 1024
    for (let offset = 0; offset < buffer.size; offset += RANGE) {
      const read = await this.deps.files.read(buffer.path, { offset, length: RANGE })
      const bin = atob(read.content)
      for (let i = 0; i < bin.length; i++) out[offset + i] = bin.charCodeAt(i)
    }
    return out
  }

  private ensureEditor(buffer: Buffer): void {
    if (this.open.has(buffer.path)) return
    const host = document.createElement('div')
    host.className = 'ide-editor-host'
    host.dataset.path = buffer.path
    host.hidden = true
    this.editors.append(host)
    const entry: Open = { editor: null, host, merge: null, offs: [] }
    if (buffer.binary || buffer.virtual) {
      // No binary content and no file over 10 MiB enters a text buffer: a viewer or the chunk view reads pages.
      const ctx = { path: buffer.path, size: buffer.size, files: this.deps.files, bytes: buffer.bytes, loadBytes: () => this.loadBytes(buffer) }
      const viewer = buffer.virtual ? chunkViewer(host, ctx) : this.deps.viewers.mount(host, ctx)
      entry.offs.push(() => viewer.dispose())
    } else {
      const reserved = mergeReserved(this.deps.platform?.reservedShortcuts, this.deps.keymap?.reserved)
      const editor = createEditor(host, { doc: buffer.text, readOnly: buffer.readOnly, indent: buffer.indent, reserved, label: `Editor ${buffer.path}`, cspNonce: this.deps.cspNonce })
      entry.editor = editor
      // The grammar loads on demand, once per language id; plain text stays when there is none.
      const language = languageOf(buffer.path)
      void this.deps.grammars.load(language).then((grammar) => {
        if (!grammar || this.disposed || this.open.get(buffer.path)?.editor !== editor) return
        editor.setGrammar(grammar)
        this.renderStatus()
      })
      entry.offs.push(
        editor.onChange(() => {
          this.deps.store.edit(buffer.path, () => editor.getText())
          this.deps.onContextChange()
        }),
        editor.onSelection(() => {
          if (this.active === buffer.path) this.renderStatus()
          this.deps.onContextChange()
        }),
      )
    }
    this.open.set(buffer.path, entry)
    this.order.push(buffer.path)
  }

  activate(path: string): void {
    if (!this.open.has(path)) return
    this.active = path
    const at = this.recent.indexOf(path)
    if (at >= 0) this.recent.splice(at, 1)
    this.recent.unshift(path)
    if (this.recent.length > 20) this.recent.length = 20
    for (const [p, o] of this.open) o.host.hidden = p !== path
    this.tree.setActive(path)
    this.renderTabs()
    this.renderStatus()
    this.deps.onContextChange()
  }

  async save(path: string | null = this.active): Promise<void> {
    if (path) await this.deps.store.save(path)
  }

  async closeFile(path: string): Promise<boolean> {
    const closed = this.deps.store.close(path)
    if (!closed) {
      this.say(`${path} has unsaved edits. Save it or discard the edits first.`, true)
      return false
    }
    return true
  }

  discardFile(path: string): boolean {
    return this.deps.store.discard(path)
  }

  private async deleteFile(path: string): Promise<void> {
    try {
      const done = await this.deps.files.delete(path, (preview) => this.deps.confirm.ask('workspace.files.delete', preview))
      if (done) {
        const slash = path.lastIndexOf('/')
        await this.tree.refresh(slash < 0 ? '' : path.slice(0, slash))
        if (this.open.has(path)) this.deps.store.discard(path)
      }
    } catch (error) {
      this.showRefusal(error instanceof RefusalError ? error.state : mapRefusal(error), path)
    }
  }

  private removeEditor(path: string): void {
    const entry = this.open.get(path)
    if (!entry) return
    for (const off of entry.offs.splice(0)) off()
    entry.editor?.destroy()
    entry.host.remove()
    this.open.delete(path)
    const i = this.order.indexOf(path)
    if (i >= 0) this.order.splice(i, 1)
    if (this.active === path) {
      this.active = null
      const next = this.order[Math.max(0, i - 1)]
      if (next) this.activate(next)
      else {
        this.renderTabs()
        this.renderStatus()
        this.deps.onContextChange()
      }
    } else this.renderTabs()
    this.persist()
  }

  private onBuffer(event: BufferStoreEvent): void {
    const buffer = this.deps.store.get(event.path)
    const entry = this.open.get(event.path)
    switch (event.type) {
      case 'closed':
        this.removeEditor(event.path)
        break
      case 'reload':
        if (buffer && entry) {
          entry.merge?.remove()
          entry.merge = null
          entry.editor?.setText(buffer.text)
          entry.editor?.setReadOnly(buffer.readOnly)
          entry.host.classList.remove('ide-has-merge')
        }
        break
      case 'external':
        this.say(`${event.path} changed on the host.`, false)
        break
      case 'conflict':
        if (buffer && entry) this.showMerge(buffer, entry)
        break
      case 'error':
        if (buffer?.lastError) this.say(`${describeRefusal(buffer.lastError, buffer.path)}`, true)
        break
      default:
        break
    }
    this.renderTabs()
    this.renderStatus()
    const dirty = this.deps.store.dirtyPaths()
    const key = dirty.join('\u0000')
    if (key !== this.dirtyKey) {
      this.dirtyKey = key
      this.deps.emitter.emit('dirty', { paths: dirty })
      this.deps.onContextChange()
    }
  }

  private showMerge(buffer: Buffer, entry: Open): void {
    entry.merge?.remove()
    const store = this.deps.store
    const merge = createMergeView(buffer, {
      keepMine: () => store.resolveMerge(buffer.path, store.textOf(buffer.path)),
      takeTheirs: () => void store.takeTheirs(buffer.path),
      useMerged: (text) => store.resolveMerge(buffer.path, text),
    })
    entry.merge = merge
    entry.host.append(merge)
    entry.host.classList.add('ide-has-merge')
    this.say(`FILE_CONFLICT: ${buffer.path} changed on the host. The merge view is open.`, true)
  }

  /** The merge element of a buffer, when open. */
  mergeViewOf(path: string): HTMLElement | null {
    return this.open.get(path)?.merge ?? null
  }

  editorOf(path: string): EditorHandle | null {
    return this.open.get(path)?.editor ?? null
  }

  // ---- watching ----

  private async watchDir(dir: string): Promise<void> {
    const entry = this.watchers.get(dir) ?? { count: 0, channel: null }
    entry.count += 1
    this.watchers.set(dir, entry)
    if (entry.count > 1 || this.deps.source.isDemo) return
    try {
      entry.channel = await this.deps.files.watch(dir, (event) => void this.onWatch(dir, event))
      if (entry.count === 0 || this.disposed) entry.channel.close()
    } catch (error) {
      // A host without a watch channel leaves the editor without live updates; the refusal is shown once.
      if (error instanceof RefusalError && error.code !== 'CAPABILITY_ABSENT') this.say(describeRefusal(error.state, dir), true)
    }
  }

  private unwatchDir(dir: string): void {
    const entry = this.watchers.get(dir)
    if (!entry) return
    entry.count = Math.max(0, entry.count - 1)
    if (entry.count === 0) {
      entry.channel?.close()
      this.watchers.delete(dir)
    }
  }

  /** The dirs that have a watch channel now. */
  watchedDirs(): string[] {
    return [...this.watchers.entries()].filter(([, w]) => w.channel !== null).map(([d]) => d)
  }

  private async onWatch(dir: string, event: { type: string; path: string; rev?: string }): Promise<void> {
    if (event.type === 'changed') await this.deps.store.externalChange(event.path, event.rev)
    else if (event.type === 'rescan') {
      // WATCH_OVERFLOW: events were lost. List the directory again and check every open file in it.
      await this.tree.refresh(dir)
      for (const path of this.order) {
        const slash = path.lastIndexOf('/')
        if ((slash < 0 ? '' : path.slice(0, slash)) === dir) await this.deps.store.externalChange(path)
      }
      this.say(`WATCH_OVERFLOW: ${describeRefusal(refusalState('WATCH_OVERFLOW'))} Listed again.`, false)
    } else await this.tree.refresh(dir)
  }

  // ---- panels, theme, state ----

  showPanel(name: string): boolean {
    if (name !== 'terminal') return false
    this.panel = name
    this.panelHost.hidden = false
    const splitter = this.root.querySelector<HTMLElement>('[data-for="panel"]')
    if (splitter) splitter.hidden = false
    this.deps.terminals.current?.fit()
    this.renderStatus()
    return true
  }

  setTheme(theme: string): void {
    this.theme = theme
    this.root.dataset.theme = theme
  }

  /** The host reports the link up or down. Nothing is stored offline in this build, so a restored link has nothing to sync. */
  setOnline(online: boolean): void {
    const events: ConnectionEvent[] = online ? [{ type: 'ConnectionRestored' }, { type: 'SyncOk' }] : [{ type: 'ConnectionLost' }]
    const before = this.connectionMachine.kind
    for (const event of events) {
      const result = connectionReduce(this.connectionMachine, event)
      if (result.ok) this.connectionMachine = result.state
      else break // a repeated report of the same state is not an edge
    }
    if (this.connectionMachine.kind === before) return
    this.renderStatus()
    this.deps.emitter.emit('connection', { state: this.connectionMachine.kind })
  }

  get connection(): ConnectionState {
    return this.connectionMachine.kind
  }

  setHardwareKeyboard(on: boolean): void {
    this.root.dataset.hardwareKeyboard = String(on)
  }

  snapshot(): Pick<IdeSnapshot, 'layout' | 'connection' | 'activePath' | 'openPaths' | 'dirtyPaths' | 'panel' | 'theme'> {
    return {
      layout: this.root.dataset.layout === 'compact' ? 'compact' : 'wide',
      connection: this.connection,
      activePath: this.active,
      openPaths: [...this.order],
      dirtyPaths: this.deps.store.dirtyPaths(),
      panel: this.panel,
      theme: this.theme,
    }
  }

  contextInput(): ContextInput {
    const editor = this.active ? this.editorOf(this.active) : null
    const sel = editor?.selections()[0]
    const text = editor?.getText() ?? ''
    return {
      activePath: this.active,
      selection: editor && sel && sel.anchor !== sel.head ? { start: Math.min(sel.anchor, sel.head), end: Math.max(sel.anchor, sel.head), text: text.slice(Math.min(sel.anchor, sel.head), Math.max(sel.anchor, sel.head)) } : null,
      cursor: editor ? editor.cursor() : null,
      openPaths: [...this.order],
      dirtyPaths: this.deps.store.dirtyPaths(),
    }
  }

  // ---- rendering ----

  private say(text: string, alert: boolean): void {
    this.banner.textContent = text
    this.banner.setAttribute('role', alert ? 'alert' : 'status')
    this.banner.dataset.kind = alert ? 'refusal' : 'info'
  }

  private showRefusal(state: { code: string; message: string; state: string; retryable: boolean }, path: string): void {
    this.say(`${state.code}: ${describeRefusal(state, path)}`, true)
  }

  /** Show a worded notice in the banner. */
  showBanner(text: string): void {
    this.say(text, true)
  }

  /** The text of the banner, for the host's live region and tests. */
  bannerText(): string {
    return this.banner.textContent ?? ''
  }

  private onKey(e: KeyboardEvent): void {
    const chord = chordOf(e)
    if (isReserved(e, mergeReserved(this.deps.platform?.reservedShortcuts, this.deps.keymap?.reserved))) return // a reserved chord reaches the host untouched
    const command = this.deps.commands.list().find((c) => c.chord === chord)
    if (command && (!command.enabled || command.enabled())) {
      e.preventDefault()
      void this.deps.commands.run(command.id)
    }
  }

  private renderTabs(): void {
    this.tabs.replaceChildren()
    for (const path of this.order) {
      const buffer = this.deps.store.get(path)
      const tab = document.createElement('div')
      tab.className = 'ide-tab'
      tab.dataset.path = path
      const label = document.createElement('button')
      label.type = 'button'
      label.className = 'ide-tab-label'
      label.setAttribute('role', 'tab')
      label.setAttribute('aria-selected', String(path === this.active))
      const dirty = buffer && buffer.state.kind !== 'Clean'
      label.textContent = `${path.slice(path.lastIndexOf('/') + 1)}${dirty ? ' *' : ''}`
      label.title = path
      label.addEventListener('click', () => this.activate(path))
      tab.append(label)
      if (this.deps.source.isDemo) {
        const badge = document.createElement('span')
        badge.className = 'ide-badge'
        badge.textContent = 'DEMO'
        tab.append(badge)
      }
      const close = document.createElement('button')
      close.type = 'button'
      close.className = 'ide-tab-close'
      close.setAttribute('aria-label', `Close ${path}`)
      close.textContent = 'x'
      close.addEventListener('click', () => void this.closeFile(path))
      tab.append(close)
      this.tabs.append(tab)
    }
  }

  private renderStatus(): void {
    const w = this.deps.workspace
    const buffer = this.active ? this.deps.store.get(this.active) : undefined
    const editor = this.active ? this.editorOf(this.active) : null
    const parts: string[] = []
    const seg = (text: string, cls?: string): void => {
      const s = document.createElement('span')
      s.className = `ide-status-seg${cls ? ` ${cls}` : ''}`
      s.textContent = text
      this.statusLine.append(s)
      parts.push(text)
    }
    this.statusLine.replaceChildren()
    if (this.deps.source.isDemo) seg('DEMO', 'ide-badge')
    seg(w.repository)
    seg(w.branch)
    seg(this.connection)
    if (buffer) {
      if (editor) {
        const c = editor.cursor()
        seg(`Ln ${c.line}, Col ${c.column}`)
      }
      seg(EOL_LABEL[buffer.eol])
      seg(ENCODING_LABEL[buffer.encoding])
      seg(buffer.indent.kind === 'tabs' ? 'Tabs' : `Spaces: ${buffer.indent.size}`)
      seg(buffer.readOnly ? 'Read only' : buffer.state.kind)
      const lang = languageOf(buffer.path)
      seg(lang && editor?.language() ? LANGUAGE_NAMES[lang] : 'Plain Text')
    }
    const toggle = document.createElement('button')
    toggle.type = 'button'
    toggle.className = 'ide-status-panel'
    toggle.textContent = 'Terminal'
    toggle.setAttribute('aria-pressed', String(this.panel === 'terminal' && !this.panelHost.hidden))
    toggle.addEventListener('click', () => {
      if (this.panelHost.hidden) this.showPanel('terminal')
      else {
        this.panelHost.hidden = true
        this.panel = null
        this.renderStatus()
      }
    })
    this.statusLine.append(toggle)
    if (this.active) {
      const path = this.active
      const action = (label: string, cls: string, run: () => Promise<void>): void => {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = cls
        b.textContent = label
        b.addEventListener('click', () => void run().then(() => this.say(`${label}: done.`, false), (e: unknown) => this.showRefusal(e instanceof RefusalError ? e.state : mapRefusal(e), path)))
        this.statusLine.append(b)
      }
      action('Copy path', 'ide-copy-path', () => this.deps.shell.copyText(path))
      action('Share', 'ide-share', () => this.deps.shell.shareText({ title: path, text: path }))
    }
  }

  /** The status line text, for tests and the host's accessibility checks. */
  statusText(): string {
    return [...this.statusLine.querySelectorAll('.ide-status-seg')].map((s) => s.textContent).join(' | ')
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.resizeObserver?.disconnect()
    for (const off of this.offs.splice(0)) off()
    for (const w of this.watchers.values()) w.channel?.close()
    this.watchers.clear()
    for (const path of [...this.open.keys()]) {
      const entry = this.open.get(path)!
      for (const off of entry.offs.splice(0)) off()
      entry.editor?.destroy()
    }
    this.open.clear()
    this.order.length = 0
    this.tree.dispose()
    this.root.remove()
  }
}
