# IDE-EDITOR — Quickstart

The shortest served proof mounts the editor against a workspace host in a container. It opens a file, edits, saves, reads a diagnostic and accepts one hunk of an agent draft.

## Scenario

1. Start the workspace host fixture. It holds one tenant, one principal and a checked-out sample project (the container fixture of the proof family).
2. Open the embed page in a real browser. The page boots through `IDE-PACKAGE-R001.4` and calls `mountIde`.
3. Open a source file, type a change and save. Check that the host file holds the change and the buffer returns to Clean.
4. Change the same file on the host, then save again. Check that the editor shows FILE_CONFLICT and opens the merge view.
5. Introduce a type error. Check that the Problems panel lists it and a click opens its position.
6. Propose a draft with three hunks from the agent side. Accept one hunk. Check one changeset, two hunks still Proposed, and no change to the buffer before the accept.
7. Go offline, edit, then return online. Check that the edits become a draft and that an overlap opens the conflict view (stage S3).

## Commands

Run the unit and machine tests:

```text
npm run test -- tests/ide
```

Run the budget gates:

```text
npm run test -- tests/perf/budgets.test.ts
npm run e2e -- e2e/perf.browser.ts
```

Run the served journey and the browser gates:

```text
npm run e2e -- e2e/editor-journey.browser.ts e2e/a11y.browser.ts e2e/compact.browser.ts
```

Check the specs:

```text
PIPELINES_READINESS_BLOCKING=1 pipelines-hook spec
```

The served journey proves `IDE-EDITOR-R010`. The budget gates prove `IDE-EDITOR-R007.2` and `IDE-EDITOR-R007.3`.
