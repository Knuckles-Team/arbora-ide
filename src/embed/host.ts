import type { PlatformInfo, ShellBridge } from '../ide'
import type { ArboraTransport } from '../source'

/** The object a host injects as `window.arboraIdeHost` (contracts/host-embedding.md). */
export interface EmbedHost {
  transport: ArboraTransport
  shell?: ShellBridge
  platform: PlatformInfo
  bundleVersion: string
  /** The nonce of the page's `style-src 'nonce-...'` policy. The editor gives it to every style element it creates. */
  cspNonce?: string
}

export type { PlatformInfo }

declare global {
  interface Window {
    arboraIdeHost?: EmbedHost
    arboraIde?: { dispatch(action: import('../ide').IdeAction): void; getState(): import('../ide').IdeSnapshot }
  }
}

/** How long the page waits for the `arbora-ide:host` event before it shows the demo. */
export const HOST_WAIT_MS = 2000

/** The host the page was given: the injected object, or the one the `arbora-ide:host` event carries within 2000 ms. */
export function readHost(win: Window, waitMs: number = HOST_WAIT_MS): Promise<EmbedHost | null> {
  if (win.arboraIdeHost) return Promise.resolve(win.arboraIdeHost)
  return new Promise((resolve) => {
    const finish = (host: EmbedHost | null): void => {
      win.clearTimeout(timer)
      win.removeEventListener('arbora-ide:host', onHost)
      resolve(host)
    }
    const onHost = (event: Event): void => finish((event as CustomEvent<EmbedHost>).detail ?? win.arboraIdeHost ?? null)
    const timer = win.setTimeout(() => finish(win.arboraIdeHost ?? null), waitMs)
    win.addEventListener('arbora-ide:host', onHost)
  })
}
