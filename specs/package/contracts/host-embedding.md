# Arbora IDE host embedding contract

Provider: arbora-ide IDE-PACKAGE-R001.4
Provider: arbora-ide IDE-PACKAGE-R003.2
Provider: arbora-ide IDE-PACKAGE-R003.3
Provider: arbora-ide IDE-PACKAGE-R003.4
Consumer: overstory OVERSTORY-IDE-R001.3
Consumer: axil AXIL-CLIENT-R030.1
Consumer: axil AXIL-CLIENT-R030.2
Consumer: understory UNDERSTORY-SURFACES-R020.1
Consumer: understory UNDERSTORY-SURFACES-R020.3
Consumer: understory UNDERSTORY-SURFACES-R020.6
Consumer: axil AXIL-CLIENT-R030.5
Consumer: axil AXIL-CLIENT-R030.4

The package provides the editor and the embed page. A host consumes both. Overstory mounts the editor in a route with `mountIde`. Axil and Understory load the vendored embed page in a web view and inject the host object.

## Wire shape

### Embed host object

The page `dist/embed/index.html` reads `window.arboraIdeHost` at load. When the object is absent, the page waits 2000 ms for the `arbora-ide:host` window event, which carries the same object. Then it shows the labelled demo workspace.

```ts
interface EmbedHost {
  transport: ArboraTransport;   // invoke and openChannel; adds credentials host side
  shell?: ShellBridge;          // absent means every capability is absent
  platform: PlatformInfo;
  bundleVersion: string;        // package version the host expects, for example "1.2.0"
  cspNonce?: string;            // the nonce of the host's style-src policy (see Style policy)
}
interface PlatformInfo {
  kind: 'desktop' | 'phone' | 'web';   // a phone host sets 'phone', never 'mobile'
  os?: string;
  hardwareKeyboard?: boolean;
  reservedShortcuts?: string[];  // chords such as "Mod-k"
  allowedOrigins?: string[];     // origins the host declared for this page
}
```

### Style policy

The editor core (CodeMirror) and the terminal (xterm) inject style elements. A host that serves the page under `style-src 'self' 'nonce-<n>'` passes `<n>` as `EmbedHost.cspNonce`, or as `cspNonce` in `mountIde`. The editor sets it with the `EditorView.cspNonce` facet. The terminal emulator has no nonce option, so the editor stamps the nonce on each style element it creates while it opens, and on any style element added to the terminal screen later. A value that is not base64 or base64url of at least 8 characters is refused by the embed handshake with `HOST_CONTRACT_UNSUPPORTED`, and ignored by `mountIde`. The page markup holds no inline style and the build runs no generated code: record validation does not probe `new Function`, so `script-src 'self'` shows no violation either.

`ArboraTransport` is the type of `contracts/workspace-source.md`. `mountIde(container, { source, shell, layout, keymap })` takes the same `shell`. A host that mounts the editor directly passes `source` built from its own transport.

### Events and actions

The embed page relays each handle event as a bubbling `CustomEvent` named `arbora-ide:<event>` on `window`, with the payload in `detail`. It sets `window.arboraIde = { dispatch, getState }` so the host script can send actions. The events are `context`, `dirty`, `review`, `connection`, `detach` and `confirm` (`IDE-PACKAGE-R001.2` lists the payloads). The actions are `theme`, `panel.show`, `review.open`, `confirm.result`, `platform.update` and `connection.update`.

`confirm` fires before a plan-confirmed write is resent. A host that wants a native dialog calls `preventDefault` on the event and later sends `confirm.result` with the same `id`. Without `preventDefault` the editor shows its own dialog. `platform.update` carries `hardwareKeyboard` when an external keyboard connects or leaves. `connection.update` carries `online`, the network state the host observes. The phone host sends both: `UNDERSTORY-SURFACES-R020.7` sends `platform.update` and `UNDERSTORY-SURFACES-R020.5` sends `connection.update`. A desktop or web host may send them, and no row requires it. The page never receives a token in any event or action.

### Theme

The host sets CSS custom properties `--ide-*` on the container. It sets the attribute `data-theme` (`light`, `dark` or `high-contrast`) on the container or its ancestor. The editor reads them and holds no colour literal outside `src/ide/theme.css`. The token names are listed in `src/ide/theme.css`.

