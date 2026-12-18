# IDE-EDITOR — Data model

Governing spec: [spec.md](spec.md). Rows: [requirements.md](requirements.md).

## Entities

The editor holds client state only. It reads and writes the closed records of `IDE-PACKAGE-R002.1` and adds the records below.

| Entity | Fields | Held in |
|---|---|---|
| `BufferState` | `path`, `revision`, `state` (buffer machine), `dirty_since`, `language_id`, `eol`, `encoding` | memory per open file |
| `HunkView` | `hunk_id`, `draft_id`, `file`, `state` (hunk machine), `base_revision` | memory per draft |
| `OfflineRecord` | `schema_version`, `workspace_id`, `base_revisions`, `edits`, `queued_ops`, `bytes` | shell durable store, cap 200 MiB |
| `LayoutRecord` | `schema_version`, `workspace_id`, `panel_sizes`, `open_paths`, `keymap_profile` | shell durable store; no file text |
| `KeyRowLayout` | `schema_version`, `keys` (at most 24) | shell durable store |
| `DebugState` | `state` (Idle, Starting, Running, Stopped, Ended), `session_id` | memory per session |

Relations: one `BufferState` per open path; one `HunkView` per `Hunk` of a `DraftChangeset`; one `OfflineRecord` and one `LayoutRecord` per workspace. The `DebugState` machine has an edge test for each edge. It has no lifecycle tag, because it is internal to `IDE-EDITOR-R002.3`.

Secret-bearing fields: none of these records holds a token or secret content. `OfflineRecord.edits` omits the text of secret-looking paths and keeps the path only.

## State machine: buffer

Lifecycle: `buffer`, row `IDE-EDITOR-R001.1`. One reducer `bufferReduce` in `src/ide/buffer/buffer-machine.ts`. The state is data: `Dirty`, `Saving` and `Conflict` carry `since` (the time of the first unsaved edit); `Saving` carries `edited` (a person typed during the save, so the save ends in Dirty).

| From | Event | To |
|---|---|---|
| Clean | Edit | Dirty |
| Clean | ExternalChange | Reloading |
| Clean | Close | Closed |
| Dirty | Edit | Dirty |
| Dirty | Save | Saving |
| Dirty | ExternalChange | Conflict |
| Dirty | Discard | Closed |
| Saving | Edit | Saving |
| Saving | SaveOk | Clean |
| Saving | SaveOkWithNewEdits | Dirty |
| Saving | SaveConflict | Conflict |
| Saving | SaveFailed | Dirty |
| Reloading | ReloadDone | Clean |
| Reloading | ReloadFailed | Dirty |
| Conflict | MergeResolved | Dirty |
| Conflict | TakeTheirs | Reloading |
| Conflict | Discard | Closed |

Initial: Clean
Terminal: Closed
Refusal: BUFFER_STATE_ILLEGAL for an illegal pair. FILE_CONFLICT is the door's answer to a save with a stale `if_match`; it is the input of the SaveConflict event, not a refusal of the machine.
Illegal pairs: Clean+Save, Clean+Discard, Clean+SaveOk, Clean+SaveOkWithNewEdits, Clean+SaveConflict, Clean+SaveFailed, Clean+ReloadDone, Clean+ReloadFailed, Clean+MergeResolved, Clean+TakeTheirs, Dirty+Close, Dirty+SaveOk, Dirty+SaveOkWithNewEdits, Dirty+SaveConflict, Dirty+SaveFailed, Dirty+ReloadDone, Dirty+ReloadFailed, Dirty+MergeResolved, Dirty+TakeTheirs, Reloading+Edit, Reloading+ExternalChange, Reloading+Close, Reloading+Save, Reloading+Discard, Reloading+SaveOk, Reloading+SaveOkWithNewEdits, Reloading+SaveConflict, Reloading+SaveFailed, Reloading+MergeResolved, Reloading+TakeTheirs, Closed+Edit, Closed+ExternalChange, Closed+Close, Closed+Save, Closed+Discard, Closed+SaveOk, Closed+SaveOkWithNewEdits, Closed+SaveConflict, Closed+SaveFailed, Closed+ReloadDone, Closed+ReloadFailed, Closed+MergeResolved, Closed+TakeTheirs, Saving+ExternalChange, Saving+Close, Saving+Save, Saving+Discard, Saving+ReloadDone, Saving+ReloadFailed, Saving+MergeResolved, Saving+TakeTheirs, Conflict+Edit, Conflict+ExternalChange, Conflict+Close, Conflict+Save, Conflict+SaveOk, Conflict+SaveOkWithNewEdits, Conflict+SaveConflict, Conflict+SaveFailed, Conflict+ReloadDone, Conflict+ReloadFailed.

