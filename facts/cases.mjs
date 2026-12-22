// Every case is one install in one isolated project.
import { BUNDLED_NPM, VERSIONS } from './versions.mjs'

const NONE = {}
// A 7-day cooldown, in the file and unit each package manager uses.
export const CONTROLS = {
  none: NONE,
  npm: { '.npmrc': 'min-release-age=7\n' },
  pnpm: { 'pnpm-workspace.yaml': 'packages: []\nminimumReleaseAge: 10080\n' },
  yarn: { '.yarnrc.yml': 'npmMinimalAgeGate: 10080\n' },
  bun: { 'bunfig.toml': '[install]\nminimumReleaseAge = 604800\n' },
}
export const COMMANDS = {
  npm: { local: ['install', 'fg-probe'], global: ['install', '-g', 'fg-probe'], run: ['npx', '--yes', 'fg-probe'] },
  pnpm: { local: ['add', 'fg-probe'], global: ['add', '-g', 'fg-probe'], run: ['dlx', 'fg-probe'] },
  yarn1: { local: ['add', 'fg-probe'], global: ['global', 'add', 'fg-probe'] },
  yarn: { local: ['add', 'fg-probe'], run: ['dlx', 'fg-probe'] },
  bun: { local: ['add', 'fg-probe'], global: ['add', '-g', 'fg-probe'], run: ['x', 'fg-probe'] },
}
const commandsFor = (tool, v) => COMMANDS[tool === 'yarn' && v.startsWith('1.') ? 'yarn1' : tool]

