# IDE-PROOF — Test specification

Governing spec: [spec.md](spec.md).

## Row test entries

- `IDE-PROOF-R001.1`: `e2e/projects/game.browser.ts::game_installs_serves_previews_reloads_and_tests`. The run reaches each of the six steps in order. The preview text changes within 5000 ms of the save. The Checks panel lists one passing test run. The journey ends within 900 s.
- `IDE-PROOF-R001.2`: `e2e/projects/rust-crate.browser.ts::crate_builds_remotely_reports_diagnostics_and_runs_tests`. The workspace record reports location `remote`. The injected error appears in Problems within 10 s and clears after the fix. The terminal test command exits 0. One accepted hunk yields one changeset.
- `IDE-PROOF-R001.3`: `e2e/projects/python-connector.browser.ts::connector_resolves_env_reports_diagnostics_runs_pytest_and_accepts_a_hunk`. A fixture whose environment cannot resolve shows `ENVIRONMENT_UNRESOLVED`. The real fixture resolves. The injected error appears in Problems and clears. The terminal test command exits 0. One accepted hunk yields one changeset.
- `IDE-PROOF-R001.4`: `e2e/projects/web-interface.browser.ts::interface_installs_typechecks_and_tests`. The injected type error appears in Problems within 10 s and clears; the terminal test command exits 0.
- `IDE-PROOF-R001.5`: `e2e/projects/public-project.browser.ts::public_project_builds_and_tests_from_the_lock`. The workspace opens at the pinned revision. The build and test commands from the lock exit 0 in the terminal. One accepted hunk yields one changeset. The lock test fails on a short revision and on a copyleft licence.
- `IDE-PROOF-R001.6`: `e2e/parity/hosts.parity.ts::same_journey_passes_in_three_hosts`. The journey steps pass in each of the three hosts. The report lists the declared and the absent capabilities of each host. Every absent capability shows its fallback notice.
- `IDE-PROOF-R001.7`: `e2e/projects/anonymous-sandbox.browser.ts::demo_workspace_refuses_terminal_task_and_port`. Every visible record carries the `DEMO` label. The terminal, task and port requests each show the `CAPABILITY_ABSENT` text. The sandbox page sends zero `workspace.*` calls. The page without the flag shows the `WORKSPACE_ANONYMOUS_REFUSED` text. The host sees zero process starts and zero write calls.
- `IDE-PROOF-R001.8`: `e2e/projects/checks-and-preview.browser.ts::projects_show_check_runs_preview_reloads_and_second_build_is_faster`. Each of the four projects lists one passing `test` check run. The preview text changes within 5000 ms of the save. An unforwarded port shows `PORT_NOT_FORWARDED` and a wrong origin shows `PREVIEW_ORIGIN_REFUSED`. The second crate build is faster than the first.
- `IDE-PROOF-R001.9`: planned L4 `tests/e2e/replace-browser-editor.spec.ts::a working day needs no other editor`.

## Failure modes

| Row | Invalid input | Missing dependency | Concurrency or race | Partial failure | Retry and idempotency | Timeout or limit | Authz boundary | Upgrade, migration, rollback |
|---|---|---|---|---|---|---|---|---|
| `IDE-PROOF-R001.1` | IDE-PROOF-R001.1 | IDE-PROOF-R001.1 | n/a: one journey runs per host container | IDE-PROOF-R001.1 | n/a: each run starts from a fresh container | IDE-PROOF-R001.1 | IDE-PROOF-R001.7 | n/a: the lock pins the revision of the fixture |
| `IDE-PROOF-R001.2` | IDE-PROOF-R001.2 | IDE-PROOF-R001.2 | n/a: one journey runs per host container | IDE-PROOF-R001.2 | n/a: each run starts from a fresh container | IDE-PROOF-R001.2 | IDE-PROOF-R001.7 | n/a: the lock pins the revision of the fixture |
| `IDE-PROOF-R001.3` | IDE-PROOF-R001.3 | IDE-PROOF-R001.3 | n/a: one journey runs per host container | IDE-PROOF-R001.3 | n/a: each run starts from a fresh container | IDE-PROOF-R001.3 | IDE-PROOF-R001.7 | n/a: the lock pins the revision of the fixture |
| `IDE-PROOF-R001.4` | IDE-PROOF-R001.4 | IDE-PROOF-R001.4 | n/a: one journey runs per host container | IDE-PROOF-R001.4 | n/a: each run starts from a fresh container | IDE-PROOF-R001.4 | IDE-PROOF-R001.7 | n/a: the lock pins the revision of the fixture |
| `IDE-PROOF-R001.5` | IDE-PROOF-R001.5 | IDE-PROOF-R001.5 | n/a: one journey runs per host container | IDE-PROOF-R001.5 | n/a: each run starts from a fresh container | IDE-PROOF-R001.5 | IDE-PROOF-R001.7 | IDE-PROOF-R001.5 |
| `IDE-PROOF-R001.6` | IDE-PROOF-R001.6 | IDE-PROOF-R001.6 | n/a: the three hosts run one after the other | IDE-PROOF-R001.6 | n/a: each run starts from a fresh workspace | IDE-PROOF-R001.6 | IDE-PROOF-R001.7 | IDE-PROOF-R001.6 |
| `IDE-PROOF-R001.7` | IDE-PROOF-R001.7 | IDE-PROOF-R001.7 | n/a: the sandbox journey runs alone | n/a: each request refuses on its own | n/a: a refused request has no effect to repeat | n/a: refusals answer at once | IDE-PROOF-R001.7 | n/a: the sandbox holds no stored state |
| `IDE-PROOF-R001.8` | IDE-PROOF-R001.8 | IDE-PROOF-R001.8 | n/a: one journey runs per host container | IDE-PROOF-R001.8 | n/a: each run starts from a fresh container | IDE-PROOF-R001.8 | IDE-PROOF-R001.7 | n/a: the lock pins the revision of the fixture |
| `IDE-PROOF-R001.9` | IDE-PROOF-R001.9 (a project without a workspace is refused by the workspace host) | IDE-PROOF-R001.9 (a workspace host that does not answer is named on the page) | IDE-PROOF-R001.9 (two windows on one file keep both changes) | IDE-PROOF-R001.9 (an unsaved file survives a lost connection) | IDE-PROOF-R001.9 (a second start of the check gives the same result) | IDE-PROOF-R001.9 (the limits of the editor hold) | IDE-PROOF-R001.9 (a person without the workspace right sees no file) | IDE-PROOF-R001.9 (settings of the replaced editor are not read) |
