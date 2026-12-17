/**
 * The kit every lifecycle of the package uses (the owner rule: explicit state machines). A machine is a closed set of
 * states (a discriminated union on `kind`, serializable data), a closed set of events (a union on `type`), and one
 * reducer. An event that is not legal in a state is refused with a typed refusal and the state is unchanged.
 */
export interface Refusal {
  /** The machine that refused. */
  machine: string
  /** The refusal code. The registry code the machine names for an illegal pair. */
  code: string
  from: string
  event: string
}

export type Reduced<S> = { ok: true; state: S } | { ok: false; state: S; refusal: Refusal }

/** The legal edges of a machine: state kind, then event type, then the next state kind. */
export type Edges<K extends string, T extends string> = Readonly<Record<K, Readonly<Partial<Record<T, K>>>>>

/**
 * The shared step of every reducer: look the pair up in the edge table, build the next state with the machine's
 * own constructor, or refuse. The table is the machine's data-model table.
 */
export function step<S extends { kind: string }, E extends { type: string }>(
  machine: string,
  illegalCode: string,
  edges: Edges<S['kind'], E['type']>,
  state: S,
  event: E,
  build: (to: S['kind'], from: S, event: E) => S,
): Reduced<S> {
  const to = edges[state.kind as S['kind']][event.type as E['type']]
  if (to === undefined) return { ok: false, state, refusal: { machine, code: illegalCode, from: state.kind, event: event.type } }
  return { ok: true, state: build(to, state, event) }
}

/** Every legal edge as `[from, event, to]`, for the exhaustive tests and the data-model comparison. */
export function edgeList<K extends string, T extends string>(edges: Edges<K, T>): [K, T, K][] {
  return (Object.keys(edges) as K[]).flatMap((from) => (Object.entries(edges[from]) as [T, K][]).map(([event, to]) => [from, event, to] as [K, T, K]))
}