export function cases() {
  const out = []
  const add = (group, tool, version, kind, control, files, args) => out.push({ id: `c${out.length}`, group, tool, version, kind, control, files, args })
  for (const [tool, versions] of Object.entries(VERSIONS)) for (const v of versions) {
    for (const [kind, args] of Object.entries(commandsFor(tool, v))) {
      for (const [control, files] of Object.entries(CONTROLS)) add('matrix', tool, v, kind, control, files, args)
      add('exact', tool, v, kind, 'none', NONE, args.map((a) => (a === 'fg-probe' ? 'fg-probe@1.0.0' : a)))
    }
  }
  const ws = (s) => ({ 'pnpm-workspace.yaml': `packages: []\n${s}\n` })
  for (const v of VERSIONS.npm) {
    // Units: 0.02 days is about half an hour, so the 1-hour-old version passes. 7 would only block it if it means days.
    add('unit', 'npm', v, 'local', '0.02', { '.npmrc': 'min-release-age=0.02\n' }, COMMANDS.npm.local)
    add('flag', 'npm', v, 'global', 'flag', NONE, ['install', '-g', '--min-release-age=7', 'fg-probe'])
    add('flag', 'npm', v, 'run', 'flag', NONE, ['npx', '--yes', '--min-release-age=7', 'fg-probe'])
    add('env', 'npm', v, 'global', 'env', { __env: { npm_config_min_release_age: '7' } }, COMMANDS.npm.global)
    add('env', 'npm', v, 'run', 'env', { __env: { npm_config_min_release_age: '7' } }, COMMANDS.npm.run)
    add('exempt-parent', 'npm', v, 'local', 'npm', { '.npmrc': 'min-release-age=7\nmin-release-age-exclude[]=fg-parent\n' }, ['install', 'fg-parent'])
  }
  for (const v of VERSIONS.pnpm) {
    add('unit', 'pnpm', v, 'local', '7', ws('minimumReleaseAge: 7'), COMMANDS.pnpm.local)
    add('exempt', 'pnpm', v, 'local', 'pnpm', ws('minimumReleaseAge: 10080\nminimumReleaseAgeExclude:\n  - fg-probe'), COMMANDS.pnpm.local)
    add('exempt-parent', 'pnpm', v, 'local', 'pnpm', ws('minimumReleaseAge: 10080\nminimumReleaseAgeExclude:\n  - fg-parent'), ['add', 'fg-parent'])
    add('both-files', 'pnpm', v, 'local', 'pnpm+npm', { ...ws('minimumReleaseAge: 10080'), '.npmrc': 'min-release-age=7\n' }, COMMANDS.pnpm.local)
    add('npmrc-only', 'pnpm', v, 'install', 'npm', { '.npmrc': 'min-release-age=7\n' }, ['add', 'fg-probe@1.0.0'])
    add('flag', 'pnpm', v, 'global', 'flag', NONE, ['add', '-g', '--config.minimumReleaseAge=10080', 'fg-probe'])
    add('flag', 'pnpm', v, 'run', 'flag', NONE, ['--config.minimumReleaseAge=10080', 'dlx', 'fg-probe'])
  }
  for (const v of VERSIONS.yarn.filter((v) => !v.startsWith('1.'))) {
    add('unit', 'yarn', v, 'local', '7d', { '.yarnrc.yml': 'npmMinimalAgeGate: 7d\n' }, COMMANDS.yarn.local)
    add('unit', 'yarn', v, 'local', '7', { '.yarnrc.yml': 'npmMinimalAgeGate: 7\n' }, COMMANDS.yarn.local)
  }
  for (const v of VERSIONS.bun) add('unit', 'bun', v, 'local', '7', { 'bunfig.toml': '[install]\nminimumReleaseAge = 7\n' }, COMMANDS.bun.local)
  // The name pnpm 10 and some Bun projects use in .npmrc, in each tool's own unit.
  for (const v of VERSIONS.pnpm) add('npmrc-key', 'pnpm', v, 'local', 'minimum-release-age', { '.npmrc': 'minimum-release-age=10080\n' }, COMMANDS.pnpm.local)
  for (const v of VERSIONS.bun) add('npmrc-key', 'bun', v, 'local', 'minimum-release-age', { '.npmrc': 'minimum-release-age=604800\n' }, COMMANDS.bun.local)
  // Suggested fixes, in the exact forms we would propose.
  for (const v of ['10.9.9', '11.10.0', ...BUNDLED_NPM, '11.21.3', '12.2.3']) {
    add('fix', 'npm', v, 'global', 'latest', NONE, ['install', '-g', 'fg-probe@latest'])
    add('fix', 'npm', v, 'global', 'latest+7', NONE, ['install', '-g', 'fg-probe@latest', '--min-release-age=7'])
    add('fix', 'npm', v, 'global', 'latest+2', NONE, ['install', '-g', 'fg-probe@latest', '--min-release-age=2'])
    add('fix', 'npm', v, 'global', 'major', NONE, ['install', '-g', 'fg-probe@1'])
    add('fix', 'npm', v, 'global', 'major+7', NONE, ['install', '-g', 'fg-probe@1', '--min-release-age=7'])
    add('fix', 'npm', v, 'global', 'range+7', NONE, ['install', '-g', 'fg-probe@^1.0.0', '--min-release-age=7'])
    add('fix', 'npm', v, 'global', 'exact', NONE, ['install', '-g', 'fg-probe@1.0.0'])
    // A range that includes the one-hour-old version, like npm@11 on release day.
    add('fix', 'npm', v, 'global', 'range', NONE, ['install', '-g', 'fg-probe@>=1.0.0'])
    for (const d of [1, 3, 5, 30]) add('fix', 'npm', v, 'global', `latest+${d}`, NONE, ['install', '-g', 'fg-probe@latest', `--min-release-age=${d}`])
    for (const d of [3, 7, 30]) add('fix', 'npm', v, 'global', `wide+${d}`, NONE, ['install', '-g', 'fg-probe@>=1.0.0', `--min-release-age=${d}`])
    add('fix', 'npm', v, 'global', 'first+1', NONE, ['-g', 'install', '--min-release-age=1', 'fg-probe'])
  }
  return out
}
