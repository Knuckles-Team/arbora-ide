# Seam: context publishing

The editor publishes a bounded snapshot of its state to the door. The assistant reads the snapshot with `workspace.context.get`.

Provider: arbora ARBORA-OPS-R996.5
Consumer: arbora-ide IDE-EDITOR-R004.1

## Wire shape

The editor calls `workspace.context.set` with one `WorkspaceContext` record, at most once per 250 ms.

| Field | Type | Bound |
|---|---|---|
| `schema_version` | integer | one known major, 1 |
| `workspace_id` | string | required |
| `active_file` | path, `{ "withheld": true }` or null | null when no file is active; the closed marker `{ "withheld": true }` for a secret-looking path, never null and never the name |
| `selection` | text, range or null | text 8 KiB at most |
| `cursor` | line and column | required with `active_file` |
| `dirty` | boolean | required |
| `open_files` | list of paths | 200 entries at most |
| `diagnostics_count` | `errors`, `warnings`, `info` | required |
| `trust` | `Untrusted` or `Trusted` | required |
| `task_status` | list of task states | 20 entries at most |
| `digest` | text | SHA-256 of the other fields; the agent request carries it |

The whole record stays at 16 KiB or less. The door stores the record for 60 s. It answers `workspace.context.get` to the person and to agents with the same rights.

## Refusal codes

- `CONTEXT_TOO_LARGE`: the record exceeds 16 KiB. The editor drops the selection text, then the open file list, and sends again once.
- `CONTEXT_WITHHELD`: a field names a secret-looking path. The door answers with the path marked `{ "withheld": true }` and no content. The editor sends the same marker for a secret-looking active file, and drops secret-looking paths from `open_files`.
- `WORKSPACE_FORBIDDEN`: the caller lacks `workspace:write`.
- `WORKSPACE_NOT_FOUND`: the workspace belongs to another tenant or does not exist.

## Authoritative types

`WorkspaceContext` is a closed record of the source contract (`IDE-PACKAGE-R002.1`, `src/source/records.ts`, planned). Secrets: the editor withholds secret-looking paths before it sends. The door redacts again with the shared rules. No log holds the record.

## Test vectors

`tests/ide/vectors/context.json` (planned) holds a full record, an oversize record, and a record with a withheld path. `tests/ide/context.test.ts` (planned) and the door tests of `ARBORA-OPS-R996.5` read the same file.
