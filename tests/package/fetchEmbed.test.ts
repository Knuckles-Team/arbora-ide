import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterAll, describe, expect, it } from 'vitest'
import { makeTar } from '../../scripts/lib/tar.mjs'
import { main } from '../../src/bin/fetch-embed'
import { untar } from '../../src/bin/untar'

const work = mkdtempSync(join(tmpdir(), 'ide-fetch-'))
afterAll(() => rmSync(work, { recursive: true, force: true }))

const sha = (d: Uint8Array) => createHash('sha256').update(d).digest('hex')
const enc = (s: string) => new TextEncoder().encode(s)
const FILES = [
  { path: 'index.html', data: enc('<html></html>') },
  { path: 'arbora-ide.js', data: enc('console.log(1)') },
]

/** An installed-package fixture: embed.json and embed.lock.json beside a tarball of the files. */
function fixture(name: string, tarFiles = FILES, lockFiles = FILES, url = 'https://127.0.0.1:1/embed.tgz') {
  const dir = join(work, name)
  mkdirSync(dir, { recursive: true })
  const tgz = gzipSync(makeTar(tarFiles))
  writeFileSync(join(dir, 'embed.json'), JSON.stringify({ schema_version: 1, version: '0.0.0', url, sha256: sha(tgz), bytes: tgz.length }))
  writeFileSync(join(dir, 'embed.lock.json'), JSON.stringify({ schema_version: 1, version: '0.0.0', files: lockFiles.map((f) => ({ path: f.path, sha256: sha(f.data), bytes: f.data.length })) }))
  writeFileSync(join(dir, 'embed.tgz'), tgz)
  return { dir, tarball: join(dir, 'embed.tgz'), tgz }
}

const run = async (argv: string[], packageDir: string, download?: (u: URL) => Promise<Uint8Array>) => {
  const lines: string[] = []
  const code = await main(argv, { packageDir, download, io: { out: (l) => lines.push(l), err: (l) => lines.push(l) } })
  return { code, lines }
}

describe('IDE-PACKAGE-R001.6', () => {
  // spec: IDE-PACKAGE-R001.6
  it('refuses_a_tampered_tarball_and_a_tampered_file', async () => {
    // A clean tarball verifies and lands in <dir> with every file.
    const clean = fixture('clean')
    const out = join(work, 'out-clean')
    expect((await run(['--out', out, '--from', clean.tarball], clean.dir)).code).toBe(0)
    expect(readdirSync(out).sort()).toEqual(['arbora-ide.js', 'index.html'])
    expect(readFileSync(join(out, 'index.html'), 'utf8')).toBe('<html></html>')
    // The leftovers of a staging directory do not remain.
    expect(readdirSync(work).filter((n) => n.startsWith('out-clean.tmp-'))).toEqual([])

    // A tampered tarball: its bytes differ from embed.json.
    const bad = fixture('bad-tarball')
    const flipped = Buffer.from(bad.tgz)
    flipped[flipped.length - 12] ^= 0xff
    writeFileSync(bad.tarball, flipped)
    const out1 = join(work, 'out-1')
    expect((await run(['--out', out1, '--from', bad.tarball], bad.dir)).code).toBe(3)
    expect(existsSync(out1)).toBe(false)

    // A tampered file: the tarball digest matches embed.json but one file differs from embed.lock.json.
    const badFile = fixture('bad-file', [FILES[0], { path: 'arbora-ide.js', data: enc('console.log(2)') }], FILES)
    const out2 = join(work, 'out-2')
    const result = await run(['--out', out2, '--from', badFile.tarball], badFile.dir)
    expect(result.code).toBe(3)
    expect(result.lines.join('\n')).toContain('arbora-ide.js')
    expect(existsSync(out2)).toBe(false)
    expect(readdirSync(work).filter((n) => n.startsWith('out-2.tmp-'))).toEqual([])

    // A path that leaves the directory is refused too, with no output.
    const evil = fixture('evil', [...FILES, { path: '../escape.txt', data: enc('x') }], FILES)
    const out3 = join(work, 'out-3')
    expect((await run(['--out', out3, '--from', evil.tarball], evil.dir)).code).toBe(3)
    expect(existsSync(out3)).toBe(false)
    expect(existsSync(join(work, 'escape.txt'))).toBe(false)

    // An http:// URL exits 2 and downloads nothing.
    const insecure = fixture('http', FILES, FILES, 'http://example.invalid/embed.tgz?token=secret')
    let downloads = 0
    const refused = await run(['--out', join(work, 'out-4')], insecure.dir, async () => (downloads++, new Uint8Array()))
    expect(refused.code).toBe(2)
    expect(downloads).toBe(0)
    expect(refused.lines.join('\n')).not.toContain('secret')

    // A download that fails exits 2, naming the host and no query string.
    const failing = fixture('fail', FILES, FILES, 'https://downloads.example/embed.tgz?token=secret')
    const failed = await run(['--out', join(work, 'out-5')], failing.dir, async () => Promise.reject(new Error('connection refused')))
    expect(failed.code).toBe(2)
    expect(failed.lines.join('\n')).not.toContain('secret')
    expect(existsSync(join(work, 'out-5'))).toBe(false)
    // The injected download is used for a clean https fetch.
    const fetched = await run(['--out', join(work, 'out-6')], failing.dir, async () => readFileSync(failing.tarball))
    expect(fetched.code).toBe(0)

    // A missing --out, an unknown flag or a flag without a value exits 4.
    expect((await run([], clean.dir)).code).toBe(4)
    expect((await run(['--from', clean.tarball], clean.dir)).code).toBe(4)
    expect((await run(['--out'], clean.dir)).code).toBe(4)
    expect((await run(['--bogus', 'x'], clean.dir)).code).toBe(4)
  })

  // spec: IDE-PACKAGE-R001.6
  it('the_tar_reader_returns_what_the_writer_wrote_and_refuses_links', () => {
    const entries = untar(makeTar(FILES))
    expect(entries.map((e) => e.path)).toEqual(['arbora-ide.js', 'index.html'])
    expect(new TextDecoder().decode(entries[1].data)).toBe('<html></html>')
    const link = Buffer.from(makeTar([FILES[0]]))
    link[156] = 0x32
    expect(() => untar(link)).toThrow(/not a regular file/)
  })
})
