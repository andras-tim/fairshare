# fairshare - agent instructions

## Repo overview

FairShare: a frontend-only splitter of shared gifts, expenses and debts whose whole state lives in the URL hash. See `README.md`
for the concepts and the layout.

- Vue 3 single-file components with Vite, plain JavaScript (no TypeScript). `src/lib/` is framework-free logic,
  `src/components/` the UI, `src/store.js` the state.
- `worker/` is the optional store of the shared projects (Cloudflare Worker), with its own `package.json`.
- `test/` holds the unit tests of `src/lib/`, `test/e2e/` the Playwright tests.

## Rules

- **Few dependencies:** `vue` is the only runtime dependency; dev dependencies stay few, widely used and pinned
  to exact versions in `package-lock.json`. No CDNs or external requests: the Content-Security-Policy of the build
  (`vite.config.js`) allows only `'self'` and the store of the shared projects.
- **Standard Vue:** state through the store and `v-model`, no hand-made DOM manipulation. `src/lib/` does not import
  Vue, so its unit tests run without any dependency.
- **Fast CI:** the whole pipeline stays around a minute; no browser download (Playwright uses the installed Chrome).
- **The link format is a contract:** links in bookmarks must keep working. A change to the state shape is backward
  compatible (new fields get defaults in `normalize()`), or it bumps `v` and keeps a decoder for the old version. Never
  rename or reuse a field.
- **The store never learns the contents:** only encrypted data and the derived id leave the browser, and only for a
  shared project. Never send, log or put into a query string the secret after `#r=`.
- **A view never tells about a gift meant for its person:** what is left out is not in the data at all (`src/lib/view.js`), and
  cannot be worked out from the rest (sums, payments, numbers of the items). What a view sends back is untrusted: only
  `receivedIn()` reads it. A change of the state or of the shares comes with a case in `test/view.test.js`.
- **The device keeps a project only from its first change** or when asked, and the page always shows where a project is. Never keep
  one that was only opened, and never without a way to remove it.
- **Money in integer minor units** in `calc.js`; split remainders deterministically.
- **Every UI string in `src/lib/i18n.js`,** in both `en` and `hu`. English is the base; each language block is written
  in its own language.
- **Tests:** `src/lib/` changes come with unit tests; a UI change keeps `npm run test:e2e` green on both the
  desktop and the phone project.
- **Fixed scenarios:** a change of who pays whom comes with a case in `test/scenarios.js`, with the exact payments.
- **Shared receipts stay valid:** marking one as paid must not change the amounts of the others.
- **Example data stays invented:** no real names, accounts or amounts in the code, the tests or the docs.

## Names: page, code, link

The words on the page changed over time, the names in the code and in the link format did not (they are the contract):

| on the page (en / hu) | code and link | note |
|---|---|---|
| project / projekt | `sheet` | the whole state; `openSheet()`, `newSheet` etc. mean a project |
| wallet / pénztárca | `wallets` | the only source and target of money; people only make up a wallet |
| private, shared, not saved / privát, megosztott, nincs mentve | `ProjectTag`; `view.kept`, `shared.secret` | where the open project is, always beside its name. A shared project is "megosztott projekt", never "közös"; it is encrypted, so nothing is "public" |
| gift group / ajándékcsoport | `pools` | `mode`: `''` = equal parts, at most `per` per wallet, `'p'` = equal parts with no limit |
| wallets that chip in / beszálló pénztárcák | `out` of a pool, `among` of a gift | `out` lists who is left out; an empty `among` means the wallets of the pool |
| recipient / megajándékozott | `kid`, `who` | any person, not only a child; `0` = somebody outside the wallets, whose name is `who`. One gift item per recipient in a pool |
| gift, thing / ajándék | `list` of a gift | `{ id, name, price, by }`; links before `v: 4` had these three on the gift itself |
| bought by / ki vette | `by` | of a thing `0` = the buyer of the pool, and there `0` = the recipient's wallet |
| overage covered by / a kereten felüli részt fizeti | `over` | of a gift `''` = as in the pool, `'b'` = the buyers, `'r'` = the recipient's wallet, `'e'` = everyone, equally; of a pool `''` = the buyers; links before `v: 3` had `split` |
| paid / fizetve, of a gift | `paidTo` | `"debtor>buyer"`, because a gift can have several buyers; other items have `paid`, a list of debtors |
| who pays whom / ki kinek fizet | `simplify` | `false` = each pair settles its own debt (default), `true` = merged; links before `v: 3` without it are merged |
| receipt / blokk | `receipts()` in `calc.js` | one per payer and receiver; its lines and moves add up to the total |
| gift, expense, debt, payment | `t`: `g`, `e`, `d`, `p` | `o`, only in a view: what the wallet has bought |
| admin link | `shared.secret` | the link of the shared project: sees and edits everything |
| link for one person / link egy embernek | `views`: `{ id, r }`; `only` in the view itself | a view: a shared project of its own (`lib/view.js`) with its own secret |
| I have received it / Megkaptam | `got` of a payment | marked in a view, taken over by an open page of the whole project |

**The rules are in README.md, "How a gift is split"; the texts on the page must say the same.** The tests check the
amounts, not what a label claims, so for every new or shortened text about money:

