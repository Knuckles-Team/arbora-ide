import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { backoffDelay } from '../../src/source/backoff'
import { CHANNEL_EVENTS, CHANNEL_STATES, channelReduce, legalEdges, type ChannelState } from '../../src/source/channel-machine'
import { openChannel } from '../../src/source'
import { FakeHandle, fakeTransport } from '../support-channel'

const clock = { now: () => Date.now(), random: () => 0 }

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('IDE-PACKAGE-R002.2', () => {
  // spec: IDE-PACKAGE-R002.2
  it('channel_reconnects_resumes_and_closes_on_expiry', async () => {
    // Backoff: 250 ms doubling to 8000 ms with up to 20 percent jitter.
    expect(backoffDelay(0, () => 0)).toBe(250)
    expect(backoffDelay(3, () => 0)).toBe(2000)
    expect(backoffDelay(9, () => 0)).toBe(8000)
    expect(backoffDelay(0, () => 0.999)).toBeLessThanOrEqual(300)

    // Open -> Resuming -> Open; frames 5 to 9 replay once.
    const handle = new FakeHandle()
    const transport = fakeTransport(handle)
    const channel = await openChannel(transport, 'terminal', { workspace_id: 'w' }, clock)
    expect(channel.state).toBe('Open')
    const seen: number[] = []
    channel.onMessage((_d, seq) => seen.push(seq))
    const states: ChannelState[] = []
    channel.onState((s) => states.push(s))
    for (let seq = 1; seq <= 4; seq++) handle.emit({ seq, data: `f${seq}` })
    handle.history = [5, 6, 7, 8, 9].map((seq) => ({ seq, data: `f${seq}` }))
    handle.drop()
    expect(channel.state).toBe('Resuming')
    await vi.advanceTimersByTimeAsync(250)
    expect(channel.state).toBe('Open')
    expect(handle.reopens).toEqual([5])
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    // A repeated frame is dropped, not delivered twice.
    handle.emit({ seq: 9, data: 'dup' })
    expect(seen).toHaveLength(9)
    expect(states).toEqual(['Resuming', 'Open'])

    // A failed reconnect stays Resuming (Dropped edge), then resumes on the next attempt.
    handle.reopenFailures = [{ code: 'UNAVAILABLE' }]
    handle.drop()
    await vi.advanceTimersByTimeAsync(250)
    expect(channel.state).toBe('Resuming')
    await vi.advanceTimersByTimeAsync(500)
    expect(channel.state).toBe('Open')

    // A window of 60000 ms that elapses closes with CHANNEL_RESUME_EXPIRED.
    handle.reopenFailures = Array.from({ length: 100 }, () => ({ code: 'UNAVAILABLE' }))
    handle.drop()
    await vi.advanceTimersByTimeAsync(60001)
    expect(channel.state).toBe('Closed')
    expect(channel.closedWith?.code).toBe('CHANNEL_RESUME_EXPIRED')
    expect(handle.closed).toBe(true)

    // A server answer CHANNEL_RESUME_EXPIRED closes at once.
    const h2 = new FakeHandle()
    const c2 = await openChannel(fakeTransport(h2), 'lsp', {}, clock)
    h2.reopenFailures = [{ code: 'REFUSED', detail: { code: 'CHANNEL_RESUME_EXPIRED' } }]
    h2.drop()
    await vi.advanceTimersByTimeAsync(250)
    expect(c2.closedWith?.code).toBe('CHANNEL_RESUME_EXPIRED')

    // A revoked channel (the door refuses the reconnect for good) closes within the first attempt.
    const h3 = new FakeHandle()
    const c3 = await openChannel(fakeTransport(h3), 'terminal', {}, clock)
    h3.reopenFailures = [{ code: 'REFUSED', detail: { code: 'WORKSPACE_FORBIDDEN' } }]
    h3.drop()
    await vi.advanceTimersByTimeAsync(250)
    expect(c3.state).toBe('Closed')
    expect(c3.closedWith?.code).toBe('WORKSPACE_FORBIDDEN')

    // A gap in the sequence asks for a replay instead of delivering out of order.
    const h4 = new FakeHandle()
    const c4 = await openChannel(fakeTransport(h4), 'task', {}, clock)
    const got: number[] = []
    c4.onMessage((_d, s) => got.push(s))
    h4.emit({ seq: 1, data: 'a' })
    h4.history = [{ seq: 2, data: 'b' }, { seq: 3, data: 'c' }]
    h4.emit({ seq: 3, data: 'c' })
    expect(c4.state).toBe('Resuming')
    await vi.advanceTimersByTimeAsync(250)
    expect(got).toEqual([1, 2, 3])
    expect(h4.reopens).toEqual([2])

    // Kind `shell` refuses CHANNEL_KIND_UNKNOWN before the transport is called.
    const t = fakeTransport(new FakeHandle())
    await expect(openChannel(t, 'shell', {})).rejects.toMatchObject({ code: 'CHANNEL_KIND_UNKNOWN' })
    expect(t.opened).toHaveLength(0)

    // A frame of 1 MiB plus 1 byte refuses CHANNEL_MESSAGE_TOO_LARGE and nothing is sent; 1 MiB passes.
    const h5 = new FakeHandle()
    const c5 = await openChannel(fakeTransport(h5), 'terminal', {}, clock)
    expect(() => c5.send('x'.repeat(1048577))).toThrowError(/CHANNEL_MESSAGE_TOO_LARGE/)
    expect(() => c5.send(new Uint8Array(1048577))).toThrowError(/CHANNEL_MESSAGE_TOO_LARGE/)
    c5.send('x'.repeat(1048576))
    expect(h5.sent).toHaveLength(1)

    // A send after close() refuses CHANNEL_STATE_ILLEGAL; a second close does nothing.
    c5.close()
    expect(c5.state).toBe('Closed')
    expect(h5.closed).toBe(true)
    expect(() => c5.send('y')).toThrowError(/CHANNEL_STATE_ILLEGAL/)
    expect(() => c5.close()).not.toThrow()

    // A door refusal CHANNEL_LIMIT at open closes the channel and shows its worded state.
    const refused = fakeTransport(async () => Promise.reject({ code: 'REFUSED', detail: { code: 'CHANNEL_LIMIT' } }))
    await expect(openChannel(refused, 'terminal', {})).rejects.toMatchObject({ code: 'CHANNEL_LIMIT', state: { state: 'Limit reached' } })
  })

  // spec: IDE-PACKAGE-R002.2
  it('every_edge_of_the_channel_machine_has_a_test', () => {
    // The pair-by-pair tests are generated in tests/source/machines.test.ts from the data-model table; here the table
    // and the reducer agree on the count and the data a state carries.
    const legal = legalEdges()
    expect(legal).toHaveLength(12)
    expect(channelReduce({ kind: 'Open' }, { type: 'Dropped', deadline: 500 })).toEqual({ ok: true, state: { kind: 'Resuming', deadline: 500, attempt: 0 } })
    expect(channelReduce({ kind: 'Resuming', deadline: 500, attempt: 2 }, { type: 'Dropped', deadline: 0 })).toEqual({ ok: true, state: { kind: 'Resuming', deadline: 500, attempt: 3 } })
    expect(channelReduce({ kind: 'Resuming', deadline: 500, attempt: 2 }, { type: 'ResumeExpired' })).toEqual({ ok: true, state: { kind: 'Closed', refusal: 'CHANNEL_RESUME_EXPIRED' } })
    expect(channelReduce({ kind: 'Closed', refusal: null }, { type: 'Opened' })).toMatchObject({ ok: false, refusal: { code: 'CHANNEL_STATE_ILLEGAL' } })
    for (const [from, ev] of legal) {
      expect(CHANNEL_STATES).toContain(from)
      expect(CHANNEL_EVENTS).toContain(ev)
    }
  })
})
