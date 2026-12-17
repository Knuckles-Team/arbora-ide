import { RefusalError, mapRefusal, refusalState, type FileRead, type FileStore, type RefusalState } from '../../source'
import { BUFFER_INITIAL, bufferReduce, type BufferEvent, type BufferState } from './buffer-machine'
import { detectEncoding, detectEol, detectIndent, EOL_TEXT, type Encoding, type Eol, type Indent } from '../editor/detect'

/** A text file over 10 MiB opens read-only (IDE-EDITOR-R007.3). The first read asks for one byte more than the limit. */
export const TEXT_LIMIT = 10 * 1024 * 1024
/** A file over 100 MiB refuses with FILE_TOO_LARGE. */
export const FILE_LIMIT = 100 * 1024 * 1024
/** The first read of a file over the text limit, and the page of the chunk and hex views. */
export const CHUNK_BYTES = 64 * 1024

export interface Theirs {
  text: string | null
  revision: string | null
}

export interface Buffer {
  path: string
  revision: string
  state: BufferState
  /** The current text with `\n` line breaks. The editor keeps it up to date through `edit`. */
  text: string
  /** The text of `revision`. */
  base: string
  eol: Eol
  indent: Indent
  encoding: Encoding
  readOnly: boolean
  binary: boolean
  truncated: boolean
  /** The size the host reported when the file opened. */
  size: number
  /** A text file over 10 MiB: no text is held; the chunk view reads 64 KiB pages. */
  virtual: boolean
  /** The bytes of a binary file of 10 MiB or less, for the viewers. */
  bytes: Uint8Array | null
  theirs: Theirs | null
  /** The host changed the file again while it reloaded: the reload runs once more when it ends. */
  reloadAgain: boolean
  /** The last refusal of a save or reload. It carries the code only. */
  lastError: RefusalState | null
}

export type BufferEventName = 'opened' | 'state' | 'reload' | 'external' | 'conflict' | 'error' | 'closed'
export interface BufferStoreEvent {
  type: BufferEventName
  path: string
}

const decoders: Record<Encoding, string> = { 'utf-8': 'utf-8', 'utf-8-bom': 'utf-8', 'utf-16le': 'utf-16le', 'utf-16be': 'utf-16be', 'windows-1252': 'windows-1252' }

function bytesOf(read: FileRead): Uint8Array {
  if (read.encoding === 'utf-8') return new TextEncoder().encode(read.content)
  const bin = atob(read.content)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function decode(read: FileRead): { text: string; encoding: Encoding } {
  if (read.encoding === 'utf-8') return { text: read.content, encoding: 'utf-8' }
  const bytes = bytesOf(read)
  const encoding = detectEncoding(bytes)
  return { text: new TextDecoder(decoders[encoding]).decode(bytes), encoding }
}

const newKey = (): string => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)

/**
 * One buffer per open file (IDE-EDITOR-R001.1). A save sends the revision the buffer read as `if_match` and
 * one idempotency key per save. A stale revision moves the buffer to Conflict and keeps every edit.
 * Buffer text never enters a log, a trace or an error message.
 */
export class BufferStore {
  private readonly buffers = new Map<string, Buffer>()
  private readonly listeners = new Set<(event: BufferStoreEvent) => void>()
  private readonly providers = new Map<string, () => string>()
  private readonly files: FileStore
  private readonly forceReadOnly: boolean

  constructor(files: FileStore, options: { readOnly?: boolean } = {}) {
    this.files = files
    this.forceReadOnly = options.readOnly ?? false
  }

