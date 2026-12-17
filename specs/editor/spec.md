# IDE-EDITOR — Editor

Owner: arbora-ide. Cross-repo IDs: MEDULLA-SCM-R020.2, MEDULLA-SCM-R020.3, ARBORA-OPS-R995.1, ARBORA-OPS-R995.5, CONN-WORKSPACE-CONNECTOR-HOST-R002.2, CONN-WORKSPACE-CONNECTOR-HOST-R003.1, CONN-WORKSPACE-CONNECTOR-PROCESSES-R002.2, CONN-WORKSPACE-CONNECTOR-PROCESSES-R003.1, CONN-WORKSPACE-CONNECTOR-PROCESSES-R001.

## Delivery mapping

Component: Editor
Part: ide.editor — Editor

## User Scenarios & Testing

### User Story 1 - Edit files safely in a workspace (Priority: P1)

A developer opens a workspace in any interface. The editor shows the file tree, opens files, edits them and saves them with a revision check. The developer loses no edit when the file changes on the host.

**Acceptance Scenarios**:

1. **Given** an open buffer in state Clean, **When** the person types and saves, **Then** the buffer sends `If-Match` with its revision and returns to Clean.
2. **Given** an open buffer whose file changed on the host, **When** the person saves, **Then** the editor shows FILE_CONFLICT and opens the three-way merge view.
3. **Given** a directory of 100000 files, **When** the person expands it, **Then** the first page of 1000 entries shows within 300 ms.

### User Story 2 - Understand and fix code (Priority: P1)

A developer sees diagnostics, completion, hover and definition from the language server of the workspace host. Later stages add debugging and a test explorer.

**Acceptance Scenarios**:

1. **Given** a file with a language server running, **When** the server publishes a diagnostic, **Then** the Problems panel lists it and a click opens its position.
2. **Given** a server that lacks a capability, **When** the person opens the menu, **Then** the editor hides that feature.
3. **Given** a debug session at a breakpoint, **When** the person steps, **Then** the stack and variables update within 200 ms p95.

### User Story 3 - Review what an agent proposes (Priority: P1)

A person reviews a draft changeset hunk by hunk, sees the impact, and accepts only the hunks they trust. No agent writes into a buffer.

**Acceptance Scenarios**:

1. **Given** a draft with three hunks, **When** the person accepts one, **Then** the engine applies one changeset and two hunks stay Proposed.
2. **Given** a hunk whose base moved, **When** the person accepts it, **Then** the editor refreshes the hunk and asks again.
3. **Given** a Proposed hunk on an open buffer, **When** the buffer renders, **Then** the text and revision stay unchanged and the overlay marks the lines.

### User Story 4 - Work from a phone and offline (Priority: P2)

A developer reviews, edits and approves from a phone, including without a connection. The editor merges the offline edits later and overwrites nothing.

**Acceptance Scenarios**:

1. **Given** a viewport below 768 CSS px, **When** the editor mounts, **Then** it shows one pane and every target measures 44 CSS px or more.
2. **Given** pending offline edits, **When** the connection returns, **Then** the edits become a draft changeset and overlaps open the conflict view.

### User Story 5 - Work with other people (Priority: P3)

Several people see each other's cursors and edit one buffer. An agent never joins as an editor.

**Acceptance Scenarios**:

1. **Given** two people in one file, **When** both type, **Then** both editors converge on one text within 300 ms p95.

### Edge Cases

- A file over 10 MiB opens read-only and virtualized. A file over 100 MiB shows FILE_TOO_LARGE.
- A secret-looking path never enters the published context or the offline store.
- A host without a shell capability uses the one declared fallback and never fails silently.
- A failed live read shows its refusal and never swaps in demo data.
- The `watch` channel overflows with WATCH_OVERFLOW. The editor rescans the open directories.

## Requirements

