import { buildIndex, decimalsFor, itemShares, balances, transfers, poolWallets, toUnits } from './calc.js';
import { emptyState, exampleState, newId, PAY_METHODS } from './state.js';
import { encodeState, decodeState, readHash, writeHash } from './url.js';
import { detectLang, translator, LANGS } from './i18n.js';
import { encodeQr, qrPath } from './qr.js';

const CURRENCIES = ['HUF', 'EUR', 'USD', 'GBP', 'CHF', 'CZK', 'PLN', 'RON', 'SEK', 'NOK', 'DKK'];
const root = document.getElementById('app');

let state = emptyState();
let langOverride = '';
const PAGES = ['setup', 'items', 'result'];
let page = 'items';
let me = 0; // result page: show it for this wallet only
let qrOpen = false;
const undoStack = [];
const redoStack = [];
let lastUndoAt = 0;
let lang = 'en';
let t = translator('en');
let encoded = ''; // the state part of the current URL
let loadError = false;
let toastText = '';
const openDetails = new Set(); // UI only: which <details> are open

// ---------- DOM helpers ----------

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  const { value, ...rest } = props ?? {};
  for (const [k, v] of Object.entries(rest)) {
    if (v === undefined || v === null) continue;
    if (k === 'class') el.className = v;
    else if (k === 'k') el.dataset.k = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (typeof v === 'boolean') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  if (value !== undefined) el.value = value; // after the options of a <select> exist
  return el;
}

const field = (label, control, cls = '') => h('label', { class: `field ${cls}` }, h('span', { class: 'lbl' }, label), control);

function text(k, value, set, attrs = {}) {
  return h('input', { type: 'text', k, value, oninput: (e) => update(() => set(e.target.value)), ...attrs });
}

function parseAmount(s) {
  const n = Number(String(s).replace(/[\s ]/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function amount(k, value, set) {
  return text(k, value ? String(value) : '', (v) => set(parseAmount(v)), { inputmode: 'decimal', class: 'amount', placeholder: '0' });
}

function check(k, checked, set, label) {
  return h('label', { class: 'check' }, h('input', { type: 'checkbox', k, checked, onchange: (e) => update(() => set(e.target.checked)) }), label);
}

function select(k, value, options, set) {
  const opt = (o) => h('option', { value: String(o.value), disabled: o.disabled }, o.label);
  const kids = [];
  for (const o of options) {
    if (o.group) kids.push(h('optgroup', { label: o.group }, o.options.map(opt)));
    else kids.push(opt(o));
  }
  return h('select', { k, value: String(value), onchange: (e) => update(() => set(e.target.value)) }, kids);
}

function button(label, onclick, cls = '', disabled = false) {
  return h('button', { type: 'button', class: cls, onclick, disabled }, label);
}

const removeBtn = (onclick, title = t('remove'), cls = 'icon') =>
  h('button', { type: 'button', class: cls, title, 'aria-label': title, onclick }, '×');
const removeItem = (it) => removeBtn(() => update(() => (state.items = state.items.filter((x) => x !== it))), t('remove'), 'icon rm');

// ---------- formatting ----------

function locale() {
  const nav = navigator.languages?.find((l) => l.toLowerCase().startsWith(lang));
  return nav ?? (lang === 'hu' ? 'hu-HU' : 'en-GB');
}

function money(units) {
  const dec = decimalsFor(state.cur);
  const v = units / 10 ** dec;
  try {
    return new Intl.NumberFormat(locale(), { style: 'currency', currency: state.cur, minimumFractionDigits: dec, maximumFractionDigits: dec }).format(v);
  } catch {
    return `${v.toFixed(dec)} ${state.cur}`;
  }
}

const moneyOf = (amountValue) => money(toUnits(amountValue, decimalsFor(state.cur)));

function wname(w) {
  return w?.name || w?.people.map((p) => p.name).filter(Boolean).join(', ') || `#${w?.id}`;
}

function partyLabel(idx, id) {
  if (idx.wallets.has(id)) return wname(idx.wallets.get(id));
  return idx.people.get(id)?.name || '?';
}

function partyOptions(withWallets = true) {
  return state.wallets.map((w) => ({
    group: wname(w),
    options: [
      ...(withWallets ? [{ value: w.id, label: t('wholeWallet', { name: wname(w) }) }] : []),
      ...w.people.map((p) => ({ value: p.id, label: p.name || '?' })),
    ],
  }));
}

const walletOptions = () => state.wallets.map((w) => ({ value: w.id, label: wname(w) }));
const withChoose = (opts) => [{ value: 0, label: t('choose'), disabled: true }, ...opts];

// ---------- state changes ----------

function update(fn) {
  const before = JSON.stringify(state);
  fn();
  if (JSON.stringify(state) !== before) {
    // Typing in one field within a second is one undo step.
    if (Date.now() - lastUndoAt > 1000 || !undoStack.length) undoStack.push(before);
    if (undoStack.length > 200) undoStack.shift();
    lastUndoAt = Date.now();
    redoStack.length = 0;
  }
  scheduleSave();
  render();
}

function undoRedo(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(state));
  state = JSON.parse(from.pop());
  lastUndoAt = 0;
  scheduleSave();
  render();
}

function refCount(ids) {
  const set = new Set(ids);
  return state.items.filter((it) => [it.kid, it.by, it.from, it.to, ...(it.among ?? [])].some((x) => set.has(x))).length;
}

function togglePaid(item, key, on) {
  item.paid = on ? [...new Set([...item.paid, key])] : item.paid.filter((x) => x !== key);
}

function addWallet() {
  const w = { id: newId(state), name: '', people: [], cash: false, acct: '', rev: '', other: '', pref: '' };
  w.people.push({ id: newId(state), name: '', kid: false });
  state.wallets.push(w);
}

function addKidGifts() {
  const have = new Set(state.items.filter((it) => it.t === 'g').map((it) => it.kid));
  for (const w of state.wallets)
    for (const p of w.people)
      if (p.kid && !have.has(p.id)) state.items.push({ id: newId(state), t: 'g', name: '', paid: [], kid: p.id, by: 0, price: 0, split: false });
}

// ---------- URL sync ----------

let saveTimer = 0;
let saveSeq = 0;

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 250);
}

