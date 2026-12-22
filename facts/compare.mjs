// Two runs must agree on every outcome: node facts/compare.mjs a.json b.json
// A case can end the same way after downloading different files, because downloads race. Those are listed, not failed.
import { readFileSync } from 'node:fs'
const [a, b] = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8')))
const name = (r) => [r.tool, r.version, r.group, r.kind, r.control].join(' ')
const outcomes = a.filter((r, i) => !b[i] || name(r) !== name(b[i]) || r.outcome !== b[i].outcome || r.exit !== b[i].exit)
const downloads = a.filter((r, i) => b[i] && !outcomes.includes(r) && String(r.fetched) !== String(b[i].fetched))
console.log(`${a.length} and ${b.length} cases: ${outcomes.length} outcomes differ, ${downloads.length} differ only in what was downloaded first`)
for (const r of outcomes) console.log('  outcome:', name(r), r.outcome)
for (const r of downloads) console.log('  download order:', name(r))
process.exitCode = outcomes.length || a.length !== b.length ? 1 : 0
