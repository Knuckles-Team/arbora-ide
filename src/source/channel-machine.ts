import { edgeList, step, type Reduced } from './machine'

/** `Lifecycle: channel` (IDE-PACKAGE-R002.2, specs/package/data-model.md). One reducer, serializable state. */
export type ChannelState = 'Connecting' | 'Open' | 'Resuming' | 'Closed'

export type ChannelMachineState =
  | { kind: 'Connecting' }
  | { kind: 'Open' }
  /** `deadline` is the clock time the resume window ends; `attempt` counts the reconnects tried. */
  | { kind: 'Resuming'; deadline: number; attempt: number }
  /** `refusal` is the code that closed the channel, or null for a close by the caller. */
  | { kind: 'Closed'; refusal: string | null }

export type ChannelEvent =
  | { type: 'Opened' }
  | { type: 'Refused'; refusal: string }
  /** `deadline` is used when the drop starts a resume window; a drop inside the window raises the attempt. */
  | { type: 'Dropped'; deadline: number; refusal?: string }
  | { type: 'Resumed' }
  | { type: 'ResumeExpired' }
  | { type: 'Revoked'; refusal: string }
  | { type: 'Close' }

export const CHANNEL_STATES: readonly ChannelState[] = ['Connecting', 'Open', 'Resuming', 'Closed']
export const CHANNEL_EVENTS: readonly ChannelEvent['type'][] = ['Opened', 'Refused', 'Dropped', 'Resumed', 'ResumeExpired', 'Revoked', 'Close']

export const CHANNEL_INITIAL: ChannelMachineState = { kind: 'Connecting' }

const EDGES = {
  Connecting: { Opened: 'Open', Refused: 'Closed', Dropped: 'Closed', Close: 'Closed' },
  Open: { Dropped: 'Resuming', Close: 'Closed', Revoked: 'Closed' },
  Resuming: { Resumed: 'Open', Dropped: 'Resuming', ResumeExpired: 'Closed', Close: 'Closed', Revoked: 'Closed' },
  Closed: {},
} as const

/** The one reducer. An illegal pair keeps the state and refuses `CHANNEL_STATE_ILLEGAL`. */
export function channelReduce(state: ChannelMachineState, event: ChannelEvent): Reduced<ChannelMachineState> {
  return step<ChannelMachineState, ChannelEvent>('channel', 'CHANNEL_STATE_ILLEGAL', EDGES, state, event, (to, from, ev) => {
    switch (to) {
      case 'Open':
        return { kind: 'Open' }
      case 'Resuming':
        return from.kind === 'Resuming' ? { kind: 'Resuming', deadline: from.deadline, attempt: from.attempt + 1 } : { kind: 'Resuming', deadline: ev.type === 'Dropped' ? ev.deadline : 0, attempt: 0 }
      case 'Closed':
        return { kind: 'Closed', refusal: ev.type === 'Refused' || ev.type === 'Revoked' ? ev.refusal : ev.type === 'ResumeExpired' ? 'CHANNEL_RESUME_EXPIRED' : ev.type === 'Dropped' ? (ev.refusal ?? 'CLIENT_UNAVAILABLE') : null }
      default:
        return { kind: 'Connecting' }
    }
  })
}

/** Every legal edge, for the exhaustive test. */
export function legalEdges(): [ChannelState, ChannelEvent['type'], ChannelState][] {
  return edgeList<ChannelState, ChannelEvent['type']>(EDGES)
}
