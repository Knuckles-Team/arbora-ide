# IDE-PACKAGE — Research

This file holds the editor-core assessment and the decisions that follow from it. It states capabilities and techniques only. Sources are bare URLs. Facts marked "to verify" in the assumptions ledger were not read from a primary source.

## Grounding

- Existing row: `CITY-PACKAGE-R001.3` at `specs/package/requirements.md:12` of the city repository. The no-network lint rule, copied as `IDE-PACKAGE-R001.3`.
- Existing row: `CITY-PACKAGE-R001.5` at `specs/package/requirements.md:14` of the city repository. The embed page boot, copied as `IDE-PACKAGE-R001.4`.
- Existing row: `CITY-PACKAGE-R003.3` at `specs/package/requirements.md:25` of the city repository. The build-time fetch with digests, copied as `IDE-PACKAGE-R001.6`.
- Existing row: `CITY-PACKAGE-R013` at `specs/package/requirements.md:56` of the city repository. The upstream registry, copied as `IDE-PACKAGE-R001.5`.
- Host contract precedent: `AXIL-CLIENT-R022.1` at `specs/desktop-client/requirements.md:106` of the desktop repository, and its contract `specs/desktop-client/contracts/city-embed.md:1`.
- Cross-repo row: `ARBORA-OPS-R995.1` (the operation set), `ARBORA-OPS-R995.2` (the channel endpoint) and `ARBORA-OPS-R995.4` (anonymous refusal), found with the registry of the program. The rows are planned in the Arbora repository.
- Cross-repo row: `PIPE-RELEASE-R033`, the shared npm lane, at `specs/ordered-digest-release/contracts/npm-lane.md:3` of the pipelines repository.
- Cross-repo row: `OVERSTORY-IDE-R001`, `AXIL-CLIENT-R030` and `UNDERSTORY-SURFACES-R020`, the three host rows that consume this package; planned in their repositories.
- Contract: `contracts/workspace-source.md:1` and `contracts/host-embedding.md:1`.
- Entry point: `src/embed/main.ts` and `src/ide/index.ts` (planned), reached by the rows `IDE-PACKAGE-R001.2` and `IDE-PACKAGE-R001.4`.
- Data store: none in the package. The shell bridge supplies the durable store (`IDE-PACKAGE-R003.3`).

## Editor core assessment

The embedded editor must run in a browser page, in a desktop web view and in a phone web view. It must give language features through a protocol, screen reader support, and a path to touch use.

### Capability comparison

| Option | Touch and phone | Accessibility | Language features | Licence | Extension model | Fit |
|---|---|---|---|---|---|---|
| Modular web editor core with one package per language | Uses the platform's native selection and editing on phones. A hosted-IDE vendor adopted it for mobile. | Documented screen reader and keyboard-only support. The content area needs an accessible name set by the integrator. | A language-server client package speaks a small JSON message interface, so a WebSocket relay fits. | Permissive (MIT) | Plain code modules; no extension host | Chosen |
| Monolithic web editor component | The vendor FAQ states that mobile browsers are not supported. Downstream projects report broken touch selection and paste. | An integrator guide exists. | Strongest desktop feature set. | Permissive (MIT) | Plain code modules | Rejected for touch |
| Full web workbench built from a desktop IDE's source | No touch or mobile statement. | Inherited from the desktop IDE. | The desktop extension API and a large ecosystem. | Permissive (MIT) | Extension host with extensions from an open registry or local packages | Rejected: second shell and second auth path |
| Framework for cloud and desktop IDEs | Desktop-first layout. No phone story. | Inherited from the framework. | Most desktop extensions through the open registry. | Weak copyleft (EPL-2.0); to verify against the primary licence file | Extension host | Rejected: heavier and desktop-first |
| GPU-rendered native editor | No web target. | Not assessed. | Native features. | Copyleft editor and server (GPL-3.0, AGPL-3.0), permissive UI crate | Native extensions | Rejected: copyleft and no web target |
| Terminal modal editors | No embedding story. | Terminal-bound. | Plugin-based. | Varies | Plugins | Rejected |

Sources:

- https://codemirror.net/
- https://www.npmjs.com/package/@codemirror/lsp-client
- https://bugzilla.mozilla.org/show_bug.cgi?id=2071227
- https://replit.com/blog/codemirror-mobile
- https://github.com/microsoft/monaco-editor
- https://gitlab.com/gitlab-org/gitlab/-/issues/32163
- https://discourse.nodered.org/t/cannot-select-copy-paste-with-monaco-editor-on-ipad-safari/77844
- https://github.com/gitpod-io/openvscode-server
- https://theia-ide.org/docs/faq/
- https://zed.dev/software-overview

