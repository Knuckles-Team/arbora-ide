#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:https'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { untar } from './untar'

export const EXIT_OK = 0
export const EXIT_DOWNLOAD = 2
export const EXIT_DIGEST = 3
export const EXIT_USAGE = 4

export interface Io {
  out(line: string): void
  err(line: string): void
}

export interface FetchEmbedOptions {
  /** The directory that holds `embed.json` and `embed.lock.json`: the installed package `dist` folder. */
  packageDir?: string
  io?: Io
  download?: (url: URL) => Promise<Uint8Array>
}

const sha256 = (data: Uint8Array): string => createHash('sha256').update(data).digest('hex')

/** Download over HTTPS only. Redirects are followed within HTTPS up to three times. */
export function httpsDownload(url: URL, redirects = 3): Promise<Uint8Array> {
  return new Promise((resolveBody, reject) => {
    if (url.protocol !== 'https:') {
      reject(new Error('only https URLs are fetched'))
      return
    }
    const req = request(url, { method: 'GET', headers: { 'user-agent': 'arbora-ide-embed' } }, (res) => {
      const status = res.statusCode ?? 0
      if (status >= 300 && status < 400 && res.headers.location && redirects > 0) {
        res.resume()
        httpsDownload(new URL(res.headers.location, url), redirects - 1).then(resolveBody, reject)
        return
      }
      if (status !== 200) {
        res.resume()
        reject(new Error(`download answered ${status}`))
        return
      }
      const chunks: Buffer[] = []
      res.on('data', (c: Buffer) => chunks.push(c))
      res.on('end', () => resolveBody(Buffer.concat(chunks)))
      res.on('error', reject)
    })
    req.setTimeout(60_000, () => req.destroy(new Error('download timed out')))
    req.on('error', reject)
    req.end()
  })
}

interface Args {
  out?: string
  from?: string
}

function parseArgs(argv: string[]): Args | null {
  const args: Args = {}
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i]
    const value = argv[i + 1]
    if ((flag !== '--out' && flag !== '--from') || value === undefined || value.startsWith('--')) return null
    args[flag === '--out' ? 'out' : 'from'] = value
  }
  return args
}

/** The command. It returns the exit code: 0 success, 2 download failure, 3 digest mismatch, 4 usage error. */
export async function main(argv: string[], options: FetchEmbedOptions = {}): Promise<number> {
  const io = options.io ?? { out: (l) => console.log(l), err: (l) => console.error(l) }
  const args = parseArgs(argv)
  if (!args?.out) {
    io.err('usage: arbora-ide-embed --out <dir> [--from <tarball>]')
    return EXIT_USAGE
  }
  const packageDir = options.packageDir ?? resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const embed = JSON.parse(readFileSync(join(packageDir, 'embed.json'), 'utf8')) as { url: string; sha256: string; bytes: number }
  const lock = JSON.parse(readFileSync(join(packageDir, 'embed.lock.json'), 'utf8')) as { files: { path: string; sha256: string; bytes: number }[] }

  let tarball: Uint8Array
  if (args.from) {
    try {
      tarball = readFileSync(args.from)
    } catch {
      io.err(`cannot read ${basename(args.from)}`)
      return EXIT_DOWNLOAD
    }
  } else {
    let url: URL
    try {
      url = new URL(embed.url)
    } catch {
      io.err('the embed URL is not valid')
      return EXIT_DOWNLOAD
    }
    if (url.protocol !== 'https:') {
      io.err('refused: the embed URL is not https')
      return EXIT_DOWNLOAD
    }
    try {
      tarball = await (options.download ?? httpsDownload)(url)
    } catch (error) {
      // The message names the host only: never the query string or a header.
      io.err(`download from ${url.host} failed: ${error instanceof Error ? error.message : 'error'}`)
      return EXIT_DOWNLOAD
    }
  }

  if (tarball.length !== embed.bytes || sha256(tarball) !== embed.sha256) {
    io.err('digest mismatch: the tarball does not match embed.json')
    return EXIT_DIGEST
  }

  const target = resolve(args.out)
  const staging = mkdtempSync(`${target}.tmp-`)
  try {
    const entries = untar(gunzipSync(tarball))
    const expected = new Map(lock.files.map((f) => [f.path, f]))
    if (entries.length !== expected.size) throw new DigestError('file list differs from embed.lock.json')
    for (const entry of entries) {
      const want = expected.get(entry.path)
      if (!want || want.bytes !== entry.data.length || want.sha256 !== sha256(entry.data)) throw new DigestError(`digest mismatch: ${entry.path}`)
      const dest = join(staging, entry.path)
      mkdirSync(dirname(dest), { recursive: true })
      writeFileSync(dest, entry.data)
    }
    if (existsSync(target)) rmSync(target, { recursive: true })
    renameSync(staging, target)
  } catch (error) {
    rmSync(staging, { recursive: true, force: true })
    io.err(error instanceof DigestError ? error.message : `invalid tarball: ${error instanceof Error ? error.message : 'error'}`)
    return EXIT_DIGEST
  }
  io.out(`embed bundle ${lock.files.length} files verified into ${basename(target)}`)
  return EXIT_OK
}

class DigestError extends Error {}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main(process.argv.slice(2)).then((code) => process.exit(code))
}
