# Project journey harness contract

Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-HOST-R001.3
Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-HOST-R001.4
Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-HOST-R001.5
Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-PROCESSES-R001
Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-PROCESSES-R002
Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-PROCESSES-R004
Provider: workspace-connector CONN-WORKSPACE-CONNECTOR-PROCESSES-R005
Provider: arbora ARBORA-OPS-R995.2
Provider: arbora ARBORA-OPS-R995.7
Consumer: arbora-ide IDE-PROOF-R001.1
Consumer: arbora-ide IDE-PROOF-R001.2
Consumer: arbora-ide IDE-PROOF-R001.3
Consumer: arbora-ide IDE-PROOF-R001.4
Consumer: arbora-ide IDE-PROOF-R001.5
Consumer: arbora-ide IDE-PROOF-R001.8

The journeys run the IDE page against a real workspace host in a container. They use the same operations and channels as a person does.

## Wire shape

`e2e/projects.lock` is one JSON file. Each entry holds:

```json
{ "id": "game", "kind": "game|rust-crate|python-connector|web-interface|public",
  "url": "https://...", "revision": "<40 hex characters>", "spdx": "MIT",
  "location": "container|remote", "setup": "<command>", "test": "<command>" }
```

Only the entry of kind `public` names a project that is not ours. A revision must have 40 hex characters, and `spdx` must be permissive.

The harness starts the Arbora door with `e2e/harness/door.ts`, then the workspace host with `e2e/harness/host.ts`, and gives the host the lock entry. The page reaches the host only through the door. The journey calls `workspace.open` with the entry, waits for the `Workspace` record state `Ready`, and drives the IDE page with the browser runner. A journey step is one named assertion. The harness writes a step log with `step`, `result` and `ms`, and no file content.

A second host at a `remote` location stands in for the build host (`CONN-WORKSPACE-CONNECTOR-HOST-R001.4`).

## Refusal codes

- `ENVIRONMENT_UNRESOLVED`: the host cannot resolve the project environment. The journey fails at the open step.
- `WORKSPACE_LOCATION_UNREACHABLE`: the build host is unreachable. The journey fails.
- `TOOL_NOT_ADMITTED`: a language server is not in the host catalog. The journey fails at the diagnostics step.
- `PORT_NOT_FORWARDED` and `PREVIEW_ORIGIN_REFUSED`: a preview of a port that was not forwarded or on a wrong origin (stage S2).
- `WORKSPACE_TRUST_REQUIRED`: the journey did not grant trust before a process start. The journey fails.

## Authoritative types

`LockEntry` in `e2e/harness/lock.ts` and the `Workspace`, `CheckRun` and `ChannelOpen` records in `src/source/records.ts` of this repository (planned).

## Test vectors

`tests/proof/fixtures/lock-*.json` in this repository holds a valid lock, a short revision, a copyleft licence and a missing field. The workspace connector tests its environment resolution against the same project files.
