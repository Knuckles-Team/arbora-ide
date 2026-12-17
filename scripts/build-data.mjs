/**
 * Build data step (IDE-PACKAGE-R001.1): derive the shipped data files from the built bundles.
 * Runs after the library and embed builds: `dist/source/operations.json` from the operation lock, and
 * `dist/embed.json` (tarball url, sha256, bytes), `dist/embed.lock.json` (per-file digests) and the release tarball.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { makeTar } from './lib/tar.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = resolve(root, 'dist')
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))

const lock = JSON.parse(readFileSync(resolve(root, 'src/source/registry.lock.json'), 'utf8'))
mkdirSync(resolve(dist, 'source'), { recursive: true })
writeFileSync(resolve(dist, 'source/operations.json'), `${JSON.stringify({ schema_version: 1, digest: lock.digest, operations: lock.operations }, null, 2)}\n`)

const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]))
const embedDir = resolve(dist, 'embed')
const digest = (data) => createHash('sha256').update(data).digest('hex')
const contents = walk(embedDir)
  .map((file) => ({ path: relative(embedDir, file).split('\\').join('/'), data: readFileSync(file) }))
  .sort((a, b) => a.path.localeCompare(b.path))
const files = contents.map((f) => ({ path: f.path, sha256: digest(f.data), bytes: f.data.length }))
writeFileSync(resolve(dist, 'embed.lock.json'), `${JSON.stringify({ schema_version: 1, version: pkg.version, files }, null, 2)}\n`)

// The release tarball: deterministic, so the same inputs give the same digest. The release attaches it and the
// lock file; `embed.json` names where it is and what its digest is (IDE-PACKAGE-R001.6).
const tarball = gzipSync(makeTar(contents), { level: 9 })
const name = `arbora-ide-embed-${pkg.version}.tgz`
mkdirSync(resolve(dist, 'release'), { recursive: true })
writeFileSync(resolve(dist, 'release', name), tarball)
const url = `https://github.com/Knuckles-Team/arbora-ide/releases/download/v${pkg.version}/${name}`
writeFileSync(resolve(dist, 'embed.json'), `${JSON.stringify({ schema_version: 1, version: pkg.version, url, sha256: digest(tarball), bytes: tarball.length }, null, 2)}\n`)
