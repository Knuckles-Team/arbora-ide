# IDE-EDITOR — Research

## Grounding

- Existing frame to replace: the overstory view `src/components/views/WorkspaceIDEView.tsx:75` embeds a full web workbench and polls an editor-context endpoint. `OVERSTORY-IDE-R001.1` hosts this editor in its place.
- Assistant context target: `src/lib/page-context.tsx:26` in overstory defines `PageContextContribution`. `IDE-EDITOR-R004.1` feeds it from the handle `context` event.
- Retired rows: `OVERSTORY-APPS-R034.1` (`specs/arbora-app-surface/requirements.md:169` in overstory) and `ARBORA-HOST-R032` (`specs/host-composition-boundary/requirements.md:191` in arbora) describe the old manifest. `ARBORA-OPS-R995.6` replaces them.
- Desktop host pattern: `axil/qt/city_widget.py:62` (`CityWidget`) loads a vendored embed in a web view. `AXIL-CLIENT-R030.1` copies it for the editor.
- Served operations: `ARBORA-OPS-R995.1` (`specs/hosted-api-operations/requirements.md:613` in arbora) and `ARBORA-OPS-R995.5` (line 617) provide the operations that these rows call.
- Draft changesets: `MEDULLA-SCM-R020.2` and `MEDULLA-SCM-R020.3` (`specs/source-changesets/requirements.md:52` and `:53` in medulla) provide accept and impact. `MEDULLA-SCM-R015.3` (line 39) selects the gates.
- Host channels: `CONN-WORKSPACE-CONNECTOR-HOST-R003.1` (`specs/host/requirements.md:20` in workspace-connector) is the watch channel. `CONN-WORKSPACE-CONNECTOR-PROCESSES-R002.2` and `CONN-WORKSPACE-CONNECTOR-PROCESSES-R003.1` relay the language server and debug adapter protocols.
- Package contract: `IDE-PACKAGE-R002.1` (`specs/package/requirements.md:15`), `IDE-PACKAGE-R002.2` (line 16) and `IDE-PACKAGE-R003.3` (line 23) give the records, the channel object and the shell bridge.
- Repository rules: `.specify/memory/constitution.md` articles R-V (agents propose, people accept) and R-VII (budgets are gates) bind `IDE-EDITOR-R003.3` and `IDE-EDITOR-R007.2`.

## Assumptions

- A-1: A modular web editor core that uses the platform selection on phones is the right base. Status: decided D-1. Decision: use it behind one adapter module.
- A-2: A language server client for the chosen editor core exists and uses a small message interface. Status: decided D-2. Decision: wrap it over the `lsp` channel.
- A-3: The editor core fits the 600 KiB gzip critical bundle. Status: decided D-3. Decision: the gate `tests/perf/budgets.test.ts::bundle_gzip_critical_path_600kib` measures it, and a failure moves features out of the critical chunk.
- A-4: The 44 CSS px touch target and the 24 CSS px WCAG 2.2 minimum are the right limits. Status: decided D-4. Decision: use 44 CSS px. The platform guidance of 44 pt and 48 dp exceeds the 24 px criterion.
- A-5: A phone web view may evict web storage. Status: decided D-5. Decision: the offline store uses the shell durable store only, and the layout store uses it with a browser-storage fallback.
- A-6: No operation lists file names across a whole workspace. Status: decided D-6. Decision: quick open ranks recent files and loaded pages. A file-name index is a non-goal of this spec.
- A-7: The context event can carry an agent request. Status: decided D-7. Decision: `IDE-EDITOR-R004.2` adds one `request` field to the `context` event payload. `IDE-PACKAGE-R001.2` now lists it with the `AgentRequest` type.
- A-8: Result files in the static analysis interchange format and in JUnit XML reach the editor as `CheckRun` records. Status: decided D-8. Decision: the editor never parses a result file; the host builds the records (`CONN-WORKSPACE-CONNECTOR-PROCESSES-R004.3`).
- A-9: The reference laptop and reference phone are fixed configurations. Status: decided D-9. Decision: `e2e/reference-devices.json` (planned) lists them, and the gate refuses a run on another machine class.

## Decisions

- D-1: One editor core with a mobile story. Reason: its documentation states native selection and screen-reader support on phones. The alternative with the richer desktop feature set states that mobile browsers are unsupported (source 1, source 2).
- D-2: The language client talks protocol bytes over an admitted channel. Reason: the host owns the server process, so the page needs no process rights.
- D-3: Budgets live in tests, not in prose. Reason: constitution article R-VII.
- D-4: Touch targets use 44 CSS px. Reason: it exceeds the WCAG 2.2 minimum and matches platform guidance (source 3).
- D-5: Durable data lives in the shell. Reason: store rules on a phone allow no download of code, and web storage may be evicted (source 4).
- D-6: Quick open uses loaded pages and recent files. Reason: an operation for a name index belongs to the door and the host. No row asks for it yet.
- D-7: One request field on the `context` event. Reason: the handle already has the event, and a new event name would grow the package contract.
- D-8: The host builds check records. Reason: one parser per result format belongs next to the tool run.
- D-9: A fixed device list. Reason: a budget without a named machine cannot fail the same way twice.

Sources, by number: 1 https://codemirror.net/ , 2 https://github.com/microsoft/monaco-editor , 3 https://www.w3.org/TR/WCAG22/#target-size-minimum , 4 https://developer.apple.com/app-store/review/guidelines/ . A reviewer must verify the facts from these pages before the rows land. The bundle size of the chosen core and the target-size values need the check first.

