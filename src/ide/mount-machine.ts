import { edgeList, step, type Reduced } from '../source/machine'

/** `Lifecycle: mount` (IDE-PACKAGE-R001, specs/package/data-model.md). The handle `mountIde` returns. */
export type MountKind = 'Opening' | 'Resolved' | 'Ready' | 'Refused' | 'Disposed'

export type MountState =
  | { kind: 'Opening' }
  | { kind: 'Resolved'; workspace_id: string }
  | { kind: 'Ready'; workspace_id: string }
  /** `workspace_id` is null when the workspace itself was refused. */
  | { kind: 'Refused'; workspace_id: string | null; code: string; message: string }
  | { kind: 'Disposed' }

export type MountEvent =
  | { type: 'WorkspaceResolved'; workspace_id: string }
  | { type: 'WorkbenchStarted' }
  | { type: 'Refuse'; code: string; message: string }
  | { type: 'Dispose' }

export const MOUNT_INITIAL: MountState = { kind: 'Opening' }
export const MOUNT_STATES: readonly MountKind[] = ['Opening', 'Resolved', 'Ready', 'Refused', 'Disposed']
export const MOUNT_EVENTS: readonly MountEvent['type'][] = ['WorkspaceResolved', 'WorkbenchStarted', 'Refuse', 'Dispose']

const EDGES = {
  Opening: { WorkspaceResolved: 'Resolved', Refuse: 'Refused', Dispose: 'Disposed' },
  Resolved: { WorkbenchStarted: 'Ready', Refuse: 'Refused', Dispose: 'Disposed' },
  Ready: { Dispose: 'Disposed' },
  Refused: { Dispose: 'Disposed' },
  Disposed: {},
} as const

/** The one reducer. An illegal pair keeps the state and refuses `WORKSPACE_STATE_ILLEGAL`. */
export function mountReduce(state: MountState, event: MountEvent): Reduced<MountState> {
  return step<MountState, MountEvent>('mount', 'WORKSPACE_STATE_ILLEGAL', EDGES, state, event, (to, from, ev) => {
    switch (to) {
      case 'Resolved':
        return { kind: 'Resolved', workspace_id: ev.type === 'WorkspaceResolved' ? ev.workspace_id : '' }
      case 'Ready':
        return { kind: 'Ready', workspace_id: 'workspace_id' in from && from.workspace_id ? from.workspace_id : '' }
      case 'Refused':
        return { kind: 'Refused', workspace_id: 'workspace_id' in from ? from.workspace_id : null, code: ev.type === 'Refuse' ? ev.code : '', message: ev.type === 'Refuse' ? ev.message : '' }
      case 'Disposed':
        return { kind: 'Disposed' }
      default:
        return { kind: 'Opening' }
    }
  })
}

export function mountEdges(): [MountKind, MountEvent['type'], MountKind][] {
  return edgeList<MountKind, MountEvent['type']>(EDGES)
}