async function save() {
  const seq = ++saveSeq;
  const s = await encodeState(state);
  if (seq !== saveSeq) return;
  encoded = s;
  history.replaceState(null, '', writeHash({ s, lang: langOverride, ...viewParams() }) || location.pathname);
  renderUrlInfo();
}

async function load() {
  const { s, lang: l, view: v, me: m } = readHash(location.hash);
  langOverride = LANGS[l] ? l : '';
  page = PAGES.includes(v) ? v : 'items';
  me = m;
  setLang();
  loadError = false;
  if (s && s !== encoded) {
    try {
      state = await decodeState(s);
      encoded = s;
    } catch {
      loadError = true;
      state = emptyState();
    }
  } else if (!s) {
    state = emptyState();
    encoded = '';
  }
  render();
}

function setLang() {
  lang = detectLang(langOverride, navigator.languages);
  t = translator(lang);
  document.documentElement.lang = lang;
  document.title = t('appName');
}

function viewParams(p = page, m = me) {
  return { view: p === 'items' ? '' : p, me: p === 'result' ? m : 0 };
}

function shareUrl(p, m) {
  return location.origin + location.pathname + writeHash({ s: encoded, lang: '', ...viewParams(p, m) });
}

async function share() {
  await save();
  try {
    await navigator.share({ title: state.title || t('appName'), url: shareUrl() });
  } catch {}
}

async function copy(textValue, msg) {
  try {
    await navigator.clipboard.writeText(textValue);
    toast(msg);
  } catch {
    window.prompt('', textValue);
  }
}

function toast(msg) {
  toastText = msg;
  render();
  setTimeout(() => {
    toastText = '';
    render();
  }, 1800);
}

// ---------- views ----------

