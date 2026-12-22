// What we expect, written before the first run. `q` returns the outcome of one case.
// OBEYED = 99-day-old version, DEFAULT = 3-day-old version, IGNORED = 1-hour-old version, REFUSED = failed and fetched nothing,
// BLOCKED = failed and named the too-new dependency.
import { VERSIONS } from './versions.mjs'
const major = (v) => +v.split('.')[0]
const atLeast = (v, w) => { const a = v.split('.').map(Number), b = w.split('.').map(Number); for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return true }
const each = (tool, keep, fn) => VERSIONS[tool].filter(keep).flatMap((v) => fn(v).map(([sel, want]) => ({ tool, version: v, ...sel, want })))
const m = (kind, control) => ({ group: 'matrix', kind, control })

// The facts handed to us from earlier experiments, as stated.
export const SPEC_FACTS = [
  { id: 'spec-npm12-global-npx-ignore-pnpm', text: 'npm 12 `npm i -g` and `npx` ignore pnpm\'s cooldown', expect: each('npm', (v) => major(v) === 12, () => [[m('global', 'pnpm'), 'IGNORED'], [m('run', 'pnpm'), 'IGNORED']]) },
  { id: 'spec-npm12-npx-obeys-npmrc', text: 'npm 12 `npx` obeys `min-release-age` in the project\'s .npmrc', expect: each('npm', (v) => major(v) === 12, () => [[m('run', 'npm'), 'OBEYED']]) },
  { id: 'spec-npm12-global-obeys-npmrc', text: 'npm 12 `npm i -g` obeys `min-release-age` in the project\'s .npmrc', expect: each('npm', (v) => major(v) === 12, () => [[m('global', 'npm'), 'OBEYED']]) },
  { id: 'spec-npm10-ignores-both', text: 'npm 10 ignores both settings', expect: each('npm', (v) => major(v) === 10, () => ['global', 'run'].flatMap((k) => [[m(k, 'pnpm'), 'IGNORED'], [m(k, 'npm'), 'IGNORED']])) },
  { id: 'spec-pnpm11-global-ignores', text: 'pnpm 11 `pnpm add -g` ignores the workspace cooldown', expect: each('pnpm', (v) => major(v) === 11, () => [[m('global', 'pnpm'), 'IGNORED']]) },
  { id: 'spec-pnpm-minutes', text: 'pnpm\'s setting is in minutes', expect: each('pnpm', (v) => atLeast(v, '10.16.0'), () => [[m('local', 'pnpm'), 'OBEYED'], [{ group: 'unit', control: '7' }, 'IGNORED']]) },
  { id: 'spec-npm-days', text: 'npm\'s setting is in days', expect: each('npm', (v) => atLeast(v, '11.10.0'), () => [[m('local', 'npm'), 'OBEYED'], [{ group: 'unit', control: '0.02' }, 'IGNORED']]) },
  { id: 'spec-pnpm-exempt-not-transitive', text: 'Exempting a package in pnpm doesn\'t exempt its dependencies; too-new dependencies are refused', expect: each('pnpm', (v) => atLeast(v, '10.16.0'), () => [[{ group: 'exempt', control: 'pnpm' }, 'IGNORED'], [{ group: 'exempt-parent', control: 'pnpm' }, 'BLOCKED']]) },
  { id: 'spec-npmrc-does-not-break-pnpm11', text: 'Adding `min-release-age` to .npmrc doesn\'t break pnpm 11', expect: each('pnpm', (v) => major(v) === 11, () => [[{ group: 'both-files' }, 'OBEYED'], [{ group: 'npmrc-only' }, 'OBEYED']]) },
]

