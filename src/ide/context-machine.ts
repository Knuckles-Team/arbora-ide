import { edgeList, step, type Reduced } from '../source/machine'

/** `Lifecycle: context` (IDE-EDITOR-R004.1, specs/editor/data-model.md). The debounced publisher of the workspace context. */
export type ContextKind = 'Idle' | 'Pending' | 'Disposed'

/** `last` is the digest of the last published context; `due` the clock time of the next publish. */
export type ContextState = { kind: 'Idle'; last: string } | { kind: 'Pending'; last: string; due: number } | { kind: 'Disposed' }

export type ContextEvent = { type: 'Changed'; due: number } | { type: 'Published'; digest: string } | { type: 'Dispose' }

export const CONTEXT_INITIAL: ContextState = { kind: 'Idle', last: '' }
export const CONTEXT_STATES: readonly ContextKind[] = ['Idle', 'Pending', 'Disposed']
export const CONTEXT_EVENTS: readonly ContextEvent['type'][] = ['Changed', 'Published', 'Dispose']

const EDGES = {
  Idle: { Changed: 'Pending', Published: 'Idle', Dispose: 'Disposed' },
  Pending: { Changed: 'Pending', Published: 'Idle', Dispose: 'Disposed' },
  Disposed: {},
} as const

/** The one reducer. A change or publish after dispose is refused with `CONTEXT_STATE_ILLEGAL`. */
export function contextReduce(state: ContextState, event: ContextEvent): Reduced<ContextState> {
  return step<ContextState, ContextEvent>('context', 'CONTEXT_STATE_ILLEGAL', EDGES, state, event, (to, from, ev) => {
    const last = 'last' in from ? from.last : ''
    if (to === 'Disposed') return { kind: 'Disposed' }
    if (to === 'Pending') return { kind: 'Pending', last, due: ev.type === 'Changed' ? ev.due : 0 }
    return { kind: 'Idle', last: ev.type === 'Published' ? ev.digest : last }
  })
}

export function contextEdges(): [ContextKind, ContextEvent['type'], ContextKind][] {
  return edgeList<ContextKind, ContextEvent['type']>(EDGES)
}