  subscribe(listener: (event: BufferStoreEvent) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
  private emit(type: BufferEventName, path: string): void {
    for (const l of [...this.listeners]) l({ type, path })
  }

  get(path: string): Buffer | undefined {
    return this.buffers.get(path)
  }
  all(): Buffer[] {
    return [...this.buffers.values()]
  }
  dirtyPaths(): string[] {
    return this.all().filter((b) => b.state.kind === 'Dirty' || b.state.kind === 'Saving' || b.state.kind === 'Conflict').map((b) => b.path)
  }

  private apply(buffer: Buffer, event: BufferEvent): boolean {
    const result = bufferReduce(buffer.state, event)
    if (!result.ok) return false
    const changed = buffer.state.kind !== result.state.kind
    buffer.state = result.state
    if (changed) this.emit('state', buffer.path)
    return true
  }

  /** Open a file into a buffer. An open path returns its buffer. A refusal throws and opens nothing. */
  async open(path: string): Promise<Buffer> {
    const existing = this.buffers.get(path)
    if (existing) return existing
    // The size comes first: over 100 MiB refuses before a byte is read; over 10 MiB the first read is one page.
    const stat = await this.files.stat(path)
    if (stat.size > FILE_LIMIT) throw new RefusalError(refusalState('FILE_TOO_LARGE'))
    const large = stat.size > TEXT_LIMIT
    const read = await this.files.read(path, { offset: 0, length: large ? CHUNK_BYTES : TEXT_LIMIT + 1 })
    const binary = read.binary
    const virtual = large && !binary
    const { text: raw, encoding } = binary || virtual ? { text: '', encoding: 'utf-8' as Encoding } : decode(read)
    const truncated = virtual || read.next_offset !== null || new TextEncoder().encode(raw).byteLength > TEXT_LIMIT
    const eol = detectEol(raw)
    const text = raw.replace(/\r\n?/g, '\n')
    const buffer: Buffer = {
      path,
      revision: read.rev,
      state: BUFFER_INITIAL,
      reloadAgain: false,
      text,
      base: text,
      eol,
      indent: detectIndent(text),
      encoding,
      readOnly: this.forceReadOnly || binary || truncated || virtual || (encoding !== 'utf-8'),
      binary,
      truncated,
      size: stat.size,
      virtual,
      bytes: binary && !large ? bytesOf(read) : null,
      theirs: null,
      lastError: null,
    }
    this.buffers.set(path, buffer)
    this.emit('opened', path)
    return buffer
  }

  /** The current text of a buffer: the editor's text when it registered one. */
  textOf(path: string): string {
    const provider = this.providers.get(path)
    const buffer = this.buffers.get(path)
    if (provider && buffer) buffer.text = provider()
    return buffer?.text ?? ''
  }

  /** A person edited the buffer. `text` is the whole text, or a function that reads it from the editor when needed. */
  edit(path: string, text: string | (() => string)): void {
    const buffer = this.buffers.get(path)
    if (!buffer || buffer.readOnly) return
    if (typeof text === 'function') this.providers.set(path, text)
    else {
      this.providers.delete(path)
      buffer.text = text
    }
    this.apply(buffer, { type: 'Edit', at: Date.now() })
  }

  /** The text as it goes to the file: the buffer's line ending and no editor state. */
  private serialize(buffer: Buffer): string {
    return buffer.eol === 'lf' ? buffer.text : buffer.text.replace(/\n/g, EOL_TEXT[buffer.eol])
  }

  /** Save a dirty buffer with `if_match`. Ends in Clean, Dirty (refused or edited meanwhile) or Conflict. */
  async save(path: string): Promise<void> {
    const buffer = this.buffers.get(path)
    if (!buffer || buffer.readOnly || !this.apply(buffer, { type: 'Save' })) return
    const sent = this.textOf(path)
    buffer.lastError = null
    try {
      const result = await this.files.write(path, this.serialize({ ...buffer, text: sent }), buffer.revision, newKey())
      buffer.revision = result.rev
      buffer.base = sent
      buffer.theirs = null
      const edited = (buffer.state.kind === 'Saving' && buffer.state.edited) || this.textOf(path) !== sent
      this.apply(buffer, edited ? { type: 'SaveOkWithNewEdits', at: Date.now() } : { type: 'SaveOk' })
    } catch (error) {
      const state = mapRefusal(error)
      if (state.code === 'FILE_CONFLICT') {
        this.apply(buffer, { type: 'SaveConflict' })
        buffer.lastError = state
        await this.fetchTheirs(buffer)
        this.emit('conflict', path)
      } else {
        buffer.lastError = state
        this.apply(buffer, { type: 'SaveFailed' })
        this.emit('error', path)
      }
    }
  }

  private async fetchTheirs(buffer: Buffer): Promise<void> {
    try {
      const read = await this.files.read(buffer.path, { offset: 0, length: TEXT_LIMIT + 1 })
      buffer.theirs = { text: decode(read).text.replace(/\r\n?/g, '\n'), revision: read.rev }
    } catch (error) {
      // A deleted file leaves the other side empty; any other refusal leaves it unknown.
      buffer.theirs = { text: null, revision: null }
      if (!(error instanceof RefusalError) || error.code !== 'FILE_NOT_FOUND') buffer.lastError = mapRefusal(error)
    }
  }

  /** The watch channel reports that an open file changed on the host. */
  async externalChange(path: string, revision?: string): Promise<void> {
    const buffer = this.buffers.get(path)
    if (!buffer) return
    if (revision !== undefined && revision === buffer.revision) return // our own save
    if (buffer.state.kind === 'Clean') {
      this.apply(buffer, { type: 'ExternalChange', at: Date.now() })
      this.emit('external', path)
      await this.reload(buffer)
    } else if (buffer.state.kind === 'Dirty') {
      this.apply(buffer, { type: 'ExternalChange', at: Date.now() })
      this.emit('external', path)
      await this.fetchTheirs(buffer)
      this.emit('conflict', path)
    } else if (buffer.state.kind === 'Reloading') {
      buffer.reloadAgain = true
    }
    // Saving: the save result reports a stale revision itself. Conflict and Closed: nothing to add.
  }

  private async reload(buffer: Buffer): Promise<void> {
    try {
      if (buffer.binary || buffer.virtual) {
        // A viewer reads its own pages: only the revision and the size move.
        const stat = await this.files.stat(buffer.path)
        buffer.size = stat.size
        buffer.revision = stat.rev
        buffer.bytes = null
        this.apply(buffer, { type: 'ReloadDone' })
        this.emit('reload', buffer.path)
        return
      }
      const read = await this.files.read(buffer.path, { offset: 0, length: TEXT_LIMIT + 1 })
      const { text, encoding } = decode(read)
      buffer.eol = detectEol(text)
      buffer.text = buffer.base = text.replace(/\r\n?/g, '\n')
      this.providers.delete(buffer.path)
      buffer.encoding = encoding
      buffer.revision = read.rev
      buffer.theirs = null
      this.apply(buffer, { type: 'ReloadDone' })
      this.emit('reload', buffer.path)
    } catch (error) {
      buffer.lastError = mapRefusal(error)
      this.apply(buffer, { type: 'ReloadFailed', at: Date.now() })
      this.emit('error', buffer.path)
    }
    const again = buffer.reloadAgain
    buffer.reloadAgain = false
    if (again && buffer.state.kind === 'Clean') await this.externalChange(buffer.path)
  }

  /** In Conflict: keep the host's version and discard the local edits. */
  async takeTheirs(path: string): Promise<void> {
    const buffer = this.buffers.get(path)
    if (buffer && this.apply(buffer, { type: 'TakeTheirs' })) await this.reload(buffer)
  }

  /** In Conflict: the person merged. The merged text becomes the buffer text on the host's revision, still unsaved. */
  resolveMerge(path: string, merged: string): void {
    const buffer = this.buffers.get(path)
    if (!buffer || buffer.state.kind !== 'Conflict') return
    if (buffer.theirs?.revision) buffer.revision = buffer.theirs.revision
    if (buffer.theirs?.text !== null && buffer.theirs?.text !== undefined) buffer.base = buffer.theirs.text
    buffer.text = merged
    buffer.theirs = null
    this.providers.delete(path)
    this.apply(buffer, { type: 'MergeResolved' })
    this.emit('reload', path)
  }

  /** Close a Clean buffer. A buffer with unsaved edits closes only through `discard`. */
  close(path: string): boolean {
    const buffer = this.buffers.get(path)
    if (!buffer || !this.apply(buffer, { type: 'Close' })) return false
    this.buffers.delete(path)
    this.providers.delete(path)
    this.emit('closed', path)
    return true
  }

  /** Drop a Dirty or Conflict buffer and its edits. */
  discard(path: string): boolean {
    const buffer = this.buffers.get(path)
    if (!buffer || !this.apply(buffer, { type: 'Discard' })) return false
    this.buffers.delete(path)
    this.providers.delete(path)
    this.emit('closed', path)
    return true
  }

  dispose(): void {
    this.buffers.clear()
    this.providers.clear()
    this.listeners.clear()
  }
}