### Other parts

- A terminal emulator for the web has a permissive licence and no dependencies. It offers add-on modules, a screen reader mode and a minimum contrast option. It makes no touch statement, so the key row and gestures of the editor family cover touch. Source: https://github.com/xtermjs/xterm.js
- A CRDT framework has a permissive licence and shared types. Its offline persistence providers store updates in the browser and sync the difference later. It has bindings for the chosen editor core. Source: https://github.com/yjs/yjs
- Parser grammars load one language at a time, so a language that no one opens costs no bytes.

## Extension ecosystem and its legal limits

- The extension marketplace of the largest desktop IDE vendor limits its offerings to that vendor's in-scope products. A product of ours must not depend on it. Sources: https://www-1.nuget.org/policies/Terms and https://www.eclipse.org/community/eclipse_newsletter/2020/march/1.php
- An open, vendor-neutral extension registry exists. It is open source, free to use for any tool, and defines its own API. Each extension keeps its own licence. Sources: https://eclipse.org/community/eclipse_newsletter/2021/january/1.php and https://en.wikipedia.org/wiki/Open_VSX
- Language intelligence and debugging use two open wire protocols. The specification pages do not state a licence for the schemas. The package depends on the wire protocols and checks the licence before it vendors a generated schema. Sources: https://microsoft.github.io/language-server-protocol/ and https://microsoft.github.io/debug-adapter-protocol/
- Decision: no extension host in stages S1 to S3. Tool packs from the open registry are admitted by digest. They hold server binaries and declarative contributions such as grammars, themes and snippets. They run only on the workspace host from stage S4. Extension code never runs in a page or on a phone.

## Environments and result formats

- A project declares its environment in a development container file. The reference implementation is a command line tool with a permissive licence. The package treats the file format as an interface. It treats the command line tool as a part of the workspace host. Sources: https://containers.dev/implementors/reference/ and https://github.com/devcontainers/cli
- A static-analysis interchange format is a JSON-based open standard. Source: https://www.oasis-open.org/?p=5122
- Test runners write JUnit-style XML reports.

## Phone and store rules

- A phone store forbids an app to download, install or execute code that introduces or changes features. It allows a narrow educational exception. It also treats a thin client for a cloud-based app as unfit. Consequence: the editor bundle ships inside the app, no extension code runs on the device. The app has real device functionality: offline local editing, local review and merge, a durable store, notifications and biometrics. Source: https://developer.apple.com/app-store/review/guidelines/
- Touch targets: WCAG 2.2 success criterion 2.5.8 sets a minimum of 24 by 24 CSS px at level AA. Platform guidance is 44 pt and 48 dp. The editor limit is 44 CSS px. Source: https://www.w3.org/TR/WCAG22/#target-size-minimum
- A phone web view may evict web storage, so the shell supplies a durable store.

## Assumptions

- A-1: The editor core bundle fits the 600 KiB gzip critical budget. Status: decided D-2. Decision: the bundle gate of `IDE-EDITOR-R007.2` measures it and fails above the limit; to verify.
- A-2: The terminal emulator needs no touch support from the package. Status: decided D-3. Decision: the key row and gestures of the editor family cover touch.
- A-3: The licence of the language server and debug adapter schemas allows vendoring. Status: decided D-4. Decision: the package depends on the wire protocols only and types the messages by hand until the licence is checked.
- A-4: A phone web view evicts web storage. Status: decided D-5. Decision: the shell supplies a durable store and `IDE-PACKAGE-R003.3` declares the fallback when it is absent; to verify.
- A-5: Test runners of the projects in `IDE-PROOF` write JUnit-style XML. Status: decided D-6. Decision: the workspace host owns the report parsing and the package consumes `CheckRun` records only; to verify per runner.
- A-6: The graph provider operations `source.tree` and `source.blob` are served by Arbora. Status: decided D-7. Decision: `operations.json` lists them only after `IDE-PACKAGE-R002.5` lands and the producer confirms them in the shared test vectors.
- A-7: A host can inject an object before the page script runs, or dispatch an event within 2000 ms. Status: resolved-by-fact `specs/desktop-client/contracts/city-embed.md:1`. Decision: copy the boot rule of the city page.
- A-8: The unsupported-version code and the invalid-record code are not in the shared taxonomy. Status: decided D-8. Decision: the package owns `HOST_CONTRACT_UNSUPPORTED` and `RECORD_INVALID` as entries of the refusal registry (`SCION-CONNECTOR-CONTROL-R025.10`) under the same naming rules.