### Reserved shortcuts

A reserved chord is modifiers joined to a key by hyphens, such as `Mod-k` (`Mod` is Ctrl or Command). The host lists them in `PlatformInfo.reservedShortcuts` or `keymap.reserved`. The editor never stops a reserved chord. Two `Escape` presses within 800 ms blur the editor and fire the bubbling event `arbora-ide:focus-exit` on the container. The host then moves focus to its own control.

### Shell bridge

```ts
type ShellCapability = 'keyRow' | 'durableStore' | 'biometric' | 'voice' | 'share' | 'filePicker' | 'clipboard';
interface ShellBridge {
  capabilities: Readonly<Record<ShellCapability, boolean>>;
  keyRow?: { show(layout: KeyRowLayout): void; hide(): void; onKey(fn: (key: string) => void): () => void };
  durableStore?: { get(key: string): Promise<Uint8Array | null>; put(key: string, value: Uint8Array): Promise<void>;
                   delete(key: string): Promise<void>; list(prefix: string): Promise<string[]>;
                   quota(): Promise<{ used: number; cap: number }> };
  biometric?: { prompt(reason: string): Promise<boolean> };
  voice?: { start(onText: (text: string, final: boolean) => void): Promise<() => void> };
  share?: { share(item: { title: string; text: string }): Promise<void> };
  filePicker?: { pick(options: { multiple: boolean }): Promise<{ name: string; bytes: Uint8Array }[]> };
  clipboard?: { readText(): Promise<string>; writeText(text: string): Promise<void> };
}
```

A capability whose flag is false or whose member is missing is absent. The shell bridge never receives a token, a credential or a secret path content.

| Capability | Fallback when absent |
|---|---|
| `keyRow` | The editor renders its own in-page key row in the compact layout. |
| `durableStore` | The editor keeps memory only. Offline features show `UNAVAILABLE_OFFLINE`. |
| `biometric` | The editor asks the host approval flow for the elevation. |
| `voice` | The editor hides dictation. |
| `share` | The editor copies the text through `clipboard`. |
| `filePicker` | The editor uses the workspace file tree and offers no upload. |
| `clipboard` | The editor uses the page clipboard with the platform selection menu. |

### Handshake

The `./ide` entry exports `HOST_CONTRACT_MAJOR`, the integer major of the package version, declared in `src/ide/contract.ts`. The page compares the major number of `bundleVersion` with it. A different major shows `HOST_CONTRACT_UNSUPPORTED`. When `allowedOrigins` is set and `location.origin`, or an entry of `location.ancestorOrigins`, is not in it, the page shows `HOST_ORIGIN_REFUSED`. A refused page mounts no source.

### Vendored embed artifact

`arbora-ide-embed --out <dir> [--from <tarball>]` writes the embed bundle and verifies each file against `embed.lock.json`. Exit codes: 0 success, 2 download failure, 3 digest mismatch, 4 usage error.

## Refusal codes

Meaning, owner and class of each code are in the refusal registry (`SCION-CONNECTOR-CONTROL-R025.10`). This seam carries these codes:

- `SHELL_CAPABILITY_ABSENT`
- `HOST_CONTRACT_UNSUPPORTED`
- `HOST_ORIGIN_REFUSED`
- `UNAVAILABLE_OFFLINE`
- `CHANNEL_STATE_ILLEGAL`

## Authoritative types

`EmbedHost`, `PlatformInfo`, `ShellBridge`, `ShellCapability` and `KeymapProfile` in `src/ide/types.ts` and `src/embed/host.ts`, and `HOST_CONTRACT_MAJOR` in `src/ide/contract.ts`, of the `@knuckles-team/arbora-ide` package (planned).

## Test vectors

`tests/fixtures/host/*.json` in the `@knuckles-team/arbora-ide` package holds one host object per case. The cases are full bridge, empty bridge, wrong major, foreign origin and reserved chords. A test reads `HOST_CONTRACT_MAJOR` from the `./ide` build output and compares it with the package version. The host repositories test their bridge against the same files.