function headerView() {
  const cp = currentPage();
  return h('header', {},
    h('div', { class: 'brand' },
      h('h1', {}, t('appName')),
      h('div', { class: 'langs', role: 'group', 'aria-label': t('language') },
        Object.keys(LANGS).map((code) =>
          button(code.toUpperCase(), () => {
            langOverride = code === detectLang('', navigator.languages) ? '' : code;
            setLang();
            save();
            render();
          }, code === lang ? 'active' : ''),
        ),
      ),
    ),
    cp === 'setup' ? h('p', { class: 'muted' }, t('tagline')) : null,
    h('div', { class: 'row titlerow' },
      text('title', state.title, (v) => (state.title = v), { placeholder: t('titlePh'), class: 'title' }),
      select('cur', state.cur, [...new Set([...CURRENCIES, state.cur])].map((c) => ({ value: c, label: c })), (v) => (state.cur = v)),
    ),
    h('div', { class: 'row actions' },
      button(t('copyLink'), () => save().then(() => copy(shareUrl(), t('linkCopied'))), 'primary'),
      navigator.share ? button(t('share'), share) : null,
      button(t('qr'), () => {
        qrOpen = !qrOpen;
        save().then(render);
      }, qrOpen ? 'active' : ''),
      h('span', { class: 'spacer' }),
      h('button', { type: 'button', class: 'icon-btn', title: t('undo'), 'aria-label': t('undo'), disabled: !undoStack.length, onclick: () => undoRedo(undoStack, redoStack) }, '↶'),
      h('button', { type: 'button', class: 'icon-btn', title: t('redo'), 'aria-label': t('redo'), disabled: !redoStack.length, onclick: () => undoRedo(redoStack, undoStack) }, '↷'),
    ),
    qrOpen ? qrView() : null,
    h('nav', { class: 'tabs' },
      PAGES.map((p, i) => button(`${i + 1}. ${t(`tab.${p}`)}`, () => goPage(p), p === cp ? 'active' : '', !state.wallets.length && p !== 'setup')),
    ),
  );
}

function qrView() {
  const url = shareUrl();
  const qr = encodeQr(url, { ecl: 'L' });
  const svgNs = 'http://www.w3.org/2000/svg';
  let pic = h('p', { class: 'warn small' }, t('qrTooLong'));
  if (qr) {
    pic = document.createElementNS(svgNs, 'svg');
    const n = qr.size + 8;
    pic.setAttribute('viewBox', `0 0 ${n} ${n}`);
    pic.setAttribute('class', 'qr');
    pic.setAttribute('role', 'img');
    pic.setAttribute('aria-label', t('qr'));
    const bg = document.createElementNS(svgNs, 'rect');
    bg.setAttribute('width', n);
    bg.setAttribute('height', n);
    bg.setAttribute('fill', '#fff');
    const path = document.createElementNS(svgNs, 'path');
    path.setAttribute('d', qrPath(qr));
    path.setAttribute('fill', '#000');
    pic.append(bg, path);
  }
  return h('div', { class: 'card qrbox' }, pic, h('p', { class: 'muted small' }, t('qrHelp'), ' ', h('span', { id: 'urlinfo' })));
}

// Without wallets only the setup page makes sense.
const currentPage = () => (state.wallets.length ? page : 'setup');

function goPage(p, m = 0) {
  page = p;
  me = m;
  save();
  render();
  window.scrollTo(0, 0);
}

function renderUrlInfo() {
  const el = document.getElementById('urlinfo');
  if (el) el.textContent = t('urlLength', { n: shareUrl().length });
  const undoBtn = root.querySelector('.icon-btn');
  if (undoBtn) undoBtn.disabled = !undoStack.length;
}

function detailsView(key, summary, ...body) {
  return h('details', {
    open: openDetails.has(key),
    ontoggle: (e) => (e.target.open ? openDetails.add(key) : openDetails.delete(key)),
  }, h('summary', {}, summary), ...body);
}

