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

Relations: one `BufferState` per open path; one `HunkView` per `Hunk` of a `DraftChangeset`; one `OfflineRecord` and one `LayoutRecord` per workspace. The `DebugState` machine has an edge test for each of its edges and no lifecycle tag, because it is internal to `IDE-EDITOR-R002.3`.

Secret-bearing fields: none of these records holds a token or secret content. `OfflineRecord.edits` omits the text of secret-looking paths and keeps the path only.

## State machine: buffer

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
Refusal: FILE_CONFLICT
Illegal pairs: Clean+Save, Clean+Discard, Clean+SaveOk, Clean+SaveOkWithNewEdits, Clean+SaveConflict, Clean+SaveFailed, Clean+ReloadDone, Clean+ReloadFailed, Clean+MergeResolved, Clean+TakeTheirs, Dirty+Close, Dirty+SaveOk, Dirty+SaveOkWithNewEdits, Dirty+SaveConflict, Dirty+SaveFailed, Dirty+ReloadDone, Dirty+ReloadFailed, Dirty+MergeResolved, Dirty+TakeTheirs, Reloading+Edit, Reloading+ExternalChange, Reloading+Close, Reloading+Save, Reloading+Discard, Reloading+SaveOk, Reloading+SaveOkWithNewEdits, Reloading+SaveConflict, Reloading+SaveFailed, Reloading+MergeResolved, Reloading+TakeTheirs, Closed+Edit, Closed+ExternalChange, Closed+Close, Closed+Save, Closed+Discard, Closed+SaveOk, Closed+SaveOkWithNewEdits, Closed+SaveConflict, Closed+SaveFailed, Closed+ReloadDone, Closed+ReloadFailed, Closed+MergeResolved, Closed+TakeTheirs, Saving+ExternalChange, Saving+Close, Saving+Save, Saving+Discard, Saving+ReloadDone, Saving+ReloadFailed, Saving+MergeResolved, Saving+TakeTheirs, Conflict+Edit, Conflict+ExternalChange, Conflict+Close, Conflict+Save, Conflict+SaveOk, Conflict+SaveOkWithNewEdits, Conflict+SaveConflict, Conflict+SaveFailed, Conflict+ReloadDone, Conflict+ReloadFailed.

## State machine: hunk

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
Refusal: HUNK_STALE
Illegal pairs: Proposed+ApplyOk, Proposed+ApplyStale, Proposed+Refresh, Proposed+Reopen, Accepted+Accept, Accepted+Reject, Accepted+BaseMoved, Accepted+Refresh, Accepted+Reopen, Rejected+Accept, Rejected+Reject, Rejected+BaseMoved, Rejected+ApplyOk, Rejected+ApplyStale, Rejected+Refresh, Stale+Accept, Stale+BaseMoved, Stale+ApplyOk, Stale+ApplyStale, Stale+Reopen, Applied+Accept, Applied+Reject, Applied+BaseMoved, Applied+ApplyOk, Applied+ApplyStale, Applied+Refresh, Applied+Reopen.

## State machine: offline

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
Refusal: OFFLINE_CONFLICT
Illegal pairs: Online+Edit, Online+ConnectionRestored, Online+SyncOk, Online+SyncOverlap, Online+Resolved, Offline+ConnectionLost, Offline+SyncOk, Offline+SyncOverlap, Offline+Resolved, Syncing+Edit, Syncing+ConnectionRestored, Syncing+Resolved, Conflicted+Edit, Conflicted+ConnectionRestored, Conflicted+SyncOk, Conflicted+SyncOverlap.

