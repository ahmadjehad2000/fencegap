import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PLATFORMS, load } from './results.mjs'

// Every fix we suggest, on every npm version we suggest it for.
const old = (v) => v.startsWith('10.')
const got = (r) => String(r.fetched)
for (const p of PLATFORMS) {
  test(`${p}: nothing hangs, even on a second try`, () => {
    assert.deepEqual(load(p).filter((r) => r.outcome === 'TIMED_OUT').map((r) => `${r.version} ${r.args}`), [])
  })
  const rows = load(p).filter((r) => r.group === 'fix')
  test(`${p}: without a fix, npm installs the one-hour-old version`, () => {
    const plain = rows.filter((r) => ['latest', 'range'].includes(r.control))
    assert.equal(plain.length, 14)
    for (const r of plain) assert.equal(got(r), 'fg-probe@2.0.0', r.version + ' ' + r.args)
  })
  test(`${p}: with the flag, npm 11.10 and later never installs it`, () => {
    const fixed = rows.filter((r) => r.control.includes('+') && !old(r.version))
    assert.equal(fixed.length, 72)
    for (const r of fixed) { assert.equal(r.exit, 0); assert.match(got(r), /^fg-probe@1\.[05]\.0$/, r.version + ' ' + r.args) }
  })
  test(`${p}: npm 10 ignores the flag, so an exact version is the fix there`, () => {
    for (const r of rows.filter((r) => old(r.version) && /^(latest|wide|first)\+/.test(r.control))) assert.equal(got(r), 'fg-probe@2.0.0', r.args)
    for (const r of rows.filter((r) => r.control === 'exact')) assert.equal(got(r), 'fg-probe@1.0.0')
  })
}