function walletView(w) {
  const k = `w${w.id}`;
  const filled = PAY_METHODS.filter((m) => (m === 'cash' ? w.cash : w[m]));
  const used = refCount([w.id, ...w.people.map((p) => p.id)]);
  return h('div', { class: 'card wallet' },
    h('div', { class: 'row' },
      text(`${k}.name`, w.name, (v) => (w.name = v), { placeholder: t('walletName'), class: 'grow strong' }),
      removeBtn(() => {
        if (used) return alert(t('inUse', { n: used }));
        update(() => {
          state.wallets = state.wallets.filter((x) => x !== w);
          state.gift.out = state.gift.out.filter((x) => x !== w.id);
        });
      }, t('removeWallet')),
    ),
    h('ul', { class: 'people' },
      w.people.map((p) =>
        h('li', { class: 'row' },
          text(`${k}.p${p.id}`, p.name, (v) => (p.name = v), { placeholder: t('personName'), class: 'grow' }),
          check(`${k}.p${p.id}.kid`, p.kid, (v) => (p.kid = v), t('child')),
          removeBtn(() => {
            const n = refCount([p.id]);
            if (n) return alert(t('inUse', { n }));
            update(() => (w.people = w.people.filter((x) => x !== p)));
          }),
        ),
      ),
    ),
    button(`+ ${t('addPerson')}`, () => update(() => w.people.push({ id: newId(state), name: '', kid: false })), 'link'),
    detailsView(`${k}.pay`, `${t('payDetails')}${filled.length ? ` (${filled.map((m) => t(m)).join(', ')})` : ''}`,
      h('div', { class: 'pay' },
        check(`${k}.cash`, w.cash, (v) => (w.cash = v), t('cash')),
        field(t('acct'), text(`${k}.acct`, w.acct, (v) => (w.acct = v))),
        field(t('rev'), text(`${k}.rev`, w.rev, (v) => (w.rev = v), { placeholder: '@username' })),
        field(t('other'), text(`${k}.other`, w.other, (v) => (w.other = v), { placeholder: t('otherPh') })),
        field(t('preferred'), select(`${k}.pref`, w.pref, [{ value: '', label: t('noPref') }, ...filled.map((m) => ({ value: m, label: t(m) }))], (v) => (w.pref = v))),
      ),
    ),
  );
}

function walletsView() {
  const replace = (make) => () => {
    if (!state.wallets.length || confirm(t('confirmNew'))) update(() => (state = make()));
  };
  return h('section', {},
    h('h2', {}, t('wallets')),
    h('p', { class: 'muted' }, t('walletsHelp')),
    h('div', { class: 'grid' }, state.wallets.map(walletView)),
    h('div', { class: 'row wrap' },
      button(`+ ${t('addWallet')}`, () => update(addWallet), state.wallets.length ? '' : 'primary'),
      h('span', { class: 'spacer' }),
      button(t('example'), replace(exampleState), 'link'),
      state.wallets.length ? button(t('newSheet'), replace(emptyState), 'link danger') : null,
    ),
  );
}

function sharesView(item, res, idx, paidKey = (s) => s.debtor) {
  if (res.error) return h('p', { class: 'warn small' }, t(`missing.${res.error}`, { amount: money(Math.abs(res.diff ?? 0)), dir: (res.diff ?? 0) > 0 ? t('missingDir') : t('overDir') }));
  const owing = res.shares.filter((s) => !s.self);
  return detailsView(`i${item.id}.shares`, t('sharesSummary', { n: owing.length, paid: owing.filter((s) => s.paid).length }),
    h('ul', { class: 'shares' },
    res.shares.map((s) =>
      h('li', { class: s.self ? 'self' : s.paid ? 'done' : '' },
        h('span', { class: 'grow' }, partyLabel(idx, s.debtor), ' → ', partyLabel(idx, s.creditorWallet)),
        h('span', { class: 'num' }, money(s.units)),
        s.self
          ? h('span', { class: 'muted small tag' }, t('own'))
          : check(`i${item.id}.paid.${paidKey(s)}`, s.paid, (v) => togglePaid(item, paidKey(s), v), t('paid')),
        ),
      ),
    ),
  );
}

