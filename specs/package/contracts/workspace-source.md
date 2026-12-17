# Arbora IDE workspace source contract

Provider: arbora ARBORA-OPS-R995.1
Provider: arbora ARBORA-OPS-R995.2
Provider: arbora ARBORA-OPS-R995.4
Consumer: arbora-ide IDE-PACKAGE-R002.1
Consumer: arbora-ide IDE-PACKAGE-R002.2
Consumer: arbora-ide IDE-PACKAGE-R002.4
Consumer: arbora-ide IDE-PACKAGE-R002.5

Arbora serves typed `workspace.*` operations and one channel endpoint. `workspace.demo.get` is served for anonymous callers and has no caller in this package, because the demo source is in memory. The package consumes them through one injected transport. The page never calls a host directly and never holds a credential.

## Wire shape

### Transport

```ts
interface ArboraTransport {
  invoke(op: string, params: Record<string, unknown>): Promise<unknown>;
  openChannel(kind: ChannelKind, params: Record<string, unknown>): Promise<ChannelHandle>;
}
type ChannelKind = 'watch' | 'terminal' | 'lsp' | 'dap' | 'task' | 'collab' | 'presence';
interface TransportError { code: 'UNAVAILABLE' | 'REFUSED' | 'TIMEOUT'; detail?: { code?: string; message?: string } }
```

`invoke` resolves with the Arbora result object or rejects with a `TransportError`. For `REFUSED`, `detail.code` is the refusal code of this contract. The timeout of one call is 5000 ms.

```ts
interface PlanPreview { plan_ref: string; summary: string; expires_at: string }
```

Five operations ask for plan confirmation: `workspace.files.delete`, `workspace.vcs.commit`, `workspace.vcs.push`, `workspace.changeset.accept_hunks` and `workspace.packs.admit`. Their first `invoke` resolves with a `PlanPreview`. The page resends the same call with `plan_ref` and `execute: true` after the person approves. The host never sets `execute` itself. An approval or lease the host must obtain first rejects with `TERMINAL_ELEVATION_REQUIRED` or `WORKSPACE_TRUST_REQUIRED`. The page never sees a token.

### Operations

`dist/source/operations.json` lists the 43 operations the page may call. The host allows exactly that list.

- Reads (19): `workspace.list`, `workspace.get`, `workspace.capabilities.get`, `workspace.files.list`, `workspace.files.stat`, `workspace.files.read`, `workspace.search.text`, `workspace.tasks.list`, `workspace.tasks.get`, `workspace.checks.list`, `workspace.ports.list`, `workspace.trust.get`, `workspace.vcs.status`, `workspace.vcs.diff`, `workspace.changeset.get`, `workspace.changeset.impact`, `workspace.changeset.list`, `workspace.context.get`, `workspace.packs.list`. Scope `workspace:read`.
- Writes (17): `workspace.open`, `workspace.close`, `workspace.files.write`, `workspace.files.create`, `workspace.files.delete`, `workspace.files.rename`, `workspace.vcs.stage`, `workspace.vcs.unstage`, `workspace.vcs.commit`, `workspace.vcs.branch`, `workspace.vcs.switch`, `workspace.vcs.push`, `workspace.changeset.propose`, `workspace.changeset.accept_hunks`, `workspace.changeset.discard`, `workspace.context.set`, `workspace.trust.set`. Scope `workspace:write`.
- Exec (7): `workspace.tasks.run`, `workspace.tasks.run_affected`, `workspace.tasks.cancel`, `workspace.ports.forward`, `workspace.ports.unforward`, `workspace.packs.admit`, `workspace.channel.open` for the kinds `terminal`, `lsp`, `dap` and `task`. Scope `workspace:exec`, workspace trust required.

`workspace.channel.open` for `watch`, `collab` and `presence` needs `workspace:read` or `workspace:write`. After the provider row `IDE-PACKAGE-R002.5` lands, the list adds the graph provider reads `source.tree` and `source.blob`.

### Closed records

