# IDE-PROOF — Test specification

Governing spec: [spec.md](spec.md).

## Row test entries

- `IDE-PROOF-R001.1`: `e2e/projects/game.browser.ts::game_installs_serves_previews_reloads_and_tests`. The run reaches each of the six steps in order; the preview text changes within 5000 ms of the save; the Checks panel lists one passing test run; the journey ends within 900 s.
- `IDE-PROOF-R001.2`: `e2e/projects/rust-crate.browser.ts::crate_builds_remotely_reports_diagnostics_and_runs_tests`. The workspace record reports location `remote`; the injected error appears in Problems within 10 s and clears after the fix; the Checks panel lists one passing `test` check run; the second build is faster than the first.
- `IDE-PROOF-R001.3`: `e2e/projects/python-connector.browser.ts::connector_resolves_env_reports_diagnostics_runs_pytest_and_keeps_a_breakpoint`. The environment resolves without `ENVIRONMENT_UNRESOLVED`; the injected error appears in Problems and clears; the Checks panel lists one passing `test` check run; the gutter shows one breakpoint after a reload of the page.
- `IDE-PROOF-R001.4`: `e2e/projects/web-interface.browser.ts::interface_installs_typechecks_tests_and_previews`. The injected type error appears in Problems within 10 s and clears; the Checks panel lists one passing `test` check run; a component edit changes the preview text within 5000 ms.
- `IDE-PROOF-R001.5`: `e2e/projects/public-project.browser.ts::public_project_builds_and_tests_from_the_lock`. The workspace opens at the pinned revision; the build and test commands from the lock exit 0; the Checks panel lists one passing check run; the lock test fails on a short revision and on a copyleft licence.
- `IDE-PROOF-R001.6`: `e2e/parity/hosts.parity.ts::same_journey_passes_in_three_hosts`. The journey steps pass in each of the three hosts; the report lists the declared and the absent capabilities of each host; every absent capability shows its fallback notice.
- `IDE-PROOF-R001.7`: `e2e/projects/anonymous-sandbox.browser.ts::demo_workspace_refuses_terminal_task_and_port`. Every visible record carries the `DEMO` label; the terminal, task and port requests each show a worded refusal; the host sees zero process starts and zero write calls.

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
