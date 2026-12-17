# Seam: files, watch and checks

The editor lists, reads and writes files, follows directory changes and reads check results. The workspace host owns the file model and the check records.

Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-HOST-R002.1
Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-HOST-R002.2
Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-HOST-R002.4
Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-HOST-R003.1
Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-HOST-R004.2
Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-HOST-R008.1
Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-PROCESSES-R004.3
Provider: arbora ARBORA-OPS-R995.1
Consumer: arbora-ide IDE-EDITOR-R001.1
Consumer: arbora-ide IDE-EDITOR-R001.6
Consumer: arbora-ide IDE-EDITOR-R002.2
Consumer: arbora-ide IDE-EDITOR-R002.4
Consumer: arbora-ide IDE-EDITOR-R007.3

## Wire shape

| Operation or channel | Params | Answer |
|---|---|---|
| `workspace.files.list` | `workspace_id`, `path`, `cursor` | `FileEntry` page of 1000 entries and a `next_cursor` |
| `workspace.files.read` | `workspace_id`, `path`, `offset`, `length` | `FileRead` of `IDE-PACKAGE-R002.1`: `content`, `encoding`, `rev`, `binary`, `next_offset` |
| `workspace.files.write` | `workspace_id`, `path`, `content`, `if_match` revision, `idempotency_key` | `FileWriteResult` with the new `rev` |
| `workspace.search.text` | `workspace_id`, `query`, `regex`, `case`, `globs` | a page of 200 matches; the stream ends at 10000 matches or 5 s |
| `workspace.checks.list` | `workspace_id`, optional `kind` | `CheckRun` records of kind `gate`, `task` or `test`, with results |
| channel `watch` | `workspace_id`, one open directory | events coalesced over 50 ms, with a sequence number |

The editor opens one `watch` channel per open directory and closes it on collapse. It never watches the whole tree. A write that carries a stale revision returns `FILE_CONFLICT`. A file over 10 MiB reads by range only, and the editor opens it read-only and virtualized. A read over 100 MiB returns `FILE_TOO_LARGE`. The first page of a 100000-entry directory takes 300 ms or less at the host.

## Refusal codes

- `FILE_CONFLICT`: the revision is stale. The answer carries the current `rev`.
- `FILE_NOT_FOUND`: the path does not exist.
- `PATH_ESCAPE`: the path leaves the workspace root.
- `FILE_TOO_LARGE`: the file exceeds 100 MiB.
- `SEARCH_LIMIT`: the search reached 10000 matches or 5 s.
- `WATCH_OVERFLOW`: events were dropped. The host sends a rescan event and the editor lists the directory again.
- `WORKSPACE_NOT_FOUND` and `WORKSPACE_FORBIDDEN`: the workspace is missing, belongs to another tenant, or the caller lacks the scope.

## Authoritative types

`FileEntry`, `FileRead`, `FileWriteResult` and `CheckRun` are closed records of the source contract (`IDE-PACKAGE-R002.1`, `src/source/records.ts`, planned). Secrets: file bytes cross the seam. The editor stores no bytes of a secret-looking path outside the open buffer. The host never returns a secret value in a record or an error.

## Test vectors

`tests/ide/vectors/files.json` and `tests/ide/vectors/watch.jsonl` (planned) hold a paged listing, a conflict write and an oversize read. They also hold a watch overflow and a check run list. The host conformance tests of the provider rows and the editor tests of the consumer rows read the same files.
