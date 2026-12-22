// Runs every case and writes facts/results/<os>.json.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { cases } from './cases.mjs'
import { startRegistry } from './registry.mjs'
import { command } from './tools.mjs'

// Short on purpose: Windows shims fail once a path passes 260 characters.
// The real path matters too: pnpm compares it with the short 8.3 form that Windows puts in TEMP.
const WORK = join(realpathSync.native(process.env.FACTS_WORK || tmpdir()), `fg${process.pid}`)
const win = process.platform === 'win32'

function environment(dir) {
  const d = (n) => { const p = join(dir, n); mkdirSync(p, { recursive: true }); return p }
  const home = d('home'), global = d('global'); d('global/bin'); d('global/lib') // npm 9 expects lib to exist
  const base = win
    ? { SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec, PATHEXT: process.env.PATHEXT, APPDATA: d('home/roaming'), LOCALAPPDATA: d('home/local'), USERPROFILE: home, PATH: [dirname(process.execPath), join(process.env.SystemRoot, 'System32')].join(delimiter) }
    : { PATH: [dirname(process.execPath), '/usr/local/bin', '/usr/bin', '/bin'].join(delimiter) }
  return { ...base, CI: 'true', HOME: home, TMP: d('tmp'), TEMP: d('tmp'), TMPDIR: d('tmp'),
    PATH: [global, join(global, 'bin'), base.PATH].join(delimiter),
    npm_config_prefix: global, npm_config_cache: d('cache'), npm_config_update_notifier: 'false',
    PNPM_HOME: global, BUN_INSTALL: global, BUN_TMPDIR: d('tmp'), YARN_GLOBAL_FOLDER: d('yarn'), YARN_CACHE_FOLDER: d('yarn-cache'), YARN_ENABLE_TELEMETRY: '0' }
}

function runCase(c, reg) {
  const dir = join(WORK, c.id), project = join(dir, 'project')
  mkdirSync(project, { recursive: true })
  const env = environment(dir), url = reg.url(c.id)
  writeFileSync(join(project, 'package.json'), '{"name":"case","version":"1.0.0","private":true}')
  if (c.tool === 'yarn') writeFileSync(join(project, 'yarn.lock'), '')
  // The registry address goes in the user's config, the way setup-node does it. The project holds only the control.
  writeFileSync(join(env.HOME, '.npmrc'), `registry=${url}\nignore-workspace-root-check=true\n`)
  writeFileSync(join(env.HOME, '.yarnrc.yml'), `npmRegistryServer: "${url.slice(0, -1)}"\nunsafeHttpWhitelist: ["127.0.0.1"]\n`)
  writeFileSync(join(env.HOME, '.yarnrc'), `registry "${url}"\n`)
  for (const [f, body] of Object.entries(c.files)) if (f !== '__env') writeFileSync(join(project, f), body)
  Object.assign(env, c.files.__env)
  const cmd = command(c.tool, c.version)
  // bunx can keep its cache outside the sandbox, so each case of each run gets its own package name.
  const args = c.tool === 'bun' && c.kind === 'run' ? c.args.map((a) => a.replace(/^fg-probe/, `fg-probe-c${process.pid}${c.id.slice(1).padStart(4, '0')}`)) : c.args
  const argv = c.args[0] === 'npx' ? [...cmd.npx, ...args.slice(1)] : [...cmd.main, ...args]
  return new Promise((done) => {
    const p = spawn(argv[0], argv.slice(1), { cwd: project, env, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''; p.stdout.on('data', (b) => (out += b)); p.stderr.on('data', (b) => (out += b))
    const timer = setTimeout(() => p.kill('SIGKILL'), 45000)
    p.on('error', (e) => (out += e.message))
    p.on('close', (exit, signal) => {
      clearTimeout(timer)
      const fetched = reg.fetched(c.id), ran = out.match(/ran (fg-\S+)/)?.[1].replace(/-c\d+@/, '@') ?? null
      done({ ...c, id: undefined, files: undefined, args: c.args.join(' '), exit, signal: signal || undefined, fetched, ran, outcome: signal ? 'TIMED_OUT' : outcome(exit, fetched),
        tail: exit === 0 ? undefined : out.replaceAll(dir, '<dir>').replaceAll(url, '<registry>/').trim().slice(-700) })
    })
  })
}

function outcome(exit, fetched) {
  if (exit !== 0) return fetched.length ? 'FAILED_AFTER_FETCH' : 'REFUSED'
  if (fetched.length !== 1) return fetched.length ? 'MANY' : 'NOTHING_FETCHED'
  return { 'fg-probe@1.0.0': 'OBEYED', 'fg-probe@1.5.0': 'DEFAULT', 'fg-probe@2.0.0': 'IGNORED' }[fetched[0]] ?? 'OTHER'
}

if (process.getuid?.() === 0) throw new Error('run as a normal user: as root, Yarn 1 shares its cache between cases')
const reg = await startRegistry(), all = cases(), queue = [...all], results = []
const only = process.argv[2] && new RegExp(process.argv[2])
await Promise.all(Array.from({ length: +(process.env.FACTS_JOBS || availableParallelism()) }, async () => {
  for (let c; (c = queue.shift());) if (!only || only.test(`${c.tool}@${c.version} ${c.group} ${c.kind} ${c.control}`)) results.push([all.indexOf(c), await runCase(c, reg)])
}))
// A stalled machine can freeze every case that is running. Those get one more try, alone, and are listed below.
const slow = results.filter(([, r]) => r.outcome === 'TIMED_OUT')
for (const entry of slow) { const c = { ...all[entry[0]] }; c.id = 'c9' + c.id.slice(1).padStart(4, '0'); entry[1] = { ...(await runCase(c, reg)), retried: true } }
reg.close()
for (const temp of win ? [join(process.env.LOCALAPPDATA, 'bun-temp')] : [tmpdir()]) {
  if (existsSync(temp)) for (const d of readdirSync(temp)) if (/^bunx-\d+-fg-(probe|child)(-c\d+)?@/.test(d)) rmSync(join(temp, d), { recursive: true, force: true, maxRetries: 5 })
}
try { rmSync(WORK, { recursive: true, force: true, maxRetries: 5 }) } catch {}
const rows = results.sort((a, b) => a[0] - b[0]).map((r) => r[1])
const file = process.env.FACTS_OUT || `facts/results/${process.platform}.json`
mkdirSync(dirname(resolve(file)), { recursive: true })
writeFileSync(file, JSON.stringify(rows.map((r) => ({ ...r })), null, 1) + '\n')
const n = {}; for (const r of rows) n[r.outcome] = (n[r.outcome] || 0) + 1
console.log(`${rows.length} cases on ${process.platform}`, n)
for (const r of rows.filter((r) => r.retried)) console.log(`timed out once, then ${r.outcome}: ${r.tool} ${r.version} ${r.args}`)
