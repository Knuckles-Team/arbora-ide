import { fuzzyScore } from './fuzzy'

export interface QuickOpenSources {
  /** The open files, most recent first, then files opened earlier. */
  recent(): string[]
  /** Every file entry of the directory pages loaded so far. */
  loaded(): string[]
}

export interface QuickOpenHit {
  path: string
  recent: boolean
}

export const MAX_HITS = 50

/** Quick open ranks recent files and the entries of loaded directory pages (IDE-EDITOR-R001.5). */
export function quickOpen(sources: QuickOpenSources, query: string): QuickOpenHit[] {
  const recent = sources.recent()
  const recentRank = new Map(recent.map((p, i) => [p, i]))
  const seen = new Set<string>()
  const hits: { path: string; score: number; recent: boolean }[] = []
  for (const path of [...recent, ...sources.loaded()]) {
    if (seen.has(path)) continue
    seen.add(path)
    const base = fuzzyScore(query, path)
    if (base === null) continue
    const rank = recentRank.get(path)
    // Recent files rank above equal matches: the bonus shrinks with age.
    const bonus = rank === undefined ? 0 : Math.max(0.5, 5 - rank * 0.25)
    hits.push({ path, score: base + bonus, recent: rank !== undefined })
  }
  return hits
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path))
    .slice(0, MAX_HITS)
    .map(({ path, recent: r }) => ({ path, recent: r }))
}
