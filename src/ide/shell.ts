import { RefusalError, refusalState } from '../source'
import { SHELL_CAPABILITIES, type ShellBridge, type ShellCapability } from './types'

/** The one declared fallback of each absent capability (contracts/host-embedding.md). */
export const FALLBACKS: Readonly<Record<ShellCapability, string>> = {
  keyRow: 'The editor renders its own in-page key row in the compact layout.',
  durableStore: 'The editor keeps memory only. Offline features show UNAVAILABLE_OFFLINE.',
  biometric: 'The editor asks the host approval flow for the elevation.',
  voice: 'The editor hides dictation.',
  share: 'The editor copies the text through the clipboard.',
  filePicker: 'The editor uses the workspace file tree and offers no upload.',
  clipboard: 'The editor uses the page clipboard with the platform selection menu.',
}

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
}

/** Resolve a bridge once. A flag set to false, or a member that is missing, is absent. */
export function createShellRuntime(bridge: ShellBridge | undefined): ShellRuntime {
  const used = new Set<ShellCapability>()
  const memory = new Map<string, Uint8Array>()
  const has = (c: ShellCapability): boolean => Boolean(bridge && bridge.capabilities?.[c] === true && bridge[c] !== undefined)
  return {
    has,
    use(capability) {
      if (!has(capability)) {
        used.add(capability)
        throw new RefusalError(refusalState('SHELL_CAPABILITY_ABSENT'))
      }
      return bridge![capability]!
    },
    store() {
      if (has('durableStore')) return bridge!.durableStore!
      used.add('durableStore')
      return {
        get: async (k) => memory.get(k) ?? null,
        put: async (k, v) => void memory.set(k, v),
        delete: async (k) => void memory.delete(k),
        list: async (prefix) => [...memory.keys()].filter((k) => k.startsWith(prefix)),
      }
    },
    fallbacksUsed: () => [...used],
  }
}

export { SHELL_CAPABILITIES }
