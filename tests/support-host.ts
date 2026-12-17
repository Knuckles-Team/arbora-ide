import type { ArboraTransport, ChannelHandle, ChannelKind, Frame, FrameData } from '../src/source/transport'
import type { Workspace } from '../src/source/records'
import { FakeHandle } from './support-channel'

/**
 * A fake workspace host behind the injected transport (test double, never shipped). It answers the `workspace.*`
 * operations from an in-memory file map with revisions, and scripts the watch and terminal channels.
 */
export class FakeHost {
  files = new Map<string, { text: string; rev: number; size?: number; bytes?: Uint8Array }>()
  contexts: Record<string, unknown>[] = []
  /** What `workspace.capabilities.get` answers: the served reserved chords and key binding profiles. */
  reserved: string[] = []
  profiles: string[] = ['default']
  /** Text files whose bytes are served from a generator, so a 200 MiB file needs no memory. */
  generated = new Map<string, (offset: number, length: number) => string>()
  calls: { op: string; params: Record<string, unknown> }[] = []
  watches = new Map<string, FakeHandle>()
  terminals: FakeTerminal[] = []
  /** A code the next `workspace.channel.open` of a kind refuses with. */
  channelRefusal = new Map<string, string>()
  trust: 'Trusted' | 'Untrusted' = 'Trusted'
  workspace: Workspace
  private counter = 0

  constructor(files: Record<string, string> = {}, workspace: Partial<Workspace> = {}) {
    for (const [p, text] of Object.entries(files)) this.files.set(p, { text, rev: 1 })
    this.workspace = {
      schema_version: 1,
      id: 'ws-1',
      tenant: 't1',
      repository: 'org/app',
      branch: 'main',
      revision: 'abc',
      location: 'container',
      state: 'Ready',
      trust: 'Trusted',
      provider: 'host',
      environment: { source: 'manifest', status: 'ready', versions: {} },
      secret_refs: [],
      denied: [],
      rev: 'w1',
      updated_at: '2026-12-17T00:00:00Z',
      ...workspace,
    }
  }

  private refuse(code: string): never {
    throw { code: 'REFUSED', detail: { code } }
  }

  /** A file with a declared size; a read answers from `generated`, or the text when none is set. */
  addLarge(path: string, size: number, generate: (offset: number, length: number) => string): void {
    this.files.set(path, { text: '', rev: 1, size })
    this.generated.set(path, generate)
  }

  /** A binary file: reads answer base64 chunks. */
  addBinary(path: string, bytes: Uint8Array): void {
    this.files.set(path, { text: '', rev: 1, bytes })
  }

  revOf(path: string): string {
    return `r${this.files.get(path)!.rev}`
  }

  /** A change made on the host, outside the editor. */
  externalWrite(path: string, text: string): void {
    const f = this.files.get(path) ?? { text: '', rev: 0 }
    this.files.set(path, { text, rev: f.rev + 1 })
  }

  /** Push one watch event on the channel of a directory. */
  watchEvent(dir: string, event: Record<string, unknown>): void {
    this.watches.get(dir)?.emit({ seq: ++this.counter, data: JSON.stringify(event) })
  }

  readonly transport: ArboraTransport = {
    invoke: async (op, params) => this.invoke(op, params),
    openChannel: async (kind, params) => this.open(kind, params),
  }

  private entry(name: string, kind: 'file' | 'dir', size: number, rev: string) {
    return { schema_version: 1, name, kind, size, mtime_ns: 0, rev, secret_hint: false, link_target: null }
  }

