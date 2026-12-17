import type { ShellCapability } from './types'

/** The one declared fallback of each absent capability (contracts/host-embedding.md), worded for the notice. */
export const FALLBACKS: Readonly<Record<ShellCapability, string>> = {
  keyRow: 'The editor renders its own in-page key row in the compact layout.',
  durableStore: 'The editor keeps memory only. Offline features show UNAVAILABLE_OFFLINE.',
  biometric: 'The editor asks the host approval flow for the elevation.',
  voice: 'The editor hides dictation.',
  share: 'The editor copies the text through the clipboard.',
  filePicker: 'The editor uses the workspace file tree and offers no upload.',
  clipboard: 'The editor uses the page clipboard with the platform selection menu.',
}

/** The keys of the in-page key row: the ones a phone keyboard lacks. */
export const KEY_ROW_KEYS: readonly string[] = ['Escape', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']

/** The label of a key row key. */
export function keyLabel(key: string): string {
  return key.startsWith('Arrow') ? { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' }[key]! : key === 'Escape' ? 'Esc' : key
}
