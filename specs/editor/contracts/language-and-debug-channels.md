# Seam: language and debug channels

The editor talks the language server protocol and the debug adapter protocol over admitted channels. The workspace host relays the bytes to the server or the adapter.

Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-PROCESSES-R002.2
Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-PROCESSES-R003.1
Consumer: arbora-ide IDE-EDITOR-R002.1
Consumer: arbora-ide IDE-EDITOR-R002.3

## Wire shape

The editor calls `openChannel('lsp', params)` or `openChannel('dap', params)` on the source. The door admits the channel with `workspace.channel.open` and the scope `workspace:exec`. The params carry `workspace_id` and, for `lsp`, a `language_id`. For `dap` they carry the launch or attach configuration name.

A frame is one protocol message in the framing of the channel (`SCION-CONNECTOR-CONTROL-R945`). It holds a sequence number and message bytes, up to 1 MiB. The relay does not parse or change the bytes. The editor resumes after a reconnect with `resume(fromSeq)`. The host reports the server capabilities in the first frame after start. The editor hides every feature that the capabilities do not list.

The host restarts a failed server with a backoff from 1 s to 30 s. It reports each restart as a channel event. The editor re-sends the open documents after a restart.

## Refusal codes

- `TOOL_NOT_ADMITTED`: the server or adapter command is not in the host tool catalog or an admitted pack.
- `WORKSPACE_TRUST_REQUIRED`: the workspace is Untrusted. The host starts no process.
- `CHANNEL_LIMIT`: the per-principal cap of open channels is reached.
- `CHANNEL_BACKPRESSURE`: the editor is slower than the stream. The host closes the channel; the editor resumes.
- `CHANNEL_RESUME_EXPIRED`: the resume window has passed. The editor opens a new channel and re-sends the documents.
- `CAPABILITY_ABSENT`: the server lacks the capability the editor asked for.

## Authoritative types

The message types come from the published language server protocol and debug adapter protocol schemas. The `Channel` object is in the source contract (`IDE-PACKAGE-R002.2`, `src/source/source.ts`, planned). Secrets: file text crosses the channel to the server. No tool of ours logs a message body, and the host marks channel transcripts as secret-bearing.

## Test vectors

`tests/ide/vectors/lsp-session.jsonl` and `tests/ide/vectors/dap-session.jsonl` (planned) hold recorded sessions with the capability frame, a restart and an expired resume. The editor tests replay them through a fake channel. The host conformance tests of `CONN-WORKSPACE-CONNECTOR-PROCESSES-R002.2` and `R003.1` replay the same files.
