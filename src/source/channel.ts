import { backoffDelay } from './backoff'
import { transition, type ChannelEvent, type ChannelState } from './channel-machine'
import { ChannelOpenSchema, decodeRecord, type ChannelOpen } from './records'
import { mapRefusal, refuse, RefusalError, refusalState, type RefusalState } from './refusals'
import { CHANNEL_KINDS, type ArboraTransport, type ChannelHandle, type ChannelKind, type FrameData } from './transport'

export type MessageListener = (data: FrameData, seq: number) => void
export type StateListener = (state: ChannelState, previous: ChannelState) => void
export type CloseListener = (reason: RefusalState | undefined) => void

export interface ChannelClock {
  now(): number
  random(): number
}

const SYSTEM_CLOCK: ChannelClock = { now: () => Date.now(), random: () => Math.random() }

const encoder = new TextEncoder()
const byteLength = (data: FrameData): number => (typeof data === 'string' ? encoder.encode(data).byteLength : data.byteLength)

/**
 * A resumable stream (IDE-PACKAGE-R002.2). Frames carry a sequence number that starts at 1 and rises by 1.
 * A dropped socket moves Open to Resuming; the channel retries with backoff inside the resume window and replays
 * from the last received sequence. An expired window closes the channel with `CHANNEL_RESUME_EXPIRED`.
 */
export class Channel {
  readonly kind: ChannelKind
  private readonly params: Record<string, unknown>
  private readonly transport: ArboraTransport
  private readonly clock: ChannelClock
  private handle: ChannelHandle | undefined
  private _info: ChannelOpen | undefined
  private _state: ChannelState = 'Connecting'
  private _lastSeq = 0
  private _closedWith: RefusalState | undefined
  private deadline = 0
  private attempt = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private inFlight = false
  private readonly messageListeners = new Set<MessageListener>()
  private readonly stateListeners = new Set<StateListener>()
  private readonly closeListeners = new Set<CloseListener>()
  private readonly unsubscribe: (() => void)[] = []

  constructor(transport: ArboraTransport, kind: ChannelKind, params: Record<string, unknown> = {}, clock: ChannelClock = SYSTEM_CLOCK) {
    this.transport = transport
    this.kind = kind
    this.params = params
    this.clock = clock
  }

  get state(): ChannelState {
    return this._state
  }
  get lastSeq(): number {
    return this._lastSeq
  }
  get info(): ChannelOpen | undefined {
    return this._info
  }
  /** The refusal that closed the channel, if any. */
  get closedWith(): RefusalState | undefined {
    return this._closedWith
  }

  private apply(event: ChannelEvent): boolean {
    const result = transition(this._state, event)
    if (!result.ok) return false
    const previous = this._state
    this._state = result.state
    if (previous !== result.state) for (const l of [...this.stateListeners]) l(result.state, previous)
    return true
  }

  /** Open the channel. A door refusal moves Connecting to Closed and throws its worded state. */
  async open(): Promise<void> {
    if (!CHANNEL_KINDS.includes(this.kind)) refuse('CHANNEL_KIND_UNKNOWN')
    let handle: ChannelHandle
    try {
      handle = await this.transport.openChannel(this.kind, this.params)
      this._info = decodeRecord('ChannelOpen', ChannelOpenSchema, handle.info)
    } catch (error) {
      const state = error instanceof Error && error.name === 'RecordInvalidError' ? refusalState('RECORD_INVALID') : mapRefusal(error)
      this.apply('Refused')
      this.finish(state)
      throw new RefusalError(state)
    }
    this.handle = handle
    this._lastSeq = this._info.last_seq
    this.unsubscribe.push(
      handle.onFrame((frame) => this.receive(frame.seq, frame.data)),
      handle.onDrop(() => this.dropped()),
    )
    this.apply('Opened')
  }

  private receive(seq: number, data: FrameData): void {
    if (this._state !== 'Open' && this._state !== 'Resuming') return
    if (seq <= this._lastSeq) return // a replayed frame that was already delivered
    if (seq > this._lastSeq + 1) {
      // A gap: the missing frames are asked again from the last delivered sequence.
      this.dropped()
      return
    }
    this._lastSeq = seq
    for (const l of [...this.messageListeners]) l(data, seq)
  }

