import { edgeList, step, type Reduced } from '../source/machine'

/** `Lifecycle: offline` (IDE-EDITOR-R006, specs/editor/data-model.md). One reducer, serializable state. */
export type ConnectionKind = 'Online' | 'Offline' | 'Syncing' | 'Conflicted'

export type ConnectionMachineState =
  | { kind: 'Online' }
  /** `edits` counts the edits made while offline. */
  | { kind: 'Offline'; edits: number }
  | { kind: 'Syncing'; edits: number }
  | { kind: 'Conflicted'; edits: number }

export type ConnectionEvent =
  | { type: 'ConnectionLost' }
  | { type: 'Edit' }
  | { type: 'ConnectionRestored' }
  | { type: 'SyncOk' }
  | { type: 'SyncOverlap' }
  | { type: 'Resolved' }

export const CONNECTION_INITIAL: ConnectionMachineState = { kind: 'Online' }
export const CONNECTION_STATES: readonly ConnectionKind[] = ['Online', 'Offline', 'Syncing', 'Conflicted']
export const CONNECTION_EVENTS: readonly ConnectionEvent['type'][] = ['ConnectionLost', 'Edit', 'ConnectionRestored', 'SyncOk', 'SyncOverlap', 'Resolved']

const EDGES = {
  Online: { ConnectionLost: 'Offline' },
  Offline: { Edit: 'Offline', ConnectionRestored: 'Syncing' },
  Syncing: { SyncOk: 'Online', SyncOverlap: 'Conflicted', ConnectionLost: 'Offline' },
  Conflicted: { Resolved: 'Online', ConnectionLost: 'Conflicted' },
} as const

const edits = (s: ConnectionMachineState): number => ('edits' in s ? s.edits : 0)

/** The one reducer. An illegal pair keeps the state and refuses `OFFLINE_STATE_ILLEGAL`. */
export function connectionReduce(state: ConnectionMachineState, event: ConnectionEvent): Reduced<ConnectionMachineState> {
  return step<ConnectionMachineState, ConnectionEvent>('connection', 'OFFLINE_STATE_ILLEGAL', EDGES, state, event, (to, from, ev) => {
    switch (to) {
      case 'Online':
        return { kind: 'Online' }
      case 'Offline':
        return { kind: 'Offline', edits: edits(from) + (ev.type === 'Edit' ? 1 : 0) }
      case 'Syncing':
        return { kind: 'Syncing', edits: edits(from) }
      default:
        return { kind: 'Conflicted', edits: edits(from) }
    }
  })
}

export function connectionEdges(): [ConnectionKind, ConnectionEvent['type'], ConnectionKind][] {
  return edgeList<ConnectionKind, ConnectionEvent['type']>(EDGES)
}
