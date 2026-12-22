import { existsSync, readFileSync } from 'node:fs'
export const PLATFORMS = ['win32', 'linux', 'darwin'].filter((p) => existsSync(new URL(`results/${p}.json`, import.meta.url)))
export const load = (p) => JSON.parse(readFileSync(new URL(`results/${p}.json`, import.meta.url), 'utf8'))
// Finds the one case a claim talks about.
export function find(rows, want) {
  const { want: _w, ...sel } = want
  const hits = rows.filter((r) => Object.entries(sel).every(([k, v]) => r[k] === v))
  if (hits.length !== 1) throw new Error(`${hits.length} cases match ${JSON.stringify(sel)}`)
  return hits[0]
}
// BLOCKED: the command failed and its error names the too-new dependency. The download itself may already have happened.
const got = (r, want) => (want === 'BLOCKED' && r.exit !== 0 && /fg-child/.test(r.tail ?? '') ? 'BLOCKED' : r.outcome)
export const judge = (rows, claim) => claim.expect.map((w) => ({ ...w, got: got(find(rows, w), w.want) })).filter((x) => x.got !== x.want)