- compare it with those rules, in both languages: who pays, how much, to whom;
- name the wallet that pays, never the person ("Anna & Ben (recipient's wallet)", not "the recipient": that can be a child);
- keep the condition when shortening: "an equal part, up to a limit" is not "a fixed amount".

A change of the rules starts in README.md, with its example, then `calc.js`, its tests and the texts.

One thing has one name on the page: the items page has "Shared gifts", "Shared expenses" and "Debts" (közös ajándékok,
közös kiadások, tartozások). Gifts are in a "gift group" ("group" where the context is clear), never a "collection": that
names our structure and sounds like collecting money. In Hungarian an expense is "kiadás", never "költség": "közös költség" is
the monthly fee of a condominium. Money handed over is a "payment" (fizetés), never a "transfer" (utalás): it can be cash. "Paid" is
"Fizetve".

The wording stays neutral: a wallet can be a person, a couple, a family or a team. Do not write texts that assume a family
or that gifts are for children.

**Three levels on the page:** the top bar acts on whole projects and on steps (projects, undo, redo) and stays in sight, lower
and without the name once the page is scrolled; under it
are the name of the open project and its tag, then the page with its items. An action goes to the level it affects. The tag is
the button of sharing too: where a project is and how to give it to others are one question, in one panel.

**Removing is a word at the end of what it removes** ("Remove gift group"), never a × in a corner, which reads as "close".
A heading the user can rewrite is an `EditableTitle` (pencil and dashed line), a fixed one is a plain `h2`.
A help text that explains a section stays under its heading, also when the section has items: it must not vanish on the first
"Add". Whatever an "Add" button creates is a card or a line of its own, never loose fields on the page.

**A closed item is plain text, an open one is edited in place:** its title gets the pencil and the dashed line only while it is
open, and a new item opens with the cursor in its name.

**Colours come from the variables in `app.css`,** with a value for the light and the dark mode; only a receipt is always white.
Every text has the contrast of WCAG 2.2 AA (4.5:1, large text 3:1), hints and disabled buttons too: never fade a text with
`opacity`. The edge of a field has 3:1 (`--edge`). `test/e2e/contrast.spec.js` measures it on every page and panel in both modes; add a new panel to it.

**One field order in every editor:** for whom, what, how much, from whom (who bought or paid it), who bears the rest or how
it is split. A rule that is agreed in advance (who covers the overage) is shown from the start, not only once it applies; it is left out
only where it can never apply (a group without a limit).

**Simple for who uses nothing special:** a feature most projects do not need is closed to one line that tells what is set in it (a
`<details>`), and one never needed is not shown at all. What must be filled in is open when it is added. Do not close what
people need to see to understand the result.

**What is added gets the cursor** in its first field: the `add` action sets `view.fresh`, `v-fresh` on its element does the rest.

**What opens above the page** (`.panel`, `.menulist`) has the edge `--edge` and the colour `--pop`: a shadow alone is not seen in the dark mode.

## Adding a field to the state

1. `normalize()` in `src/lib/state.js`: default and validation. `compact()` drops empty values (`''`, `0`, `false`, `[]`),
   so the default must be the empty value, or the link loses the setting.
2. The place that creates the object (`add` in `src/store.js`) sets it too: the shared projects are compared by value.
3. A field that refers to a wallet or a person goes into `refCount()` (or is cleaned up when that is removed).
4. The round trip test in `test/url.test.js` gets a value of the new field.

## Pitfalls

- **Test from an empty project too,** not only from the example: a broken "Add person" button stayed unnoticed until a
  test built a project from nothing.
- **Undo:** every change of `sheet` is recorded by a watcher. Replace the whole sheet only through `restore()` or
  `openSheet()`; typing counts as one step only while the `input` event is being handled.
- **Another project** is opened with a new history entry (`openSheet()`), so the previous one stays one step back. No
  confirmation dialog for it.
- **e2e ports:** the tests start their own servers on 4173 and 8787, and fail at once if one is taken (e.g. by a
  `vite preview` left running). Use other ports for a manual preview.
- **e2e selectors:** `getByLabel(..., { exact: true })` does not find a `<select>` inside its `<label>`, because the
  options are part of the label text. The settings of a pool and its gifts share labels ("Bought by"), so scope to `.item`.
- **A box that opens from a small button** (`.menulist`) is placed from the nearest positioned parent, and gets cut at the edge of a
  phone. The test "every menu and panel fits" opens each of them at 360 px: add a new one to it.
- **e2e is faster than a person:** `openSheet()` and `openProject()` are asynchronous. Wait for something of the new project
  before typing, or the text lands in the one that is left.
- **Kept projects:** `view.kept` and `encoded` must belong to the same project whenever `keep()` can run. What replaces the sheet
  sets both, and cancels the waiting save first, or one project overwrites another.
- **Service worker:** match the cache with `ignoreVary` (a server may answer with `Vary: Origin`), and delete only the caches
  with our prefix: the origin is shared with other pages.
- **Preview host:** always `--host 127.0.0.1`; `localhost` may be IPv6 only, e.g. on the CI runner.
- **Rounding:** the parts of a split add up to the total exactly, so equal parts can differ by one unit.

## Running

```sh
npm ci && npm --prefix worker ci
npm test
npm run test:e2e
npm run dev
```

To try the shared projects locally, start the store and point the page at it (see `README.md`, Development).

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
