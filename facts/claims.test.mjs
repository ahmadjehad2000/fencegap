import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TOOL_CLAIMS } from './claims.mjs'
import { PLATFORMS, judge, load } from './results.mjs'

assert.ok(PLATFORMS.length, 'no results: run `npm run facts:run` first')
for (const p of PLATFORMS) {
  const rows = load(p)
  test(`${p}: without a cooldown, every tool takes the newest version its own default allows`, () => {
    for (const r of rows.filter((r) => r.group === 'matrix' && r.control === 'none')) assert.ok(['IGNORED', 'DEFAULT'].includes(r.outcome), `${r.tool} ${r.version} ${r.args}: ${r.outcome} ${r.tail ?? ''}`)
  })
  test(`${p}: what ran is what was downloaded`, () => {
    for (const r of rows.filter((r) => r.kind === 'run' && r.exit === 0 && r.ran)) assert.deepEqual(r.fetched, [r.ran], `${r.tool} ${r.version} ${r.args}`)
  })
  for (const c of TOOL_CLAIMS) test(`${p}: ${c.id}`, () => assert.deepEqual(judge(rows, c), []))
}
