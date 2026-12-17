// Static server for the built embed page (dist/embed) used by the browser suites. Usage: node e2e/serve.mjs <port>
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../dist/embed')
if (!existsSync(join(root, 'index.html'))) {
  console.error('dist/embed is missing: run `pnpm run build` first')
  process.exit(1)
}
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' }
const port = Number(process.argv[2])
createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1')
  const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '') || 'index.html'
  const file = join(root, rel)
  if (!file.startsWith(root) || !existsSync(file)) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file))
}).listen(port, '127.0.0.1')
