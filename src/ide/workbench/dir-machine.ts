import { edgeList, step, type Reduced } from '../../source/machine'

/** `Lifecycle: directory` (IDE-EDITOR-R001.6, specs/editor/data-model.md). The paged listing of one directory in the tree. */
export type DirKind = 'Unloaded' | 'Loading' | 'Partial' | 'LoadingMore' | 'Complete' | 'Failed'

export type DirState =
  | { kind: 'Unloaded' }
  | { kind: 'Loading' }
  /** `cursor` asks for the next page. */
  | { kind: 'Partial'; cursor: string }
  | { kind: 'LoadingMore'; cursor: string }
  | { kind: 'Complete' }
  | { kind: 'Failed'; refusal: string }

export type DirEvent =
  | { type: 'Fetch' }
  | { type: 'PageOk'; cursor: string }
  | { type: 'PageLast' }
  | { type: 'PageFailed'; refusal: string }
  | { type: 'Rescan' }

export const DIR_INITIAL: DirState = { kind: 'Unloaded' }
export const DIR_STATES: readonly DirKind[] = ['Unloaded', 'Loading', 'Partial', 'LoadingMore', 'Complete', 'Failed']
export const DIR_EVENTS: readonly DirEvent['type'][] = ['Fetch', 'PageOk', 'PageLast', 'PageFailed', 'Rescan']

const EDGES = {
  Unloaded: { Fetch: 'Loading' },
  Loading: { PageOk: 'Partial', PageLast: 'Complete', PageFailed: 'Failed' },
  Partial: { Fetch: 'LoadingMore', Rescan: 'Unloaded' },
  LoadingMore: { PageOk: 'Partial', PageLast: 'Complete', PageFailed: 'Partial' },
  Complete: { Rescan: 'Unloaded' },
  Failed: { Fetch: 'Loading', Rescan: 'Unloaded' },
} as const

/** The one reducer. An illegal pair keeps the state and refuses `WORKSPACE_STATE_ILLEGAL`. */
export function dirReduce(state: DirState, event: DirEvent): Reduced<DirState> {
  return step<DirState, DirEvent>('directory', 'WORKSPACE_STATE_ILLEGAL', EDGES, state, event, (to, from, ev) => {
    const cursor = 'cursor' in from ? from.cursor : ev.type === 'PageOk' ? ev.cursor : ''
    switch (to) {
      case 'Unloaded':
        return { kind: 'Unloaded' }
      case 'Loading':
        return { kind: 'Loading' }
      case 'Partial':
        return { kind: 'Partial', cursor: ev.type === 'PageOk' ? ev.cursor : cursor }
      case 'LoadingMore':
        return { kind: 'LoadingMore', cursor }
      case 'Complete':
        return { kind: 'Complete' }
      default:
        return { kind: 'Failed', refusal: ev.type === 'PageFailed' ? ev.refusal : '' }
    }
  })
}

export function dirEdges(): [DirKind, DirEvent['type'], DirKind][] {
  return edgeList<DirKind, DirEvent['type']>(EDGES)
}
