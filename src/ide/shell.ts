import { RefusalError, refusalState } from '../source'
import { FALLBACKS } from './fallbacks'
import { SHELL_CAPABILITIES, type ShellBridge, type ShellCapability } from './types'

export interface DurableStore {
  get(key: string): Promise<Uint8Array | null>
  put(key: string, value: Uint8Array): Promise<void>
  delete(key: string): Promise<void>
  list(prefix: string): Promise<string[]>
}

/** What the editor reads of the shell: declared capabilities, each with its fallback. */
export interface ShellRuntime {
  has(capability: ShellCapability): boolean
  /** The capability member, or `SHELL_CAPABILITY_ABSENT`. */
  use<C extends ShellCapability>(capability: C): NonNullable<ShellBridge[C]>
  /** The shell durable store, or a memory store when the capability is absent. */
  store(): DurableStore
  /** Capabilities that fell back since the mount, each reported once. */
  fallbacksUsed(): ShellCapability[]
  /** Call a capability member. An absent capability rejects `SHELL_CAPABILITY_ABSENT`; no call is a silent no-op. */
  call<C extends ShellCapability, T>(capability: C, fn: (member: NonNullable<ShellBridge[C]>) => Promise<T>): Promise<T>
  /** Record that the editor applied the fallback of a capability; the first record shows the notice. */
  noteFallback(capability: ShellCapability): void
  /** Listen for the first use of each fallback: the editor shows the notice. Returns the stop function. */
  onFallback(listener: (capability: ShellCapability, notice: string) => void): () => void
  /** Copy text: the host clipboard, or the page clipboard with a notice. */
  copyText(text: string): Promise<void>
  /** Share text: the host share sheet, or a copy through the clipboard with a notice. */
  shareText(item: { title: string; text: string }): Promise<void>
}

/** Resolve a bridge once. A flag set to false, or a member that is missing, is absent. */
export function createShellRuntime(bridge: ShellBridge | undefined): ShellRuntime {
  const used = new Set<ShellCapability>()
  const listeners = new Set<(capability: ShellCapability, notice: string) => void>()
  const fellBack = (capability: ShellCapability): void => {
    if (used.has(capability)) return
    used.add(capability)
    for (const l of listeners) l(capability, FALLBACKS[capability])
  }
  const memory = new Map<string, Uint8Array>()
  const has = (c: ShellCapability): boolean => Boolean(bridge && bridge.capabilities?.[c] === true && bridge[c] !== undefined)
  return {
    has,
    use(capability) {
      if (!has(capability)) {
        fellBack(capability)
        throw new RefusalError(refusalState('SHELL_CAPABILITY_ABSENT'))
      }
      return bridge![capability]!
    },
    store() {
      if (has('durableStore')) return bridge!.durableStore!
      fellBack('durableStore')
      return {
        get: async (k) => memory.get(k) ?? null,
        put: async (k, v) => void memory.set(k, v),
        delete: async (k) => void memory.delete(k),
        list: async (prefix) => [...memory.keys()].filter((k) => k.startsWith(prefix)),
      }
    },
    fallbacksUsed: () => [...used],
    async call(capability, fn) {
      if (!has(capability)) {
        fellBack(capability)
        throw new RefusalError(refusalState('SHELL_CAPABILITY_ABSENT'))
      }
      return fn(bridge![capability]!)
    },
    noteFallback: fellBack,
    onFallback(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    async copyText(text) {
      if (has('clipboard')) return bridge!.clipboard!.writeText(text)
      fellBack('clipboard')
      if (typeof navigator === 'undefined' || !navigator.clipboard) throw new RefusalError(refusalState('SHELL_CAPABILITY_ABSENT'))
      await navigator.clipboard.writeText(text)
    },
    async shareText(item) {
      if (has('share')) return bridge!.share!.share(item)
      fellBack('share')
      await this.copyText(item.text)
    },
  }
}

export { SHELL_CAPABILITIES }
