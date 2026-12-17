# IDE-PACKAGE — Implementation plan

Governing spec: [spec.md](spec.md). Rows: [requirements.md](requirements.md).

## Summary

One npm package, `@knuckles-team/arbora-ide`, holds the editor, the workspace source contract and an embeddable page. The city package does the same for the city. The editor shows and edits. The host injects one transport to Arbora and declares its native capabilities. The package reuses maintained open-source parts behind one adapter module each. It writes custom code only for the workbench, the source contract and the shell layer.

## Technical Context

- **Language/Version**: TypeScript 5 on Node 22 or later for build and test.
- **Primary Dependencies**: the editor core family and its language-server client, the terminal emulator (`@xterm/xterm`) and parser grammars loaded per language. Also the CRDT (`yjs`) and `zod` 4.6.7. Pins live in `.config/upstream.json`.
- **Storage**: none in the package. The shell bridge supplies the durable store.
- **Testing**: `vitest` for unit and contract tests, a browser runner for `e2e/embed.browser.ts`, ESLint and stylelint for the rule rows.
- **Target Platform**: evergreen browsers, a desktop web view and a phone web view.
- **Project Type**: single npm package with three entry points.
- **Performance Goals**: critical bundle 600 KiB gzip. Start 1.2 s p95 and key to paint 50 ms p95 on the reference phone. `IDE-EDITOR-R007.2` owns them and its gate measures them.
- **Constraints**: no network code in `src/ide/` and `src/source/`; every runtime part permissively licensed; no credential in the page.
- **Scale/Scope**: 43 page-callable operations, ten closed records, seven channel kinds, seven shell capabilities, 54 refusal codes.

## Constitution Check

- R-I The editor shows; the host connects: pass. `IDE-PACKAGE-R001.3` enforces it by lint.
- R-II One editor for every interface: pass. The shell bridge declares capabilities and fallbacks (`IDE-PACKAGE-R003.3`).
- R-III Reuse the open protocols and parts: pass. `IDE-PACKAGE-R001.5` registers every part.
- R-IV The editor never decides and never holds a secret: pass. `IDE-PACKAGE-R002.4` maps refusals and redacts paths.
- R-V Agents propose, people accept: pass. The package holds only the source methods for propose and accept. The review behaviour is owned by `IDE-EDITOR-R003`.
- R-VI Every lifecycle is an explicit machine: pass. The channel machine is `IDE-PACKAGE-R002.2`.
- R-VII Budgets are gates: pass. The package adds no budget of its own and the bundle budget gate of `IDE-EDITOR-R007.2` covers its entry points.
- R-VIII Demo is never a fallback: pass. `IDE-PACKAGE-R002.3` and `IDE-PACKAGE-R003.4` refuse to swap in demo data.

## Project Structure

Planned paths, none of which exist yet:

```text
package.json  pnpm-lock.yaml  tsconfig.json  tsconfig.build.json
vite.lib.config.ts  vite.embed.config.ts  eslint.config.ts  stylelint.config.mjs
.config/upstream.json  THIRD_PARTY_NOTICES.md
scripts/build-data.mjs  scripts/sync-operations.mjs
src/ide/        index.ts actions.ts workbench.ts keys.ts focus.ts shell.ts fallbacks.ts theme.ts theme.css types.ts adapters/
src/source/     source.ts records.ts transport.ts channel.ts channel-machine.ts backoff.ts refusals.ts redact.ts
                filestore.ts providers/ demo/ registry.lock.json
src/embed/      index.html main.ts host.ts handshake.ts
src/bin/        fetch-embed.ts untar.ts
tests/package/  tests/source/  tests/ide/  tests/shell/  tests/embed/  tests/fixtures/  e2e/embed.browser.ts
```

## Phase 0: Research

The unknowns and their resolutions are in [research.md](research.md). They are the editor core choice, the extension ecosystem limits and the environment format. They also cover the result formats and the phone store rules.

## Phase 1: Design

