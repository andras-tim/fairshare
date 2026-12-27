# <img src="public/favicon.svg" alt="" width="32" height="32"> FairShare

Split shared gifts, expenses and debts between people, couples, families or colleagues, in the browser. The whole state
lives in the link, so a bookmark keeps it and sending the link shares it. Optionally several people can edit one shared
project, which is stored encrypted for 2 weeks.

Live: https://andras-tim.github.io/fairshare/

## Concepts

- **Wallet:** pays and receives money as one: a person, a couple, a family or a team. It holds its people (some
  optionally marked as children) and optional payment details: cash, bank account, Revolut, other, and the preferred one.
- **Shared gifts:** several wallets pay for each gift, instead of everyone buying small ones. The gifts are in gift groups
  (e.g. birthdays, calendars), any number of them, each with its own name, rules, participating wallets and gifts.
  - Each wallet pays an equal part of the price, with or without a limit per wallet (see "How a gift is split").
  - The paying wallets come from the group, and any gift can have a list of its own.
  - A person has one line in a group, with one budget: a list of things, each with its price and its buyer. Adding a gift for
    somebody who has one already goes into that line. Links made before v0.7.0 can hold several lines of one person, each with
    a budget of its own; a button merges them.
  - A thing is bought by the recipient's wallet by default, by one wallet for the whole group, or by any other.
  - The recipient can be somebody outside the wallets, with a name; then the gift needs a buyer.
  - The settings of the group (limit, paying wallets, buyer, who covers the overage) are the defaults of its gifts.
  - "Add gift" adds one gift, or one for everyone, every adult or every child who has none in the group yet.
- **Shared expense:** anything that is not a gift: paid by one wallet, split among the chosen wallets: equally, by weights (default 1 each) or
  by exact amounts that must add up to the total.
- **Debt:** one wallet owes another a fixed amount.
- **Paid:** every share of an item can be ticked as paid. A **payment** records money already handed over, with its date; "Paid"
  under a receipt adds one.
- **Settle up:** one receipt per payer and receiver: the items, what is taken off, the total, and the receiver's payment
  details. The receipts stand under their payer, who can get all of them at once as a picture, as text or as a link.
  By default every wallet pays the ones it owes; merging makes fewer payments (see "Who pays whom").
  Below them is the balance of each wallet, which opens to the items it is made of. The result can be shown for one wallet only (`me` in the link), so
  every wallet can get its own link. Copy as text and print.
- **Items and wallets are lines** until they are opened; one is open at a time, and a gift group closes to one line too.
- **Pages:** wallets (the setup, shown first), items, result (`view` in the link).
- **Share:** two ways, side by side.
  - A copy: the link holds the whole project, and whoever opens it gets a copy of their own. Copy the link, show it as a
    QR code, or use the system share sheet where the browser has one.
  - One shared project: it is stored encrypted, and everyone who has its short link (the admin link) sees and edits the same one; changes appear for
    the others within about 5 seconds. It is deleted 2 weeks after its last change, which the page shows with the exact
    date; "Save to a link of my own" opens a copy that never expires.
  - Each of the two has its own link and QR code.
  - A link for one person, from the panel of a shared project: what the wallet of that person pays, gets and has bought, but
    never a gift meant for that person. The person can only mark the money that the wallet has received. The link can be withdrawn.
- **New project:** with the same wallets, people and gift groups but no items (e.g. for next year), an empty one, or a
  filled-in example. The project that was open stays one step back in the browser. On the wallets page the wallets
  can be saved as a template: a link for a bookmark that always starts a new project with them.
- **Where a project is:** a tag beside its name. A tap on it explains it, and offers the ways of sharing.
  - *Private*: kept in the storage of this browser (`localStorage`), unencrypted, and on no server.
  - *Shared*: on the server for 2 weeks, encrypted; anyone who has the link can read and edit it.
  - *Not saved*: only opened from a link. It is kept on the device at the first change, or with "Keep on this device".