Every record carries `schema_version` (integer, 1) and refuses an unknown field. Names are lower snake case on the wire.

| Record | Fields |
|---|---|
| `Workspace` | `schema_version`, `id`, `tenant`, `repository`, `branch`, `revision`, `location` (`local`, `remote`, `container`, `cloud`), `state` (`Absent`, `Provisioning`, `Ready`, `Suspended`, `Failed`, `Stopped`), `trust` (`Untrusted`, `Trusted`), `provider` (`host`, `graph`), `environment` (`source`, `status`, `versions`), `secret_refs` (list of `name`, `scheme`), `denied` (paths), `rev`, `updated_at` |
| `FileEntry` | `schema_version`, `name`, `kind` (`file`, `dir`, `symlink`, `unknown`), `size`, `mtime_ns`, `rev`, `secret_hint`, `link_target` |
| `FileRead` | `schema_version`, `path`, `offset`, `length`, `content`, `encoding` (`utf-8` or `base64`), `binary`, `rev`, `next_offset` |
| `FileWriteResult` | `schema_version`, `path`, `rev`, `size` |
| `WorkspaceContext` | `schema_version`, `workspace_id`, `active_file`, `selection` (`start`, `end`, `text`), `cursor` (`line`, `column`), `dirty`, `open_files`, `diagnostics_count` (`errors`, `warnings`, `info`), `trust`, `task_status`, `digest` |
| `DraftChangeset` | `schema_version`, `id`, `workspace_id`, `base_revision`, `author` (`kind`: `person` or `agent`, `id`), `state` (`Open`, `Accepted`, `Discarded`, `Stale`), `reason`, `spec_rows`, `hunk_count`, `hunks` (empty in a `workspace.changeset.list` answer) |
| `Hunk` | `schema_version`, `id`, `path`, `old_start`, `old_lines`, `new_start`, `new_lines`, `patch`, `state` (`Proposed`, `Accepted`, `Rejected`, `Stale`, `Applied`) |
| `CheckRun` | `schema_version`, `id`, `kind` (`gate`, `task`, `test`), `name`, `state`, `started_at`, `finished_at`, `summary` (`passed`, `failed`, `skipped`) |
| `ChannelOpen` | `schema_version`, `channel_id`, `session_id`, `kind`, `resume_window_ms` (default 60000), `max_message_bytes` (default 1048576), `replay_bytes`, `last_seq` |
| `WorkspaceCapabilities` | `schema_version`, `workspace_id`, `session_id`, `protocol_versions`, `features`, `limits`, `keybinding_profiles`, `reserved_shortcuts`, `focus_rules`, `channel_kinds` |

The file and workspace fields follow the workspace host data model, which Arbora passes through unchanged (`ARBORA-OPS-R995.1`, `CONN-WORKSPACE-CONNECTOR-HOST`), plus `schema_version`. The page adds no field. The demo source is marked by the source itself, never by a record field. A record never holds a token, a secret value or secret path content.

### Channels

The channel endpoint is `GET /api/v1/workspaces/{id}/channel/{kind}`, upgraded to a WebSocket after `workspace.channel.open` admits the call. That call returns a `ChannelOpen` with a one-use `channel_id` ticket valid for 30 s. The upgrade presents the ticket and no credential, and each reconnect calls `workspace.channel.open` again with the `session_id` and the last `seq` it received, and gets a new ticket. A channel of kind `terminal`, `lsp`, `dap` or `task` is secret-bearing, and no layer logs its frames. The transport owns the socket. The page sees a `ChannelHandle`:

```ts
interface ChannelHandle {
  info: ChannelOpen;
  send(data: Uint8Array | string): void;
  onFrame(listener: (frame: { seq: number; data: Uint8Array | string }) => void): () => void;
  onDrop(listener: () => void): () => void;
  reopen(fromSeq: number): Promise<void>;   // reconnect and replay frames with seq >= fromSeq
  close(): void;
}
```