## State machine: terminal

Lifecycle: `terminal`, row `IDE-EDITOR-R001.7`. One reducer `sessionReduce` in `src/ide/terminal/session-machine.ts` takes the state (a discriminated union on `kind`) and an event and returns the next state or a refusal. The state is a serializable value: `Replaying`, `Running`, `Exited` and `Closed` carry the replay statistics (`dropped`, `bytes`), `Exited` carries the exit status, `Closed` and `Refused` carry the refusal code.

| From | Event | To |
|---|---|---|
| Opening | Opened | Running |
| Opening | Refuse | Refused |
| Opening | Close | Closed |
| Running | ReplayBegin | Replaying |
| Running | Exit | Exited |
| Running | Detached | Closed |
| Running | Close | Closed |
| Replaying | ReplayBytes | Replaying |
| Replaying | ReplayEnd | Running |
| Replaying | Exit | Exited |
| Replaying | Detached | Closed |
| Replaying | Close | Closed |
| Exited | Reopen | Opening |
| Closed | Reopen | Opening |
| Refused | Reopen | Opening |

Initial: Opening
Terminal: none (a closed, exited or refused terminal reopens by reattaching; the machine lives while the tab does)
Refusal: TERMINAL_LIMIT (the ninth terminal), TERMINAL_ELEVATION_REQUIRED, CAPABILITY_ABSENT and WORKSPACE_FORBIDDEN from the door at open. An illegal pair keeps the state and refuses `TERMINAL_PANEL_STATE_ILLEGAL` (the terminal panel session; `TERMINAL_STATE_ILLEGAL` is the host terminal's).

## State machine: directory

Lifecycle: `directory`, row `IDE-EDITOR-R001.6`. One reducer `dirReduce` in `src/ide/workbench/dir-machine.ts`. The state is data: `Partial` and `LoadingMore` carry the cursor of the next page, `Failed` carries the refusal code. Whether a directory is open in the tree is a view setting, not a lifecycle.

| From | Event | To |
|---|---|---|
| Unloaded | Fetch | Loading |
| Loading | PageOk | Partial |
| Loading | PageLast | Complete |
| Loading | PageFailed | Failed |
| Partial | Fetch | LoadingMore |
| Partial | Rescan | Unloaded |
| LoadingMore | PageOk | Partial |
| LoadingMore | PageLast | Complete |
| LoadingMore | PageFailed | Partial |
| Complete | Rescan | Unloaded |
| Failed | Fetch | Loading |
| Failed | Rescan | Unloaded |

Initial: Unloaded
Terminal: none
Refusal: an illegal pair keeps the state and refuses `DIRECTORY_STATE_ILLEGAL`. A page that fails shows the worded state of the door's refusal and keeps the pages already shown.

## State machine: confirm

Lifecycle: `confirm`, row `IDE-EDITOR-R007`. One reducer `confirmReduce` in `src/ide/workbench/confirm-machine.ts`: one plan-confirmed write waiting for a person. The state carries the question id.

| From | Event | To |
|---|---|---|
| Asked | Approve | Approved |
| Asked | Decline | Declined |
| Asked | Dispose | Cancelled |

Initial: Asked
Terminal: Approved
Refusal: an answer to a question already answered keeps the state and refuses `CONFIRM_STATE_ILLEGAL`.

## State machine: context

Lifecycle: `context`, row `IDE-EDITOR-R004.1`. One reducer `contextReduce` in `src/ide/context-machine.ts`: the debounced publisher of the workspace context. The state carries the digest of the last published context and the time the next publish is due.

| From | Event | To |
|---|---|---|
| Idle | Changed | Pending |
| Idle | Published | Idle |
| Idle | Dispose | Disposed |
| Pending | Changed | Pending |
| Pending | Published | Idle |
| Pending | Dispose | Disposed |

Initial: Idle
Terminal: Disposed
Refusal: a change or publish after dispose keeps the state and refuses `CONTEXT_STATE_ILLEGAL`.

## State machine: hunk

Lifecycle: `hunk`, row `IDE-EDITOR-R007`. Not built in this slice: the review view is a later slice, and the reducer arrives with its caller.

| From | Event | To |
|---|---|---|
| Proposed | Accept | Accepted |
| Proposed | Reject | Rejected |
| Proposed | BaseMoved | Stale |
| Accepted | ApplyOk | Applied |
| Accepted | ApplyStale | Stale |
| Stale | Refresh | Proposed |
| Stale | Reject | Rejected |
| Rejected | Reopen | Proposed |

Initial: Proposed
Terminal: Applied
Refusal: HUNK_STATE_ILLEGAL for an illegal pair. HUNK_STALE is the outcome of an apply on a moved base (the ApplyStale event).
Illegal pairs: Proposed+ApplyOk, Proposed+ApplyStale, Proposed+Refresh, Proposed+Reopen, Accepted+Accept, Accepted+Reject, Accepted+BaseMoved, Accepted+Refresh, Accepted+Reopen, Rejected+Accept, Rejected+Reject, Rejected+BaseMoved, Rejected+ApplyOk, Rejected+ApplyStale, Rejected+Refresh, Stale+Accept, Stale+BaseMoved, Stale+ApplyOk, Stale+ApplyStale, Stale+Reopen, Applied+Accept, Applied+Reject, Applied+BaseMoved, Applied+ApplyOk, Applied+ApplyStale, Applied+Refresh, Applied+Reopen.

## State machine: offline

Lifecycle: `offline`, row `IDE-EDITOR-R006`. One reducer `connectionReduce` in `src/ide/connection-machine.ts`; the workbench drives it from the host's `connection.update`. The state carries `edits`, the count of edits made while offline. The offline store is a later slice, so in this build a restored link syncs nothing and the machine passes Syncing to Online at once; `SyncOverlap` has no caller yet.

| From | Event | To |
|---|---|---|
| Online | ConnectionLost | Offline |
| Offline | Edit | Offline |
| Offline | ConnectionRestored | Syncing |
| Syncing | SyncOk | Online |
| Syncing | SyncOverlap | Conflicted |
| Syncing | ConnectionLost | Offline |
| Conflicted | Resolved | Online |
| Conflicted | ConnectionLost | Conflicted |

Initial: Online
Terminal: none (the machine lives while the workspace is open)
Refusal: OFFLINE_STATE_ILLEGAL for an illegal pair. OFFLINE_CONFLICT is the outcome of a sync that overlaps a remote change (the SyncOverlap event).
Illegal pairs: Online+Edit, Online+ConnectionRestored, Online+SyncOk, Online+SyncOverlap, Online+Resolved, Offline+ConnectionLost, Offline+SyncOk, Offline+SyncOverlap, Offline+Resolved, Syncing+Edit, Syncing+ConnectionRestored, Syncing+Resolved, Conflicted+Edit, Conflicted+ConnectionRestored, Conflicted+SyncOk, Conflicted+SyncOverlap.
