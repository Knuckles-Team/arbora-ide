# Seam: collab and presence channels

The editor joins a shared document and shows other principals. The workspace host keeps one shared document per open file and saves it with a revision check.

Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-HOST-R007.1
Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-HOST-R007.2
Consumer: arbora-ide IDE-EDITOR-R008.1
Consumer: arbora-ide IDE-EDITOR-R008.2

## Wire shape

The editor calls `openChannel('presence', params)` for cursors and `openChannel('collab', params)` for document updates. `presence` needs `workspace:read` and `collab` needs `workspace:write`. Neither needs trust. A `presence` frame holds the principal id and the principal kind (`person` or `agent`). It also holds the file path, the cursor and the selection range. The editor sends its own frame at most every 100 ms. A `collab` frame holds one binary update of the shared document type and a sequence number. A frame stays at 1 MiB or less.

The host saves a shared document to the file with the revision it holds. A save that finds a changed file returns `FILE_CONFLICT` to every editor of that document. An agent principal cannot open a `collab` channel for writing.

## Refusal codes

- `CHANNEL_LIMIT`: the per-principal cap of open channels is reached.
- `CHANNEL_MESSAGE_TOO_LARGE`: a frame exceeds 1 MiB.
- `CHANNEL_RESUME_EXPIRED`: the resume window has passed. The editor rejoins from the saved document.
- `FILE_CONFLICT`: the shared document cannot save against the changed file.
- `WORKSPACE_FORBIDDEN`: the caller lacks the scope.

## Authoritative types

The `Channel` object is in `IDE-PACKAGE-R002.2` (`src/source/source.ts`, planned). The shared document type is the CRDT part behind `src/ide/adapters/crdt.ts` (planned). Secrets: presence carries names and positions, never file text. Collab frames carry file text and the host marks them secret-bearing.

## Test vectors

`tests/ide/vectors/collab.jsonl` and `tests/ide/vectors/presence.jsonl` (planned) hold two-editor sessions with an agent join attempt and an expired resume. Both sides replay the same files.
