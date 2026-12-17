# IDE-PROOF — Quickstart

Governing spec: [spec.md](spec.md).

## Run one journey

```bash
pnpm run e2e:harness-up                                   # workspace host in a container
pnpm exec playwright test e2e/projects/game.browser.ts    # one project journey
pnpm run e2e                                              # all project journeys
pnpm run e2e:parity                                       # same journey in three hosts
```

`e2e/projects.lock` pins every fixture by its 40 character revision. Run `pnpm test tests/proof/lock.test.ts` to check the lock.

The served proof of `IDE-PROOF-R001.7` is `e2e/projects/anonymous-sandbox.browser.ts::demo_workspace_refuses_terminal_task_and_port`. It opens the sandbox page and checks three worded refusals.