function giftView(g, idx) {
  const k = `i${g.id}`;
  const res = itemShares(state, g, idx);
  const kidWallet = idx.walletOf(g.kid);
  const kidOptions = state.wallets
    .map((w) => ({ group: wname(w), options: w.people.filter((p) => p.kid || p.id === g.kid).map((p) => ({ value: p.id, label: p.name || '?' })) }))
    .filter((o) => o.options.length);
  return h('div', { class: 'card item' },
    removeItem(g),
    h('div', { class: 'fields' },
      field(t('giftFor'), select(`${k}.kid`, g.kid, withChoose(kidOptions), (v) => (g.kid = Number(v)))),
      field(t('price'), amount(`${k}.price`, g.price, (v) => (g.price = v))),
      field(t('giftWhat'), text(`${k}.name`, g.name, (v) => (g.name = v), { placeholder: t('giftWhatPh') }), 'grow'),
      field(t('boughtBy'), select(`${k}.by`, g.by, [{ value: 0, label: t('kidsFamily', { name: kidWallet ? wname(idx.wallets.get(kidWallet)) : '?' }) }, ...partyOptions()], (v) => (g.by = Number(v)))),
      field(t('overage'), select(`${k}.split`, g.split ? 1 : 0, [{ value: 0, label: t('overFamily') }, { value: 1, label: t('overSplit') }], (v) => (g.split = v === '1'))),
    ),
    res.info?.overage ? h('p', { class: 'small warn' }, t('overageNote', { amount: money(res.info.overage) }), ` (${money(res.info.budget)})`) : null,
    sharesView(g, res, idx, (s) => s.debtorWallet),
  );
}

function giftsView(idx) {
  const gp = state.gift;
  const pool = poolWallets(state);
  const n = gp.own ? pool.length : Math.max(0, pool.length - 1);
  const gifts = state.items.filter((it) => it.t === 'g');
  const hasKids = state.wallets.some((w) => w.people.some((p) => p.kid));
  return h('section', {},
    h('h2', {}, t('giftPool')),
    h('p', { class: 'muted' }, t('giftPoolHelp')),
    check('gift.on', gp.on, (v) => (gp.on = v), t('giftPoolOn')),
    gp.on
      ? [
          h('div', { class: 'card' },
            h('div', { class: 'row wrap' },
              field(t('perFamily'), amount('gift.per', gp.per, (v) => (gp.per = v))),
              check('gift.own', gp.own, (v) => (gp.own = v), t('ownToo')),
            ),
            h('div', { class: 'field' }, h('span', { class: 'lbl' }, t('participants')),
              h('div', { class: 'row wrap' },
                state.wallets.map((w) =>
                  check(`gift.in.${w.id}`, !gp.out.includes(w.id), (v) => (gp.out = v ? gp.out.filter((x) => x !== w.id) : [...gp.out, w.id]), wname(w)),
                ),
              ),
            ),
            h('p', { class: 'small' }, t('budgetFor', { n, per: moneyOf(gp.per), total: money(n * toUnits(gp.per, decimalsFor(state.cur))) })),
          ),
          h('h3', {}, t('gifts')),
          gifts.map((g) => giftView(g, idx)),
          h('div', { class: 'row wrap' },
            hasKids ? button(`+ ${t('addKidGifts')}`, () => update(addKidGifts)) : h('p', { class: 'muted small' }, t('noKids')),
            hasKids ? button(`+ ${t('addGift')}`, () => update(() => state.items.push({ id: newId(state), t: 'g', name: '', paid: [], kid: 0, by: 0, price: 0, split: false })), 'link') : null,
          ),
        ]
      : null,
  );
}

