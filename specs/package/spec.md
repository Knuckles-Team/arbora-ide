# IDE-PACKAGE — Arbora IDE package

Owner: arbora-ide. Cross-repo IDs: `ARBORA-OPS-R946.1`, `ARBORA-OPS-R946.2`, `ARBORA-OPS-R946.4`, `PIPE-RELEASE-R033`, `OVERSTORY-IDE-R001`, `AXIL-CLIENT-R030`, `UNDERSTORY-SURFACES-R020`.
Public provenance: this specification. All required detail is below.

## Delivery mapping

Component: Arbora IDE package
Part: ide.package — Package and host embedding
Depends-on: PIPE-RELEASE-R033
References: [ecosystem boundaries](https://github.com/Knuckles-Team/pipelines/blob/main/reference/ecosystem-boundaries.md)

## Outcome

A host adds one dependency, `@knuckles-team/arbora-ide`, and gets the editor, the workspace contract and an embeddable page. The editor shows and edits. The host connects: it injects one transport that reaches Arbora, and it declares the native capabilities it has. Overstory, Axil and Understory host the same package.

## Why a new spec

No spec owns the editor package. The search ran in this repository and in the three host repositories.

- `git grep -n "WorkspaceSource" -- specs` in this repository found nothing.
- `git grep -n -i "arbora-ide\|IDE-PACKAGE" -- specs` in the Overstory, Axil, Understory and Arbora checkouts found nothing.
- The older Overstory rows for an embedded workbench frame are replaced by `OVERSTORY-IDE-R001` and are not a package.

The package mirrors the city package: one npm package, an engine entry, a source contract and an embed page (`CITY-PACKAGE-R001`).

## User Scenarios & Testing

### User Story 1 - A host mounts the editor with one dependency (Priority: P1)

A frontend developer adds `@knuckles-team/arbora-ide`, mounts the editor in a page and passes a workspace source. They need one import path per concern and no copy of the editor.

**Acceptance Scenarios**:

1. **Given** a host page with a container element, **When** it calls `mountIde` from `@knuckles-team/arbora-ide/ide` with a source, **Then** the workbench renders and `dispose()` releases every channel, listener and view.
2. **Given** a host imports a path that is not in the `exports` map, **When** the bundler resolves it, **Then** resolution fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`.
3. **Given** a response with an unknown field, **When** the source decodes it, **Then** the source refuses it as `RECORD_INVALID`.

### User Story 2 - A desktop or phone host embeds one page (Priority: P1)

A host loads the prebuilt embed page in a web view and injects its transport. A page without a host shows a labelled demo.

**Acceptance Scenarios**:

1. **Given** the embed page with no host object, **When** 2000 ms pass, **Then** the page shows the demo workspace with the `DEMO` badge.
2. **Given** the embed page with a host object, **When** it loads, **Then** the page reads `workspace.list` through the host transport.
3. **Given** a host whose major version differs, **When** it loads the page, **Then** the page shows `HOST_CONTRACT_UNSUPPORTED` and no live data.

### User Story 3 - A host themes the editor and declares what it can do natively (Priority: P2)

A host passes design tokens, reserves some shortcuts and declares its shell capabilities. A missing capability falls back in a declared way.

**Acceptance Scenarios**:

1. **Given** a host that sets `data-theme` to `dark`, **When** the value changes, **Then** the editor repaints without a reload.
2. **Given** a reserved chord, **When** a person presses it in the editor, **Then** it reaches the host.
3. **Given** a bridge with no `biometric` capability, **When** the editor needs it, **Then** it uses the host approval flow and shows a notice.

### User Story 4 - A host vendors a verified embed at build time (Priority: P2)

A desktop or phone build step fetches the embed bundle and verifies each file before it ships it.

**Acceptance Scenarios**:

1. **Given** a tampered tarball, **When** a host runs `arbora-ide-embed`, **Then** the command exits 3 and writes nothing.

### User Story 5 - The editor never holds a secret (Priority: P1)

A person works in a workspace with secret files. No credential or secret content reaches the page, a message or a log.

**Acceptance Scenarios**:

1. **Given** a path `.env`, **When** a refusal names it, **Then** the message shows `[secret path]`.
2. **Given** a transport rejection `REFUSED` with a code, **When** the source maps it, **Then** the editor shows one worded state.

### Edge Cases

- The socket of an open channel drops. The channel resumes from the last sequence number inside the resume window and closes with `CHANNEL_RESUME_EXPIRED` after it.
- A frame is larger than the channel limit. The source refuses it before it sends it.
- A live read fails. The editor shows the refusal and never swaps in the demo source.
- The host declares no capability. Every capability falls back and the editor shows a notice for each.
- The host loads the page from an origin it did not declare. The page refuses and mounts nothing.

## Requirements

- **FR-001**: One package has three entry points that resolve, build and release together. Rows: `IDE-PACKAGE-R001`, `IDE-PACKAGE-R001.1`, `IDE-PACKAGE-R001.6`.
- **FR-002**: The editor mounts with one call and the page boots live or demo. Rows: `IDE-PACKAGE-R001.2`, `IDE-PACKAGE-R001.4`.
- **FR-003**: The editor and the source hold no network code and every part sits behind one adapter. Rows: `IDE-PACKAGE-R001.3`, `IDE-PACKAGE-R001.5`.
- **FR-004**: The source contract has typed operations, closed records, resumable channels, a demo source and providers. Rows: `IDE-PACKAGE-R002`, `IDE-PACKAGE-R002.1`, `IDE-PACKAGE-R002.2`, `IDE-PACKAGE-R002.3`, `IDE-PACKAGE-R002.5`.
- **FR-005**: Every refusal is a worded state and no secret reaches the page. Rows: `IDE-PACKAGE-R002.4`.
- **FR-006**: The host themes the editor, routes shortcuts, declares capabilities and proves its version. Rows: `IDE-PACKAGE-R003`, `IDE-PACKAGE-R003.1`, `IDE-PACKAGE-R003.2`, `IDE-PACKAGE-R003.3`, `IDE-PACKAGE-R003.4`.

## Success Criteria

- **SC-001**: Every one of the seven `exports` subpaths resolves after the build and an unlisted path fails. Rows: `IDE-PACKAGE-R001.1`.
- **SC-002**: The embed page shows the demo within 2000 ms of load when no host exists. Rows: `IDE-PACKAGE-R001.4`.
- **SC-003**: A dropped channel resumes with no lost and no repeated frame. The machine has a test for each edge. Rows: `IDE-PACKAGE-R002.2`.
- **SC-004**: Every code of the refusal registry maps to a worded state of 20 words or fewer. No credential-shaped string appears in any message. Rows: `IDE-PACKAGE-R002.4`.
- **SC-005**: Each of the seven shell capabilities has one declared fallback, proven with an empty bridge. Rows: `IDE-PACKAGE-R003.3`.

## Assumptions

- The host injects an `ArboraTransport` that adds credentials on the host side and resolves approvals and plan references.
- Arbora serves the operations and the channel endpoint of `ARBORA-OPS-R946`.
- The three hosts run a web view or a browser page with module script and worker support.
- The workspace host, its files, terminals and language servers are out of scope. They belong to the workspace host family of repository-manager (the `glebe-connector` distribution).
