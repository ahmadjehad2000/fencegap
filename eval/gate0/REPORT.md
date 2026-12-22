# Are these gaps real, and are they mistakes?

We labelled 90 candidates from 79 public repos by hand on 2026-12-23. Repos are numbered, not named.

| Gap | Labelled | Real | Intentional | Wrong |
|---|---|---|---|---|
| A job installs a package outside the repo's cooldown | 34 | 21 | 2 | 11 |
| Someone else's package is exempt from the cooldown for good | 14 | 1 | 6 | 7 |
| A person can publish by hand without the tests CI runs | 24 | 8 (5 repos) | 3 | 13 |
| A workflow input turns off tests before publishing | 18 | 2 | 10 | 6 |

- **Real:** the statement is true, and nothing suggests the maintainer meant it.
- **Intentional:** true, but clearly on purpose.
- **Wrong:** a careless tool would report it, and it would be false.

Every label and its reason is in [labels.csv](labels.csv).

## How we found them

- **Cooldown gaps:** 341 repos that set a cooldown, found with GitHub code search. We labelled all 34 install candidates, and the 14 exemption candidates with the most stars out of 49.
- **Publishing without tests:** 360 popular repos picked at random within star and language bands. 269 run tests in CI, and 95 can publish by hand.
- **Turning off tests:** those 360 gave only 2 candidates, so 16 more came from a search for skip-tests inputs.

## What we learned

1. **The install gap is real but narrow.** It showed up in 21 of 341 repos (6%). In 19 of them, a publish job upgrades npm with a global install.
2. **Some maintainers already fix it.** One popular repo runs that command with `--min-release-age` added.
3. **Exemptions can't be judged from files.** Half were the project's own packages under another name.
4. **Inputs that skip tests are usually deliberate.** Most are documented as emergency overrides, and one demands a written reason.

So a scanner should start with the install gap. The others would mostly be noise.

## Limits

- One person did all the labelling.
- The candidate search was rough, so it missed cases. Scripts and shared actions weren't opened.
- Code search results aren't a random sample, so treat the percentages as approximate.

## False alarms a scanner must avoid

- The command already passes `--min-release-age`
- The cooldown is set to 0
- `npx` obeying the project's `.npmrc`
- A local dependency whose command has a different name, such as `playwright` from `@playwright/test`
- An exempted scope that the same people own under another name
- Image tags that only a version tag can produce, or `latest` limited to the default branch
- A skip input that only works for snapshots, or that a planning job sets
- A `force` input that only skips a "nothing changed" comparison

And patterns it must not miss:

- Flags before the command (`npm -g install`) and joined flags (`npm i -fg`)
- Shared workflows, where the caller's cooldown is the one that applies
- `min-release-age` set to a number that only makes sense in minutes
- A global install that runs before the Node setup step, so the runner's own npm decides
