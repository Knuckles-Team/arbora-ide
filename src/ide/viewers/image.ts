import { createObjectUrl } from './object-url'
import type { BuiltinViewer } from './types'

export const imageViewer =
  (mime: string): BuiltinViewer =>
  (container, ctx) => {
    const img = document.createElement('img')
    img.className = 'ide-viewer-image'
    img.alt = ctx.path
    container.append(img)
    let revoke: (() => void) | null = null
    let gone = false
    void ctx.loadBytes().then((bytes) => {
      if (gone) return
      const object = createObjectUrl(bytes, mime)
      revoke = object.revoke
      img.src = object.url
    })
    return {
      dispose() {
        gone = true
        revoke?.()
        img.remove()
      },
    }
  }
