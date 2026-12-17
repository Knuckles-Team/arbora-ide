# IDE-EDITOR — Implementation plan

Governing spec: [spec.md](spec.md). Rows: [requirements.md](requirements.md).

## Summary

The editor is the part of `@knuckles-team/arbora-ide` that a person sees and touches. It holds the buffers, the language views, the review view, the touch layer and the offline queue. It reads and writes only through the injected `WorkspaceSource`. Custom code covers the workbench layout, the review view, the touch layer, the offline queue and the debug views. Every other function uses a maintained open part behind one adapter module.

## Technical Context

- **Language/Version**: TypeScript 5.x, ES2022 modules, strict mode
- **Primary Dependencies**: the editor core packages (`@codemirror/state`, `@codemirror/view`, `@codemirror/lsp-client`), `@xterm/xterm` for the Terminal panel (owned by the package spec), `yjs` for co-editing
- **Storage**: none in the editor; the shell durable store holds `OfflineRecord` and `LayoutRecord`
- **Testing**: vitest for `tests/ide/` and `tests/perf/`; a scripted browser runner for `e2e/*.browser.ts`
- **Target Platform**: browsers, a desktop web view and a phone web view (three hosts)
- **Project Type**: library inside one npm package with an embed page
- **Performance Goals**: first keystroke 1.2 s p95 warm; key to paint 16 ms p95 desktop and 50 ms p95 phone; critical bundle 600 KiB gzip
- **Constraints**: no network code in `src/ide/` and `src/source/`; no extension code in a page; no secret in a message, log or store
- **Scale/Scope**: 100000-file trees; open files up to 100 MiB; 5000 problems; drafts up to 200 files

## Constitution Check

- R-I The editor shows; the host connects: pass. Every read, write and stream uses `WorkspaceSource`; the lint rule of `IDE-PACKAGE-R001.3` enforces it.
- R-II One editor for every interface: pass. Touch, key row and voice are shell capabilities with declared fallbacks (`IDE-EDITOR-R005.2`, `IDE-EDITOR-R005.5`).
- R-III Reuse the open protocols and parts: pass. Language servers use the language server protocol; debugging uses the debug adapter protocol; each part sits behind one adapter in `src/ide/adapters/`.
- R-IV The editor never decides and never holds a secret: pass. Secret-looking paths stay out of context, offline store and review text (`IDE-EDITOR-R004.1`, `IDE-EDITOR-R006.1`, `IDE-EDITOR-R003.1`).
- R-V Agents propose, people accept: pass. `IDE-EDITOR-R003.3` binds `tests/ide/review.test.ts::no_agent_write_path`.
- R-VI Every lifecycle is an explicit machine: pass. Buffer, hunk and offline machines are in [data-model.md](data-model.md); the debug state is a fourth, internal machine.
- R-VII Budgets are gates: pass. `IDE-EDITOR-R007.2` and `IDE-EDITOR-R007.3` bind `tests/perf/budgets.test.ts` and `e2e/perf.browser.ts`.
- R-VIII Demo is never a fallback: pass. The editor keeps the live source on a failed read and shows the refusal; the demo source is `IDE-PACKAGE-R002.3`.

## Project Structure

New paths in the repository `arbora-ide` (planned, no code exists yet):

- `src/ide/index.ts`: the one component constructor (`IDE-EDITOR-R009`)
- `src/ide/buffer/`: buffer machine, store, virtual buffer
- `src/ide/editor/`, `src/ide/syntax/`, `src/ide/viewers/`, `src/ide/commands/`, `src/ide/workbench/`
- `src/ide/lsp/`, `src/ide/problems/`, `src/ide/debug/`, `src/ide/tests/`
- `src/ide/review/`, `src/ide/context/`, `src/ide/touch/`, `src/ide/offline/`, `src/ide/collab/`, `src/ide/providers/`
- `src/ide/adapters/`: one module per upstream part
- `tests/ide/`, `tests/perf/budgets.test.ts`, `e2e/perf.browser.ts`, `e2e/a11y.browser.ts`, `e2e/compact.browser.ts`, `e2e/editor-journey.browser.ts`

## Phase 0: Research

The unknowns and their resolutions are in [research.md](research.md).

## Phase 1: Design

