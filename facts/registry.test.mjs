import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { startRegistry } from './registry.mjs'

test('serves ages, matching hashes, and records downloads per case', async () => {
  const reg = await startRegistry()
  try {
    const full = await (await fetch(reg.url('a') + 'fg-probe')).json()
    const age = (v) => (Date.now() - new Date(full.time[v])) / 864e5
    assert.ok(age('1.0.0') > 98 && age('1.5.0') > 2.9 && age('1.5.0') < 3.1 && age('2.0.0') < 0.1)
    const d = full.versions['2.0.0'].dist
    const body = Buffer.from(await (await fetch(d.tarball)).arrayBuffer())
    assert.equal(d.integrity, 'sha512-' + createHash('sha512').update(body).digest('base64'))
    assert.deepEqual(reg.fetched('a'), ['fg-probe@2.0.0'])
    assert.deepEqual(reg.fetched('b'), [])
  } finally { reg.close() }
})

test('the short metadata form has no publish times', async () => {
  const reg = await startRegistry()
  try {
    const r = await fetch(reg.url('a') + 'fg-probe', { headers: { accept: 'application/vnd.npm.install-v1+json' } })
    assert.equal((await r.json()).time, undefined)
  } finally { reg.close() }
})