## Decisions

- D-1: One editor package hosted by three interfaces, with the modular editor core. The core is the only candidate with a phone story and a language-server client package. It also has a permissive licence and a small modular bundle.
- D-2: The bundle size is a gate, not an estimate. The editor family owns the gate.
- D-3: Touch behaviour belongs to the editor family, not to the terminal emulator part.
- D-4: Depend on wire protocols, not on schema licences.
- D-5: The durable store is a shell capability with a declared fallback.
- D-6: Report parsing stays on the workspace host.
- D-7: The graph provider operations enter `operations.json` with their row.
- D-8: Two package-local codes are registry entries owned by this package. The orchestrator decision 3 adds five codes that other rows emit. The package emits `CHANNEL_STATE_ILLEGAL`. The refusal registry is the one list.
- D-9: Pin every runtime part exactly and register its licence, because a major version can change a licence.
- D-10: The embed page forbids network access with `connect-src 'none'`. The injected transport is the only way out.

## Gap sweep

- crud: IDE-PACKAGE-R002.1
- consumers: IDE-PACKAGE-R001.4
- config: IDE-PACKAGE-R003.1
- docs: IDE-PACKAGE-R001.1
- observability: n/a: the package emits the `connection` event of the handle and holds no trace sink. Hosts trace through the transport
- security-privacy: IDE-PACKAGE-R002.4
- performance: n/a: the budgets belong to the editor family and its bundle gate covers these entry points
- deploy: IDE-PACKAGE-R001.6
- non-goals: IDE-PACKAGE-R003.3

## Contradictions

- same-repo: none found against the constitution rows `IDE-PACKAGE-R001.3`, `R001.5`, `R002.3`, `R002.4` and `R003.3`.
- cross-repo-index: C-1 The program registry says the host contract carries `bundleVersion` but lists no code for an unsupported version. Resolution: decided D-8.
- constitution: none found; article R-I and the lint row agree on `src/ide/` and `src/source/`.
- ecosystem-boundaries: none found. The package owns what a person sees and the source contract, and the door and the host own the rest.

## Alternatives

- Keep embedding a full web workbench built from a desktop IDE and extend its bridge. It gives the fastest parity and the large extension ecosystem. Rejected: it has no touch story, it is a second shell with a second auth path. Its marketplace is closed to other products so it needs the open registry anyway. It contradicts a native editor.
- Build one native editor per interface (DOM, Qt, React Native). It gives the best raw feel. Rejected: three implementations and no shared review or offline logic.
- Use the monolithic web editor component with the strongest desktop language features. Rejected: its own FAQ states that mobile browsers are not supported, and downstream projects report broken touch selection and paste.
- Use a framework for cloud and desktop IDEs. Rejected: desktop-first layout, weak copyleft licence and a second shell.
- Use a GPU-rendered native editor. Rejected: copyleft licences and no web target.
- Load the editor from a remote origin in the phone app. Rejected: a store rule forbids code that changes features after review, and the app would be a thin client.
- Let the editor call the network directly with fetch and sockets. Rejected: it adds a second auth path and a credential in the page. The injected transport keeps both in the host.

## Review

