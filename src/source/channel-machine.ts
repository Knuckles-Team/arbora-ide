/** `Lifecycle: channel` (IDE-PACKAGE-R002.2, data-model.md). One transition function. */
export type ChannelState = 'Connecting' | 'Open' | 'Resuming' | 'Closed'
export type ChannelEvent = 'Opened' | 'Refused' | 'Dropped' | 'Resumed' | 'ResumeExpired' | 'Revoked' | 'Close'

export const CHANNEL_STATES: readonly ChannelState[] = ['Connecting', 'Open', 'Resuming', 'Closed']
export const CHANNEL_EVENTS: readonly ChannelEvent[] = ['Opened', 'Refused', 'Dropped', 'Resumed', 'ResumeExpired', 'Revoked', 'Close']

export const CHANNEL_INITIAL: ChannelState = 'Connecting'
export const CHANNEL_TERMINAL: ChannelState = 'Closed'

const EDGES: Record<ChannelState, Partial<Record<ChannelEvent, ChannelState>>> = {
  Connecting: { Opened: 'Open', Refused: 'Closed', Dropped: 'Closed', Close: 'Closed' },
  Open: { Dropped: 'Resuming', Close: 'Closed', Revoked: 'Closed' },
  Resuming: { Resumed: 'Open', Dropped: 'Resuming', ResumeExpired: 'Closed', Close: 'Closed', Revoked: 'Closed' },
  Closed: {},
}

export type Transition = { ok: true; state: ChannelState } | { ok: false; state: ChannelState; refusal: 'CHANNEL_STATE_ILLEGAL' }

/** The next state, or the refusal `CHANNEL_STATE_ILLEGAL` with the state unchanged. */
export function transition(state: ChannelState, event: ChannelEvent): Transition {
  const next = EDGES[state][event]
  return next ? { ok: true, state: next } : { ok: false, state, refusal: 'CHANNEL_STATE_ILLEGAL' }
}

/** Every legal edge, for the exhaustive test. */
export function legalEdges(): [ChannelState, ChannelEvent, ChannelState][] {
  return CHANNEL_STATES.flatMap((from) => Object.entries(EDGES[from]).map(([ev, to]) => [from, ev as ChannelEvent, to!] as [ChannelState, ChannelEvent, ChannelState]))
}
