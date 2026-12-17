/** The three schemes the host may select with `data-theme` on the container (IDE-PACKAGE-R003.1). */
export const SCHEMES = ['light', 'dark', 'high-contrast'] as const
export type Scheme = (typeof SCHEMES)[number]

/** An unknown or missing value falls back to `light`. */
export function schemeOf(value: string | null | undefined): Scheme {
  return (SCHEMES as readonly string[]).includes(value ?? '') ? (value as Scheme) : 'light'
}

/**
 * Read the scheme the host set on the container and watch it. `onChange` runs with each new scheme, without a reload.
 * The returned function stops the watch.
 */
export function observeTheme(container: HTMLElement, onChange: (scheme: Scheme) => void): () => void {
  let current = schemeOf(container.getAttribute('data-theme'))
  const observer = new MutationObserver(() => {
    const next = schemeOf(container.getAttribute('data-theme'))
    if (next === current) return
    current = next
    onChange(next)
  })
  observer.observe(container, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}