- **Owner.** `ide-arbora-ide` owns the editor, the source contract and the embed page. The ecosystem boundaries table says so in the row "what a person sees". Served operations and channels belong to Arbora. Files, terminals and language servers belong to the workspace connector.
- **Cohesion.** The source contract, the refusal table and the channel machine change together with the Arbora operation registry. They live in `src/source/`. Theme, focus and shell fallbacks change with the host contract and live in `src/ide/`. The editor features change for UX reasons and live in the editor family.
- **Dependency direction.** `src/embed/` imports `src/ide/` and `src/source/`. `src/ide/` imports `src/source/` types. `src/source/` imports only `zod`. No import points back. Parts are imported only by `src/ide/adapters/`.
- **Interface depth.** `WorkspaceSource` hides 43 operations behind one typed object, with call sites `src/ide/workbench/workbench.ts` and `src/embed/main.ts`. `ShellBridge` hides seven capabilities behind `shell.use`, with call sites `src/ide/shell.ts` and `src/embed/main.ts`. `Channel` hides the resume logic, with call sites `src/source/source.ts` and `src/ide/workbench/workbench.ts`.
- **Special cases.** The demo source and the live source share one interface, so no branch tests for "demo". A missing shell capability uses the same fallback path as an absent flag.
- **State.** The channel lifecycle is one explicit machine with a test for each edge (`IDE-PACKAGE-R002.2`, `data-model.md`). The buffer, review and offline machines are owned by the editor family.
- **Environment.** The host varies the transport, the shell, the platform and the theme at run time. The package has no deployment-specific code.

## Phase 2: Task approach

Tasks follow the rows, producer first. The order is the manifest and lint, then the source contract. The shell and theme, the mount and the embed page, and the S2 rows follow.

## Complexity Tracking

none

## Build contract

| Gate | Command | Threshold |
|---|---|---|
| Lint | `pnpm run lint` | no error; `networkFree` and `partsOnlyInAdapters` hold |
| Types | `pnpm run typecheck` | no error |
| Unit and contract | `pnpm test` | all pass; each channel edge has a test; the drift test is green |
| Upstream | `tests/package/upstream.test.ts` | every part registered with an allowed licence and a notice |
| Build | `pnpm run build` | seven subpaths resolve; one more fails |
| Embed proof | `pnpm exec playwright test e2e/embed.browser.ts` | demo after 2000 ms; live with a stub transport |

Test files carry `// spec: <ROW-ID>` above the bound test.

## Production caller chain

Host page -> `mountIde` (`src/ide/index.ts`, planned) -> `createWorkbench` (`src/ide/workbench.ts`, planned) -> `WorkspaceSource` method (`src/source/source.ts`, planned) -> `transport.invoke` or `transport.openChannel` (injected by the host) -> Arbora.

Embed page -> `src/embed/main.ts` (planned) -> `checkHandshake` -> `createArboraSource(host.transport)` or `createDemoSource()` -> `mountIde`.

## Cross-repo seams

- Workspace operations and channels: `ARBORA-OPS-R996.1`, `ARBORA-OPS-R996.2` and `ARBORA-OPS-R996.4` provide, `IDE-PACKAGE-R002.1`, `IDE-PACKAGE-R002.2` and `IDE-PACKAGE-R002.4` consume. Contract: [contracts/workspace-source.md](contracts/workspace-source.md).
- Host embedding: `IDE-PACKAGE-R001.4`, `IDE-PACKAGE-R003.2`, `IDE-PACKAGE-R003.3` and `IDE-PACKAGE-R003.4` provide; `OVERSTORY-IDE-R001.3`, `AXIL-CLIENT-R030.1`, `AXIL-CLIENT-R030.2`, `UNDERSTORY-SURFACES-R020.1` and `UNDERSTORY-SURFACES-R020.3` consume. Contract: [contracts/host-embedding.md](contracts/host-embedding.md).
- Release lane: `PIPE-RELEASE-R033` provides the shared npm lane that `IDE-PACKAGE-R001.1` consumes. Contract: [contracts/npm-lane.md](contracts/npm-lane.md).
