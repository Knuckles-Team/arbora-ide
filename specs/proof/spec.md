# IDE-PROOF — Proof across project kinds

Owner: ide-arbora-ide. Cross-repo IDs: `ARBORA-OPS-R995.2`, `ARBORA-OPS-R995.4`, `CONN-WORKSPACE-CONNECTOR-HOST-R001.3`, `CONN-WORKSPACE-CONNECTOR-HOST-R001.4`, `CONN-WORKSPACE-CONNECTOR-PROCESSES-R001`, `CONN-WORKSPACE-CONNECTOR-PROCESSES-R002`, `CONN-WORKSPACE-CONNECTOR-PROCESSES-R004`, `CONN-WORKSPACE-CONNECTOR-PROCESSES-R005`, `CONN-WORKSPACE-CONNECTOR-HOST-R001.5`, `ARBORA-OPS-R995.7`, `OVERSTORY-IDE-R001.7`, `OVERSTORY-IDE-R001.8`, `AXIL-CLIENT-R030.7`, `UNDERSTORY-SURFACES-R020.10`.
Public provenance: this specification. All required detail is below.

## Delivery mapping

Component: Proof
Part: ide.proof — Proof across project kinds
Depends-on: IDE-PACKAGE-R001.4, IDE-PACKAGE-R002.3, IDE-PACKAGE-R003.3
References: [Arbora IDE package](../package/spec.md)

## Outcome

The IDE builds and tests real projects of five kinds. It does so in the browser, the desktop web view and the phone app. The host is a real workspace host in a container. A project that the IDE cannot build and test is a defect of the IDE, not of the project. The journeys are the acceptance of the whole program.

## Why a new spec

No spec owns end-to-end proof of the IDE across project kinds. The search ran in this repository and in the host repositories.

- `git grep -n -i "projects.lock\|IDE-PROOF" -- specs` in this repository, and in the Overstory, Axil, Understory and Arbora checkouts, found nothing.
- Each host repository proves its own shell with its own acceptance row (`OVERSTORY-IDE-R001.8`, `AXIL-CLIENT-R030.7`, `UNDERSTORY-SURFACES-R020.10`). None proves the same journey across hosts or across project kinds.

The proof reuses the harness shape of the city package browser tests (`e2e/*.browser.ts`). It adds a workspace host in a container.

## User Scenarios & Testing

### User Story 1 - A maintainer proves each project kind builds in the IDE (Priority: P1)

A maintainer runs the journey for five project kinds. They are a game, a Rust crate, a Python connector, a web interface and one public project. Each journey installs, builds, shows problems and runs tests through the IDE.

**Acceptance Scenarios**:

1. **Given** the pinned checkout of the game, **When** the stage S2 journey runs, **Then** install, dev server, port preview, edit with reload and unit tests pass.
2. **Given** the pinned checkout of a Rust crate on a build host, **When** an error is injected, **Then** the Problems panel lists it within 10 s and the terminal test run exits 0.
3. **Given** a lock entry with a short revision, **When** the lock test runs, **Then** it fails.

### User Story 2 - A release manager proves the same journey in three hosts (Priority: P1)

A release manager runs one parity script in the browser, the desktop web view and the phone app. Each host declares its shell capabilities and shows the fallback of each absent one.

**Acceptance Scenarios**:

1. **Given** the three hosts, **When** the parity journey runs, **Then** it passes in each and each absent capability shows its fallback.

### User Story 3 - A visitor sees the demo workspace and nothing else (Priority: P2)

An anonymous visitor opens the same page and reads the labelled demo workspace. The terminal, task and port requests refuse with worded states.

**Acceptance Scenarios**:

1. **Given** the anonymous sandbox, **When** a visitor asks for a terminal, **Then** the page shows `CAPABILITY_ABSENT` and no process starts.
2. **Given** the same page without the sandbox flag, **When** an anonymous visitor opens it, **Then** the page shows `WORKSPACE_ANONYMOUS_REFUSED`.

### Edge Cases

- The pinned public project disappears upstream. The lock names a revision, the journey fails with the fetch error. The lock entry is replaced in a reviewed change.
- A journey leaks a credential into a screenshot or a transcript. The credential-shape scan fails the run.
- A host lacks a shell capability. The parity run checks the fallback and does not skip the step.
- The build host is unreachable. The journey reports `WORKSPACE_LOCATION_UNREACHABLE` and fails.

## Requirements

- **FR-001**: Each project kind builds, shows problems and runs tests through the IDE. Rows: `IDE-PROOF-R001`, `IDE-PROOF-R001.1`, `IDE-PROOF-R001.2`, `IDE-PROOF-R001.3`, `IDE-PROOF-R001.4`, `IDE-PROOF-R001.5`, `IDE-PROOF-R001.8`.
- **FR-002**: The same journey passes in three hosts. Rows: `IDE-PROOF-R001.6`.
- **FR-003**: The anonymous sandbox opens the demo and refuses exec requests. Rows: `IDE-PROOF-R001.7`.

## Success Criteria

- **SC-001**: Five project journeys pass, and each ends within 900 s. Rows: `IDE-PROOF-R001.1`, `IDE-PROOF-R001.2`, `IDE-PROOF-R001.3`, `IDE-PROOF-R001.4`, `IDE-PROOF-R001.5`, `IDE-PROOF-R001.8`.
- **SC-002**: The parity journey passes in 3 of 3 hosts. Rows: `IDE-PROOF-R001.6`.
- **SC-003**: The sandbox journey shows 3 of 3 worded refusals, the anonymous refusal without the flag and 0 process starts. Rows: `IDE-PROOF-R001.7`.

## Assumptions

- A workspace host runs in a container in CI, and a second location stands in for the build host.
- The pinned revisions in `e2e/projects.lock` stay fetchable.
- A device farm or an emulator runs the phone host.
- The stage labels order the work. No row depends on a later stage, so S1 journeys use the terminal and S2 adds check runs and preview.
