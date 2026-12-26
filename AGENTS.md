# fairshare - agent instructions

## Repo overview

FairShare: a frontend-only expense and group gift splitter whose whole state lives in the URL hash. See `README.md`
for the concepts and the layout.

- Vue 3 single-file components with Vite, plain JavaScript (no TypeScript). `src/lib/` is framework-free logic,
  `src/components/` the UI, `src/store.js` the state.
- `worker/` is the optional store of the shared sheets (Cloudflare Worker), with its own `package.json`.
- `test/` holds the unit tests of `src/lib/`, `test/e2e/` the Playwright tests.

## Rules

- **Few dependencies:** `vue` is the only runtime dependency; dev dependencies stay few, widely used and pinned
  to exact versions in `package-lock.json`. No CDNs or external requests: the Content-Security-Policy of the build
  (`vite.config.js`) allows only `'self'` and the store of the shared sheets.
- **Standard Vue:** state through the store and `v-model`, no hand-made DOM manipulation. `src/lib/` does not import
  Vue, so its unit tests run without any dependency.
- **Fast CI:** the whole pipeline stays around a minute; no browser download (Playwright uses the installed Chrome).
- **The link format is a contract:** links in bookmarks must keep working. A change to the state shape is backward
  compatible (new fields get defaults in `normalize()`), or it bumps `v` and keeps a decoder for the old version. Never
  rename or reuse a field.
- **The store never learns the contents:** only encrypted data and the derived id leave the browser, and only for a
  shared sheet. Never send, log or put into a query string the secret after `#r=`.
- **Money in integer minor units** in `calc.js`; split remainders deterministically.
- **Every UI string in `src/lib/i18n.js`,** in both `en` and `hu`. English is the base; each language block is written
  in its own language.
- **Tests:** `src/lib/` changes come with unit tests; a UI change keeps `npm run test:e2e` green on both the
  desktop and the phone project.
- **Example data stays invented:** no real names, accounts or amounts in the code, the tests or the docs.

## Running

```sh
npm ci && npm --prefix worker ci
npm test
npm run test:e2e
npm run dev
```

All are safe to run freely. A push to `master` deploys to GitHub Pages, and the worker to
Cloudflare once the repo variable `SHARE_API` is set.

## Commit conventions

See the `commit-messages` skill: `<area>: Subject`, brief bullet-list bodies, referencing the patch a fix regresses.
No `Co-Authored-By` or similar trailers.

## Docs

A README states what is, this file and the skills state what to do. Plans (what will or might happen, with the
reasoning) live in `.claude/plans/YYYY-MM-DD-title.md` and stay after they are applied.

Knowledge about working in this repo (a correction, a rule for runs, commits or docs) goes into this file or the
repo's `.claude/skills/` in the same turn.
