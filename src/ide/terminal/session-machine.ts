import { edgeList, step, type Reduced } from '../../source/machine'

/** `Lifecycle: terminal` (IDE-EDITOR-R001.7, specs/editor/data-model.md). One reducer, serializable state. */
export type SessionStateKind = 'Opening' | 'Running' | 'Replaying' | 'Exited' | 'Closed' | 'Refused'

export interface ExitStatus {
  kind: 'code' | 'signal'
  value: number
}

/** What the last replay of the host scrollback did: bytes the host dropped, and bytes drawn. */
export interface ReplayStats {
  dropped: number
  bytes: number
}

export type SessionState =
  | { kind: 'Opening' }
  | ({ kind: 'Running' } & ReplayStats)
  | ({ kind: 'Replaying' } & ReplayStats)
  | ({ kind: 'Exited'; exit: ExitStatus } & ReplayStats)
  /** `refusal` is the code that closed the terminal, or null for a detach by the person. */
  | ({ kind: 'Closed'; refusal: string | null } & ReplayStats)
  | { kind: 'Refused'; refusal: string }

export type SessionEvent =
  | { type: 'Opened' }
  | { type: 'Refuse'; refusal: string }
  | { type: 'ReplayBegin'; dropped: number }
  | { type: 'ReplayBytes'; bytes: number }
  | { type: 'ReplayEnd' }
  | { type: 'Exit'; exit: ExitStatus }
  | { type: 'Detached'; refusal: string | null }
  | { type: 'Close' }
  | { type: 'Reopen' }

export const SESSION_INITIAL: SessionState = { kind: 'Opening' }
export const SESSION_STATES: readonly SessionStateKind[] = ['Opening', 'Running', 'Replaying', 'Exited', 'Closed', 'Refused']
export const SESSION_EVENTS: readonly SessionEvent['type'][] = ['Opened', 'Refuse', 'ReplayBegin', 'ReplayBytes', 'ReplayEnd', 'Exit', 'Detached', 'Close', 'Reopen']

const EDGES = {
  Opening: { Opened: 'Running', Refuse: 'Refused', Close: 'Closed' },
  Running: { ReplayBegin: 'Replaying', Exit: 'Exited', Detached: 'Closed', Close: 'Closed' },
  Replaying: { ReplayBytes: 'Replaying', ReplayEnd: 'Running', Exit: 'Exited', Detached: 'Closed', Close: 'Closed' },
  Exited: { Reopen: 'Opening' },
  Closed: { Reopen: 'Opening' },
  Refused: { Reopen: 'Opening' },
} as const

const stats = (s: SessionState): ReplayStats => ('dropped' in s ? { dropped: s.dropped, bytes: s.bytes } : { dropped: 0, bytes: 0 })

/** The one reducer. An illegal pair keeps the state and refuses `TERMINAL_PANEL_STATE_ILLEGAL`. */
export function sessionReduce(state: SessionState, event: SessionEvent): Reduced<SessionState> {
  return step<SessionState, SessionEvent>('terminal', 'TERMINAL_PANEL_STATE_ILLEGAL', EDGES, state, event, (to, from, ev) => {
    const s = stats(from)
    switch (to) {
      case 'Opening':
        return { kind: 'Opening' }
      case 'Running':
        return { kind: 'Running', ...(ev.type === 'Opened' ? { dropped: 0, bytes: 0 } : s) }
      case 'Replaying':
        return ev.type === 'ReplayBegin' ? { kind: 'Replaying', dropped: ev.dropped, bytes: 0 } : { kind: 'Replaying', dropped: s.dropped, bytes: s.bytes + (ev.type === 'ReplayBytes' ? ev.bytes : 0) }
      case 'Exited':
        return { kind: 'Exited', exit: ev.type === 'Exit' ? ev.exit : { kind: 'code', value: 0 }, ...s }
      case 'Closed':
        return { kind: 'Closed', refusal: ev.type === 'Detached' ? ev.refusal : null, ...s }
      default:
        return { kind: 'Refused', refusal: ev.type === 'Refuse' ? ev.refusal : 'TERMINAL_LIMIT' }
    }
  })
}

export function sessionEdges(): [SessionStateKind, SessionEvent['type'], SessionStateKind][] {
  return edgeList<SessionStateKind, SessionEvent['type']>(EDGES)
}
