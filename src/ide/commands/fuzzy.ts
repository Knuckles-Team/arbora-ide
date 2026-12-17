/** A fuzzy score of `query` against `text`: null when it is not a subsequence, higher is better. */
export function fuzzyScore(query: string, text: string): number | null {
  const q = query.toLowerCase().replace(/\s+/g, '')
  if (q === '') return 0
  const t = text.toLowerCase()
  let score = 0
  let pos = 0
  let prev = -2
  for (const ch of q) {
    const at = t.indexOf(ch, pos)
    if (at < 0) return null
    score += 1
    if (at === prev + 1) score += 3 // consecutive
    const before = at === 0 ? '/' : t[at - 1]
    if ('/-_. '.includes(before)) score += 2 // start of a word or path segment
    prev = at
    pos = at + 1
  }
  // A match inside the file name beats one in the directories; a shorter text beats a longer one.
  const base = t.slice(t.lastIndexOf('/') + 1)
  if (base.includes(q)) score += 6
  return score - text.length / 100
}
