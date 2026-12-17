# IDE-PACKAGE — Data model

Governing spec: [spec.md](spec.md). The wire records and their fields are in [contracts/workspace-source.md](contracts/workspace-source.md). The host types are in [contracts/host-embedding.md](contracts/host-embedding.md).

## Entities

| Entity | Fields | Owner and storage |
|---|---|---|
| `WorkspaceSource` | one typed method per operation; `openChannel(kind, params)`; `fileStore(workspace)` | The package, `src/source/source.ts`. No storage. |
| `Channel` | `id`, `kind`, `state`, `lastSeq`, `info` (`ChannelOpen`), `send`, `onMessage`, `resume`, `close` | The package, `src/source/channel.ts`. Memory only. |
| `FileStore` | `list`, `stat`, `read`, `write`, `create`, `delete`, `rename`, `watch` | The package, `src/source/filestore.ts`. No storage. |
| `ShellBridge` | seven capability flags and members | The host. The durable store of the host holds editor state. |
| `EmbedHost` | `transport`, `shell`, `platform`, `bundleVersion` | The host injects it on `window.arboraIdeHost`. |
| `RefusalState` | `code`, `state`, `message` (20 words or fewer), `retryable` | The package, `src/source/refusals.ts`, keyed by the codes of `src/source/refusals.lock.json` (from the refusal registry). Constant table. |
| `UpstreamEntry` | `id`, `name`, `url`, `tier`, `kind`, `spdx`, `pin`, `notice` | The package, `.config/upstream.json`. |
| `HostContract` | `HOST_CONTRACT_MAJOR` (integer, the major of the package version) | The package, `src/ide/contract.ts`, exported by the `./ide` entry. Constant. |
| `RegistryLock` | `operations` (name, scope, effect), `digest` | The package, `src/source/registry.lock.json`. |

Arbora owns the closed records (`Workspace`, `FileEntry`, `FileRead`, `FileWriteResult`, `WorkspaceContext`, `DraftChangeset`, `Hunk`, `CheckRun`, `ChannelOpen`, `WorkspaceCapabilities`). `src/source/records.ts` decodes them. The package holds no store of them.

## State machine: mount

Lifecycle: `mount`, row `IDE-PACKAGE-R001`. One reducer `mountReduce` in `src/ide/mount-machine.ts`: the handle that `mountIde` returns. The state carries the workspace id and, when refused, the refusal code and message (what `getState().refusal` shows).

| From | Event | To |
|---|---|---|
| Opening | WorkspaceResolved | Resolved |
| Opening | Refuse | Refused |
| Opening | Dispose | Disposed |
| Resolved | WorkbenchStarted | Ready |
| Resolved | Refuse | Refused |
| Resolved | Dispose | Disposed |
| Ready | Dispose | Disposed |
| Refused | Dispose | Disposed |

Initial: Opening
Terminal: Disposed
Refusal: an illegal pair keeps the state and refuses `WORKSPACE_STATE_ILLEGAL`.

## State machine: channel

Lifecycle: `channel`, row `IDE-PACKAGE-R002.2`. One reducer `channelReduce` in `src/source/channel-machine.ts` takes the state (a discriminated union: `Resuming` carries the window deadline and the attempt count, `Closed` carries the refusal code or null) and an event and returns the next state or the refusal.

| From | Event | To |
|---|---|---|
| Connecting | Opened | Open |
| Connecting | Refused | Closed |
| Connecting | Dropped | Closed |
| Connecting | Close | Closed |
| Open | Dropped | Resuming |
| Open | Close | Closed |
| Open | Revoked | Closed |
| Resuming | Resumed | Open |
| Resuming | Dropped | Resuming |
| Resuming | ResumeExpired | Closed |
| Resuming | Close | Closed |
| Resuming | Revoked | Closed |

Initial: Connecting.
Terminal: Closed.
Refusal: `CHANNEL_STATE_ILLEGAL` for an illegal pair. `CHANNEL_RESUME_EXPIRED` for the edge Resuming on ResumeExpired. `CHANNEL_KIND_UNKNOWN` and `CHANNEL_MESSAGE_TOO_LARGE` refuse before a state change.
Illegal pairs: Connecting with Resumed, ResumeExpired or Revoked. Open with Opened, Refused, Resumed or ResumeExpired. Resuming with Opened or Refused. Closed with every event (Opened, Refused, Dropped, Resumed, ResumeExpired, Revoked, Close). An illegal pair keeps the state and refuses `CHANNEL_STATE_ILLEGAL`.

Backoff in Resuming starts at 250 ms, doubles to 8000 ms and adds 20 percent jitter. The resume window is `resume_window_ms` of the `ChannelOpen` record, default 60000 ms.