- **FR-001**: The editor opens, edits, saves and merges files with revision checks, and shows the workbench layout. Rows: `IDE-EDITOR-R001`, `IDE-EDITOR-R001.1`, `IDE-EDITOR-R001.6`, `IDE-EDITOR-R001.7`, `IDE-EDITOR-R001.8`.
- **FR-002**: The editor offers editing features, syntax, viewers and commands in every host. Rows: `IDE-EDITOR-R001.2`, `IDE-EDITOR-R001.3`, `IDE-EDITOR-R001.4`, `IDE-EDITOR-R001.5`.
- **FR-003**: The editor shows language intelligence, problems, debugging and tests over admitted channels. Rows: `IDE-EDITOR-R002`, `IDE-EDITOR-R002.1`, `IDE-EDITOR-R002.2`, `IDE-EDITOR-R002.3`, `IDE-EDITOR-R002.4`.
- **FR-004**: The editor reviews draft changesets per hunk and writes only through accept. Rows: `IDE-EDITOR-R003`, `IDE-EDITOR-R003.1`, `IDE-EDITOR-R003.2`, `IDE-EDITOR-R003.3`, `IDE-EDITOR-R003.4`, `IDE-EDITOR-R003.5`.
- **FR-005**: The editor publishes bounded workspace context to the assistant and turns answers into drafts. Rows: `IDE-EDITOR-R004`, `IDE-EDITOR-R004.1`, `IDE-EDITOR-R004.2`.
- **FR-006**: The editor works on a phone with a compact layout, a key row, gestures and voice. Rows: `IDE-EDITOR-R005`, `IDE-EDITOR-R005.1`, `IDE-EDITOR-R005.2`, `IDE-EDITOR-R005.3`, `IDE-EDITOR-R005.4`, `IDE-EDITOR-R005.5`.
- **FR-007**: The editor keeps edits offline and merges them after reconnect. Rows: `IDE-EDITOR-R006`, `IDE-EDITOR-R006.1`, `IDE-EDITOR-R006.2`, `IDE-EDITOR-R006.3`.
- **FR-008**: The editor meets accessibility and speed limits that CI measures. Rows: `IDE-EDITOR-R007`, `IDE-EDITOR-R007.1`, `IDE-EDITOR-R007.2`, `IDE-EDITOR-R007.3`.
- **FR-009**: The editor shows presence and live co-editing. Rows: `IDE-EDITOR-R008`, `IDE-EDITOR-R008.1`, `IDE-EDITOR-R008.2`.
- **FR-010**: One call site mounts every component, and a browser journey proves the served path. Rows: `IDE-EDITOR-R009`, `IDE-EDITOR-R010`.

## Success Criteria

- **SC-001**: Warm start to first keystroke takes 1.2 s p95 or less. Key to paint takes 16 ms p95 or less on desktop. Rows: `IDE-EDITOR-R007.2`.
- **SC-002**: The critical bundle measures 600 KiB gzip or less, and one open file uses 64 MiB or less. Rows: `IDE-EDITOR-R007.2`, `IDE-EDITOR-R007.3`.
- **SC-003**: No test finds a path that writes proposal text into a buffer without an accept. Rows: `IDE-EDITOR-R003.3`.
- **SC-004**: The automated accessibility check reports no WCAG 2.2 AA violation. Rows: `IDE-EDITOR-R007.1`.
- **SC-005**: Every offline edit survives a reconnect merge. Rows: `IDE-EDITOR-R006.2`.
- **SC-006**: The served browser journey passes against a real workspace host. Rows: `IDE-EDITOR-R010`.

## Assumptions

- The package contract rows of `IDE-PACKAGE` provide the transport and the channel object. They also provide the shell bridge that these rows use.
- The door, the engine and the workspace host provide the operations and channels that the contracts list.
- The reference laptop and the reference phone are listed in `e2e/reference-devices.json` (planned).

## Why a new spec

The search `git grep -n "buffer\|hunk\|language server" -- specs` over this repository finds no row, because the repository holds no earlier spec. The editor behaviour is new here. The hosts keep only their page rows: `OVERSTORY-IDE-R001` mounts this editor and holds none of its behaviour.
