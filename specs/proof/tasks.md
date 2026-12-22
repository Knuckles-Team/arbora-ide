# IDE-PROOF — Implementation tasks

Governing spec: [spec.md](spec.md). Design: [plan.md](plan.md). Rows: [requirements.md](requirements.md).

- [ ] T001 [US1] IDE-PROOF-R001.5 Write the lock reader, the lock test and the public project journey.
- [ ] T002 [US1] IDE-PROOF-R001.1 Write the game journey and its lock entry.
- [ ] T003 [US1] IDE-PROOF-R001.2 Write the Rust crate journey and its lock entry.
- [ ] T004 [US1] IDE-PROOF-R001.3 Write the Python connector journey and its lock entry.
- [ ] T005 [US1] IDE-PROOF-R001.4 Write the web interface journey and its lock entry.
- [ ] T006 [US3] IDE-PROOF-R001.7 Write the sandbox starter and the refusal journey.
- [ ] T007 [US2] IDE-PROOF-R001.6 Write the parity script, the three host starters and the capability report.
- [ ] T008 [US1] IDE-PROOF-R001 Close the rollup: five project journeys, host parity and the anonymous sandbox.
- [ ] T009 [US1] IDE-PROOF-R001.8 Write the S2 journey for check runs, port preview and build cache reuse.
- [ ] T010 [US1] IDE-PROOF-R001.9 Prove that no other browser editor is needed.
  - Files: new: `tests/e2e/replace-browser-editor.spec.ts`, new: `tests/e2e/browser-editor-functions.json`.
  - Outcome: The list must hold editing, search, language features, terminal, tests, debugging, version control, ports, extensions in use and several devices.
  - Refusal triggers: n/a: the row states no refusal.
  - Accept: `pytest tests/e2e/replace-browser-editor.spec.ts::a working day needs no other editor -q`.
