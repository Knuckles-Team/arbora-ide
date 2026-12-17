import type { ViewerEntry } from '../types'
import { hexViewer } from './hex'
import { imageViewer } from './image'
import { mediaViewer } from './media'
import type { Viewer, ViewerContext } from './types'

const BY_EXTENSION: Readonly<Record<string, string>> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', svg: 'image/svg+xml',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', flac: 'audio/flac', m4a: 'audio/mp4',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
  pdf: 'application/pdf',
}

/** The media type of a path by its extension: `application/octet-stream` when unknown. */
export function mimeOf(path: string): string {
  const dot = path.lastIndexOf('.')
  return (dot < 0 ? undefined : BY_EXTENSION[path.slice(dot + 1).toLowerCase()]) ?? 'application/octet-stream'
}

/**
 * Resolves a viewer for a binary file (IDE-EDITOR-R001.4): a host-registered entry for the exact mime or `type/*`
 * wins; then the built-in image and media viewers; any other binary file opens in the hex view.
 */
export class ViewerRegistry {
  private readonly entries = new Map<string, ViewerEntry['factory']>()

  constructor(viewers: readonly ViewerEntry[] = []) {
    for (const v of viewers) this.register(v.mime, v.factory)
  }

  register(mime: string, factory: ViewerEntry['factory']): void {
    this.entries.set(mime, factory)
  }

  /** Which viewer opens a path: the registered mime, a built-in kind, or `hex`. */
  kind(path: string): 'registered' | 'image' | 'media' | 'hex' {
    const mime = mimeOf(path)
    if (this.registered(mime)) return 'registered'
    if (mime.startsWith('image/')) return 'image'
    if (mime.startsWith('audio/') || mime.startsWith('video/')) return 'media'
    return 'hex'
  }

  private registered(mime: string): ViewerEntry['factory'] | undefined {
    return this.entries.get(mime) ?? this.entries.get(`${mime.split('/')[0]}/*`)
  }

  mount(container: HTMLElement, ctx: ViewerContext): Viewer {
    const mime = mimeOf(ctx.path)
    const factory = this.registered(mime)
    if (factory) {
      let inner: { dispose(): void } | null = null
      let gone = false
      void ctx.loadBytes().then((bytes) => {
        if (!gone) inner = factory(container, bytes)
      })
      return { dispose: () => ((gone = true), inner?.dispose()) }
    }
    switch (this.kind(ctx.path)) {
      case 'image':
        return imageViewer(mime)(container, ctx)
      case 'media':
        return mediaViewer(mime)(container, ctx)
      default:
        return hexViewer(container, ctx)
    }
  }
}