- **Owner.** `arbora-ide` owns every row. The door, the engine and the workspace host own the operations and channels the editor calls; each seam has a file in `contracts/`.
- **Cohesion.** Buffer, language and review views change with the editor and live beside it. The transport, the schemas and the shell bridge change with the host contract and stay in `src/source/` and `IDE-PACKAGE`.
- **Dependency direction.** `src/ide/` imports `src/source/` types and the adapters. `src/source/` never imports `src/ide/`. Adapters import upstream parts and nothing of ours.
- **Interface depth.** The public surface is `mountIde` and the `IdeHandle`. New abstractions: the `FileStore` provider with the call-site files `src/ide/providers/host.ts` and `src/ide/providers/device.ts` (both planned), and the viewer registry with the call-site files `src/ide/viewers/media.ts` and `src/ide/viewers/hex.ts` (both planned).
- **Special cases.** A secret-looking path takes one rule list in `src/ide/context/secret-paths.ts` for context, offline store and review. Binary and large files take the one viewer registry and the one virtual buffer, not per-feature branches.
- **State.** Buffer, hunk and offline are explicit machines with one transition function each and a test per edge. Debug state is a fourth machine.
- **Environment.** The reference devices, the limits and the key row defaults are configuration files in `e2e/` and `src/ide/config/`, not code branches.

## Phase 2: Task approach

Tasks follow the rows, producer first. S1 rows come first, then the wiring and the hot-path proof, then S2 to S4 rows.

## Complexity Tracking

none

## Build contract

- `npm run test -- tests/ide` runs the unit and machine tests.
- `npm run test -- tests/perf/budgets.test.ts` fails above each limit. The limits are a bundle of 600 KiB gzip, open memory of 64 MiB per file and a grammar chunk of 60 KiB gzip. Find may take 100 ms, completion 150 ms and the palette 100 ms.
- `npm run e2e -- e2e/perf.browser.ts` fails above each limit. Warm start may take 1.2 s p95. Key to paint may take 16 ms p95 on desktop and 50 ms p95 on a phone. The first tree page may take 300 ms.
- `npm run e2e -- e2e/a11y.browser.ts e2e/compact.browser.ts e2e/editor-journey.browser.ts` runs the browser gates.
- `PIPELINES_READINESS_BLOCKING=1 pipelines-hook spec` checks the family.

## Production caller chain

`mountIde` in `src/ide/index.ts` (planned) is the entry. A host calls it with a `WorkspaceSource`. It constructs the workbench, the buffer store, the language clients, the review view, the context publisher and the offline store. Each effect leaves through `WorkspaceSource.invoke` or `openChannel` to the door. The existing overstory call site that replaces the embedded frame is `src/components/views/WorkspaceIDEView.tsx:75` in the overstory repository; `OVERSTORY-IDE-R001.1` owns that change.

## Cross-repo seams

- Draft changesets and accept: `MEDULLA-SCM-R020.2` and `ARBORA-OPS-R995.1` provide; `IDE-EDITOR-R003.1`, `R003.2`, `R003.4` and `R006.2` consume. Contract: [changeset-review.md](contracts/changeset-review.md).
- Context publishing: `ARBORA-OPS-R995.5` provides; `IDE-EDITOR-R004.1` consumes. Contract: [context-publishing.md](contracts/context-publishing.md).
- Language server and debug channels: `CONN-WORKSPACE-CONNECTOR-PROCESSES-R002.2` and `R003.1` provide; `IDE-EDITOR-R002.1` and `R002.3` consume. Contract: [language-and-debug-channels.md](contracts/language-and-debug-channels.md).
- Files, watch and checks: `CONN-WORKSPACE-CONNECTOR-HOST-R002.1`, `R002.2`, `R002.4`, `R003.1`, `R004.2`, `R008.1` and `CONN-WORKSPACE-CONNECTOR-PROCESSES-R004.3` provide; `IDE-EDITOR-R001.1`, `R001.6`, `R002.2`, `R002.4` and `R007.3` consume. Contract: [files-watch-and-checks.md](contracts/files-watch-and-checks.md).
- Presence and co-editing channels: `CONN-WORKSPACE-CONNECTOR-HOST-R007.1` and `R007.2` provide; `IDE-EDITOR-R008.1` and `R008.2` consume. Contract: [collab-channels.md](contracts/collab-channels.md).
