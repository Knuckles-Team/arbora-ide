# IDE-PROOF — Research

Governing spec: [spec.md](spec.md).

## Grounding

- Existing row: `IDE-PACKAGE-R001.4`, the embed page that the sandbox and parity journeys load (`specs/package/requirements.md`).
- Existing row: `IDE-PACKAGE-R002.3`, the demo source that the sandbox journey checks.
- Existing row: `IDE-PACKAGE-R003.3`, the shell capabilities that the parity journey checks.
- Harness precedent: the city package browser test `e2e/embed.browser.ts` of `CITY-PACKAGE-R001.5`, row line `specs/package/requirements.md:14` of the city repository.
- Cross-repo row: `CONN-WORKSPACE-CONNECTOR-HOST-R001.3` (environment resolution) and `CONN-WORKSPACE-CONNECTOR-HOST-R001.4` (locations), planned in the workspace connector repository.
- Cross-repo row: `CONN-WORKSPACE-CONNECTOR-PROCESSES-R001` (terminals) and `CONN-WORKSPACE-CONNECTOR-PROCESSES-R002` (language servers), planned in the same repository.
- Cross-repo row: `ARBORA-OPS-R995.2` (channel endpoint) and `ARBORA-OPS-R995.4` (anonymous refusal), planned in the Arbora repository.
- Cross-repo row: `OVERSTORY-IDE-R001.7`, `OVERSTORY-IDE-R001.8`, `AXIL-CLIENT-R030.7` and `UNDERSTORY-SURFACES-R020.10`, the host acceptance rows.
- Contract: `contracts/project-journey.md:1` and `contracts/host-acceptance.md:1`.
- Entry point: `e2e/harness/host.ts` (planned), reached by `IDE-PROOF-R001.1` and `IDE-PROOF-R001.2`.
- Data store: `e2e/projects.lock` (planned), read by `IDE-PROOF-R001.5`.

## Assumptions

- A-1: The pinned public project stays fetchable at its revision. Status: decided D-1. Decision: the lock holds the URL and the 40 character revision, and a failed fetch fails the journey with the fetch error.
- A-2: A device farm or an emulator can run the phone app in CI. Status: decided D-2. Decision: `e2e/parity/hosts/phone.ts` starts whichever the CI job configures; to verify when the phone host row lands.
- A-3: The stage labels of the registry order the work. Status: decided D-3. Decision: no row depends on a later stage. A journey step that needs a later-stage row moves to a row of that stage.
- A-4: The debug step of the Python journey needs the debug adapter channel. Status: decided D-4. Decision: the breakpoint and the step assertions both wait for the debug rows at S4, so no S1 row asserts a breakpoint.
- A-5: The host starters can run headless. Status: decided D-5. Decision: each starter documents its run mode in `e2e/parity/hosts/types.ts`.

## Decisions

- D-1: Pin every fixture by a 40 character revision in one lock file. The one project that is not ours is named only there.
- D-2: One parity script runs on all hosts. A host declares its capabilities and the script checks the fallback of each absent one.
- D-3: The journeys are the program acceptance. A defect found by a journey is filed against the owning row in the owning repository.
- D-4: The Python journey leaves the debugger assertions to S4.
- D-5: Artifacts never hold a credential. A fixture builds credential strings at run time and the harness scans artifacts.
- D-6: Restage by the orchestrator decision 4. The game journey is S2. The S1 journeys prove terminal builds, diagnostics and the review flow. `IDE-PROOF-R001.8` holds the S2 check runs and the port preview.

## Gap sweep

- crud: IDE-PROOF-R001.1
- consumers: IDE-PROOF-R001.6
- config: IDE-PROOF-R001.5
- docs: n/a: the quickstart names the commands and the specs hold the rest
- observability: IDE-PROOF-R001
- security-privacy: IDE-PROOF-R001.7
- performance: IDE-PROOF-R001.1
- deploy: n/a: the proof is a test suite and deploys nothing
- non-goals: IDE-PROOF-R001.5

## Contradictions

- same-repo: C-1 The preview and check-run steps need workspace connector rows at S2 (ports, tasks and test results). Resolution: decided D-6 moves them to S2 rows.
- cross-repo-index: C-2 `IDE-PROOF-R001.3` named a breakpoint, and the debug rows of the editor family are S4. Resolution: decided D-4.
- constitution: none found; the proof keeps article R-II through the parity row.
- ecosystem-boundaries: none found; the proof drives the IDE page and routes every defect to the owning repository.

## Alternatives

- Prove each host only in its own repository. Rejected: nothing then shows that the same editor behaves the same on the three hosts.
- Use recorded responses instead of a real workspace host. Rejected: a recording cannot show that a build, a language server or a test run works.
- Vendor the public project into this repository. Rejected: a copy drifts, adds a licence burden and hides the pin.
- Use floating branches for fixtures. Rejected: a moving revision makes a failure unreproducible.
- Mock the phone host with a desktop browser at a small size. Rejected: it cannot prove the shell capabilities or the store rules.

## Review

- Author: spec author agent for the package and proof families
- Reviewer: reviewer-arbora-ide
- R-1: The journeys need the S2 rows for preview and check runs but carry the label S1. Closed by: IDE-PROOF-R001.1 (now S2), IDE-PROOF-R001.8 (new S2 row) and decided D-6.
- R-2: R001.3 asserted a breakpoint at S1, but the debug rows are S4. Closed by: IDE-PROOF-R001.3 and decided D-4.
- R-3: S1 journeys lacked the review flow and the terminal panel of decision 4. Closed by: IDE-PROOF-R001.2, R001.3, R001.4 and R001.5.
- R-4: R001.7 expected `WORKSPACE_ANONYMOUS_REFUSED` from a sandbox that sends no call. Closed by: IDE-PROOF-R001.7 and `contracts/host-acceptance.md`.
- R-5: No row started the door, so the journeys could not reach the host. Closed by: IDE-PROOF-R001 (`e2e/harness/door.ts`).
- R-6: R001.3 refused nothing although it checks `ENVIRONMENT_UNRESOLVED`. Closed by: IDE-PROOF-R001.3 (a fixture that cannot resolve).
- R-7: R001.6 omitted the check-run and review rows it uses. Closed by: IDE-PROOF-R001.6.
