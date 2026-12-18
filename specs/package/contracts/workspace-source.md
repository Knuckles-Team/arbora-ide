# Arbora IDE workspace source contract

Provider: arbora ARBORA-OPS-R996.1
Provider: arbora ARBORA-OPS-R996.2
Provider: arbora ARBORA-OPS-R996.4
Provider: scion-sdk SCION-CONNECTOR-CONTROL-R025.10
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

`openChannel` sends `params` as the open parameters of the channel kind, and the door checks them against the schema the kind declares (`CHANNEL_OPEN_PARAMS_INVALID` when they fail). The page sends `{ workspace_id }` for every kind, and for `terminal` it adds `terminal_id` to reattach a terminal; a new terminal sends no `terminal_id`. The `ChannelOpen` record answers with `session_id` and the channel's limits.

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
| `WorkspaceContext` | `schema_version`, `workspace_id`, `active_file` (a path, the closed marker `{ withheld: true }` for a secret-looking path, or null), `selection` (`start`, `end`, `text`), `cursor` (`line`, `column`), `dirty`, `open_files`, `diagnostics_count` (`errors`, `warnings`, `info`), `trust`, `task_status`, `digest` |
| `DraftChangeset` | `schema_version`, `id`, `workspace_id`, `base_revision`, `author` (`kind`: `person` or `agent`, `id`), `state` (`Open`, `Accepted`, `Discarded`, `Stale`), `reason`, `spec_rows`, `hunk_count`, `hunks` (empty in a `workspace.changeset.list` answer) |
| `Hunk` | `schema_version`, `id`, `path`, `old_start`, `old_lines`, `new_start`, `new_lines`, `patch`, `state` (`Proposed`, `Accepted`, `Rejected`, `Stale`, `Applied`) |
| `CheckRun` | `schema_version`, `id`, `kind` (`gate`, `task`, `test`), `name`, `state`, `started_at`, `finished_at`, `summary` (`passed`, `failed`, `skipped`) |
| `ChannelOpen` | `schema_version`, `channel_id`, `session_id`, `kind`, `resume_window_ms` (default 60000), `max_message_bytes` (default 1048576), `replay_bytes`, `last_seq` |
| `WorkspaceCapabilities` | `schema_version`, `workspace_id`, `session_id`, `protocol_versions`, `features`, `limits`, `keybinding_profiles`, `reserved_shortcuts`, `focus_rules`, `channel_kinds` |

The file and workspace fields follow the workspace host data model, which Arbora passes through unchanged (`ARBORA-OPS-R996.1`, `RM-WORKSPACE-HOST`), plus `schema_version`. The page adds no field. The demo source is marked by the source itself, never by a record field. A record never holds a token, a secret value or secret path content.

### Channels

The channel endpoint is `GET /api/v1/workspaces/{id}/channel/{kind}`, upgraded to a WebSocket after `workspace.channel.open` admits the call. That call returns a `ChannelOpen` with a one-use `channel_id` ticket valid for 30 s. The upgrade presents the ticket and no credential. Each reconnect calls `workspace.channel.open` again with the `session_id` and the last `seq` it received, and gets a new ticket. A channel of kind `terminal`, `lsp`, `dap` or `task` is secret-bearing, and no layer logs its frames. The transport owns the socket. The page sees a `ChannelHandle`:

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

The package wraps the handle in a `Channel` with `send`, `onMessage`, `resume(fromSeq)` and `close`. The states Connecting, Open, Resuming and Closed (`data-model.md`). Frames have a `seq` that starts at 1 and rises by 1. The server sends a heartbeat every 15 s. The source refuses a frame above `max_message_bytes`. The server closes a channel within 5 s of a revocation.

## Refusal codes

The refusal registry of `SCION-CONNECTOR-CONTROL-R025.10` is the only list of refusal codes, with their owner, meaning and class. The package lists none of them. It maps every registry code to one worded state, and the package owns the entries whose owner is `arbora-ide`.

Transport mapping: `REFUSED` carries the code in `detail.code`; `UNAVAILABLE` maps to `CLIENT_UNAVAILABLE`; `TIMEOUT` is a retryable state. A code outside the registry maps to one fallback state that shows the code.

## Authoritative types

- Arbora: the typed registry entries in `arbora/api/ops/workspace.py` (planned) and the channel endpoint of `ARBORA-OPS-R996.2`.
- Package: `WorkspaceSource`, `ArboraTransport`, `TransportError`, `Channel` and the ten record schemas in `src/source/` of `@knuckles-team/arbora-ide` (planned).

## Test vectors

`tests/fixtures/arbora/*.json` in the `@knuckles-team/arbora-ide` package holds one request and response per operation and one fixture per record. It also holds the `operations.json` with the registry digest. The channel frame scripts (drop, resume, expiry). The Arbora producer tests run the same files.
