/**
 * The upstream registry checker (IDE-PACKAGE-R001.5). It returns the refusal codes it finds; the test
 * `tests/package/upstream.test.ts` runs it over the real files and over fixtures that must refuse.
 */

/** The npm name of a registry entry: the registry names ids, the manifest names packages. */
export function npmName(id) {
  if (id === 'xterm') return '@xterm/xterm'
  if (id.startsWith('lezer-')) return `@lezer/${id.slice('lezer-'.length)}`
  if (id.startsWith('codemirror-')) return `@codemirror/${id.slice('codemirror-'.length)}`
  return id
}

const TIERS = ['runtime', 'tool', 'reference']

/**
 * @param {{ registry: any, dependencies: Record<string,string>, notices: string, licenceOf: (npm: string) => string | undefined, declarations: Record<string,string> }} input
 * @returns {{ code: string, id: string }[]}
 */
export function checkUpstream({ registry, dependencies, notices, licenceOf, declarations }) {
  const findings = []
  const add = (code, id) => {
    if (!findings.some((f) => f.code === code && f.id === id)) findings.push({ code, id })
  }
  const byNpm = new Map(registry.projects.map((p) => [npmName(p.id), p]))
  const sections = new Map()
  for (const part of notices.split(/^## /m).slice(1)) {
    const nl = part.indexOf('\n')
    sections.set(part.slice(0, nl).trim(), part.slice(nl + 1))
  }
  for (const [name, pin] of Object.entries(dependencies)) {
    const entry = byNpm.get(name)
    if (!entry) add('UPSTREAM_UNREGISTERED', name)
    else if (entry.tier !== 'runtime' || entry.pin !== pin) add('UPSTREAM_TIER_VIOLATION', entry.id)
  }
  for (const entry of registry.projects) {
    if (!TIERS.includes(entry.tier)) add('UPSTREAM_TIER_VIOLATION', entry.id)
    if (entry.tier === 'tool' && entry.kind === 'runtime') add('UPSTREAM_TIER_VIOLATION', entry.id)
    if (entry.tier !== 'runtime') continue
    if (!registry.allowedSpdx.includes(entry.spdx)) add('UPSTREAM_LICENCE_REFUSED', entry.id)
    const installed = licenceOf(npmName(entry.id))
    if (installed !== undefined && installed !== entry.spdx) add('UPSTREAM_LICENCE_REFUSED', entry.id)
    if (!/^\d+\.\d+\.\d+$/.test(entry.pin)) add('UPSTREAM_TIER_VIOLATION', entry.id)
    const section = sections.get(entry.notice)
    if (!section || !/Copyright/i.test(section) || !/Permission is hereby granted|Redistribution and use|Apache License|Permission to use/.test(section)) add('UPSTREAM_NOTICE_MISSING', entry.id)
  }
  // No type of a part appears in a declaration file of the package.
  for (const [file, text] of Object.entries(declarations)) {
    for (const entry of registry.projects) {
      if (entry.tier !== 'runtime' || entry.id === 'zod') continue
      const name = npmName(entry.id)
      if (text.includes(`'${name}`) || text.includes(`"${name}`)) add('UPSTREAM_TYPE_LEAKED', `${file}:${name}`)
    }
  }
  return findings
}
