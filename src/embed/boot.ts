import { IDE_EVENT_NAMES, mountIde, type IdeHandle } from '../ide'
import { createArboraSource, createDemoSource } from '../source'
import { checkHandshake } from './handshake'
import { HOST_WAIT_MS, readHost } from './host'

export type BootResult =
  | { mode: 'live' | 'demo'; handle: IdeHandle }
  | { mode: 'refused'; code: string; message: string }

/**
 * The embed page boot (IDE-PACKAGE-R001.4). With a host it checks the handshake and goes live through the injected
 * transport. Without one, or with `?source=demo`, it mounts the labelled demo workspace. A refused host mounts nothing.
 */
export async function boot(win: Window, container: HTMLElement, waitMs: number = HOST_WAIT_MS): Promise<BootResult> {
  const demoRequested = new URLSearchParams(win.location.search).get('source') === 'demo'
  const host = demoRequested ? null : await readHost(win, waitMs)

  if (host) {
    const verdict = checkHandshake(host, { origin: win.location.origin, ancestorOrigins: win.location.ancestorOrigins })
    if (!verdict.ok) {
      const notice = win.document.createElement('p')
      notice.className = 'ide-refused'
      notice.setAttribute('role', 'alert')
      notice.textContent = verdict.message
      container.replaceChildren(notice)
      return { mode: 'refused', code: verdict.code, message: verdict.message }
    }
  }

  const handle = host
    ? mountIde(container, { source: createArboraSource(host.transport), shell: host.shell, platform: host.platform, cspNonce: host.cspNonce })
    : mountIde(container, { source: createDemoSource() })

  // Relay each handle event as a bubbling CustomEvent on window (contracts/host-embedding.md). The host may
  // prevent the default of `confirm` to show its own dialog and answer later with `confirm.result`.
  for (const name of IDE_EVENT_NAMES) {
    handle.on(name, ((payload: unknown) => {
      const event = new CustomEvent(`arbora-ide:${name}`, { detail: payload, bubbles: true, cancelable: name === 'confirm' })
      win.dispatchEvent(event)
      return name === 'confirm' ? event.defaultPrevented : undefined
    }) as never)
  }
  win.arboraIde = { dispatch: (action) => handle.dispatch(action), getState: () => handle.getState() }
  return { mode: host ? 'live' : 'demo', handle }
}
