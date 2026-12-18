import { RefusalError, mapRefusal, refusalState, type Channel, type RefusalState } from '../../source'
import { SESSION_INITIAL, sessionReduce, type ExitStatus, type SessionEvent, type SessionState, type SessionStateKind } from './session-machine'
import { createTerminalView, type TerminalView } from '../adapters/terminal'

/** Terminal frame tags (the host data model of the workspace processes family). */
export const TAG = { data: 0, resize: 1, exit: 2, replayBegin: 3, replayEnd: 4 } as const
/** A frame carries at most 65536 bytes: one tag byte and up to 65535 payload bytes. */
export const MAX_DATA = 65535

export type { ExitStatus, SessionState, SessionStateKind } from './session-machine'

/** The terminal id the host knows the terminal by: the session id of the opened channel. */
export type TerminalId = string

export interface SessionInit {
  id: number
  title: string
  parent: HTMLElement
  cspNonce?: string
  openChannel(terminalId?: TerminalId): Promise<Channel>
  /** Called after any state change so the panel can redraw its tab. */
  changed(): void
}

/**
 * One terminal: one `terminal` channel drawn by the terminal emulator (IDE-EDITOR-R001.7).
 * Terminal bytes never enter a log, a trace or the context snapshot.
 */
export class TerminalSession {
  readonly id: number
  readonly title: string
  /** The whole lifecycle as data: one serializable value, moved only by `sessionReduce`. */
  machine: SessionState = SESSION_INITIAL
  terminalId: TerminalId | null = null
  private channel: Channel | null = null
  private view: TerminalView | null = null
  private readonly init: SessionInit
  private lastSize = { cols: 0, rows: 0 }
  private readonly offs: (() => void)[] = []

  constructor(init: SessionInit) {
    this.id = init.id
    this.title = init.title
    this.init = init
  }

  get element(): HTMLElement | null {
    return this.view?.element ?? null
  }

  get state(): SessionStateKind {
    return this.machine.kind
  }
  /** The refusal that refused or closed the terminal, as its worded state. */
  get refusal(): RefusalState | null {
    const m = this.machine
    return (m.kind === 'Refused' || m.kind === 'Closed') && m.refusal ? refusalState(m.refusal) : null
  }
  get exit(): ExitStatus | null {
    return this.machine.kind === 'Exited' ? this.machine.exit : null
  }
  /** Bytes the host dropped from the scrollback before the last replay. */
  get replayDropped(): number {
    return 'dropped' in this.machine ? this.machine.dropped : 0
  }
  /** Bytes of the host scrollback drawn by the last replay. */
  get replayedBytes(): number {
    return 'bytes' in this.machine ? this.machine.bytes : 0
  }

  /** Apply one event. An illegal pair changes nothing. Returns whether the state moved. */
  apply(event: SessionEvent): boolean {
    const result = sessionReduce(this.machine, event)
    if (!result.ok) return false
    this.machine = result.state
    this.init.changed()
    return true
  }

  /** Open (or reattach with `terminalId`) and draw. A refusal shows its worded state and opens no screen. */
  async open(terminalId?: TerminalId): Promise<void> {
    this.apply({ type: 'Reopen' })
    let channel: Channel
    try {
      channel = await this.init.openChannel(terminalId)
    } catch (error) {
      this.apply({ type: 'Refuse', refusal: (error instanceof RefusalError ? error.state : mapRefusal(error)).code })
      return
    }
    this.channel = channel
    this.terminalId = terminalId ?? channel.info?.session_id ?? null
    if (!this.view) {
      this.view = createTerminalView(this.init.parent, { label: this.title, cspNonce: this.init.cspNonce })
      this.offs.push(
        this.view.onInput((text) => this.sendInput(text)),
        this.view.onResize((size) => this.sendResize(size)),
      )
    } else this.view.reset()
    this.offs.push(
      channel.onMessage((data) => this.receive(data)),
      channel.onClose((reason) => {
        this.apply({ type: 'Detached', refusal: reason?.code ?? null })
      }),
    )
    this.apply({ type: 'Opened' })
    this.sendResize(this.view.fit(), true)
  }

  private receive(data: string | Uint8Array): void {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data
    if (bytes.length === 0 || !this.view) return
    switch (bytes[0]) {
      case TAG.data:
        this.apply({ type: 'ReplayBytes', bytes: bytes.length - 1 })
        this.view.write(bytes.subarray(1))
        break
      case TAG.exit: {
        const kind = bytes[1] === 1 ? 'signal' : 'code'
        const value = bytes.length >= 6 ? new DataView(bytes.buffer, bytes.byteOffset + 2, 4).getInt32(0) : 0
        this.apply({ type: 'Exit', exit: { kind, value } })
        break
      }
      case TAG.replayBegin:
        this.apply({ type: 'ReplayBegin', dropped: bytes.length >= 9 ? Number(new DataView(bytes.buffer, bytes.byteOffset + 1, 8).getBigUint64(0)) : 0 })
        break
      case TAG.replayEnd:
        this.apply({ type: 'ReplayEnd' })
        break
      default:
        break // an unknown tag is the host's to refuse
    }
  }

  private sendInput(text: string): void {
    const channel = this.channel
    if (!channel || channel.state !== 'Open') return
    const bytes = new TextEncoder().encode(text)
    for (let at = 0; at < bytes.length; at += MAX_DATA) {
      const chunk = bytes.subarray(at, at + MAX_DATA)
      const frame = new Uint8Array(chunk.length + 1)
      frame[0] = TAG.data
      frame.set(chunk, 1)
      channel.send(frame)
    }
  }

  private sendResize(size: { cols: number; rows: number }, force = false): void {
    const channel = this.channel
    if (!channel || channel.state !== 'Open') return
    if (!force && size.cols === this.lastSize.cols && size.rows === this.lastSize.rows) return
    this.lastSize = size
    const frame = new Uint8Array(5)
    frame[0] = TAG.resize
    new DataView(frame.buffer).setUint16(1, size.cols)
    new DataView(frame.buffer).setUint16(3, size.rows)
    channel.send(frame)
  }

  /** Fit to the panel after a layout change. */
  fit(): void {
    if (this.view) this.sendResize(this.view.fit())
  }

  focus(): void {
    this.view?.focus()
  }

  /** Close the channel. The host keeps the terminal and its scrollback until it exits, so a person can reattach. */
  detach(): void {
    this.channel?.close()
    this.channel = null
    for (const off of this.offs.splice(0)) off()
    this.apply({ type: 'Close' })
  }

  dispose(): void {
    this.detach()
    this.view?.dispose()
    this.view = null
  }
}
