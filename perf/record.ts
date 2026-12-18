import { mkdirSync, writeFileSync } from 'node:fs'
import { cpus, hostname, loadavg, totalmem } from 'node:os'
import { join } from 'node:path'

/**
 * A perf result is only comparable with the host that produced it. Each measurement is written with a host record: the
 * host class (the host name without its trailing number), the CPU model and count, the load at the start and the end of
 * the measurement, the memory and the date. The files go to `perf-results/`, which git ignores, and are printed as JSON.
 */
export interface HostRecord {
  host_class: string
  cpu_model: string
  cpu_count: number
  memory_gib: number
  load_at_start: number[]
  load_at_end: number[]
  date: string
}

const start = loadavg()

export function hostRecord(): HostRecord {
  const cpu = cpus()
  return {
    host_class: hostname().replace(/\d+$/, '').toLowerCase(),
    cpu_model: cpu[0]?.model.trim() ?? 'unknown',
    cpu_count: cpu.length,
    memory_gib: Math.round(totalmem() / 2 ** 30),
    load_at_start: start.map((n) => Number(n.toFixed(2))),
    load_at_end: loadavg().map((n) => Number(n.toFixed(2))),
    date: new Date().toISOString(),
  }
}

export function recordResult(metric: string, values: Record<string, number>): void {
  const result = { metric, ...values, host: hostRecord() }
  const dir = join(process.cwd(), 'perf-results')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${metric}-${result.host.date.replace(/[:.]/g, '-')}.json`), `${JSON.stringify(result, null, 2)}\n`)
  console.log(`PERF ${JSON.stringify(result)}`)
}
