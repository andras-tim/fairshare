# fairshare - agent instructions

## Repo overview

FairShare: a frontend-only expense and gift pool splitter whose whole state lives in the URL hash. See `README.md`
for the concepts and the layout.

- `web/` is the deployed site: plain ES modules, no build step, no runtime dependencies. Keep it so.
- `test/` holds the unit tests, `test/e2e/` the browser smoke test.

## Rules

- **No dependencies:** no npm packages, CDNs or external requests, neither in the site nor in the tests. The
  Content-Security-Policy in `web/index.html` allows only `'self'`.
- **The link format is a contract:** links in bookmarks must keep working. A change to the state shape is backward
  compatible (new fields get defaults in `normalize()`), or it bumps `v` and keeps a decoder for the old version. Never
  rename or reuse a field.
- **Money in integer minor units** in `calc.js`; split remainders deterministically.
- **Every UI string in `web/js/i18n.js`,** in both `en` and `hu`. English is the base; each language block is written
  in its own language.
- **Tests:** `calc.js` and `url.js` changes come with unit tests; a UI change keeps `npm run test:e2e` green.
- **Example data stays invented:** no real names, accounts or amounts in the code, the tests or the docs.

## Running

```sh
npm test
npm run test:e2e
npm run serve
```

All three are safe to run freely. A push to `master` deploys to GitHub Pages.

## Commit conventions

See the `commit-messages` skill: `<area>: Subject`, brief bullet-list bodies, referencing the patch a fix regresses.
No `Co-Authored-By` or similar trailers.

## Docs

A README states what is, this file and the skills state what to do. Plans (what will or might happen, with the
reasoning) live in `.claude/plans/YYYY-MM-DD-title.md` and stay after they are applied.

Knowledge about working in this repo (a correction, a rule for runs, commits or docs) goes into this file or the
repo's `.claude/skills/` in the same turn.
