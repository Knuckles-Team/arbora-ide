import { RefusalError, mapRefusal, type Channel, type RefusalState } from '../../source'
import { createTerminalView, type TerminalView } from '../adapters/terminal'

/** Terminal frame tags (the host data model of the workspace processes family). */
export const TAG = { data: 0, resize: 1, exit: 2, replayBegin: 3, replayEnd: 4 } as const
/** A frame carries at most 65536 bytes: one tag byte and up to 65535 payload bytes. */
export const MAX_DATA = 65535

export type SessionState = 'Opening' | 'Running' | 'Replaying' | 'Exited' | 'Closed' | 'Refused'

export interface ExitStatus {
  kind: 'code' | 'signal'
  value: number
}

/** The terminal id the host knows the terminal by: the session id of the opened channel. */
export type TerminalId = string

export interface SessionInit {
  id: number
  title: string
  parent: HTMLElement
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
  state: SessionState = 'Opening'
  refusal: RefusalState | null = null
  exit: ExitStatus | null = null
  replayDropped = 0
  /** Bytes of the host scrollback drawn by the last replay. */
  replayedBytes = 0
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

  private set(state: SessionState): void {
    this.state = state
    this.init.changed()
  }

  /** Open (or reattach with `terminalId`) and draw. A refusal shows its worded state and opens no screen. */
  async open(terminalId?: TerminalId): Promise<void> {
    this.set('Opening')
    this.refusal = null
    let channel: Channel
    try {
      channel = await this.init.openChannel(terminalId)
    } catch (error) {
      this.refusal = error instanceof RefusalError ? error.state : mapRefusal(error)
      this.set('Refused')
      return
    }
    this.channel = channel
    this.terminalId = terminalId ?? channel.info?.session_id ?? null
    if (!this.view) {
      this.view = createTerminalView(this.init.parent, { label: this.title })
      this.offs.push(
        this.view.onInput((text) => this.sendInput(text)),
        this.view.onResize((size) => this.sendResize(size)),
      )
    } else this.view.reset()
    this.offs.push(
      channel.onMessage((data) => this.receive(data)),
      channel.onClose((reason) => {
        if (this.state !== 'Closed' && this.state !== 'Exited') {
          this.refusal = reason ?? null
          this.set('Closed')
        }
      }),
    )
    this.set('Running')
    this.sendResize(this.view.fit(), true)
  }

  private receive(data: string | Uint8Array): void {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data
    if (bytes.length === 0 || !this.view) return
    switch (bytes[0]) {
      case TAG.data:
        if (this.state === 'Replaying') this.replayedBytes += bytes.length - 1
        this.view.write(bytes.subarray(1))
        break
      case TAG.exit: {
        const kind = bytes[1] === 1 ? 'signal' : 'code'
        const value = bytes.length >= 6 ? new DataView(bytes.buffer, bytes.byteOffset + 2, 4).getInt32(0) : 0
        this.exit = { kind, value }
        this.set('Exited')
        break
      }
      case TAG.replayBegin:
        this.replayDropped = bytes.length >= 9 ? Number(new DataView(bytes.buffer, bytes.byteOffset + 1, 8).getBigUint64(0)) : 0
        this.replayedBytes = 0
        this.set('Replaying')
        break
      case TAG.replayEnd:
        this.set('Running')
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
    if (this.state !== 'Exited') this.set('Closed')
  }

  dispose(): void {
    this.detach()
    this.view?.dispose()
    this.view = null
    this.state = 'Closed'
  }
}
