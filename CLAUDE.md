# AGENTS.md — arbora-ide

Guidance for coding agents and contributors working in this repository.

## What this repository owns

The editor and development environment that Overstory, Axil and Understory host. One npm package, `@knuckles-team/arbora-ide`, holds the editor, the workbench layout, the `WorkspaceSource` contract and the embeddable page.

| Owns | Never owns (route it to) |
|---|---|
| The editor, its language and review features, the workbench layout, the compact touch layout | Served operations, admission and channels (arbora, `ARBORA-`) |
| The `WorkspaceSource` contract, its schemas and the demo source | Files, terminals, language servers and tasks on a host (repository-manager, `RM-WORKSPACE-`, the `glebe-connector` host) |
| The embed page and the shell-bridge contract | The page shell of a host (overstory, axil, understory) |
| The npm package and its release | Facts, changesets, impact and gates (medulla, `MEDULLA-`) |

## Rules

1. Read the spec before code. Find the owning row with `git grep -n "<term>" -- specs`.
2. `src/ide/` and `src/source/` never call `fetch`, `WebSocket`, `EventSource` or `XMLHttpRequest`. The host injects the transport.
3. Reuse a maintained open-source part before writing code; one adapter module per part.
4. An agent never writes a buffer. It proposes a changeset; a person accepts hunks.
5. Never stage with `git add -A` or `git add .`; list explicit paths.
