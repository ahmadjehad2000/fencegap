// Installs each package manager version under .tools/<platform>, with install scripts off.
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { promisify } from 'node:util'
import { BUNDLED_NPM, VERSIONS } from './versions.mjs'

const run = promisify(execFile)
const plat = process.platform, arch = process.arch, exe = plat === 'win32' ? '.exe' : ''
const ROOT = resolve(process.env.FACTS_TOOLS || '.tools', `${plat}-${arch}`)
const npmCli = () => [join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'), join(dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js')].find(existsSync)
const spec = (n, v) => (n === 'yarn' && !v.startsWith('1.') ? `@yarnpkg/cli-dist@${v}` : `${n}@${v}`)

// Returns the argv prefix that starts this package manager.
export function command(name, version) {
  const nm = join(ROOT, `${name}-${version}`, 'node_modules')
  if (name === 'npm') return { main: [process.execPath, join(nm, 'npm/bin/npm-cli.js')], npx: [process.execPath, join(nm, 'npm/bin/npx-cli.js')] }
  if (name === 'yarn') return { main: [process.execPath, join(nm, version.startsWith('1.') ? 'yarn/bin/yarn.js' : '@yarnpkg/cli-dist/bin/yarn.js')] }
  if (name === 'bun') {
    const os = { win32: 'windows', linux: 'linux', darwin: 'darwin' }[plat], a = arch === 'arm64' ? 'aarch64' : 'x64'
    return { main: [join(nm, `@oven/bun-${os}-${a}/bin/bun${exe}`)] }
  }
  const native = join(nm, `@pnpm/exe.${plat}-${arch}/pnpm${exe}`)
  if (existsSync(native)) return { main: [native] }
  const bin = JSON.parse(readFileSync(join(nm, 'pnpm/package.json'), 'utf8')).bin.pnpm
  return { main: [process.execPath, join(nm, 'pnpm', bin)] }
}

async function install(name, version) {
  const dir = join(ROOT, `${name}-${version}`)
  if (!existsSync(join(dir, 'done'))) {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'package.json'), '{"private":true}')
    // Its own cache: parallel installs sharing one can collide on Windows.
    const cache = join(dir, 'cache')
    await run(process.execPath, [npmCli(), 'install', '--cache', cache, '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact', spec(name, version)], { cwd: dir, maxBuffer: 1e8 })
    rmSync(cache, { recursive: true, force: true, maxRetries: 5 })
    writeFileSync(join(dir, 'done'), '')
  }
  const { stdout } = await run(command(name, version).main[0], [...command(name, version).main.slice(1), '--version'], { cwd: dir })
  if (stdout.trim() !== version) throw new Error(`${name} ${version} reports ${stdout.trim()}`)
}

if (process.argv[1] && import.meta.url.endsWith('/facts/tools.mjs') && /tools\.mjs$/.test(process.argv[1])) {
  const only = process.argv[2]
  const queue = Object.entries(VERSIONS).filter(([n]) => !only || n === only).flatMap(([n, vs]) => [...vs, ...(n === 'npm' ? BUNDLED_NPM : [])].map((v) => [n, v])), failed = []
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let t; (t = queue.shift());) try { await install(...t) } catch (e) { failed.push(`${t.join(' ')}: ${String(e.stderr || e.message).slice(0, 300)}`) }
  }))
  console.log(failed.length ? 'FAILED\n' + failed.join('\n') : `all versions ready on ${plat}-${arch}`)
  process.exitCode = failed.length ? 1 : 0
}
