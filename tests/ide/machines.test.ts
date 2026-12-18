import { bufferReduce, type BufferEvent, type BufferState } from '../../src/ide/buffer/buffer-machine'
import { sessionReduce, type SessionEvent, type SessionState } from '../../src/ide/terminal/session-machine'
import { describeMachine } from '../support-machine'

// spec: IDE-EDITOR-R001.1
describeMachine<BufferState, BufferEvent>('buffer', {
  doc: 'specs/editor/data-model.md',
  heading: 'buffer',
  refusal: 'BUFFER_STATE_ILLEGAL',
  reduce: bufferReduce,
  state: (kind) => {
    switch (kind) {
      case 'Dirty':
      case 'Conflict':
        return { kind, since: 100 }
      case 'Saving':
        return { kind, since: 100, edited: false }
      default:
        return { kind } as BufferState
    }
  },
  event: (type) => (['Edit', 'ExternalChange', 'SaveOkWithNewEdits', 'ReloadFailed'].includes(type) ? ({ type, at: 200 } as BufferEvent) : ({ type } as BufferEvent)),
})


// spec: IDE-EDITOR-R001.7
describeMachine<SessionState, SessionEvent>('terminal', {
  doc: 'specs/editor/data-model.md',
  heading: 'terminal',
  refusal: 'TERMINAL_PANEL_STATE_ILLEGAL',
  reduce: sessionReduce,
  state: (kind) => {
    switch (kind) {
      case 'Opening':
        return { kind }
      case 'Refused':
        return { kind, refusal: 'TERMINAL_LIMIT' }
      case 'Exited':
        return { kind, exit: { kind: 'code', value: 0 }, dropped: 1, bytes: 2 }
      case 'Closed':
        return { kind, refusal: null, dropped: 1, bytes: 2 }
      default:
        return { kind, dropped: 1, bytes: 2 } as SessionState
    }
  },
  event: (type) => {
    switch (type) {
      case 'Refuse':
        return { type, refusal: 'TERMINAL_LIMIT' }
      case 'ReplayBegin':
        return { type, dropped: 7 }
      case 'ReplayBytes':
        return { type, bytes: 5 }
      case 'Exit':
        return { type, exit: { kind: 'signal', value: 9 } }
      case 'Detached':
        return { type, refusal: null }
      default:
        return { type } as SessionEvent
    }
  },
})

import { connectionReduce, type ConnectionEvent, type ConnectionMachineState } from '../../src/ide/connection-machine'
import { mountReduce, type MountEvent, type MountState } from '../../src/ide/mount-machine'
import { contextReduce, type ContextEvent, type ContextState } from '../../src/ide/context-machine'
import { confirmReduce, type ConfirmEvent, type ConfirmState } from '../../src/ide/workbench/confirm-machine'
import { dirReduce, type DirEvent, type DirState } from '../../src/ide/workbench/dir-machine'

// spec: IDE-EDITOR-R006
describeMachine<ConnectionMachineState, ConnectionEvent>('offline', {
  doc: 'specs/editor/data-model.md',
  heading: 'offline',
  refusal: 'OFFLINE_STATE_ILLEGAL',
  reduce: connectionReduce,
  state: (kind) => (kind === 'Online' ? { kind } : ({ kind, edits: 2 } as ConnectionMachineState)),
  event: (type) => ({ type }) as ConnectionEvent,
})

// spec: IDE-PACKAGE-R001
describeMachine<MountState, MountEvent>('mount', {
  doc: 'specs/package/data-model.md',
  heading: 'mount',
  refusal: 'MOUNT_STATE_ILLEGAL',
  reduce: mountReduce,
  state: (kind) => {
    switch (kind) {
      case 'Opening':
      case 'Disposed':
        return { kind }
      case 'Refused':
        return { kind, workspace_id: 'ws-1', code: 'WORKSPACE_NOT_FOUND', message: 'm' }
      default:
        return { kind, workspace_id: 'ws-1' } as MountState
    }
  },
  event: (type) => {
    if (type === 'WorkspaceResolved') return { type, workspace_id: 'ws-1' }
    if (type === 'Refuse') return { type, code: 'WORKSPACE_NOT_FOUND', message: 'm' }
    return { type } as MountEvent
  },
})

// spec: IDE-EDITOR-R004.1
describeMachine<ContextState, ContextEvent>('context', {
  doc: 'specs/editor/data-model.md',
  heading: 'context',
  refusal: 'CONTEXT_STATE_ILLEGAL',
  reduce: contextReduce,
  state: (kind) => (kind === 'Idle' ? { kind, last: 'd1' } : kind === 'Pending' ? { kind, last: 'd1', due: 9 } : { kind: 'Disposed' }),
  event: (type) => (type === 'Changed' ? { type, due: 50 } : type === 'Published' ? { type, digest: 'd2' } : { type: 'Dispose' }),
})

// spec: IDE-EDITOR-R007
describeMachine<ConfirmState, ConfirmEvent>('confirm', {
  doc: 'specs/editor/data-model.md',
  heading: 'confirm',
  refusal: 'CONFIRM_STATE_ILLEGAL',
  reduce: confirmReduce,
  state: (kind) => (kind === 'Asked' ? { kind, id: 'c1', op: 'o', plan_ref: 'p' } : ({ kind, id: 'c1' } as ConfirmState)),
  event: (type) => ({ type }) as ConfirmEvent,
})

// spec: IDE-EDITOR-R001.6
describeMachine<DirState, DirEvent>('directory', {
  doc: 'specs/editor/data-model.md',
  heading: 'directory',
  refusal: 'DIRECTORY_STATE_ILLEGAL',
  reduce: dirReduce,
  state: (kind) => {
    switch (kind) {
      case 'Partial':
      case 'LoadingMore':
        return { kind, cursor: 'c1' }
      case 'Failed':
        return { kind, refusal: 'UNAVAILABLE_OFFLINE' }
      default:
        return { kind } as DirState
    }
  },
  event: (type) => (type === 'PageOk' ? { type, cursor: 'c2' } : type === 'PageFailed' ? { type, refusal: 'UNAVAILABLE_OFFLINE' } : ({ type } as DirEvent)),
})
