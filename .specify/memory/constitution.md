# Arbora IDE constitution

This repository inherits the [organization constitution](https://github.com/Knuckles-Team/pipelines/blob/main/.specify/memory/constitution.md) version 1.14.0. Every article of that constitution applies here. This file adds only the rules and limits of this repository.

**Inherits**: organization constitution v1.14.0 | **Version**: 1.0.0 | **Ratified**: 2026-12-17 | **Last amended**: 2026-12-17

## Organization standards

- [Spec standard](https://github.com/Knuckles-Team/pipelines/blob/main/reference/spec-standard.md): one owning spec per capability, computed states, `Spec:` trailers.
- [Ecosystem boundaries](https://github.com/Knuckles-Team/pipelines/blob/main/reference/ecosystem-boundaries.md): which repository owns which requirement.
- [Wording standard](https://github.com/Knuckles-Team/pipelines/blob/main/reference/ste.md): sentences of 20 words or fewer, with `must`, `should`, or `may`.

## Repository articles

### R-I. The editor shows; the host connects

The editor and the source module hold no network code. The host injects one transport that forwards an Arbora operation or opens an Arbora channel. All workspace data comes through Arbora.

**Enforced by:** ESLint `no-restricted-globals` and `no-restricted-imports` over `src/ide/` and `src/source/` (`IDE-PACKAGE-R001.3`).

**Plan check:** Does every new read, write and stream go through the injected transport?

### R-II. One editor for every interface

Overstory, Axil and Understory host the same package. A feature that only one host can show is a shell capability that the host declares, never a fork of the editor.

**Enforced by:** the shell-capability list of `IDE-PACKAGE-R003.3` and the host-parity test of `IDE-PROOF-R001.6`.

**Plan check:** Is the change a shell capability with a declared fallback, or editor code that runs in every host?

### R-III. Reuse the open protocols and parts

Language intelligence uses the language server protocol. Debugging uses the debug adapter protocol. Terminals, parsing, collaboration and diagnostics use a maintained open-source part before any code of ours. Every runtime part is permissively licensed and listed with its licence.

**Enforced by:** `tests/package/upstream.test.ts::tiers_licences_and_notices` (`IDE-PACKAGE-R001.5`).

**Plan check:** Does a maintained part already do this, and is it behind one adapter module?

### R-IV. The editor never decides and never holds a secret

Arbora authorizes every operation. The editor holds no policy, no credential and no approval rule. A secret value never enters a page, a message, a log or a stored buffer.

**Enforced by:** `tests/source/secrets.test.ts::no_credential_reaches_the_page` (`IDE-PACKAGE-R002.4`).

**Plan check:** Does any new field carry a credential or a secret path content?

### R-V. Agents propose, people accept

An agent never writes into a buffer or a file. It proposes a changeset, and a person accepts each hunk. The only write path from a proposal is the accept action.

**Enforced by:** `tests/ide/review.test.ts::no_agent_write_path` (`IDE-EDITOR-R003.3`).

**Plan check:** Can the change write agent text without an accept action?

### R-VI. Every lifecycle is an explicit machine

Connection, buffer sync, review, offline queue and trust display each are one state machine with named states, events, one transition function and a test per edge.

**Enforced by:** the per-machine edge tests named in each spec.

**Plan check:** Does a new status use an explicit machine rather than a flag or a nullable value?

### R-VII. Budgets are gates

Start time, input delay, bundle size, memory and large-tree behaviour are measured. A change that breaks a limit fails CI.

**Enforced by:** `tests/perf/budgets.test.ts` and `e2e/perf.browser.ts` (`IDE-EDITOR-R007.2`).

**Plan check:** Which limit does the change touch, and does the measured value stay inside it?

### R-VIII. Demo is never a fallback

The demo source runs only when the host injects no transport or asks for it. A failed live read shows the refusal and never swaps in demo data. The demo workspace is read only and starts no process.

**Enforced by:** `tests/source/demo.test.ts::demo_is_labelled_read_only_and_never_a_fallback` (`IDE-PACKAGE-R002.3`).

**Plan check:** Does a failure path keep the live source and show the refusal?

## Repository limits

| Limit | Value | Source |
|---|---|---|
| Start to first keystroke, warm cache, reference laptop | 1.2 s or less (p95) | `IDE-EDITOR-R007.2` |
| Key to paint, 1 MiB file, reference phone | 50 ms or less (p95) | `IDE-EDITOR-R007.2` |
| Critical-path bundle, gzip | 600 KiB or less | `IDE-EDITOR-R007.2` |
| Open buffer memory | 64 MiB per open file or less | `IDE-EDITOR-R007.3` |

Amend this file in a reviewed change. State the impact in the pull request. When the organization constitution changes its version, update the **Inherits** line in the same change.
