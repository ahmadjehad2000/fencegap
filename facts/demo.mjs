// npm run demo: shows the gap with your own npm, a local registry and a temporary folder.
// Pass --svg <file> to save the same output as an image.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { startRegistry } from './registry.mjs'

const npm = process.env.npm_execpath
if (!npm?.endsWith('.js')) { console.error('Run this with npm: npm run demo'); process.exit(2) }
const AGE = { '1.0.0': '99 days old', '1.5.0': '3 days old', '2.0.0': '1 hour old' }
const reg = await startRegistry(), root = mkdtempSync(join(realpathSync.native(tmpdir()), 'fencegap-'))
const project = join(root, 'project'), home = join(root, 'home')
let global, step = 0
for (const d of [project, home]) mkdirSync(d, { recursive: true })
writeFileSync(join(project, 'package.json'), '{"private":true}')
writeFileSync(join(project, '.npmrc'), 'min-release-age=7\n')
writeFileSync(join(home, '.npmrc'), `registry=${reg.url('demo')}\n`)

const run = (args) => new Promise((done) => {
  const env = { ...process.env, HOME: home, USERPROFILE: home, npm_config_userconfig: join(home, '.npmrc'), npm_config_prefix: global, npm_config_cache: join(root, 'cache') }
  for (const k of Object.keys(env)) if (/^npm_config_(global|min_release_age|before|registry|local_prefix)$/i.test(k)) delete env[k]
  const p = spawn(process.execPath, [npm, ...args], { cwd: project, env, stdio: ['ignore', 'pipe', 'inherit'] })
  let out = ''; p.stdout.on('data', (b) => (out += b)); p.on('close', () => done(out.trim()))
})
const installed = () => {
  const dir = [join(project, 'node_modules'), join(global, 'node_modules'), join(global, 'lib/node_modules')].find((d) => existsSync(join(d, 'fg-probe')))
  return dir && JSON.parse(readFileSync(join(dir, 'fg-probe/package.json'), 'utf8')).version
}

const lines = [['cmd', 'cat .npmrc'], ['out', 'min-release-age=7']]
let ok = true
try {
  const version = await run(['--version'])
  for (const [args, want] of [[['install', 'fg-probe'], '1.0.0'], [['install', '-g', 'fg-probe'], '2.0.0'], [['install', '-g', 'fg-probe', '--min-release-age=7'], '1.0.0']]) {
    mkdirSync(join(global = join(root, `global${step++}`), 'lib'), { recursive: true })
    await run([...args, '--no-audit', '--no-fund'])
    const v = installed(); ok &&= v === want
    lines.push(['cmd', `npm ${args.join(' ')}`], v === '1.0.0' ? ['good', `installed ${v}, ${AGE[v]}: cooldown obeyed`] : ['bad', v ? `installed ${v}, ${AGE[v]}: cooldown ignored` : 'nothing was installed'])
    for (const d of ['node_modules', 'package-lock.json']) rmSync(join(project, d), { recursive: true, force: true })
  }
  lines.push(['note', `npm ${version}. Ran in a temporary folder with a made-up package.`])
} finally { reg.close(); rmSync(root, { recursive: true, force: true, maxRetries: 5 }) }

const mark = { cmd: '$ ', good: '✔ ', bad: '✘ ', out: '', note: '' }
const color = process.stdout.isTTY && !process.env.NO_COLOR ? { good: 32, bad: 31, note: 2, cmd: 1 } : {}
for (const [k, t] of lines) console.log((k === 'cmd' ? '\n' : '') + (color[k] ? `\x1b[${color[k]}m${mark[k]}${t}\x1b[0m` : mark[k] + t))
if (!ok) console.log('\nThis npm behaves differently. The setting needs npm 11.10 or later.')

const at = process.argv.indexOf('--svg')
if (at > 0) {
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
  const fill = { cmd: '#e6edf3', out: '#9da7b3', good: '#56d364', bad: '#ff7b72', note: '#8b949e' }
  let y = 62; const text = lines.map(([k, t]) => { if (k === 'cmd') y += 14; const s = `<text x="28" y="${y}" fill="${fill[k]}"${k === 'bad' ? ' font-weight="700"' : ''}>${k === 'cmd' ? '<tspan fill="#7ee787">$ </tspan>' : mark[k]}${esc(t)}</text>`; y += 25; return s })
  const alt = lines.map(([k, t]) => mark[k] + t).join('. ')
  writeFileSync(process.argv[at + 1], `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="${y + 8}" viewBox="0 0 760 ${y + 8}" role="img" aria-label="${esc(alt).replace(/"/g, '&quot;')}"><rect width="760" height="${y + 8}" rx="10" fill="#0d1117"/><rect x=".5" y=".5" width="759" height="${y + 7}" rx="9.5" fill="none" stroke="#30363d"/><g fill="#484f58"><circle cx="28" cy="25" r="6"/><circle cx="48" cy="25" r="6"/><circle cx="68" cy="25" r="6"/></g><g font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="16" xml:space="preserve">${text.join('')}</g></svg>\n`)
}
process.exitCode = ok ? 0 : 1