- **Projects:** the list of those kept on the device; the page starts with it when it is opened without a link. Tabs of the same
  project follow each other. The last version of a shared project stays on the device after the server has deleted it. Safari can
  delete the storage of a page not opened for a week, unless the page was added to the home screen.
- **App:** the browser can install the page, and it starts without a connection. Browsers do not give the app the project that was
  open, so it starts with the list.
- **Undo / redo** of every change, also with Ctrl+Z / Ctrl+Shift+Z outside an input.

Languages: English and Hungarian, picked from the browser languages. The flag at the top switches it, and the browser
remembers that choice (`localStorage`; written only when the switch is used). A `lang=en` or
`lang=hu` in a link wins over both until the switch is used; a copied link has none.

## How a gift is split

1. **Who pays:** the wallets of the gift group, without the recipient's own wallet (an option adds it). A gift with a
   list of its own is paid by exactly the wallets on that list.
2. **How much:** the price is divided equally among them.
3. **The limit:** no wallet pays more than the limit of the group for one gift. Paying wallets x limit = budget.
4. **Over the budget:** the rest is covered by the **buyer's wallet**: whoever spends more than agreed bears it, and several
   buyers do in proportion to what they bought. It can be switched for the group or for one gift to the recipient's wallet (for a child: the parents), or to "everyone, equally": the paying wallets
   and the recipient's wallet. By default the buyer is the recipient's wallet, so the first two are the same.
5. **Who gets the money:** the wallet that bought the gift. By default that is the recipient's wallet. Several buyers share what
   each wallet pays in proportion to what they bought, so all of them get back the same part of their money.

Example: 7 wallets, the limit is 5000, so 6 wallets pay and the budget is 30 000.

The page shows both ways how far a gift is from its budget: what is left of it, or by how much it is over.

| price | each of the 6 paying wallets | the rest |
|---|---|---|
| 24 000 | 4000 | 0 |
| 30 000 | 5000 | 0 |
| 36 000 | 5000 | 6000, the buyer's or the recipient's wallet |
| 37 000, "everyone, equally" | 5000 + 1000 | 1000, the recipient's wallet |

Several buyers: 4 wallets pay at most 5000 each, so the budget is 20 000. Anna bought for 15 000 and Ben for 10 000: every wallet
pays 3000 to Anna and 2000 to Ben, and of the 5000 over the budget Anna covers 3000 and Ben 2000.

A gift group without a limit has only steps 1, 2 and 5. Example: calendars at one price each (given once for the whole
group), all bought by one wallet, where each calendar is split among other wallets.

## Who pays whom

A setting of the project (`simplify` in the state), so everyone who opens it sees the same amounts:

- **Everyone whom they owe** (default): each pair of wallets settles its own debt; two that owe each other pay only the
  difference.
- **Merged, fewer payments:** nobody pays more in total, but the money may go to somebody else than the one it is owed to.
  Among the equally few payments the page looks for the ones that redirect the least money. A receipt then shows what
  comes over from, or goes over to, another wallet, so it still adds up. Debts in a circle cancel out.

  Example: Anna owes Bela 5000, and Bela owes Dora 5000. Anna pays 5000 to Dora, and Bela pays nothing.

A recorded payment is only taken off the merged plan, so the others keep the amounts they were sent. Changing the setting,
or an item, after the receipts were shared makes other amounts.

## The link

`#s=<state>`: the state as compact JSON, compressed with `deflate-raw` and base64url encoded. The part after `#` is
never sent to the web server. A decoded state is untrusted input and is normalized field by field
(`src/lib/state.js`). The state is `v: 4`. Older links are converted when opened and keep their amounts:
`v: 1` (up to v0.2.0) had one pool in `gift`, and a person named as payer, debtor or participant becomes their wallet;
`v: 3` (up to v0.6.1) had one thing with one buyer per gift. `v: 2` (up to v0.4.0) had `split` for the overage and merged the payments by default.
Typical sizes: the built-in example is about 570 characters.

## The shared project

`#r=<secret>`: 128 random bits. The id of the project and the AES-GCM key are both derived from it with HKDF, so the
server sees only the id and the encrypted state, never the secret. Anyone who has the link can read and edit the project.