- Author: spec author agent for the package and proof families
- Reviewer: reviewer-arbora-ide
- R-1: The registry stage of `IDE-PACKAGE-R001.6` is S2 while axil is the S2 consumer. Confirm the embed artifact is needed in S1 by overstory. Closed by: IDE-PACKAGE-R001.6 (overstory imports the npm entry points and needs no vendored embed).
- R-2: `IDE-PACKAGE-R001.4` ran the handshake of `R003.4` while `R003.4` depends on `R001.4`, a dependency cycle. Closed by: IDE-PACKAGE-R001.4 (the handshake is added by `R003.4` before the source call).
- R-3: The handle lacked the events and actions that axil and understory rows use: `detach`, `confirm`, `review.open`, `panel.show`, `platform.update`. An inbound connectivity report. Closed by: IDE-PACKAGE-R001.2 and `contracts/host-embedding.md`.
- R-4: The `context` event carried no `request` field for `IDE-EDITOR-R004.2`. Closed by: IDE-PACKAGE-R001.2 (`AgentRequest`).
- R-5: The embed page did not publish events or the handle to a host script. No host could reach `review` or `dispatch`. Closed by: IDE-PACKAGE-R001.4 (`arbora-ide:<event>` events and `window.arboraIde`).
- R-6: The operation list lacked `workspace.changeset.list` (decision D-7.5), so 43 became 44. Closed by: IDE-PACKAGE-R002.1.
- R-7: The route was `/api/v1/workspace/{id}/channel/{kind}` and the one-use ticket was missing (decision 2). Closed by: IDE-PACKAGE-R002.2 and `contracts/workspace-source.md` (plural route, `channel_id` ticket, secret-bearing kinds).
- R-8: `PATH_ESCAPES_ROOT` contradicts the canonical `PATH_ESCAPE` (decision 1). Closed by: IDE-PACKAGE-R002.4 and `contracts/workspace-source.md`.
- R-9: The new codes of decision 3 had no mapping or emitter. Closed by: IDE-PACKAGE-R002.4 (54 mapped codes and a fallback) and IDE-PACKAGE-R002.2 (`CHANNEL_STATE_ILLEGAL`).
- R-10: Codes the door emits for workspace reads (`SCOPE_REQUIRED`, `CONFIRMATION_REQUIRED`) and `OP_NOT_ALLOWED` had no worded state. Closed by: IDE-PACKAGE-R002.4.
- R-11: The contract said the host resolves plan previews, but the editor and axil resend with `plan_ref`. Closed by: `contracts/workspace-source.md` (`PlanPreview`; the page resends after approval) and IDE-PACKAGE-R002.1.
- R-12: Record fields differed from the workspace host data model (`rev`, `mtime_ns`, `if_match`, `diagnostics_count`, presence kind `agent_run`). Closed by: IDE-PACKAGE-R002.1 (the host model wins; R-16 confirmed the pass-through names against `ARBORA-OPS-R995.1`).
- R-13: `workspace.demo.get` has no package caller, because the demo source is in memory. Closed by: IDE-PACKAGE-R002.3 (answered by R-18: the operation is removed).
- R-14: The call-site path `src/ide/workbench.ts` contradicted the editor path. Closed by: IDE-PACKAGE-R001.2.
- R-15: `registerViewer` had no entry in `MountOptions`. Closed by: IDE-PACKAGE-R001.2 (`viewers`) and IDE-EDITOR-R001.4.
- R-16: Confirmed against `ARBORA-OPS-R995.1`: the contract used the singular route, lacked `session_id` in `ChannelOpen`. The `Workspace` record held `labels` and name-only `secret_refs` that the host model does not hold. The record now equals the host model plus `schema_version`. Closed by: IDE-PACKAGE-R002.1 and `contracts/workspace-source.md` (answers R-12)
- R-17: `registry_digest` was in `WorkspaceCapabilities` but `ARBORA-OPS-R995.6` does not serve it. The field is removed (the smaller change), and `workspace_id`, `session_id` and `focus_rules` are added to match R995.6. The drift test uses the fixture `operations.json`. Closed by: IDE-PACKAGE-R002.1
- R-18: `workspace.demo.get` had no package caller. It is removed from the 44-operation list, now 43. The demo source is marked by `isDemo`, not a record label. Closed by: IDE-PACKAGE-R002.3 (answers R-13)
- R-19: The platform kinds are `desktop`, `phone` and `web`, and `platform.update` and `connection.update` had no named sender. The phone host sends both (`UNDERSTORY-SURFACES-R020.5`, `.7`). Closed by: IDE-PACKAGE-R003.4 and `contracts/host-embedding.md`
- Facts checked: the web editor FAQ answers No to mobile browser support. The chosen core lists native selection on phones (both read on 2026-12-17). The bundle size and licence pins stay unverified until the gates run.
- R-20: The refusal table row cited its own list ("54 codes", "51 of the taxonomy"). That second list drifts from the other repositories. Closed by: IDE-PACKAGE-R002.4 (the registry of `SCION-CONNECTOR-CONTROL-R025.10` is the only list. The package holds a generated lock and a table keyed by it).
- R-21: `contracts/workspace-source.md` and `contracts/host-embedding.md` listed codes with meanings, a copy of the registry. Closed by: IDE-PACKAGE-R002.4 (the contracts point to the registry and list only the codes the seam carries).
- R-22: `HOST_CONTRACT_MAJOR` sat in `src/embed/host.ts`, so a host that mounts the editor directly could not read it. Closed by: IDE-PACKAGE-R003.4 (declared in `src/ide/contract.ts` and exported by the `./ide` entry, with a test that equals the package major).
