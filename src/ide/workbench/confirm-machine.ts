import { edgeList, step, type Reduced } from '../../source/machine'

/** `Lifecycle: confirm` (IDE-EDITOR-R007, specs/editor/data-model.md). One plan-confirmed write waiting for a person. */
export type ConfirmKind = 'Asked' | 'Approved' | 'Declined' | 'Cancelled'

export type ConfirmState = { kind: 'Asked'; id: string; op: string; plan_ref: string } | { kind: 'Approved'; id: string } | { kind: 'Declined'; id: string } | { kind: 'Cancelled'; id: string }

export type ConfirmEvent = { type: 'Approve' } | { type: 'Decline' } | { type: 'Dispose' }

export const CONFIRM_STATES: readonly ConfirmKind[] = ['Asked', 'Approved', 'Declined', 'Cancelled']
export const CONFIRM_EVENTS: readonly ConfirmEvent['type'][] = ['Approve', 'Decline', 'Dispose']

const EDGES = {
  Asked: { Approve: 'Approved', Decline: 'Declined', Dispose: 'Cancelled' },
  Approved: {},
  Declined: {},
  Cancelled: {},
} as const

/** The one reducer. An answer to a question that is already answered is refused with `CONFIRMATION_REQUIRED`: the write was not confirmed twice. */
export function confirmReduce(state: ConfirmState, event: ConfirmEvent): Reduced<ConfirmState> {
  return step<ConfirmState, ConfirmEvent>('confirm', 'CONFIRMATION_REQUIRED', EDGES, state, event, (to, from) => ({ kind: to, id: from.id }) as ConfirmState)
}

export function confirmEdges(): [ConfirmKind, ConfirmEvent['type'], ConfirmKind][] {
  return edgeList<ConfirmKind, ConfirmEvent['type']>(EDGES)
}