The package wraps the handle in a `Channel` with `send`, `onMessage`, `resume(fromSeq)` and `close`, and the states Connecting, Open, Resuming and Closed (`data-model.md`). Frames have a `seq` that starts at 1 and rises by 1. The server sends a heartbeat every 15 s. A frame above `max_message_bytes` is refused. The server closes a channel within 5 s of a revocation.

## Refusal codes

The taxonomy has these codes for the workspace seam. Each maps to one worded state in the package.

- Workspace: `WORKSPACE_NOT_FOUND` (also another tenant's workspace), `WORKSPACE_FORBIDDEN`, `WORKSPACE_ANONYMOUS_REFUSED`, `WORKSPACE_TRUST_REQUIRED`, `WORKSPACE_STATE_ILLEGAL`, `WORKSPACE_LOCATION_UNREACHABLE`, `ENVIRONMENT_UNRESOLVED`.
- Files and search: `PATH_ESCAPE`, `FILE_NOT_FOUND`, `FILE_CONFLICT`, `FILE_TOO_LARGE`, `WATCH_OVERFLOW`, `SEARCH_LIMIT`, `PATH_READ_DENIED`, `PATH_WRITE_DENIED`, `SOURCE_CONFLICT`, `REVISION_NOT_ON_CHAIN`.
- Processes: `TERMINAL_LIMIT`, `TERMINAL_FRAME_INVALID`, `TASK_LIMIT`, `PORT_LIMIT`, `CHECK_RESULT_INVALID`, `TERMINAL_ELEVATION_REQUIRED`, `TOOL_NOT_ADMITTED`, `PACK_NOT_ADMITTED`, `PACK_DIGEST_MISMATCH`, `PORT_NOT_FORWARDED`, `PREVIEW_ORIGIN_REFUSED`, `SECRET_REFERENCE_UNRESOLVED`.
- Channels: `CHANNEL_KIND_UNKNOWN`, `CHANNEL_LIMIT`, `CHANNEL_STATE_ILLEGAL`, `CHANNEL_RESUME_EXPIRED`, `CHANNEL_MESSAGE_TOO_LARGE`, `CHANNEL_BACKPRESSURE`.
- Review and version control: `HUNK_STALE`, `DRAFT_NOT_FOUND`, `DRAFT_STATE_ILLEGAL`, `VCS_GATES_FAILED`, `PATH_NOT_REVIEWED`.
- Context and offline: `CONTEXT_WITHHELD`, `CONTEXT_TOO_LARGE`, `OFFLINE_CONFLICT`, `UNAVAILABLE_OFFLINE`.
- Host: `CAPABILITY_ABSENT`, `SHELL_CAPABILITY_ABSENT`, `HOST_ORIGIN_REFUSED`, `SURFACE_ORIGIN_REFUSED`, `CLIENT_UNAVAILABLE`.
- Package local: `RECORD_INVALID` (a response failed its record schema) and `HOST_CONTRACT_UNSUPPORTED`.
- Invoke codes of the door that reach the page: `SCOPE_REQUIRED`, `CONFIRMATION_REQUIRED`, and `OP_NOT_ALLOWED` from a host allow list.

A code outside this list maps to one fallback state that shows the code. Transport mapping: `REFUSED` carries the code in `detail.code`; `UNAVAILABLE` maps to `CLIENT_UNAVAILABLE`; `TIMEOUT` is a retryable state.

## Authoritative types

- Arbora: the typed registry entries in `arbora/api/ops/workspace.py` (planned) and the channel endpoint of `ARBORA-OPS-R995.2`.
- Package: `WorkspaceSource`, `ArboraTransport`, `TransportError`, `Channel` and the ten record schemas in `src/source/` of `@knuckles-team/arbora-ide` (planned).

## Test vectors

`tests/fixtures/arbora/*.json` in the `@knuckles-team/arbora-ide` package holds one request and response per operation, one fixture per record, the `operations.json` with the registry digest, and the channel frame scripts (drop, resume, expiry). The Arbora producer tests run the same files.
