import { RefusalError, isSecretPath, type Workspace, type WorkspaceContext, type WorkspaceSource } from '../source'
import { CONTEXT_INITIAL, contextReduce, type ContextEvent, type ContextState } from './context-machine'
import type { IdeEmitter } from './events'

/** The context is published at most every 250 ms, bounded to 16 KiB, with at most 8 KiB of selection text (IDE-EDITOR-R004.1). */
export const CONTEXT_DEBOUNCE_MS = 250
export const CONTEXT_MAX_BYTES = 16 * 1024
export const SELECTION_MAX_BYTES = 8 * 1024

export interface ContextInput {
  activePath: string | null
  selection: { start: number; end: number; text: string } | null
  cursor: { line: number; column: number } | null
  openPaths: string[]
  dirtyPaths: string[]
}

const encoder = new TextEncoder()
const bytes = (s: string): number => encoder.encode(s).byteLength

/** A 53-bit string hash in hex: a stable digest of the snapshot, not a security hash. */
function digestOf(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0')
}

function clipUtf8(text: string, max: number): string {
  if (bytes(text) <= max) return text
  let end = text.length
  while (end > 0 && bytes(text.slice(0, end)) > max) end = Math.floor(end * 0.9)
  return text.slice(0, end)
}

/** Build the snapshot the assistant reads. A secret-looking active file is sent as the marker `{ withheld: true }`, never null: no name, selection or cursor leave, and secret paths are dropped from the lists. */
export function buildContext(workspace: Workspace, input: ContextInput): WorkspaceContext {
  const withheld = input.activePath !== null && isSecretPath(input.activePath)
  const safe = (paths: string[]): string[] => paths.filter((p) => !isSecretPath(p))
  const base: Omit<WorkspaceContext, 'digest'> = {
    schema_version: 1,
    workspace_id: workspace.id,
    active_file: withheld ? { withheld: true } : input.activePath,
    selection: withheld || !input.selection ? null : { ...input.selection, text: clipUtf8(input.selection.text, SELECTION_MAX_BYTES) },
    cursor: withheld ? null : input.cursor,
    dirty: safe(input.dirtyPaths),
    open_files: safe(input.openPaths),
    diagnostics_count: { errors: 0, warnings: 0, info: 0 },
    trust: workspace.trust,
    task_status: null,
  }
  // Bound the whole snapshot: shed the selection text first, then the longest lists.
  for (let step = 0; step < 4 && bytes(JSON.stringify(base)) > CONTEXT_MAX_BYTES; step++) {
    if (step === 0 && base.selection) base.selection = { ...base.selection, text: '' }
    else if (step === 1) base.open_files = base.open_files.slice(0, 50)
    else if (step === 2) base.dirty = base.dirty.slice(0, 50)
    else base.open_files = base.open_files.slice(0, 10)
  }
  return { ...base, digest: digestOf(JSON.stringify(base)) }
}

export interface ContextPublisherDeps {
  workspace: Workspace
  source: WorkspaceSource
  emitter: IdeEmitter
  input(): ContextInput
}

/**
 * Publishes the `WorkspaceContext` (IDE-EDITOR-R004.1): it raises the handle `context` event, which feeds the host
 * page context, and asks the door to store it with `workspace.context.set`. The demo source stores nothing.
 */
export class ContextPublisher {
  private timer: ReturnType<typeof setTimeout> | undefined
  /** The lifecycle as data, moved only by `contextReduce`. */
  machine: ContextState = CONTEXT_INITIAL
  private readonly deps: ContextPublisherDeps

  constructor(deps: ContextPublisherDeps) {
    this.deps = deps
  }

  /** Something the context holds changed. The publisher waits 250 ms for more changes. */
  private apply(event: ContextEvent): boolean {
    const result = contextReduce(this.machine, event)
    if (result.ok) this.machine = result.state
    return result.ok
  }

  notify(): void {
    if (!this.apply({ type: 'Changed', due: Date.now() + CONTEXT_DEBOUNCE_MS })) return
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.flush(), CONTEXT_DEBOUNCE_MS)
  }

  async flush(): Promise<void> {
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.timer = undefined
    const machine = this.machine
    if (machine.kind === 'Disposed') return
    const context = buildContext(this.deps.workspace, this.deps.input())
    if (context.digest === machine.last) {
      this.apply({ type: 'Published', digest: context.digest })
      return
    }
    this.apply({ type: 'Published', digest: context.digest })
    this.deps.emitter.emit('context', { context })
    if (this.deps.source.isDemo) return
    try {
      await this.deps.source.invoke('workspace.context.set', { workspace_id: this.deps.workspace.id, context })
    } catch (error) {
      // The door may refuse a context (withheld or too large). The editor keeps working without it.
      if (!(error instanceof RefusalError)) throw error
    }
  }

  dispose(): void {
    this.apply({ type: 'Dispose' })
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.timer = undefined
  }
}
