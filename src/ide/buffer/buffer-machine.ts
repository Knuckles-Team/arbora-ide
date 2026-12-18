import { edgeList, step, type Reduced } from '../../source/machine'

/** `Lifecycle: buffer` (IDE-EDITOR-R001.1, specs/editor/data-model.md). One reducer, serializable state. */
export type BufferStateKind = 'Clean' | 'Dirty' | 'Saving' | 'Reloading' | 'Conflict' | 'Closed'

export type BufferState =
  | { kind: 'Clean' }
  /** `since` is the clock time of the first unsaved edit (`dirty_since` of `BufferState` in the data model). */
  | { kind: 'Dirty'; since: number }
  /** `edited` is true when the person typed while the save was in flight: the save then ends in Dirty. */
  | { kind: 'Saving'; since: number; edited: boolean }
  | { kind: 'Reloading' }
  | { kind: 'Conflict'; since: number }
  | { kind: 'Closed' }

export type BufferEvent =
  | { type: 'Edit'; at: number }
  | { type: 'ExternalChange'; at: number }
  | { type: 'Close' }
  | { type: 'Save' }
  | { type: 'Discard' }
  | { type: 'SaveOk' }
  | { type: 'SaveOkWithNewEdits'; at: number }
  | { type: 'SaveConflict' }
  | { type: 'SaveFailed' }
  | { type: 'ReloadDone' }
  | { type: 'ReloadFailed'; at: number }
  | { type: 'MergeResolved' }
  | { type: 'TakeTheirs' }

export type BufferEventType = BufferEvent['type']

export const BUFFER_STATES: readonly BufferStateKind[] = ['Clean', 'Dirty', 'Saving', 'Reloading', 'Conflict', 'Closed']
export const BUFFER_EVENTS: readonly BufferEventType[] = ['Edit', 'ExternalChange', 'Close', 'Save', 'Discard', 'SaveOk', 'SaveOkWithNewEdits', 'SaveConflict', 'SaveFailed', 'ReloadDone', 'ReloadFailed', 'MergeResolved', 'TakeTheirs']

export const BUFFER_INITIAL: BufferState = { kind: 'Clean' }

const EDGES = {
  Clean: { Edit: 'Dirty', ExternalChange: 'Reloading', Close: 'Closed' },
  Dirty: { Edit: 'Dirty', Save: 'Saving', ExternalChange: 'Conflict', Discard: 'Closed' },
  Saving: { Edit: 'Saving', SaveOk: 'Clean', SaveOkWithNewEdits: 'Dirty', SaveConflict: 'Conflict', SaveFailed: 'Dirty' },
  Reloading: { ReloadDone: 'Clean', ReloadFailed: 'Dirty' },
  Conflict: { MergeResolved: 'Dirty', TakeTheirs: 'Reloading', Discard: 'Closed' },
  Closed: {},
} as const

/** The one reducer. An illegal pair keeps the state and refuses `BUFFER_STATE_ILLEGAL`. */
export function bufferReduce(state: BufferState, event: BufferEvent): Reduced<BufferState> {
  return step<BufferState, BufferEvent>('buffer', 'BUFFER_STATE_ILLEGAL', EDGES, state, event, (to, from, ev) => {
    const at = 'at' in ev ? ev.at : 0
    const since = 'since' in from ? from.since : at
    switch (to) {
      case 'Clean':
        return { kind: 'Clean' }
      case 'Dirty':
        // Editing a dirty buffer keeps the first edit time; a failed save or a resolved merge keeps it too.
        return { kind: 'Dirty', since: from.kind === 'Dirty' || from.kind === 'Saving' || from.kind === 'Conflict' ? since : at }
      case 'Saving':
        // An edit during the save marks it; the other way in (Save) starts unmarked.
        return { kind: 'Saving', since, edited: from.kind === 'Saving' }
      case 'Reloading':
        return { kind: 'Reloading' }
      case 'Conflict':
        return { kind: 'Conflict', since: 'since' in from ? from.since : at }
      default:
        return { kind: 'Closed' }
    }
  })
}

export function bufferEdges(): [BufferStateKind, BufferEventType, BufferStateKind][] {
  return edgeList<BufferStateKind, BufferEventType>(EDGES)
}
