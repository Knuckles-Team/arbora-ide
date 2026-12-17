/** Two Escape presses within this many milliseconds leave the editor. */
export const ESCAPE_TWICE_MS = 800

/**
 * Escape twice leaves the editor (IDE-PACKAGE-R003.2): the second press within 800 ms blurs the focused element inside
 * `root` and fires `arbora-ide:focus-exit` on the container. The host moves focus to its own control. Nothing here
 * calls `preventDefault`, so no key sequence traps focus.
 */
export function watchFocusExit(root: HTMLElement, container: HTMLElement): () => void {
  let last = Number.NEGATIVE_INFINITY
  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || e.repeat) return
    const now = Date.now()
    if (now - last <= ESCAPE_TWICE_MS) {
      last = Number.NEGATIVE_INFINITY
      const active = root.ownerDocument.activeElement
      if (active instanceof HTMLElement && root.contains(active)) active.blur()
      container.dispatchEvent(new CustomEvent('arbora-ide:focus-exit', { bubbles: true }))
    } else {
      last = now
    }
  }
  root.addEventListener('keydown', onKey)
  return () => root.removeEventListener('keydown', onKey)
}
