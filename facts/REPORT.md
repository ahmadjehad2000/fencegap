# How the tests work

A local registry serves one package at three ages. Under a 7-day cooldown, the version that gets downloaded tells you what happened:

| Version | Age | It was downloaded, so |
|---|---|---|
| 1.0.0 | 99 days | the cooldown was obeyed |
| 1.5.0 | 3 days | only the tool's own 1-day delay applied |
| 2.0.0 | 1 hour | the cooldown was ignored |

Each case runs in its own folder with an empty cache and its own home directory. The result is the file the registry served, not what the command printed. Every case also has a twin with no cooldown, so a tool that never installs anything can't pass.

- [COMPAT.md](COMPAT.md): every tool, version and command we tested
- [CLAIMS.md](CLAIMS.md): each claim, with a verdict per operating system

Both are generated. Windows and Linux run again every week, because package managers change often. macOS is started by hand, because GitHub's Mac machines are often unavailable.

## What we found

- **`npm install -g` ignores the project's cooldown** in every npm version tested, including one set in `.npmrc`.
- **`--min-release-age=7` on the command works from npm 11.10.** So does the environment variable `npm_config_min_release_age`. Older versions accept both and do nothing.
- **`npx` obeys `.npmrc` from npm 11.10,** but not a cooldown set for pnpm, Yarn or Bun.
- **`bunx` and `bun add -g` ignore `bunfig.toml`.**
- **`pnpm add -g` drops to the built-in 1 day** from pnpm 11, whatever the workspace says. pnpm 10 has no delay there at all.
- **`minimum-release-age` in `.npmrc` works in pnpm 10 only.** pnpm 11 and later, and Bun, ignore it silently.
- **An exempted package can still be refused** in pnpm, if one of its dependencies is too new.

## Run it yourself

```sh
npm run facts:tools   # download each package manager version into .tools/
npm run facts:run     # every case, a few minutes
npm run facts:table   # rebuild the tables
npm run facts:test    # check every claim
```

On Linux, run it as a normal user. As root, Yarn 1 shares its cache between cases.

## Where the stored results come from

Each system ran the same 546 installs, and every outcome matches.

| System | Machine |
|---|---|
| Windows | A Windows 11 PC, and GitHub's Windows runner |
| Linux | A Docker container, and GitHub's Ubuntu runner |
| macOS | GitHub's Intel macOS runner |

One early run on GitHub's Windows machine froze four installs that were running side by side, after npm had finished them. It didn't happen in the next full run there, or in 240 repeats on the Windows PC, half of them with `--min-release-age`. A case that times out now gets one more try on its own and is listed in [CLAIMS.md](CLAIMS.md).

## Not tested

- Private registries and corporate proxies
- Every version: we picked popular ones and the ones just before and after each setting appeared
