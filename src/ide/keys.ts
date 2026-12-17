/** Key events enter here before a command runs (IDE-PACKAGE-R003.2). */

/** The chord of a key event in the host's notation: modifiers joined to the key by hyphens, `Mod` is Ctrl or Command. */
export function chordOf(e: KeyboardEvent): string {
  const parts: string[] = []
  if (e.ctrlKey || e.metaKey) parts.push('Mod')
  if (e.altKey) parts.push('Alt')
  if (e.shiftKey) parts.push('Shift')
  parts.push(e.key.length === 1 ? e.key.toLowerCase() : e.key)
  return parts.join('-')
}

/** The host list and the served list merge; the editor keeps both. */
export function mergeReserved(...lists: (readonly string[] | undefined)[]): string[] {
  return [...new Set(lists.flatMap((l) => l ?? []))]
}

/** A reserved chord is never handled by the editor: no `preventDefault`, no `stopPropagation`, it bubbles to the host. */
export function isReserved(e: KeyboardEvent, reserved: readonly string[]): boolean {
  return reserved.includes(chordOf(e))
}
