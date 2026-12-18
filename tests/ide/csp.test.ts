import { describe, expect, it } from 'vitest'
import { mountIde } from '../../src/ide'
import { createArboraSource } from '../../src/source'
import { FakeHost } from '../support-host'

const NONCE = 'dGVzdG5vbmNlMTIzNDU2'

const until = async (check: () => boolean, ms = 3000) => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timeout')
    await new Promise((r) => setTimeout(r, 5))
  }
}

const styles = (container: HTMLElement): HTMLStyleElement[] => [...document.head.querySelectorAll('style'), ...container.querySelectorAll('style')]

describe('IDE-PACKAGE-R001.2', () => {
  // spec: IDE-PACKAGE-R001.2
  it('csp_nonce_reaches_every_style_element_of_the_editor_and_the_terminal', async () => {
    const host = new FakeHost({ 'a.ts': 'one\n' })
    const container = document.createElement('div')
    document.body.append(container)
    const handle = mountIde(container, { source: createArboraSource(host.transport), cspNonce: NONCE })
    await handle.open('a.ts')
    handle.dispatch({ type: 'panel.show', panel: 'terminal' })
    ;(container.querySelector('.ide-terminal-new') as HTMLElement).click()
    await until(() => container.querySelector('.xterm') !== null)
    const before = document.createElement('style')
    expect(before.getAttribute('nonce')).toBeNull() // the createElement patch is gone after open
    const found = styles(container)
    // Both parts injected styles, and every one of them carries the host nonce.
    expect(container.querySelectorAll('.xterm style').length).toBeGreaterThan(0)
    expect(found.some((s) => s.textContent?.includes('.cm-'))).toBe(true)
    for (const s of found) expect(s.getAttribute('nonce'), s.textContent?.slice(0, 40)).toBe(NONCE)
    // A style the terminal adds later, inside its screen, is stamped too.
    const late = document.createElement('style')
    container.querySelector('.ide-terminal-screen')!.append(late)
    await until(() => late.getAttribute('nonce') === NONCE)
    handle.dispose()
    expect(Object.prototype.hasOwnProperty.call(document, 'createElement')).toBe(false)
  })

  // spec: IDE-PACKAGE-R001.2
  it('a_malformed_nonce_is_ignored_and_none_leaves_the_styles_bare', async () => {
    const host = new FakeHost({ 'a.ts': 'one\n' })
    const container = document.createElement('div')
    document.body.append(container)
    const handle = mountIde(container, { source: createArboraSource(host.transport), cspNonce: 'a"b' })
    await handle.open('a.ts')
    handle.dispatch({ type: 'panel.show', panel: 'terminal' })
    ;(container.querySelector('.ide-terminal-new') as HTMLElement).click()
    await until(() => container.querySelector('.xterm') !== null)
    for (const s of container.querySelectorAll('.xterm style')) expect(s.getAttribute('nonce')).toBeNull()
    handle.dispose()
  })
})
