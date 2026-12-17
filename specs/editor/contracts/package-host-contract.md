# Seam: package contract

The editor and the package contract live in one npm package but in two spec families. The editor consumes the transport, the closed records and the channel object. It also consumes the shell bridge and the host embedding rules that `IDE-PACKAGE` provides.

Provider: arbora-ide IDE-PACKAGE-R001.1
Provider: arbora-ide IDE-PACKAGE-R001.2
Provider: arbora-ide IDE-PACKAGE-R001.4
Provider: arbora-ide IDE-PACKAGE-R001.5
Provider: arbora-ide IDE-PACKAGE-R002.1
Provider: arbora-ide IDE-PACKAGE-R002.2
Provider: arbora-ide IDE-PACKAGE-R002.4
Provider: arbora-ide IDE-PACKAGE-R002.5
Provider: arbora-ide IDE-PACKAGE-R003.1
Provider: arbora-ide IDE-PACKAGE-R003.2
Provider: arbora-ide IDE-PACKAGE-R003.3
Consumer: arbora-ide IDE-EDITOR-R001.1
Consumer: arbora-ide IDE-EDITOR-R001.4
Consumer: arbora-ide IDE-EDITOR-R001.5
Consumer: arbora-ide IDE-EDITOR-R001.6
Consumer: arbora-ide IDE-EDITOR-R001.7
Consumer: arbora-ide IDE-EDITOR-R001.8
Consumer: arbora-ide IDE-EDITOR-R002.1
Consumer: arbora-ide IDE-EDITOR-R002.3
Consumer: arbora-ide IDE-EDITOR-R003.1
Consumer: arbora-ide IDE-EDITOR-R003.5
Consumer: arbora-ide IDE-EDITOR-R004.1
Consumer: arbora-ide IDE-EDITOR-R004.2
Consumer: arbora-ide IDE-EDITOR-R005.1
Consumer: arbora-ide IDE-EDITOR-R005.2
Consumer: arbora-ide IDE-EDITOR-R005.5
Consumer: arbora-ide IDE-EDITOR-R006.1
Consumer: arbora-ide IDE-EDITOR-R006.3
Consumer: arbora-ide IDE-EDITOR-R007.1
Consumer: arbora-ide IDE-EDITOR-R007.2
Consumer: arbora-ide IDE-EDITOR-R008.1
Consumer: arbora-ide IDE-EDITOR-R008.2
Consumer: arbora-ide IDE-EDITOR-R009
Consumer: arbora-ide IDE-EDITOR-R010

## Wire shape

| Package surface | Used by the editor as |
|---|---|
| `mountIde(container, options): IdeHandle`, its events `context`, `dirty`, `review`, `connection`, `detach` and `confirm`, and its actions | the one entry; the editor emits the events, applies the actions and reads `source`, `shell`, `layout`, `keymap`, `platform` and `viewers` |
| `WorkspaceSource` with one typed method per served operation | every read and write; the editor adds no network code |
| `Channel` with `send`, `onMessage`, `resume(fromSeq)` and `close` | the `watch`, `lsp`, `dap`, `collab` and `presence` streams |
| `ShellBridge` capabilities `keyRow`, `durableStore`, `biometric`, `voice`, `share`, `filePicker`, `clipboard` | the touch layer and the offline store; an absent capability uses its one declared fallback |
| Theme tokens and the reserved shortcut list of the host | colours and key routing; the editor never swallows a reserved shortcut |
| `FileStore` with the providers `host` and `graph` | the file model; the editor adds the `device` provider |
| The embed page and the build digest | the served journey and the budget gates |

The `context` event payload holds an optional `request` for agent requests (`IDE-EDITOR-R004.2`). `IDE-PACKAGE-R001.2` lists it with the `AgentRequest` type.

## Refusal codes

- `SHELL_CAPABILITY_ABSENT`: the host declares no such capability. The editor uses the declared fallback or shows the worded state.
- `HOST_ORIGIN_REFUSED`: the embed loads from an undeclared origin. The editor mounts nothing.
- `CAPABILITY_ABSENT`: the source lacks an operation for the workspace.
- Every other code of the one taxonomy reaches the editor as the worded state of `IDE-PACKAGE-R002.4`.

## Authoritative types

The types are in `src/source/records.ts` and `src/source/source.ts` of this repository (planned, owned by `IDE-PACKAGE-R002.1`). Secrets: the page holds no token. A message and a log never hold the content of a secret-looking path.

## Test vectors

The editor tests use the fake source and the fake channel of `tests/ide/fakes/` (planned). `IDE-PACKAGE-R002.1` and `R002.2` own the conformance vectors that both sides run.
