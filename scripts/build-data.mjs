/**
 * Build data step (IDE-PACKAGE-R001.1): derive the shipped data files from the built bundles.
 * Runs after the library and embed builds: `dist/source/operations.json` from the operation lock, and
 * `dist/embed.json`, the digest list of the embed bundle that `arbora-ide-embed` verifies.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = resolve(root, 'dist')
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))

const lock = JSON.parse(readFileSync(resolve(root, 'src/source/registry.lock.json'), 'utf8'))
mkdirSync(resolve(dist, 'source'), { recursive: true })
writeFileSync(resolve(dist, 'source/operations.json'), `${JSON.stringify({ schema_version: 1, digest: lock.digest, operations: lock.operations }, null, 2)}\n`)

const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]))
const embedDir = resolve(dist, 'embed')
const files = walk(embedDir)
  .map((file) => ({ path: relative(embedDir, file).split('\\').join('/'), sha256: createHash('sha256').update(readFileSync(file)).digest('hex'), bytes: statSync(file).size }))
  .sort((a, b) => a.path.localeCompare(b.path))
writeFileSync(resolve(dist, 'embed.json'), `${JSON.stringify({ schema_version: 1, version: pkg.version, files }, null, 2)}\n`)