function expenseView(e, idx) {
  const k = `i${e.id}`;
  const res = itemShares(state, e, idx);
  const toggle = (id, on) => (e.among = on ? [...new Set([...e.among, id])] : e.among.filter((x) => x !== id));
  const among = e.among.filter((p) => idx.walletOf(p));
  return h('div', { class: 'card item' },
    removeItem(e),
    h('div', { class: 'fields' },
      h('span', { class: 'tag' }, t('expense')),
      field(t('name'), text(`${k}.name`, e.name, (v) => (e.name = v), { placeholder: t('namePh') }), 'grow'),
      field(t('amount'), amount(`${k}.amount`, e.amount, (v) => (e.amount = v))),
      field(t('paidBy'), select(`${k}.by`, e.by, withChoose(partyOptions()), (v) => (e.by = Number(v)))),
      field(t('splitMode'), select(`${k}.mode`, e.mode, [{ value: '', label: t('modeEqual') }, { value: 'w', label: t('modeWeights') }, { value: 'x', label: t('modeExact') }], (v) => (e.mode = v))),
    ),
    h('div', { class: 'field' }, h('span', { class: 'lbl' }, t('splitAmong')),
      h('div', { class: 'among' },
        state.wallets.map((w) =>
          h('div', { class: 'among-w' },
            check(`${k}.among.${w.id}`, e.among.includes(w.id), (v) => toggle(w.id, v), h('strong', {}, wname(w))),
            w.people.length > 1 ? w.people.map((p) => check(`${k}.among.${p.id}`, e.among.includes(p.id), (v) => toggle(p.id, v), p.name || '?')) : null,
          ),
        ),
      ),
    ),
    e.mode && among.length
      ? h('ul', { class: 'parts' },
          among.map((p) => {
            const key = e.mode === 'w' ? 'wt' : 'ex';
            const val = e[key][p];
            return h('li', {},
              h('span', { class: 'grow' }, partyLabel(idx, p)),
              e.mode === 'w'
                ? text(`${k}.wt.${p}`, val === undefined ? '' : String(val), (v) => (v.trim() === '' ? delete e.wt[p] : (e.wt[p] = parseAmount(v))), { inputmode: 'decimal', class: 'amount', placeholder: '1' })
                : amount(`${k}.ex.${p}`, val, (v) => (e.ex[p] = v)),
            );
          }),
        )
      : null,
    sharesView(e, res, idx),
  );
}

function debtView(d, idx) {
  const k = `i${d.id}`;
  const res = itemShares(state, d, idx);
  return h('div', { class: 'card item' },
    removeItem(d),
    h('div', { class: 'fields' },
      h('span', { class: 'tag' }, t('debt')),
      field(t('name'), text(`${k}.name`, d.name, (v) => (d.name = v), { placeholder: t('namePh') }), 'grow'),
      field(t('debtFrom'), select(`${k}.from`, d.from, withChoose(partyOptions()), (v) => (d.from = Number(v)))),
      field(t('debtTo'), select(`${k}.to`, d.to, withChoose(partyOptions()), (v) => (d.to = Number(v)))),
      field(t('amount'), amount(`${k}.amount`, d.amount, (v) => (d.amount = v))),
    ),
    sharesView(d, res, idx),
  );
}

function itemsView(idx) {
  return h('section', {},
    h('h2', {}, t('items')),
    h('p', { class: 'muted' }, t('itemsHelp')),
    state.items.filter((it) => it.t === 'e' || it.t === 'd').map((it) => (it.t === 'e' ? expenseView(it, idx) : debtView(it, idx))),
    h('div', { class: 'row wrap' },
      button(`+ ${t('addExpense')}`, () => update(() => state.items.push({ id: newId(state), t: 'e', name: '', paid: [], by: 0, amount: 0, among: state.wallets.map((w) => w.id), mode: '', wt: {}, ex: {} }))),
      button(`+ ${t('addDebt')}`, () => update(() => state.items.push({ id: newId(state), t: 'd', name: '', paid: [], from: 0, to: 0, amount: 0 }))),
    ),
  );
}

function paymentsView() {
  const pays = state.items.filter((it) => it.t === 'p');
  return h('section', {},
    h('h2', {}, t('payments')),
    h('p', { class: 'muted' }, t('paymentsHelp')),
    pays.map((p) =>
      h('div', { class: 'card item' },
        removeItem(p),
        h('div', { class: 'fields' },
        field(t('payFrom'), select(`i${p.id}.from`, p.from, withChoose(walletOptions()), (v) => (p.from = Number(v)))),
        field(t('payTo'), select(`i${p.id}.to`, p.to, withChoose(walletOptions()), (v) => (p.to = Number(v)))),
        field(t('amount'), amount(`i${p.id}.amount`, p.amount, (v) => (p.amount = v))),
        field(t('name'), text(`i${p.id}.name`, p.name, (v) => (p.name = v), { placeholder: t('namePh') }), 'grow'),
        ),
      ),
    ),
    button(`+ ${t('addPayment')}`, () => update(() => state.items.push({ id: newId(state), t: 'p', name: '', paid: [], from: 0, to: 0, amount: 0 })), 'link'),
  );
}

