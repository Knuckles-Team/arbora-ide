# Seam: changeset review

The editor reads a draft changeset, shows its impact, and sends the chosen hunks to the engine through the door. The engine builds one changeset from the chosen hunks.

Provider: medulla MEDULLA-SCM-R020.2
Provider: medulla MEDULLA-SCM-R020.3
Provider: arbora ARBORA-OPS-R995.1
Consumer: arbora-ide IDE-EDITOR-R003.1
Consumer: arbora-ide IDE-EDITOR-R003.2
Consumer: arbora-ide IDE-EDITOR-R003.4
Consumer: arbora-ide IDE-EDITOR-R006.2

## Wire shape

The editor calls served operations of the door with `invoke(op, params)`. Each answer is one closed record with `schema_version`.

| Operation | Params | Answer |
|---|---|---|
| `workspace.changeset.get` | `workspace_id`, `draft_id` | `DraftChangeset`: `draft_id`, `base_revision`, `author` (principal and kind `person` or `agent_run`), `reason`, `spec_rows`, `hunks` |
| `workspace.changeset.impact` | `workspace_id`, `draft_id` | callers, covering tests, spec rows touched and the selected gates; the engine runs no gate |
| `workspace.changeset.propose` | `workspace_id`, `base_revision`, `files` (path, hunks), `reason`, idempotency key | `DraftChangeset` with kind `person` for a person draft |
| `workspace.changeset.accept_hunks` | `workspace_id`, `draft_id`, `hunk_ids`, `draft_revision` | first a preview with `plan_ref`; after resend with `plan_ref` and `execute=true`, the applied changeset id and the remaining hunks |
| `workspace.changeset.discard` | `workspace_id`, `draft_id` | the discarded draft |

A `Hunk` holds `hunk_id`, `path`, `old_range`, `new_range`, `lines`, `state` and `base_revision`. A draft holds at most 200 files. The editor sends at most one accept request per user action.

## Refusal codes

- `HUNK_STALE`: the base moved under a chosen hunk. The engine returns the refreshed hunks. The remaining hunks stay Proposed.
- `DRAFT_NOT_FOUND`: the draft id is unknown or belongs to another tenant.
- `DRAFT_STATE_ILLEGAL`: the draft is already Accepted, Discarded or Stale for the requested step.
- `FILE_CONFLICT`: a line merge finds overlapping changes in a person draft.
- `WORKSPACE_FORBIDDEN`: the caller lacks `workspace:write`.

The editor shows one worded state for each code and never retries an accept on its own.

## Authoritative types

`DraftChangeset` and `Hunk` are closed records of the source contract (`IDE-PACKAGE-R002.1`, `src/source/records.ts`, planned). The engine owns the record shape (`MEDULLA-SCM-R020.1`). Secrets: the records carry paths and line text. The door redacts secret-bearing fields by default, and the editor shows only the path and counts for a secret-looking path.

## Test vectors

`tests/ide/vectors/changeset-review.json` (planned) holds a three-file draft, an accept preview, an accept result and a `HUNK_STALE` answer. The editor tests in `tests/ide/review.test.ts` (planned) and the door tests of `ARBORA-OPS-R995.1` read the same file.