// Claims fencegap may print. Every one must hold on every platform we ran.
const all = () => true
export const TOOL_CLAIMS = [
  { id: 'npm-global-ignores-project-cooldown', text: '`npm install -g` ignores every cooldown set in the project', expect: each('npm', all, () => ['npm', 'pnpm', 'yarn', 'bun'].map((c) => [m('global', c), 'IGNORED'])) },
  { id: 'npm-ignores-other-tools-cooldown', text: '`npm install` and `npx` ignore cooldowns set for pnpm, Yarn or Bun', expect: each('npm', all, () => ['local', 'run'].flatMap((k) => ['pnpm', 'yarn', 'bun'].map((c) => [m(k, c), 'IGNORED']))) },
  { id: 'npx-obeys-npmrc-from-11.10', text: '`npx` obeys `min-release-age` in .npmrc from npm 11.10', expect: each('npm', (v) => atLeast(v, '11.10.0'), () => [[m('run', 'npm'), 'OBEYED']]) },
  { id: 'npm-before-11.10-has-no-cooldown', text: 'npm before 11.10 ignores `min-release-age` everywhere', expect: each('npm', (v) => !atLeast(v, '11.10.0'), () => ['local', 'global', 'run'].map((k) => [m(k, 'npm'), 'IGNORED'])) },
  { id: 'fix-npm-global-flag', text: '`npm install -g --min-release-age=7` applies the cooldown from npm 11.10', expect: each('npm', (v) => atLeast(v, '11.10.0'), () => [[{ group: 'flag', kind: 'global' }, 'OBEYED']]) },
  { id: 'flag-does-nothing-before-11.10', text: 'The same flag does nothing before npm 11.10', expect: each('npm', (v) => !atLeast(v, '11.10.0'), () => [[{ group: 'flag', kind: 'global' }, 'IGNORED']]) },
  { id: 'fix-exact-version', text: 'An exact version installs that version with every tool', expect: ['npm', 'pnpm', 'yarn', 'bun'].flatMap((t) => VERSIONS[t].flatMap((version) => (t === 'yarn' ? (version.startsWith('1.') ? ['local', 'global'] : ['local', 'run']) : ['local', 'global', 'run']).map((kind) => ({ tool: t, version, group: 'exact', kind, want: 'OBEYED' })))) },
  { id: 'pnpm-global-falls-back-to-1-day', text: '`pnpm add -g` drops a 7-day workspace cooldown to the built-in 1 day from pnpm 11', expect: each('pnpm', (v) => major(v) >= 11, () => [[m('global', 'pnpm'), 'DEFAULT']]) },
  { id: 'pnpm-dlx-obeys-workspace', text: '`pnpm dlx` obeys the workspace cooldown from pnpm 11', expect: each('pnpm', (v) => major(v) >= 11, () => [[m('run', 'pnpm'), 'OBEYED']]) },
  { id: 'pnpm-10-global-ignores', text: 'pnpm 10 `pnpm add -g` ignores the workspace cooldown', expect: each('pnpm', (v) => major(v) === 10, () => [[m('global', 'pnpm'), 'IGNORED']]) },
  { id: 'fix-pnpm-global-flag', text: '`pnpm add -g --config.minimumReleaseAge=10080` applies the cooldown from pnpm 11', expect: each('pnpm', (v) => major(v) >= 11, () => [[{ group: 'flag', kind: 'global' }, 'OBEYED']]) },
  { id: 'bunx-and-global-ignore-bunfig', text: '`bunx` ignores the cooldown in the project\'s bunfig.toml', expect: each('bun', all, () => [[m('run', 'bun'), 'IGNORED']]) },
  { id: 'yarn1-has-no-cooldown', text: 'Yarn 1 ignores every cooldown', expect: each('yarn', (v) => major(v) === 1, () => ['local', 'global'].flatMap((k) => ['npm', 'pnpm', 'yarn', 'bun'].map((c) => [m(k, c), 'IGNORED']))) },
  { id: 'bun-global-ignores-bunfig', text: '`bun add -g` ignores the cooldown in the project\'s bunfig.toml', expect: each('bun', all, () => [[m('global', 'bun'), 'IGNORED']]) },
  { id: 'npmrc-minimum-release-age-only-pnpm-10', text: '`minimum-release-age` in .npmrc does nothing for Bun, or for pnpm from version 11', expect: [...each('bun', all, () => [[{ group: 'npmrc-key' }, 'IGNORED']]), ...each('pnpm', (v) => major(v) >= 11, () => [[{ group: 'npmrc-key' }, 'DEFAULT']])] },
  { id: 'fix-npm-env', text: 'Setting `npm_config_min_release_age: 7` in the job applies the cooldown to `npm install -g` and `npx` from npm 11.10', expect: each('npm', (v) => atLeast(v, '11.10.0'), () => ['global', 'run'].map((k) => [{ group: 'env', kind: k }, 'OBEYED'])) },
]