- The server (`worker/`) is a Cloudflare Worker with one SQLite-backed Durable Object per project. It keeps the latest
  copy with a revision number and an expiry, and refuses a write that is not based on the latest revision.
- On a refused write the page merges the two versions field by field (`src/lib/merge.js`) and writes again. If two
  people changed the same field, the later write wins; an item edited by one and removed by another stays.
- A page in the foreground polls every 5 seconds; without a connection it keeps the changes in memory and retries.
- Undo takes back only the changes made on that page.

**A link for one person** leads to a shared project of its own, with its own secret (`src/lib/view.js`), so what is left out is
not in it at all:

- it holds only the debts and payments of the wallet and what the wallet has bought. Gifts for the person are left out of the
  amounts too, so these can differ from those of the whole project. With merged payments only the sums are shown;
- it is per person, not per wallet, because the others in the wallet may see the gift;
- the server knows nothing about the parts, so the open pages of the whole project keep them up to date, and take over the money
  marked as received, within about 20 seconds. While nobody has the admin link open, nothing moves between the two;
- withdrawing the link empties what is behind it. It is deleted with the project, 2 weeks after its last change.

## Layout

| path | what |
|---|---|
| `index.html`, `src/main.js`, `src/App.vue` | entry point and the page frame (header, tabs) |
| `src/components/` | Vue single-file components of the three pages and their cards |
| `src/store.js` | app state, URL sync, undo / redo, shared helpers |
| `src/lib/calc.js` | shares, balances and transfers, in integer minor units |
| `src/lib/state.js` | state shape, validation, compaction, the example |
| `src/receipts.js`, `src/lib/receiptImage.js` | the contents of a receipt, and its picture |
| `src/lib/url.js` | state <-> link encoding |
| `src/lib/projects.js` | the projects kept on the device |
| `src/sw.js`, `public/manifest.webmanifest` | the service worker (its file list comes from `vite.config.js`) and the description of the app |
| `src/lib/share.js`, `src/lib/merge.js` | shared project: encryption, sync, three-way merge |
| `src/lib/view.js` | what one person may see of a shared project |
| `worker/` | the store of the shared projects, with its own `package.json` |
| `src/lib/i18n.js` | UI strings |
| `src/lib/qr.js` | QR code generator (byte mode, versions 1-40) |
| `src/app.css`, `src/fonts/` | styles, and the two fonts (SIL Open Font License) |
| `test/` | unit tests of `src/lib/` (`node:test`, no dependencies); `scenarios.js` lists fixed cases of who pays whom |
| `test/e2e/` | Playwright tests, desktop and phone viewport |
| `test/fixtures/` | QR reference hashes from libqrencode; `make-qr.mjs` regenerates them (needs `qrencode`) |

## Development

Vue 3 with Vite, plain JavaScript. The only runtime dependency is `vue`; the dev dependencies are `vite`,
`@vitejs/plugin-vue` and `@playwright/test`, pinned in `package-lock.json`. Requires Node.js (see `.nvmrc`) and
Google Chrome for the browser tests (Playwright's `chrome` channel, no browser download).

```sh
npm ci && npm --prefix worker ci
npm run dev         # http://localhost:5173/
npm --prefix worker run dev   # the local store; start the page with VITE_SHARE_API=http://127.0.0.1:8787
npm test            # unit tests
npm run test:e2e    # builds, serves dist/, starts the local store and runs the browser tests
npm run build       # dist/
```

CI (`.github/workflows/ci.yml`) runs the unit tests, the build and the browser tests on every push and pull request,
and deploys `dist/` to GitHub Pages from `master`, in about a minute.

### Enabling the shared projects

Without the repo variable `SHARE_API` the panel of the tag offers only a copy, and CI does not touch Cloudflare. CI needs:

- secrets `CLOUDFLARE_API_TOKEN` (from the "Edit Cloudflare Workers" policy, limited to the one account) and
  `CLOUDFLARE_ACCOUNT_ID`;
- the variable `SHARE_API`: `https://fairshare.<account subdomain>.workers.dev`.
