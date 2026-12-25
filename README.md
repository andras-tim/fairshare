# FairShare

Split shared expenses and gift pools between families and people, in the browser only. There is no server and no
storage: the whole state lives in the link, so a bookmark keeps it and sending the link shares it.

Live: https://andras-tim.github.io/fairshare/

## Concepts

- **Wallet:** pays and receives money together, e.g. a family with a joint account, or one person. It holds its
  people (some marked as children) and optional payment details: cash, bank account, Revolut, other, and the
  preferred one.
- **Gift pool:** every family pays a fixed amount per child into one big gift for that child, instead of everyone
  buying small gifts. With 7 families and 5000 per family, a child's gift has a budget of 6 x 5000 (the child's own
  family does not pay into its own pool, unless that option is on).
  - The gift is bought by the child's family by default, or by anyone else.
  - Below the budget the price is split among the paying families; above it the child's family covers the overage
    by default, or it is split among all of them.
- **Expense:** paid by one person, split equally among the chosen wallets or people.
- **Debt:** one party owes another a fixed amount.
- **Paid:** every share of an item can be ticked as paid. A **payment** records money already handed over; "Mark as
  paid" at a suggested transfer adds one.
- **Settle up:** the balance of each wallet, and the transfers that settle them, with the receiver's payment details.
  By default the fewest transfers (debts in a circle cancel out); optionally each pair of wallets settles its own debt.

Languages: English and Hungarian, picked from the browser languages; the EN / HU switch overrides it (`lang` in the
link, left out of a copied link).

## The link

`#s=<state>`: the state as compact JSON, compressed with `deflate-raw` and base64url encoded. The part after `#` is
never sent to the web server. A decoded state is untrusted input and is normalized field by field
(`web/js/state.js`). Typical sizes: the built-in example is about 570 characters.

## Layout

| path | what |
|---|---|
| `web/` | the static site, served as is (no build step, no dependencies) |
| `web/js/calc.js` | shares, balances and transfers, in integer minor units |
| `web/js/state.js` | state shape, validation, compaction, the example |
| `web/js/url.js` | state <-> link encoding |
| `web/js/i18n.js` | UI strings |
| `web/js/app.js` | the UI |
| `test/` | unit tests (`node:test`) |
| `test/e2e/` | browser smoke test over the Chrome DevTools protocol, no npm dependencies |

## Development

Requires Node.js (see `.nvmrc`) for the tests and Python 3 or any static server for local use.

```sh
npm test            # unit tests
npm run test:e2e    # headless Chrome; set CHROME=/path/to/chrome if it is not on PATH
npm run serve       # http://127.0.0.1:8000/
```

CI (`.github/workflows/ci.yml`) runs both test suites on every push and pull request, and deploys `web/` to GitHub
Pages from `master`.
