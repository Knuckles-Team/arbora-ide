# IDE-PACKAGE — Quickstart

The shortest path that shows the package working. Governing spec: [spec.md](spec.md).

## Run the served proof

```bash
pnpm install
pnpm run build
pnpm test                                        # unit and contract tests
pnpm exec playwright test e2e/embed.browser.ts   # hot-path proof of IDE-PACKAGE-R001.4
```

`e2e/embed.browser.ts::embed_page_boots_demo_without_host_and_live_with_injected_transport` is the served hot-path proof of `IDE-PACKAGE-R001`. It loads `dist/embed/index.html` twice. The first load has no host and shows the `DEMO` badge after 2000 ms. The second load injects a stub transport and shows live data.

`tests/source/channel.test.ts::channel_reconnects_resumes_and_closes_on_expiry` is the served proof of the channel seam of `IDE-PACKAGE-R002.2`. It drives a fake transport through a drop, a resume and an expiry.

## Mount the editor in a host

```ts
import { mountIde } from '@knuckles-team/arbora-ide/ide';
import '@knuckles-team/arbora-ide/ide/ide.css';
import { createArboraSource } from '@knuckles-team/arbora-ide/source';

const ide = mountIde(container, { source: createArboraSource(transport), shell });
ide.on('context', (ctx) => pageContext.set(ctx));
ide.open('README.md');
// later: ide.dispose();
```

## Vendor the embed page

```bash
pnpm exec arbora-ide-embed --out vendor/ide     # exit 0 verified, 3 digest mismatch
```

Hosts load `vendor/ide/index.html` in a web view. They set `window.arboraIdeHost` before the page script runs, or dispatch `arbora-ide:host` within 2000 ms.
