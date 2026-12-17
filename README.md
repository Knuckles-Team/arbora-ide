# Arbora IDE

<p align="center">
  <strong>One native editor and development environment for every Arbora interface.</strong><br>
  <sub>An npm package that Overstory, Axil and Understory host, with one contract to any workspace.</sub>
</p>

<p align="center">

[![npm version](https://img.shields.io/npm/v/%40knuckles-team%2Farbora-ide)](https://www.npmjs.com/package/@knuckles-team/arbora-ide)
[![Specifications](https://img.shields.io/badge/docs-specifications-526cff)](specs/README.md)
[![GitHub license](https://img.shields.io/github/license/Knuckles-Team/arbora-ide)](LICENSE)
[![Build](https://github.com/Knuckles-Team/arbora-ide/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Knuckles-Team/arbora-ide/actions/workflows/ci.yml)
[![GitHub Repo stars](https://img.shields.io/github/stars/Knuckles-Team/arbora-ide)](https://github.com/Knuckles-Team/arbora-ide/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/Knuckles-Team/arbora-ide)](https://github.com/Knuckles-Team/arbora-ide/forks)
[![GitHub contributors](https://img.shields.io/github/contributors/Knuckles-Team/arbora-ide)](https://github.com/Knuckles-Team/arbora-ide/graphs/contributors)
[![GitHub last commit](https://img.shields.io/github/last-commit/Knuckles-Team/arbora-ide)](https://github.com/Knuckles-Team/arbora-ide/commits/main)
[![GitHub pull requests](https://img.shields.io/github/issues-pr/Knuckles-Team/arbora-ide)](https://github.com/Knuckles-Team/arbora-ide/pulls)
[![GitHub issues](https://img.shields.io/github/issues/Knuckles-Team/arbora-ide)](https://github.com/Knuckles-Team/arbora-ide/issues)
[![GitHub top language](https://img.shields.io/github/languages/top/Knuckles-Team/arbora-ide)](https://github.com/Knuckles-Team/arbora-ide)
[![npm downloads](https://img.shields.io/npm/dm/%40knuckles-team%2Farbora-ide)](https://www.npmjs.com/package/@knuckles-team/arbora-ide)
[![npm license](https://img.shields.io/npm/l/%40knuckles-team%2Farbora-ide)](LICENSE)

</p>

## What it is

Arbora IDE is the editor of the Arbora ecosystem. It runs in the browser host (Overstory), the desktop host (Axil) and the phone host (Understory) from one package. It shows a workspace, edits it, reviews the changes that an agent proposes, and runs a terminal, language servers and checks on the workspace host. It holds no network code and no credential. The host injects one transport, and every read, write and stream goes through Arbora.

An agent never writes into a buffer. It proposes a changeset, and a person accepts each hunk.

## Status

Pre-release, version `0.0.0`. This repository holds the specifications, the package manifest and the release workflows. The code lands row by row from the specs; nothing is published to the registry yet. Status of each requirement is computed from the specs and the landed commits, never written by hand.

## The three entry points

The package `@knuckles-team/arbora-ide` has three entry points and one command.

| Entry point | Use |
|---|---|
| `@knuckles-team/arbora-ide/ide` | The editor. A host calls `mountIde(container, { source })` and gets a handle with `open`, `dispatch`, `getState`, `on` and `dispose`. `ide/ide.css` holds the styles, and the host sets the `--ide-*` design tokens. |
| `@knuckles-team/arbora-ide/source` | The `WorkspaceSource` contract: typed operations, closed records, resumable channels, and a read-only labelled demo source (`createDemoSource`). `createArboraSource(transport)` builds a live source from the transport that the host injects. |
| `@knuckles-team/arbora-ide/embed` | The embeddable page for a web view. It reads the injected `window.arboraIdeHost`, goes live through that transport, and shows the demo workspace when no host is present. |

A host that vendors the page fetches and verifies it at build time:

```sh
npx arbora-ide-embed --out vendor/ide
```

## Specifications

Every requirement lives in [`specs/`](specs/README.md) under the organization [spec standard](https://github.com/Knuckles-Team/pipelines/blob/main/reference/spec-standard.md).

- [IDE-PACKAGE](specs/package/spec.md): the package, the `WorkspaceSource` contract and host embedding.
- [IDE-EDITOR](specs/editor/spec.md): the editor, its language and review features, and the workbench layout.
- [IDE-PROOF](specs/proof/spec.md): the proof across project kinds.

Contributors and coding agents start with [AGENTS.md](AGENTS.md) and the [constitution](.specify/memory/constitution.md).

## License

[MIT](LICENSE). Third-party parts and their licences are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
