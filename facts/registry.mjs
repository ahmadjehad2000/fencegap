// A local npm registry with packages of known age. It records which tarballs each case downloads,
// so an outcome is what was actually fetched, not what a command printed.
import http from 'node:http'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'

const HOUR = 3600e3, DAY = 24 * HOUR
const PACKAGES = {
  // One install separates three outcomes under a 7-day cooldown: obeyed, 1-day default, ignored.
  'fg-probe': { '1.0.0': { age: 99 * DAY }, '1.5.0': { age: 3 * DAY }, '2.0.0': { age: HOUR } },
  // The newest parent needs a child that is itself too new.
  'fg-parent': { '1.0.0': { age: 99 * DAY, deps: { 'fg-child': '^1.0.0' } }, '2.0.0': { age: HOUR, deps: { 'fg-child': '^2.0.0' } } },
  'fg-child': { '1.0.0': { age: 99 * DAY }, '2.0.0': { age: HOUR } },
}

function tarEntry(name, body, mode) {
  const h = Buffer.alloc(512)
  const oct = (n, len) => n.toString(8).padStart(len - 1, '0') + '\0'
  h.write(name, 0); h.write(oct(mode, 8), 100); h.write(oct(0, 8), 108); h.write(oct(0, 8), 116)
  h.write(oct(body.length, 12), 124); h.write(oct(499162500, 12), 136); h.write('        ', 148)
  h.write('0', 156); h.write('ustar\0', 257); h.write('00', 263)
  h.write(h.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0') + '\0 ', 148)
  return Buffer.concat([h, body, Buffer.alloc((512 - (body.length % 512)) % 512)])
}

const manifest = (name, version, deps = {}) => ({ name, version, bin: { [name]: 'cli.js' }, dependencies: deps })

function tarball(name, version, deps) {
  return gzipSync(Buffer.concat([
    tarEntry('package/package.json', Buffer.from(JSON.stringify(manifest(name, version, deps))), 0o644),
    tarEntry('package/cli.js', Buffer.from(`#!/usr/bin/env node\nconsole.log(${JSON.stringify(`ran ${name}@${version}`)} + " from " + __filename)\n`), 0o755),
    Buffer.alloc(1024),
  ]))
}

export async function startRegistry() {
  const now = Date.now(), tarballs = new Map(), fetched = new Map()
  // `fg-probe-c12` is `fg-probe` under another name, for tools whose cache we can't isolate.
  const real = (name) => name.replace(/-c\d+$/, '')
  const pack = (name, v) => {
    const key = `${name}@${v}`, def = PACKAGES[real(name)]?.[v]
    if (def && !tarballs.has(key)) tarballs.set(key, tarball(name, v, def.deps))
    return tarballs.get(key)
  }

  const server = http.createServer((req, res) => {
    const [, caseId, ...rest] = decodeURIComponent(req.url.split('?')[0]).split('/')
    const path = rest.join('/')
    if (path.startsWith('-/t/')) {
      const [name, v] = path.slice(4, -4).split('@'), body = pack(name, v)
      if (!body) return res.writeHead(404).end()
      if (!fetched.has(caseId)) fetched.set(caseId, new Set())
      fetched.get(caseId).add(`${real(name)}@${v}`)
      return res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': body.length }).end(body)
    }
    const versions = PACKAGES[real(path)]
    if (!versions) return res.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"not found"}')
    const base = `http://127.0.0.1:${server.address().port}/${caseId}`
    const doc = { name: path, 'dist-tags': { latest: Object.keys(versions).at(-1) }, modified: new Date(now - HOUR).toISOString(), versions: {} }
    const time = { created: new Date(now - 99 * DAY).toISOString(), modified: doc.modified }
    for (const [v, { age, deps }] of Object.entries(versions)) {
      const body = pack(path, v)
      doc.versions[v] = { ...manifest(path, v, deps), dist: {
        tarball: `${base}/-/t/${path}@${v}.tgz`,
        shasum: createHash('sha1').update(body).digest('hex'),
        integrity: 'sha512-' + createHash('sha512').update(body).digest('base64') } }
      time[v] = new Date(now - age).toISOString()
    }
    // Like the real registry, the short form carries no publish times.
    const short = /application\/vnd\.npm\.install-v1\+json/.test(req.headers.accept || '')
    if (!short) doc.time = time
    res.writeHead(200, { 'content-type': short ? 'application/vnd.npm.install-v1+json' : 'application/json' }).end(JSON.stringify(doc))
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return {
    url: (caseId) => `http://127.0.0.1:${server.address().port}/${caseId}/`,
    fetched: (caseId) => [...(fetched.get(caseId) || [])].sort(),
    close: () => { server.closeAllConnections(); server.close() },
  }
}