function payMethods(w) {
  const list = PAY_METHODS.filter((m) => (m === 'cash' ? w.cash : w[m]));
  list.sort((a, b) => (b === w.pref) - (a === w.pref));
  return list.map((m) => ({ m, label: t(m), value: m === 'cash' ? '' : w[m], pref: m === w.pref }));
}

function summaryText(idx, list) {
  const lines = [state.title || t('settle')];
  for (const tr of list) {
    const methods = payMethods(idx.wallets.get(tr.to)).map((p) => `${p.label}${p.value ? `: ${p.value}` : ''}${p.pref ? ' ★' : ''}`);
    lines.push(`${wname(idx.wallets.get(tr.from))} → ${wname(idx.wallets.get(tr.to))}: ${money(tr.units)}${methods.length ? ` (${methods.join('; ')})` : ''}`);
  }
  if (!list.length) lines.push(t('allSettled'));
  return lines.join('\n');
}

function itemLabel(idx, it) {
  if (it.t === 'g') return `${t('giftWhat')}: ${idx.people.get(it.kid)?.name || '?'}${it.name ? ` (${it.name})` : ''}`;
  if (it.t === 'p') return it.name || t('payment');
  return it.name || t(it.t === 'e' ? 'expense' : 'debt');
}

// What makes up a wallet's balance: + gets, - pays.
function walletLines(idx, wid) {
  const dec = decimalsFor(state.cur);
  const lines = [];
  for (const it of state.items) {
    const label = itemLabel(idx, it);
    if (it.t === 'p') {
      const u = toUnits(it.amount, dec);
      if (it.from === wid) lines.push({ label, other: it.to, u, paid: true });
      if (it.to === wid) lines.push({ label, other: it.from, u: -u, paid: true });
      continue;
    }
    for (const s of itemShares(state, it, idx).shares) {
      if (s.self) continue;
      if (s.debtorWallet === wid) lines.push({ label, other: s.creditorWallet, u: -s.units, paid: s.paid });
      if (s.creditorWallet === wid) lines.push({ label, other: s.debtorWallet, u: s.units, paid: s.paid });
    }
  }
  return lines;
}