## Gap sweep

- crud: IDE-EDITOR-R001.1 (create and delete go through the file tree commands of IDE-EDITOR-R001.6. Save and rename use the same source)
- consumers: IDE-EDITOR-R009 (the three host interfaces call `mountIde`; the contracts list the provider rows)
- config: IDE-EDITOR-R001.5 (keymap profiles), IDE-EDITOR-R005.2 (key row layout) and IDE-EDITOR-R006.1 (the store cap of 200 MiB)
- docs: IDE-EDITOR-R010 (quickstart.md names the commands; the package README is a row of IDE-PACKAGE)
- observability: IDE-EDITOR-R007.2 (trace events for start and key-to-paint) and IDE-EDITOR-R009 (the handle `connection` and `review` events)
- security-privacy: IDE-EDITOR-R004.1 (secret-looking paths withheld), IDE-EDITOR-R003.3 (no agent write path) and IDE-EDITOR-R006.1 (no secret in the store)
- performance: IDE-EDITOR-R007.2 and IDE-EDITOR-R007.3
- deploy: n/a: the editor ships as part of the package release and holds no deploy step of its own
- non-goals: IDE-EDITOR-R001.6 (no extension host in a page), no file-name index (D-6), no agent as a co-editor (IDE-EDITOR-R008.2)

## Contradictions

- same-repo: none found. The stage tags follow the dependency direction S1 to S4. No row of an earlier stage depends on a later row.
- cross-repo-index: C-1 `IDE-PACKAGE-R001.2` listed the handle events without a request field. Resolution: decided D-7. The package row now holds the field. Row names are not duplicated: `pipelines-hook spec-id-index` is not reachable from this checkout, so the check used `grep` over the sibling worktrees.
- constitution: none found. Article R-VIII holds because no row swaps in the demo source on a failed read.
- ecosystem-boundaries: none found. The editor owns no operation, no channel server, no changeset logic and no process. Each seam sits in a contract file.

## Alternatives

- Keep embedding a full web workbench with an extension host. Rejected: it has no touch layout. It brings a second shell and a second authorization path. It contradicts the native goal.
- Build one native editor per interface. Rejected: three implementations share no review or offline logic and triple the test surface.
- Use an editor core that lists mobile browsers as unsupported. Rejected: the phone is a first-class host (constitution article R-II).
- Run extension code in the page or on the phone. Rejected: store rules forbid downloaded code on the device, and a page must never hold process rights.
- Let an agent write into a buffer and offer undo. Rejected: it breaks constitution article R-V, and a person cannot review an edit that already happened.
- Merge offline edits with a client-side merge. Rejected: the engine line merge is the one merge, and a second merge would drift from it.
- Save the layout in the page storage only. Rejected: a phone web view may evict it. `IDE-EDITOR-R001.6` uses the shell store with a fallback.

## Review

- Author: spec author for the editor family
- Reviewer: reviewer-arbora-ide
- R-1: Cross-review of the stage tags and the cross-repo cites. Closed by: IDE-EDITOR-R009 and the findings below.
- R-2: `PATH_ESCAPES_ROOT` contradicts the canonical `PATH_ESCAPE`. Closed by: IDE-EDITOR-R001.1, IDE-EDITOR-R001.6 and `contracts/files-watch-and-checks.md`.
- R-3: Adapter names (`core.ts`, `merge.ts`, `lsp.ts`, `parser.ts`) contradicted the four adapters of IDE-PACKAGE-R001.5. Closed by: IDE-EDITOR-R001.1, R001.2, R001.3 and R002.1.
- R-4: The terminal adapter had no editor row and no caller. Closed by: IDE-EDITOR-R001.7.
- R-5: The `review` event, `review.open` and `workspace.changeset.list` had no row that raises or reads them. Closed by: IDE-EDITOR-R003.5.
- R-6: Axil needs the `detach` event and `panel.show`. Closed by: IDE-EDITOR-R001.8.
- R-7: R002.2 (S1) read check results, which are S2. Closed by: IDE-EDITOR-R002.2 (diagnostics only) and IDE-EDITOR-R002.4 (failed results join Problems).
- R-8: R010 (S1) ran the S3 refusal `UNAVAILABLE_OFFLINE` and listed three refusals for five. Closed by: IDE-EDITOR-R010 (`WORKSPACE_TRUST_REQUIRED`).
- R-9: R009 listed `HOST_ORIGIN_REFUSED`, which `mountIde` never emits, and omitted new components. Closed by: IDE-EDITOR-R009.
- R-10: R002.1 omitted `WORKSPACE_TRUST_REQUIRED` for an `lsp` channel. Closed by: IDE-EDITOR-R002.1.
- R-11: The accept flow (own plan resend) contradicted the package text and axil's `confirm`. Closed by: IDE-EDITOR-R003.2 and `contracts/changeset-review.md`.
- R-12: The agent answer to a request had no stated path to the review view. Closed by: IDE-EDITOR-R004.2 (host dispatches `review.open`) and IDE-EDITOR-R003.5.
- R-13: The hardware keyboard report had no source. Closed by: IDE-EDITOR-R005.3 (`platform.update`). Open: understory has no row that sends it.
- R-14: Offline start had no input source and `OFFLINE_CONFLICT` had no emitter. Closed by: IDE-EDITOR-R006.1 (`connection.update`) and IDE-EDITOR-R006.2.
- R-15: Contract shapes differed from the package records (hunk fields, author kind `agent_run`, context fields, collab scope). Closed by: IDE-EDITOR-R004.2 (the five editor contract files hold the shapes).
