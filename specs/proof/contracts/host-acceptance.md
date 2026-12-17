# Host parity and sandbox acceptance contract

Provider: overstory OVERSTORY-IDE-R001.7
Provider: overstory OVERSTORY-IDE-R001.8
Provider: axil AXIL-CLIENT-R030.7
Provider: understory UNDERSTORY-SURFACES-R020.10
Provider: arbora ARBORA-OPS-R995.4
Consumer: arbora-ide IDE-PROOF-R001.6
Consumer: arbora-ide IDE-PROOF-R001.7

Each host repository proves its own shell. This repository runs one journey across all three and one journey against the sandbox.

## Wire shape

Each host gives the parity harness a starter in `e2e/parity/hosts/<host>.ts` with this shape:

```ts
interface HostStarter {
  name: 'web' | 'desktop' | 'phone';
  start(): Promise<{ page: BrowserPage; declared: ShellCapability[]; stop(): Promise<void> }>;
}
```

`declared` lists the shell capabilities the host provides. The journey `e2e/parity/journey.ts` runs the same steps on each page and, for each capability not in `declared`, checks that the fallback notice of `contracts/host-embedding.md` appears. The report holds `{ host, declared, absent, steps }`.

The sandbox starter opens the anonymous page of the web host, built with and without the sandbox flag. With the flag the page mounts the demo workspace and sends no `workspace.*` call. A terminal, task or port request answers `CAPABILITY_ABSENT` from the demo source. Without the flag an anonymous workspace read answers `WORKSPACE_ANONYMOUS_REFUSED` from the door.

## Refusal codes

- `WORKSPACE_ANONYMOUS_REFUSED`: the anonymous principal asked the door for a workspace operation.
- `CAPABILITY_ABSENT`: the demo source has no terminal, task or port.
- `SHELL_CAPABILITY_ABSENT`: a direct call to an absent capability. The journey expects the fallback instead.

## Authoritative types

`HostStarter` in `e2e/parity/hosts/types.ts` of this repository (planned); `ShellCapability` in `src/ide/types.ts` of the package.

## Test vectors

`e2e/parity/fixtures/capability-report-*.json` holds one report per host with its declared and absent capabilities.