  private dropped(): void {
    if (this._state === 'Connecting') {
      this.apply('Dropped')
      this.finish(refusalState('CLIENT_UNAVAILABLE'))
      return
    }
    if (this._state === 'Open') {
      this.apply('Dropped')
      this.deadline = this.clock.now() + (this._info?.resume_window_ms ?? 60000)
      this.attempt = 0
      this.schedule()
    }
    // A drop while Resuming is part of a running attempt and changes nothing.
  }

  private schedule(): void {
    if (this._state !== 'Resuming' || this.timer !== undefined) return
    let delay = backoffDelay(this.attempt, () => this.clock.random())
    const remaining = this.deadline - this.clock.now()
    const expiring = delay >= remaining
    if (expiring) delay = Math.max(0, remaining)
    this.timer = setTimeout(() => {
      this.timer = undefined
      void this.tryResume(expiring)
    }, delay)
  }

  private async tryResume(expiring: boolean): Promise<void> {
    if (this._state !== 'Resuming' || !this.handle) return
    if (expiring) return this.expire()
    this.inFlight = true
    try {
      await this.handle.reopen(this._lastSeq + 1)
      this.inFlight = false
      if (this._state !== 'Resuming') return
      this.apply('Resumed')
    } catch (error) {
      this.inFlight = false
      if (this._state !== 'Resuming') return
      const state = mapRefusal(error)
      if (state.code === 'CHANNEL_RESUME_EXPIRED') return this.expire()
      if (!state.retryable) {
        // The door revoked the channel or refused the reconnect for good.
        this.apply('Revoked')
        this.finish(state)
        return
      }
      this.apply('Dropped')
      this.attempt += 1
      this.schedule()
    }
  }

  private expire(): void {
    this.apply('ResumeExpired')
    this.finish(refusalState('CHANNEL_RESUME_EXPIRED'))
  }

  /** Send one frame. It refuses on a channel that is not Open and on a frame above `max_message_bytes`. */
  send(data: FrameData): void {
    if (this._state !== 'Open' || !this.handle) refuse('CHANNEL_STATE_ILLEGAL')
    const max = this._info?.max_message_bytes ?? 1048576
    if (byteLength(data) > max) refuse('CHANNEL_MESSAGE_TOO_LARGE')
    this.handle!.send(data)
  }

  onMessage(listener: MessageListener): () => void {
    this.messageListeners.add(listener)
    return () => this.messageListeners.delete(listener)
  }
  onState(listener: StateListener): () => void {
    this.stateListeners.add(listener)
    return () => this.stateListeners.delete(listener)
  }
  onClose(listener: CloseListener): () => void {
    this.closeListeners.add(listener)
    return () => this.closeListeners.delete(listener)
  }

  /** Ask for a replay now, from `fromSeq` (default: after the last delivered frame). A person's retry after a closed window opens a new channel instead. */
  async resume(fromSeq: number = this._lastSeq + 1): Promise<void> {
    if (this._state !== 'Open' && this._state !== 'Resuming') refuse('CHANNEL_STATE_ILLEGAL')
    if (!this.handle || this.inFlight) return
    if (fromSeq - 1 < this._lastSeq) this._lastSeq = fromSeq - 1 // the caller asks for frames again
    await this.handle.reopen(fromSeq)
    if (this._state === 'Resuming') this.apply('Resumed')
  }

  /** Close the channel. A second call does nothing. */
  close(): void {
    if (this._state === 'Closed') return
    this.apply('Close')
    this.finish(undefined)
  }

  private finish(reason: RefusalState | undefined): void {
    this._closedWith = reason
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.timer = undefined
    for (const off of this.unsubscribe.splice(0)) off()
    const handle = this.handle
    this.handle = undefined
    try {
      handle?.close()
    } catch {
      /* the transport already closed the socket */
    }
    for (const l of [...this.closeListeners]) l(reason)
    this.closeListeners.clear()
    this.messageListeners.clear()
    this.stateListeners.clear()
  }
}

/** Create and open a channel. A refusal at open throws the worded refusal. */
export async function openChannel(transport: ArboraTransport, kind: string, params: Record<string, unknown> = {}, clock?: ChannelClock): Promise<Channel> {
  if (!(CHANNEL_KINDS as readonly string[]).includes(kind)) refuse('CHANNEL_KIND_UNKNOWN')
  const channel = new Channel(transport, kind as ChannelKind, params, clock)
  await channel.open()
  return channel
}
