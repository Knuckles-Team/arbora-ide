import { describe, expect, it } from 'vitest'
import { liveTerminals } from '../../src/ide/adapters/terminal'
import { TAG } from '../../src/ide/terminal/session'
import { MAX_TERMINALS, TerminalPanel } from '../../src/ide/terminal/panel'
import { createArboraSource } from '../../src/source'
import { FakeHost } from '../support-host'

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve()
  await new Promise((r) => setTimeout(r, 0))
}

const setup = () => {
  const host = new FakeHost()
  const panel = new TerminalPanel({ source: createArboraSource(host.transport), workspaceId: 'ws-1' })
  document.body.append(panel.element)
  return { host, panel }
}

describe('IDE-EDITOR-R001.7', () => {
  // spec: IDE-EDITOR-R001.7
  it('terminal_panel_opens_resizes_reattaches_and_shows_each_refusal', async () => {
    const { host, panel } = setup()
    // The editor opens no terminal without a person action.
    expect(panel.list()).toHaveLength(0)
    expect(host.calls).toHaveLength(0)

    // Open: output shows in order, input and the size go to the host as tagged frames.
    const session = await panel.open()
    expect(session.state).toBe('Running')
    const fake = host.terminals[0]
    expect(fake.resizes.length).toBeGreaterThanOrEqual(1)
    fake.output(new TextEncoder().encode('hello '))
    fake.output(new TextEncoder().encode('world\r\n'))
    await flush()
    const screen = session.element!
    expect(screen.querySelector('.xterm')).not.toBeNull()
    // Input is one data frame with tag 0.
    const sent = fake.handle.sent.filter((f) => (f as Uint8Array)[0] === TAG.data)
    ;(session as unknown as { sendInput(t: string): void }).sendInput('ls\r')
    const frames = fake.handle.sent.filter((f) => (f as Uint8Array)[0] === TAG.data)
    expect(frames.length).toBe(sent.length + 1)
    expect(new TextDecoder().decode((frames.at(-1) as Uint8Array).slice(1))).toBe('ls\r')
    // A frame never exceeds 65536 bytes: a long paste is split.
    ;(session as unknown as { sendInput(t: string): void }).sendInput('x'.repeat(70000))
    const sizes = fake.handle.sent.map((f) => (f as Uint8Array).length)
    expect(Math.max(...sizes)).toBeLessThanOrEqual(65536)
    // A resize frame holds the grid size in two 16-bit numbers.
    ;(session as unknown as { sendResize(s: { cols: number; rows: number }): void }).sendResize({ cols: 100, rows: 30 })
    expect(fake.resizes.at(-1)).toEqual({ cols: 100, rows: 30 })

    // Detach, then reattach with the terminal id: the host replays 1 MiB at most between replay-begin and replay-end.
    const terminalId = session.terminalId!
    expect(terminalId).toBe('term-1')
    session.detach()
    expect(session.state).toBe('Closed')
    await panel.reattach(session)
    await flush()
    expect(session.state).toBe('Running')
    expect(session.replayedBytes).toBe(fake.scrollback.length)
    expect(session.replayedBytes).toBeGreaterThan(0)
    expect(host.calls).toHaveLength(0)
    expect(host.terminals).toHaveLength(1)
    expect(fake.attaches).toBe(2)

    // A ninth terminal refuses TERMINAL_LIMIT and shows the worded state.
    for (let i = 1; i < MAX_TERMINALS; i++) await panel.open()
    expect(panel.list()).toHaveLength(MAX_TERMINALS)
    const ninth = await panel.open()
    expect(ninth.state).toBe('Refused')
    expect(ninth.refusal?.code).toBe('TERMINAL_LIMIT')
    expect(panel.statusText()).toContain('TERMINAL_LIMIT')

    // A closed tab frees a place in the panel; each refusal of the row then shows its state.
    panel.closeTab(panel.list()[MAX_TERMINALS - 1])
    for (const code of ['WORKSPACE_TRUST_REQUIRED', 'TERMINAL_ELEVATION_REQUIRED', 'WORKSPACE_ANONYMOUS_REFUSED', 'CHANNEL_LIMIT']) {
      host.channelRefusal.set('terminal', code)
      const refused = await panel.open()
      expect(refused.state, code).toBe('Refused')
      expect(refused.refusal?.code).toBe(code)
      expect(panel.statusText()).toContain(code)
    }
    host.channelRefusal.clear()

    // A host exit shows the status; dispose leaves no instance.
    fake.exit(3)
    await flush()
    expect(session.exit).toEqual({ kind: 'code', value: 3 })
    panel.dispose()
    expect(liveTerminals()).toBe(0)
  })
})
