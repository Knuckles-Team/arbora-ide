import type { FileStore } from '../../source'

/** What a viewer reads of one file: the store for ranged reads, and the bytes when the file was small enough to hold. */
export interface ViewerContext {
  path: string
  size: number
  files: FileStore
  bytes: Uint8Array | null
  /** The whole file, read in ranges of 4 MiB. A file over 100 MiB never reaches a viewer. */
  loadBytes(): Promise<Uint8Array>
}

export interface Viewer {
  dispose(): void
}

export type BuiltinViewer = (container: HTMLElement, ctx: ViewerContext) => Viewer
