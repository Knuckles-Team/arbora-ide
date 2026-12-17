import { createObjectUrl } from './object-url'
import type { BuiltinViewer } from './types'

/** Audio and video play through the browser decoders. */
export const mediaViewer =
  (mime: string): BuiltinViewer =>
  (container, ctx) => {
    const el = document.createElement(mime.startsWith('video/') ? 'video' : 'audio')
    el.className = 'ide-viewer-media'
    el.controls = true
    el.setAttribute('aria-label', ctx.path)
    container.append(el)
    let revoke: (() => void) | null = null
    let gone = false
    void ctx.loadBytes().then((bytes) => {
      if (gone) return
      const object = createObjectUrl(bytes, mime)
      revoke = object.revoke
      el.src = object.url
    })
    return {
      dispose() {
        gone = true
        el.pause()
        revoke?.()
        el.remove()
      },
    }
  }
