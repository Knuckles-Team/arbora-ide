import type { ChannelOpen } from './records'

export type ChannelKind = 'watch' | 'terminal' | 'lsp' | 'dap' | 'task' | 'collab' | 'presence'
export const CHANNEL_KINDS: readonly ChannelKind[] = ['watch', 'terminal', 'lsp', 'dap', 'task', 'collab', 'presence']

/** The error the injected transport rejects with (contracts/workspace-source.md). */
export interface TransportError {
  code: 'UNAVAILABLE' | 'REFUSED' | 'TIMEOUT'
  detail?: { code?: string; message?: string }
}

/** The first `invoke` of a plan-confirmed operation resolves with this preview. */
export interface PlanPreview {
  plan_ref: string
  summary: string
  expires_at: string
}

export type FrameData = Uint8Array | string

export interface Frame {
  seq: number
  data: FrameData
}

/** What the host transport returns for an open channel. The transport owns the socket. */
export interface ChannelHandle {
  info: ChannelOpen
  send(data: FrameData): void
  onFrame(listener: (frame: Frame) => void): () => void
  onDrop(listener: () => void): () => void
  /** Reconnect and replay frames with seq >= fromSeq. */
  reopen(fromSeq: number): Promise<void>
  close(): void
}

/** The one object the host injects. It adds credentials host side. */
export interface ArboraTransport {
  invoke(op: string, params: Record<string, unknown>): Promise<unknown>
  openChannel(kind: ChannelKind, params: Record<string, unknown>): Promise<ChannelHandle>
}

/** One call times out after 5000 ms. */
export const CALL_TIMEOUT_MS = 5000
