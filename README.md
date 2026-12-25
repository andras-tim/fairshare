# FairShare

Split shared expenses and gift pools between families and people, in the browser only. There is no server and no
storage of the data: the whole state lives in the link, so a bookmark keeps it and sending the link shares it.

Live: https://andras-tim.github.io/fairshare/

## Concepts

- **Wallet:** pays and receives money together, e.g. a family with a joint account, or one person. It holds its
  people (some marked as children) and optional payment details: cash, bank account, Revolut, other, and the
  preferred one.
- **Gift pool:** every family pays a fixed amount per child into one big gift for that child, instead of everyone
  buying small gifts. With 7 families and 5000 per family, a child's gift has a budget of 6 x 5000 (the child's own
  family does not pay into its own pool, unless that option is on). A sheet can have any number of pools, each with
  its own name, amount, participating wallets and gifts; a new one starts with the settings of the last one.
  - The gift is bought by the child's family by default, or by any other wallet.
  - Below the budget the price is split among the paying families; above it the child's family covers the overage
    by default, or it is split among all of them.
- **Expense:** paid by one wallet, split among the chosen wallets: equally, by weights (default 1 each) or
  by exact amounts that must add up to the total.
- **Debt:** one wallet owes another a fixed amount.
- **Paid:** every share of an item can be ticked as paid. A **payment** records money already handed over; "Mark as
  paid" at a suggested transfer adds one.
- **Settle up:** the balance of each wallet, and the transfers that settle them, with the receiver's payment details.
  By default the fewest transfers (debts in a circle cancel out); optionally each pair of wallets settles its own debt.
  Each balance opens to the items it is made of. The result can be shown for one wallet only (`me` in the link), so
  every family can get its own link. Copy as text and print.
- **Pages:** wallets (the setup, shown first, then a one-line summary), items, result (`view` in the link).
- **Sharing:** copy the link, the system share sheet where the browser has one, or a QR code of the link.
- **Undo / redo** of every change, also with Ctrl+Z / Ctrl+Shift+Z outside an input.

Languages: English and Hungarian, picked from the browser languages. The EN / HU switch overrides it, and the browser
remembers that choice (`localStorage`, the only thing kept there; written only when the switch is used). A `lang=en` or
`lang=hu` in a link wins over both until the switch is used; a copied link has none.

## The link

`#s=<state>`: the state as compact JSON, compressed with `deflate-raw` and base64url encoded. The part after `#` is
never sent to the web server. A decoded state is untrusted input and is normalized field by field
(`src/lib/state.js`). The state is `v: 2`; `v: 1` links (up to v0.2.0, one pool in `gift`) are converted when opened,
and a person named as payer, debtor or participant becomes their wallet.
Typical sizes: the built-in example is about 570 characters.

## Layout

| path | what |
|---|---|
| `index.html`, `src/main.js`, `src/App.vue` | entry point and the page frame (header, tabs) |
| `src/components/` | Vue single-file components of the three pages and their cards |
| `src/store.js` | app state, URL sync, undo / redo, shared helpers |
| `src/lib/calc.js` | shares, balances and transfers, in integer minor units |
| `src/lib/state.js` | state shape, validation, compaction, the example |
| `src/lib/url.js` | state <-> link encoding |
| `src/lib/i18n.js` | UI strings |
| `src/lib/qr.js` | QR code generator (byte mode, versions 1-40) |
| `src/app.css` | styles |
| `test/` | unit tests of `src/lib/` (`node:test`, no dependencies) |
| `test/e2e/` | Playwright tests, desktop and phone viewport |
| `test/fixtures/` | QR reference hashes from libqrencode; `make-qr.mjs` regenerates them (needs `qrencode`) |

## Development

Vue 3 with Vite, plain JavaScript. The only runtime dependency is `vue`; the dev dependencies are `vite`,
`@vitejs/plugin-vue` and `@playwright/test`, pinned in `package-lock.json`. Requires Node.js (see `.nvmrc`) and
Google Chrome for the browser tests (Playwright's `chrome` channel, no browser download).

```sh
npm ci
npm run dev         # http://localhost:5173/
npm test            # unit tests
npm run test:e2e    # builds, serves dist/ and runs the browser tests
npm run build       # dist/
```

CI (`.github/workflows/ci.yml`) runs the unit tests, the build and the browser tests on every push and pull request,
and deploys `dist/` to GitHub Pages from `master`, in about a minute.
