/** Backoff of a resuming channel: 250 ms, doubling to 8000 ms, with 20 percent jitter (IDE-PACKAGE-R002.2). */
export const BACKOFF_START_MS = 250
export const BACKOFF_MAX_MS = 8000
export const BACKOFF_JITTER = 0.2

/** The delay before attempt `attempt` (0 based). `random` returns a number in [0, 1). */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(BACKOFF_MAX_MS, BACKOFF_START_MS * 2 ** attempt)
  return Math.round(base * (1 + BACKOFF_JITTER * random()))
}
