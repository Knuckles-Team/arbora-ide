import { IDE_EVENT_NAMES, type IdeEventName, type IdeEvents, type IdeListener } from './types'

/** The handle's event bus. Listeners are removed on `dispose`. */
export class IdeEmitter {
  private readonly listeners = new Map<IdeEventName, Set<IdeListener<never>>>()

  on<E extends IdeEventName>(event: E, listener: IdeListener<E>): () => void {
    if (!IDE_EVENT_NAMES.includes(event)) throw new Error(`unknown event ${String(event)}`)
    const set = this.listeners.get(event) ?? new Set()
    set.add(listener as IdeListener<never>)
    this.listeners.set(event, set)
    return () => set.delete(listener as IdeListener<never>)
  }

  /** Emit to every listener. Returns true when a listener answered `true` (the host handles the event itself). */
  emit<E extends IdeEventName>(event: E, payload: IdeEvents[E]): boolean {
    let handled = false
    for (const l of [...(this.listeners.get(event) ?? [])]) if ((l as IdeListener<E>)(payload) === true) handled = true
    return handled
  }

  count(): number {
    let n = 0
    for (const set of this.listeners.values()) n += set.size
    return n
  }

  clear(): void {
    this.listeners.clear()
  }
}
