import type { ArboraTransport, ChannelHandle, ChannelKind, Frame, FrameData } from '../src/source/transport'
import type { ChannelOpen } from '../src/source/records'

/** A fake channel handle the tests drive by hand. Test double only: it is never shipped. */
export class FakeHandle implements ChannelHandle {
  info: ChannelOpen
  sent: FrameData[] = []
  closed = false
  reopens: number[] = []
  /** Rejections for the next `reopen` calls, consumed in order; empty means success. */
  reopenFailures: unknown[] = []
  /** Frames the server replays when `reopen(fromSeq)` succeeds. */
  history: Frame[] = []
  private frameListeners = new Set<(f: Frame) => void>()
  private dropListeners = new Set<() => void>()

  constructor(overrides: Partial<ChannelOpen> = {}, kind: ChannelKind = 'terminal') {
    this.info = { schema_version: 1, channel_id: 'tk', session_id: 's', kind, resume_window_ms: 60000, max_message_bytes: 1048576, replay_bytes: 0, last_seq: 0, ...overrides }
  }
  send(data: FrameData): void {
    this.sent.push(data)
  }
  onFrame(l: (f: Frame) => void): () => void {
    this.frameListeners.add(l)
    return () => this.frameListeners.delete(l)
  }
  onDrop(l: () => void): () => void {
    this.dropListeners.add(l)
    return () => this.dropListeners.delete(l)
  }
  async reopen(fromSeq: number): Promise<void> {
    this.reopens.push(fromSeq)
    if (this.reopenFailures.length > 0) throw this.reopenFailures.shift()
    for (const f of this.history.filter((x) => x.seq >= fromSeq)) this.emit(f)
  }
  close(): void {
    this.closed = true
  }
  emit(frame: Frame): void {
    for (const l of [...this.frameListeners]) l(frame)
  }
  drop(): void {
    for (const l of [...this.dropListeners]) l()
  }
}

export function fakeTransport(handle: FakeHandle | (() => Promise<FakeHandle>)): ArboraTransport & { opened: { kind: ChannelKind; params: Record<string, unknown> }[] } {
  const opened: { kind: ChannelKind; params: Record<string, unknown> }[] = []
  return {
    opened,
    invoke: async () => ({}),
    async openChannel(kind, params) {
      opened.push({ kind, params })
      return typeof handle === 'function' ? handle() : handle
    },
  }
}
