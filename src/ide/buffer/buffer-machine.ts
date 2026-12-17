/** `Lifecycle: buffer` (IDE-EDITOR-R001.1, data-model.md). One transition function. */
export type BufferState = 'Clean' | 'Dirty' | 'Saving' | 'Reloading' | 'Conflict' | 'Closed'
export type BufferEvent =
  | 'Edit'
  | 'ExternalChange'
  | 'Close'
  | 'Save'
  | 'Discard'
  | 'SaveOk'
  | 'SaveOkWithNewEdits'
  | 'SaveConflict'
  | 'SaveFailed'
  | 'ReloadDone'
  | 'ReloadFailed'
  | 'MergeResolved'
  | 'TakeTheirs'

export const BUFFER_STATES: readonly BufferState[] = ['Clean', 'Dirty', 'Saving', 'Reloading', 'Conflict', 'Closed']
export const BUFFER_EVENTS: readonly BufferEvent[] = [
  'Edit',
  'ExternalChange',
  'Close',
  'Save',
  'Discard',
  'SaveOk',
  'SaveOkWithNewEdits',
  'SaveConflict',
  'SaveFailed',
  'ReloadDone',
  'ReloadFailed',
  'MergeResolved',
  'TakeTheirs',
]

export const BUFFER_INITIAL: BufferState = 'Clean'
export const BUFFER_TERMINAL: BufferState = 'Closed'

const EDGES: Record<BufferState, Partial<Record<BufferEvent, BufferState>>> = {
  Clean: { Edit: 'Dirty', ExternalChange: 'Reloading', Close: 'Closed' },
  Dirty: { Edit: 'Dirty', Save: 'Saving', ExternalChange: 'Conflict', Discard: 'Closed' },
  Saving: { Edit: 'Saving', SaveOk: 'Clean', SaveOkWithNewEdits: 'Dirty', SaveConflict: 'Conflict', SaveFailed: 'Dirty' },
  Reloading: { ReloadDone: 'Clean', ReloadFailed: 'Dirty' },
  Conflict: { MergeResolved: 'Dirty', TakeTheirs: 'Reloading', Discard: 'Closed' },
  Closed: {},
}

export type BufferTransition = { ok: true; state: BufferState } | { ok: false; state: BufferState }

/** The next state; an illegal pair keeps the state. */
export function bufferTransition(state: BufferState, event: BufferEvent): BufferTransition {
  const next = EDGES[state][event]
  return next ? { ok: true, state: next } : { ok: false, state }
}

export function bufferEdges(): [BufferState, BufferEvent, BufferState][] {
  return BUFFER_STATES.flatMap((from) => Object.entries(EDGES[from]).map(([ev, to]) => [from, ev as BufferEvent, to!] as [BufferState, BufferEvent, BufferState]))
}