  private invoke(op: string, params: Record<string, unknown>): unknown {
    this.calls.push({ op, params })
    const path = String(params.path ?? '')
    switch (op) {
      case 'workspace.list':
        return { schema_version: 1, workspaces: [this.workspace] }
      case 'workspace.get':
        if (params.workspace_id !== this.workspace.id) this.refuse('WORKSPACE_NOT_FOUND')
        return this.workspace
      case 'workspace.files.list': {
        const prefix = path === '' ? '' : `${path}/`
        const seen = new Map<string, ReturnType<FakeHost['entry']>>()
        for (const [p, f] of this.files) {
          if (!p.startsWith(prefix)) continue
          const rest = p.slice(prefix.length)
          const slash = rest.indexOf('/')
          const name = slash < 0 ? rest : rest.slice(0, slash)
          seen.set(name, this.entry(name, slash < 0 ? 'file' : 'dir', f.size ?? f.bytes?.length ?? f.text.length, `r${f.rev}`))
        }
        if (path !== '' && seen.size === 0) this.refuse('FILE_NOT_FOUND')
        const all = [...seen.values()].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'dir' ? -1 : 1))
        const start = params.cursor ? Number(params.cursor) : 0
        return { schema_version: 1, entries: all.slice(start, start + 1000), next_cursor: start + 1000 < all.length ? String(start + 1000) : null }
      }
      case 'workspace.capabilities.get':
        return {
          schema_version: 1,
          workspace_id: this.workspace.id,
          session_id: 's1',
          protocol_versions: {},
          features: {},
          limits: {},
          keybinding_profiles: this.profiles,
          reserved_shortcuts: this.reserved,
          focus_rules: {},
          channel_kinds: ['watch', 'terminal'],
        }
      case 'workspace.files.stat': {
        const f = this.files.get(path)
        if (!f) this.refuse('FILE_NOT_FOUND')
        return this.entry(path.slice(path.lastIndexOf('/') + 1), 'file', f.size ?? f.bytes?.length ?? f.text.length, `r${f.rev}`)
      }
      case 'workspace.context.set':
        this.contexts.push(params.context as Record<string, unknown>)
        return { schema_version: 1 }
      case 'workspace.files.read': {
        const f = this.files.get(path)
        if (!f) this.refuse('FILE_NOT_FOUND')
        const offset0 = Number(params.offset ?? 0)
        if (f.bytes) {
          const end = params.length === undefined ? f.bytes.length : Math.min(f.bytes.length, offset0 + Number(params.length))
          return { schema_version: 1, path, offset: offset0, length: end - offset0, content: Buffer.from(f.bytes.subarray(offset0, end)).toString('base64'), encoding: 'base64', binary: true, rev: `r${f.rev}`, next_offset: end < f.bytes.length ? end : null }
        }
        const gen = this.generated.get(path)
        if (gen) {
          const total = f.size ?? 0
          const end = Math.min(total, offset0 + Number(params.length ?? total))
          return { schema_version: 1, path, offset: offset0, length: end - offset0, content: gen(offset0, end - offset0), encoding: 'utf-8', binary: false, rev: `r${f.rev}`, next_offset: end < total ? end : null }
        }
        const offset = Number(params.offset ?? 0)
        const end = params.length === undefined ? f.text.length : Math.min(f.text.length, offset + Number(params.length))
        return { schema_version: 1, path, offset, length: end - offset, content: f.text.slice(offset, end), encoding: 'utf-8', binary: false, rev: `r${f.rev}`, next_offset: end < f.text.length ? end : null }
      }
      case 'workspace.files.write': {
        const f = this.files.get(path)
        if (!f) this.refuse('FILE_NOT_FOUND')
        if (params.if_match !== `r${f.rev}`) this.refuse('FILE_CONFLICT')
        this.files.set(path, { text: String(params.content), rev: f.rev + 1 })
        return { schema_version: 1, path, rev: `r${f.rev + 1}`, size: String(params.content).length }
      }
      default:
        this.refuse('CAPABILITY_ABSENT')
    }
  }

  private async open(kind: ChannelKind, params: Record<string, unknown>): Promise<ChannelHandle> {
    const code = this.channelRefusal.get(kind)
    if (code) this.refuse(code)
    if (kind === 'watch') {
      const handle = new FakeHandle({}, 'watch')
      this.watches.set(String(params.path ?? ''), handle)
      return handle
    }
    if (kind === 'terminal') {
      if (this.trust !== 'Trusted') this.refuse('WORKSPACE_TRUST_REQUIRED')
      const terminalId = typeof params.terminal_id === 'string' ? params.terminal_id : undefined
      if (!terminalId && this.terminals.filter((t) => !t.exited).length >= 8) this.refuse('TERMINAL_LIMIT')
      const existing = terminalId ? this.terminals.find((t) => t.id === terminalId) : undefined
      if (terminalId && !existing) this.refuse('CHANNEL_RESUME_EXPIRED')
      const t = existing ?? new FakeTerminal(`term-${this.terminals.length + 1}`)
      if (!existing) this.terminals.push(t)
      t.attach()
      return t.handle
    }
    this.refuse('CAPABILITY_ABSENT')
  }
}

const TAG = { data: 0, resize: 1, exit: 2, replayBegin: 3, replayEnd: 4 } as const

/** A scripted terminal: it echoes input as output and keeps a scrollback it replays on reattach. */
export class FakeTerminal {
  readonly handle: FakeHandle
  scrollback: number[] = []
  inputs: Uint8Array[] = []
  resizes: { cols: number; rows: number }[] = []
  exited = false
  attaches = 0
  private seq = 0

  readonly id: string

  constructor(id: string) {
    this.id = id
    this.handle = new FakeHandle({ session_id: id }, 'terminal')
    const original = this.handle.send.bind(this.handle)
    this.handle.send = (data: FrameData) => {
      original(data)
      const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data
      if (bytes[0] === TAG.data) {
        const payload = bytes.slice(1)
        this.inputs.push(payload)
        this.output(payload)
      } else if (bytes[0] === TAG.resize) this.resizes.push({ cols: (bytes[1] << 8) | bytes[2], rows: (bytes[3] << 8) | bytes[4] })
    }
  }

  private push(bytes: Uint8Array): void {
    this.handle.emit({ seq: ++this.seq, data: bytes } satisfies Frame)
  }

  /** Server output: kept in the scrollback and sent as a data frame. */
  output(payload: Uint8Array): void {
    this.scrollback.push(...payload)
    this.push(Uint8Array.of(TAG.data, ...payload))
  }

  exit(code: number): void {
    this.exited = true
    const view = new DataView(new ArrayBuffer(5))
    view.setUint8(0, 0)
    view.setInt32(1, code)
    this.push(Uint8Array.of(TAG.exit, ...new Uint8Array(view.buffer)))
  }

  /** A client attached: replay the scrollback between replay-begin and replay-end after the first attach. */
  attach(): void {
    this.attaches += 1
    this.seq = 0 // a new channel numbers its frames from 1
    if (this.attaches === 1) return
    this.handle.closed = false
    setTimeout(() => {
      const begin = new Uint8Array(9)
      begin[0] = TAG.replayBegin
      this.push(begin)
      this.push(Uint8Array.of(TAG.data, ...this.scrollback))
      this.push(Uint8Array.of(TAG.replayEnd))
    }, 0)
  }
}
