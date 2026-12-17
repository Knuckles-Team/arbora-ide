import { GRAMMAR_IMPORTS, makeHandle, type GrammarHandle } from '../adapters/grammars'

/** A file extension to a language id. An extension that is not here is plain text. */
const BY_EXTENSION: Readonly<Record<string, string>> = {
  ts: 'typescript', mts: 'typescript', cts: 'typescript', tsx: 'tsx',
  js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'jsx',
  json: 'json', jsonc: 'json',
  css: 'css',
  py: 'python', pyi: 'python',
  rs: 'rust',
}

export const LANGUAGE_NAMES: Readonly<Record<string, string>> = {
  typescript: 'TypeScript', tsx: 'TypeScript JSX', javascript: 'JavaScript', jsx: 'JavaScript JSX', json: 'JSON', css: 'CSS', python: 'Python', rust: 'Rust',
}

/** The language id of a path, or null for plain text. */
export function languageOf(path: string): string | null {
  const name = path.slice(path.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return null
  return BY_EXTENSION[name.slice(dot + 1).toLowerCase()] ?? null
}

export interface GrammarDiagnostic {
  language: string
  /** A fixed word, never the text of the file. */
  reason: 'import-failed'
}

/**
 * One grammar per language id, loaded on demand and cached (IDE-EDITOR-R001.3). An unknown id is plain text.
 * A failed import falls back to plain text and records one diagnostic event.
 */
export class GrammarRegistry {
  private readonly loaded = new Map<string, Promise<GrammarHandle | null>>()
  private readonly imports: Readonly<Record<string, () => Promise<unknown>>>
  private readonly listeners = new Set<(d: GrammarDiagnostic) => void>()
  private readonly counts = new Map<string, number>()

  constructor(imports: Readonly<Record<string, () => Promise<unknown>>> = GRAMMAR_IMPORTS) {
    this.imports = imports
  }

  onDiagnostic(listener: (d: GrammarDiagnostic) => void): () => void {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  /** How many times the import of a language ran. */
  loadCount(language: string): number {
    return this.counts.get(language) ?? 0
  }

  load(language: string | null): Promise<GrammarHandle | null> {
    if (language === null || !Object.hasOwn(this.imports, language)) return Promise.resolve(null)
    const cached = this.loaded.get(language)
    if (cached) return cached
    this.counts.set(language, this.loadCount(language) + 1)
    const pending = this.imports[language]().then(
      (extension) => makeHandle(language, extension),
      () => {
        for (const l of [...this.listeners]) l({ language, reason: 'import-failed' })
        return null
      },
    )
    this.loaded.set(language, pending)
    return pending
  }
}
