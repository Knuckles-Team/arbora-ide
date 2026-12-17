import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isRegistryCode } from '../src/source/refusals'
import type { Reduced } from '../src/source/machine'

export interface ParsedMachine {
  edges: Map<string, string>
  states: string[]
  events: string[]
  initial: string
  terminal: string | null
  illegal: Set<string> | null
}

/** Read `## State machine: <name>` of a data-model.md: the table, `Initial:`, `Terminal:` and `Illegal pairs:`. */
export function parseMachine(file: string, name: string): ParsedMachine {
  const text = readFileSync(join(process.cwd(), file), 'utf8')
  const start = text.indexOf(`## State machine: ${name}\n`)
  if (start < 0) throw new Error(`no machine ${name} in ${file}`)
  const rest = text.slice(start + 1)
  const end = rest.indexOf('\n## ')
  const section = end < 0 ? rest : rest.slice(0, end)
  const edges = new Map<string, string>()
  const states: string[] = []
  const events: string[] = []
  for (const m of section.matchAll(/^\|\s*(\w+)\s*\|\s*(\w+)\s*\|\s*(\w+)\s*\|$/gm)) {
    if (m[1] === 'From') continue
    edges.set(`${m[1]}+${m[2]}`, m[3])
    for (const s of [m[1], m[3]]) if (!states.includes(s)) states.push(s)
    if (!events.includes(m[2])) events.push(m[2])
  }
  const initial = /^Initial:\s*(\w+)/m.exec(section)?.[1]
  if (!initial) throw new Error(`no Initial in ${name}`)
  const terminalText = /^Terminal:\s*(\w+)/m.exec(section)?.[1]
  const illegalLine = /^Illegal pairs:\s*(.+)$/m.exec(section)?.[1]
  const illegal = illegalLine && /\w+\+\w+/.test(illegalLine) ? new Set([...illegalLine.matchAll(/(\w+)\+(\w+)/g)].map((m) => `${m[1]}+${m[2]}`)) : null
  return { edges, states, events, initial, terminal: terminalText && terminalText !== 'none' ? terminalText : null, illegal }
}

export interface MachineUnderTest<S extends { kind: string }, E extends { type: string }> {
  /** The doc and heading the machine is held to. */
  doc: string
  heading: string
  /** A state of a kind, with representative data. */
  state(kind: string): S
  /** An event of a type, with representative data. */
  event(type: string): E
  reduce(state: S, event: E): Reduced<S>
  /** The refusal code of an illegal pair. */
  refusal: string
  /** States the doc leaves out because no edge reaches or leaves them (none for most machines). */
  extraStates?: string[]
  extraEvents?: string[]
}

/**
 * One test per pair of the machine: every legal edge of the doc moves to the documented state, every other pair is
 * refused with the typed refusal and keeps the state object. The state survives a JSON round trip.
 */
export function describeMachine<S extends { kind: string }, E extends { type: string }>(name: string, m: MachineUnderTest<S, E>): void {
  const doc = parseMachine(m.doc, m.heading)
  const states = [...new Set([...doc.states, ...(m.extraStates ?? [])])]
  const events = [...new Set([...doc.events, ...(m.extraEvents ?? [])])]
  describe(`machine ${name}`, () => {
    it('initial_and_terminal_match_the_doc', () => {
      expect(isRegistryCode(m.refusal)).toBe(true)
      expect(m.reduce(m.state(doc.initial), m.event(events[0])).state.kind).toBeTypeOf('string')
      expect(states).toContain(doc.initial)
      if (doc.terminal) for (const ev of events) expect(m.reduce(m.state(doc.terminal), m.event(ev)).ok, `${doc.terminal}+${ev}`).toBe(false)
    })
    if (doc.illegal) {
      it('the_illegal_pairs_of_the_doc_are_exactly_the_pairs_without_an_edge', () => {
        const complement = new Set(states.flatMap((s) => events.filter((e) => !doc.edges.has(`${s}+${e}`)).map((e) => `${s}+${e}`)))
        expect(doc.illegal).toEqual(complement)
      })
    }
    for (const from of states) {
      for (const ev of events) {
        const to = doc.edges.get(`${from}+${ev}`)
        it(to ? `legal ${from} + ${ev} -> ${to}` : `refused ${from} + ${ev}`, () => {
          const start = m.state(from)
          const result = m.reduce(start, m.event(ev))
          if (to) {
            expect(result.ok).toBe(true)
            expect(result.state.kind).toBe(to)
            // State is data: it survives a round trip and reduces the same way again.
            const copy = JSON.parse(JSON.stringify(result.state)) as S
            expect(copy).toEqual(result.state)
            expect(m.reduce(JSON.parse(JSON.stringify(start)) as S, m.event(ev))).toEqual(result)
          } else {
            expect(result.ok).toBe(false)
            expect(result.state).toBe(start)
            if (!result.ok) expect(result.refusal).toEqual({ machine: result.refusal.machine, code: m.refusal, from, event: ev })
          }
        })
      }
    }
  })
}
