# Seam: terminal channel

The editor draws terminals from the `terminal` channel. The workspace host owns the shell process, the pseudo terminal and the scrollback.

Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-PROCESSES-R001
Consumer: arbora-ide IDE-EDITOR-R001.7

## Wire shape

The editor calls `openChannel('terminal', params)` on the source. The params carry `workspace_id` and, for a reattach, `terminal_id`. The door admits the channel with `workspace.channel.open` and the scope `workspace:exec`. A frame is one input, output or resize message of the channel framing (`SCION-CONNECTOR-CONTROL-R945`) with a sequence number. A frame carries at most 65536 bytes. The host sends output chunks of at most 16384 bytes. A resize frame holds 1 to 1000 columns and 1 to 500 rows. A reattach receives the last 1048576 bytes between a replay-begin frame and a replay-end frame. A workspace holds at most 8 terminals.

## Refusal codes

- `WORKSPACE_TRUST_REQUIRED`: the workspace is Untrusted. The host starts no process.
- `TERMINAL_ELEVATION_REQUIRED`: a foreign workspace needs an elevation lease.
- `TERMINAL_LIMIT`: the workspace holds 8 terminals.
- `CHANNEL_LIMIT`: the per-principal cap of open channels is reached.
- `WORKSPACE_ANONYMOUS_REFUSED`: an anonymous caller asked for a channel.

## Authoritative types

The frame tags are in the data model of the workspace connector processes family. The `Channel` object is in `IDE-PACKAGE-R002.2`. Secrets: terminal bytes are secret-bearing. No tool of ours logs or traces them, and the transcript stays on the host.

## Test vectors

`tests/ide/vectors/terminal-session.jsonl` (planned) holds input, output, resize, a replay and a ninth open. The editor tests replay it through a fake channel. The host tests of `CONN-WORKSPACE-CONNECTOR-PROCESSES-R001.2` and `R001.3` read the same file.
