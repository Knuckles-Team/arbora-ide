# IDE-PROOF — Implementation plan

Governing spec: [spec.md](spec.md). Rows: [requirements.md](requirements.md).

## Summary

One scripted browser journey per project kind drives the IDE page against a real workspace host in a container. The fixtures are pinned checkouts listed in `e2e/projects.lock`. A parity script runs one journey in the browser, the desktop web view and the phone app. A sandbox journey proves the anonymous refusals. The proof adds no product code. It adds a harness, a lock file and tests.

## Technical Context

- **Language/Version**: TypeScript 5 on Node 22 or later.
- **Primary Dependencies**: a browser test runner, a container runtime for the workspace host, and the package `@knuckles-team/arbora-ide`.
- **Storage**: `e2e/projects.lock` (one JSON file) and step logs in the test output directory.
- **Testing**: `e2e/projects/*.browser.ts`, `e2e/parity/hosts.parity.ts` and `tests/proof/lock.test.ts`.
- **Target Platform**: CI runners with a container runtime; a device farm or an emulator for the phone.
- **Project Type**: end-to-end test suite inside the package repository.
- **Performance Goals**: each project journey ends in 900 s or less. A preview reloads within 5000 ms of a save. A diagnostic appears within 10 s.
- **Constraints**: no credential in any artifact. Every fixture pinned by a 40 character revision. The public project has a permissive licence.
- **Scale/Scope**: five project journeys. Also one S2 journey for check runs and preview, one parity journey on three hosts and one sandbox journey.

## Constitution Check

- R-I The editor shows; the host connects: pass. The journeys use the injected transport of each host.
- R-II One editor for every interface: pass. `IDE-PROOF-R001.6` runs one journey on three hosts.
- R-III Reuse the open protocols and parts: pass. The harness uses a maintained browser runner.
- R-IV The editor never decides and never holds a secret: pass. Every journey row adds a credential-shape scan of its artifacts.
- R-V Agents propose, people accept: pass. The parity journey accepts one hunk by a person action.
- R-VI Every lifecycle is an explicit machine: pass. The proof adds no lifecycle.
- R-VII Budgets are gates: pass. The step timing limits are assertions in the journeys.
- R-VIII Demo is never a fallback: pass. `IDE-PROOF-R001.7` checks the demo only in the sandbox.

## Project Structure

Planned paths, none of which exist yet:

```text
e2e/projects.lock
e2e/harness/host.ts  e2e/harness/journey.ts  e2e/harness/lock.ts  e2e/harness/sandbox.ts
e2e/projects/game.browser.ts  rust-crate.browser.ts  python-connector.browser.ts
e2e/projects/web-interface.browser.ts  public-project.browser.ts  anonymous-sandbox.browser.ts
e2e/parity/hosts.parity.ts  e2e/parity/journey.ts  e2e/parity/hosts/web.ts desktop.ts phone.ts types.ts
tests/proof/lock.test.ts  tests/proof/fixtures/lock-*.json
```

## Phase 0: Research

The unknowns and their resolutions are in [research.md](research.md). They are the stage order of the journey steps, the lock format and the phone harness.

## Phase 1: Design

- **Owner.** `ide-arbora-ide` owns the proof, because the proof drives the IDE page. The hosts own their own shell acceptance and the workspace connector owns the host behaviour.
- **Cohesion.** The lock, the harness and the journeys change together and live under `e2e/`. The host starters change with the host repositories and live under `e2e/parity/hosts/`.
- **Dependency direction.** Journeys import the harness. The harness imports the package types. The package never imports from `e2e/`.
- **Interface depth.** `HostStarter` hides how each host starts, with call sites `e2e/parity/hosts.parity.ts` and `e2e/parity/journey.ts`. `LockEntry` hides the fixture list, with call sites `e2e/harness/lock.ts` and `e2e/harness/host.ts`.
- **Special cases.** One journey runner serves all project kinds. A kind differs only by its lock entry and its assertions.
- **State.** The proof holds no lifecycle. The workspace state it observes belongs to the workspace host.
- **Environment.** The container image, the build host address and the device farm are run-time configuration of the CI job.

## Phase 2: Task approach

Tasks follow the rows: the lock and the harness first, then the S1 journeys, then the parity journey.

## Complexity Tracking

none

## Build contract

| Gate | Command | Threshold |
|---|---|---|
| Lock | `pnpm test tests/proof/lock.test.ts` | every entry has a 40 hex revision and a permissive licence |
| Journeys | `pnpm run e2e` | six journeys pass; each ends in 900 s or less |
| Parity | `pnpm run e2e:parity` | 3 of 3 hosts pass |
| Artifact scan | the harness teardown | no credential-shaped string in a screenshot, trace or transcript |

Test files carry `// spec: <ROW-ID>` above the bound test.

## Production caller chain

CI job -> `pnpm run e2e` -> `e2e/harness/host.ts` (planned) starts the workspace host -> the browser runner opens the IDE page -> `mountIde` (`src/ide/index.ts` of the package) -> `WorkspaceSource` -> the injected transport -> Arbora -> the workspace host.

## Cross-repo seams

- Project journeys: `CONN-WORKSPACE-CONNECTOR-HOST-R001.3`, `CONN-WORKSPACE-CONNECTOR-HOST-R001.4`, `CONN-WORKSPACE-CONNECTOR-PROCESSES-R001`, `CONN-WORKSPACE-CONNECTOR-PROCESSES-R002` and `ARBORA-OPS-R995.2` provide; `IDE-PROOF-R001.1` to `IDE-PROOF-R001.5` consume. Contract: [contracts/project-journey.md](contracts/project-journey.md).
- Host parity and sandbox: `OVERSTORY-IDE-R001.7`, `OVERSTORY-IDE-R001.8`, `AXIL-CLIENT-R030.7`, `UNDERSTORY-SURFACES-R020.10` and `ARBORA-OPS-R995.4` provide; `IDE-PROOF-R001.6` and `IDE-PROOF-R001.7` consume. Contract: [contracts/host-acceptance.md](contracts/host-acceptance.md).
