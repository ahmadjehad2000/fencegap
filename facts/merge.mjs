// Joins the per-tool results from parallel jobs: parts/<platform>-<tool>.json becomes <platform>.json.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { VERSIONS } from './versions.mjs'
const dir = new URL('results/', import.meta.url), parts = readdirSync(new URL('parts/', dir))
if (!parts.length) throw new Error('no results to join')
for (const p of ['win32', 'linux', 'darwin'].filter((p) => parts.some((f) => f.startsWith(p + '-')))) {
  const missing = Object.keys(VERSIONS).filter((t) => !parts.includes(`${p}-${t}.json`))
  if (missing.length) throw new Error(`${p}: no results for ${missing.join(', ')}`)
  const rows = Object.keys(VERSIONS).flatMap((t) => JSON.parse(readFileSync(new URL(`parts/${p}-${t}.json`, dir), 'utf8')))
  writeFileSync(new URL(`${p}.json`, dir), JSON.stringify(rows, null, 1) + '\n')
  console.log(p, rows.length, 'cases')
}