function settleView(idx) {
  const { bal } = balances(state);
  const focus = idx.wallets.has(me) ? me : 0;
  const list = transfers(state).filter((tr) => !focus || tr.from === focus || tr.to === focus);
  const dec = decimalsFor(state.cur);
  const shown = focus ? [idx.wallets.get(focus)] : state.wallets;
  if (focus) openDetails.add(`bal${focus}`);
  return h('section', { class: 'settle' },
    h('div', { class: 'row wrap settlehead' },
      h('h2', { class: 'grow' }, focus ? t('settleFor', { name: wname(idx.wallets.get(focus)) }) : t('settle')),
      field(t('showFor'), select('me', focus, [{ value: 0, label: t('everyone') }, ...walletOptions()], (v) => {
        me = Number(v);
        save();
      }), 'inline'),
    ),
    focus ? null : check('simplify', state.simplify, (v) => (state.simplify = v), t('simplify')),
    state.simplify || focus ? null : h('p', { class: 'muted small' }, t('simplifyOff')),
    h('h3', {}, t('balance')),
    h('p', { class: 'muted small' }, t('balanceHelp')),
    h('ul', { class: 'balances' },
      shown.map((w) => {
        const u = bal.get(w.id) ?? 0;
        const lines = walletLines(idx, w.id);
        return h('li', { class: u > 0 ? 'plus' : u < 0 ? 'minus' : '' },
          detailsView(`bal${w.id}`,
            h('span', { class: 'sumrow' },
              h('span', { class: 'grow' }, wname(w)),
              h('span', { class: 'num' }, u ? `${u > 0 ? t('gets') : t('pays')} ${money(Math.abs(u))}` : t('even')),
            ),
            h('div', { class: 'row wrap' },
              button(`🔗 ${t('walletLink')}`, () => save().then(() => copy(shareUrl('result', w.id), t('linkCopied'))), 'link small'),
              focus ? null : button(t('onlyThis'), () => goPage('result', w.id), 'link small'),
            ),
            h('ul', { class: 'lines' },
              lines.map((l) =>
                h('li', { class: l.paid && l.label !== t('payment') ? 'done' : '' },
                  h('span', { class: 'grow' }, l.label, h('span', { class: 'muted' }, ` · ${l.u > 0 ? '←' : '→'} ${wname(idx.wallets.get(l.other))}`)),
                  h('span', { class: 'num' }, `${l.u > 0 ? '+' : '−'}${money(Math.abs(l.u))}`),
                  l.paid ? h('span', { class: 'muted small tag' }, t('paid')) : null,
                ),
              ),
            ),
          ),
        );
      }),
    ),
    h('h3', {}, t('transfers')),
    list.length
      ? h('ul', { class: 'transfers' },
          list.map((tr) => {
            const to = idx.wallets.get(tr.to);
            return h('li', { class: 'card' },
              h('div', { class: 'row wrap' },
                h('strong', { class: 'grow' }, wname(idx.wallets.get(tr.from)), ' → ', wname(to)),
                h('span', { class: 'num big' }, money(tr.units)),
                button(t('markPaid'), () => update(() => state.items.push({ id: newId(state), t: 'p', name: '', paid: [], from: tr.from, to: tr.to, amount: tr.units / 10 ** dec }))),
              ),
              h('ul', { class: 'methods' },
                payMethods(to).map((p) => h('li', { class: p.pref ? 'pref' : '' }, `${p.label}${p.value ? ': ' : ''}`, p.value ? h('code', {}, p.value) : null, p.pref ? ' ★' : '')),
              ),
            );
          }),
        )
      : h('p', { class: 'ok' }, t('allSettled')),
    h('div', { class: 'row wrap noprint' },
      button(t('copyText'), () => copy(summaryText(idx, list), t('textCopied'))),
      button(t('print'), () => window.print()),
    ),
  );
}

function setupSummary() {
  const people = state.wallets.flatMap((w) => w.people);
  return h('div', { class: 'card summary row wrap' },
    h('span', { class: 'grow' }, t('walletsSummary', { w: state.wallets.length, p: people.length, k: people.filter((p) => p.kid).length })),
    button(t('editWallets'), () => goPage('setup'), 'link'),
  );
}

const nextButton = (p) => h('div', { class: 'next' }, button(`${t(`tab.${p}`)} →`, () => goPage(p), 'primary'));

function view() {
  const idx = buildIndex(state);
  const pages = {
    setup: () => [walletsView(), state.wallets.length ? nextButton('items') : null],
    items: () => [setupSummary(), giftsView(idx), itemsView(idx), nextButton('result')],
    result: () => [settleView(idx), paymentsView()],
  };
  return h('div', {},
    headerView(),
    loadError ? h('p', { class: 'warn' }, t('badLink')) : null,
    h('main', {}, pages[currentPage()]()),
    h('footer', { class: 'muted small' }, t('footer')),
    toastText ? h('div', { class: 'toast', role: 'status' }, toastText) : null,
  );
}

function render() {
  const a = document.activeElement;
  const key = a?.dataset?.k;
  const raw = a?.tagName === 'INPUT' && a.type === 'text' ? a.value : null;
  const sel = raw !== null ? [a.selectionStart, a.selectionEnd] : null;
  const y = window.scrollY;
  root.replaceChildren(view());
  if (key) {
    const el = root.querySelector(`[data-k="${CSS.escape(key)}"]`);
    if (el) {
      if (raw !== null && el.type === 'text') el.value = raw; // keep "12," while typing
      el.focus({ preventScroll: true });
      if (sel) el.setSelectionRange(sel[0], sel[1]);
    }
  }
  window.scrollTo(0, y);
  renderUrlInfo();
}

window.addEventListener('hashchange', load);
window.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.target.closest?.('input, select')) return;
  e.preventDefault();
  e.shiftKey ? undoRedo(redoStack, undoStack) : undoRedo(undoStack, redoStack);
});
load();
