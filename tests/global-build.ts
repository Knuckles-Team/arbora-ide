import { execFileSync } from 'node:child_process'

/** The package and perf suites read the built bundles: one build runs before them, once per run. */
export default function build(): void {
  execFileSync('pnpm', ['run', 'build'], { cwd: process.cwd(), stdio: 'pipe', env: { ...process.env, CI: '1' } })
}
