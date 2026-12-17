# Specifications

Each directory follows the [spec standard](https://github.com/Knuckles-Team/pipelines/blob/main/reference/spec-standard.md). Status is computed from the rows and the landed commits; no file records it.

## Owner map

| Prefix | Repository specs | Responsibility |
|---|---|---|
| `MEDULLA` | [medulla](https://github.com/Knuckles-Team/medulla/tree/main/specs) | Facts, changesets, impact, gates and decisions |
| `ARBORA` | [arbora](https://github.com/Knuckles-Team/arbora/tree/main/specs) | The door: admission, auth, served operations, channels |
| `SCION` | [scion-sdk](https://github.com/Knuckles-Team/scion-sdk/tree/main/specs) | Connector contracts and transports |
| `RM` | [repository-manager](https://github.com/Knuckles-Team/repository-manager/tree/main/specs) | Worktrees, commits and gates |
| `IDE` | [arbora-ide](https://github.com/Knuckles-Team/arbora-ide/tree/main/specs) | The editor package |
| `CONN-WORKSPACE-CONNECTOR` | [workspace-connector](https://github.com/Knuckles-Team/workspace-connector/tree/main/specs) | The workspace host |
| `OVERSTORY` | [overstory](https://github.com/Knuckles-Team/overstory/tree/main/specs) | The browser host |
| `AXIL` | [axil](https://github.com/Knuckles-Team/axil/tree/main/specs) | The desktop host |
| `UNDERSTORY` | [understory](https://github.com/Knuckles-Team/understory/tree/main/specs) | The phone host |

## Local specifications

- [IDE-PACKAGE — Arbora IDE package](package/spec.md)
- [IDE-EDITOR — Editor](editor/spec.md)
- [IDE-PROOF — Proof across project kinds](proof/spec.md)
