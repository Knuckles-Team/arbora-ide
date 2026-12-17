/** A URL object for a viewer, created from bytes the editor read. It never carries a credential. */
export function createObjectUrl(bytes: Uint8Array, mime: string): { url: string; revoke(): void } {
  const url = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: mime }))
  return { url, revoke: () => URL.revokeObjectURL(url) }
}
