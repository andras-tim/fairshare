// App state: the sheet (synced to the URL hash), the view (page, wallet focus, language) and undo / redo.

import { reactive, ref, computed, watch } from 'vue';
import { emptyState, exampleState, newId } from './lib/state.js';
import { encodeState, decodeState, readHash, writeHash } from './lib/url.js';
import { detectLang, translator } from './lib/i18n.js';
import { buildIndex, decimalsFor, toUnits } from './lib/calc.js';

export const PAGES = ['setup', 'items', 'result'];

const sheet = ref(emptyState());
const view = reactive({ page: 'items', me: 0, langOverride: '', qrOpen: false, loadError: false, toast: '' });
const encoded = ref('');
const undoStack = ref([]);
const redoStack = ref([]);
let lastUndoAt = 0;
let lastField = null;
let restoring = false;
let typing = { el: null, at: 0 };

// Typing into one text field is one undo step; any other change is a step of its own.
document.addEventListener('input', (e) => {
  if (e.target.type === 'text') typing = { el: e.target, at: Date.now() };
}, true);

// The language: `lang` of the link, else the one picked earlier in this browser, else the browser's own.
const LANG_KEY = 'fairshare.lang';
const savedLang = ref('');
try {
  savedLang.value = localStorage.getItem(LANG_KEY) ?? '';
} catch { /* storage is blocked: the choice lasts until the page is closed */ }
const lang = computed(() => detectLang(view.langOverride || savedLang.value, navigator.languages));

function setLang(code) {
  savedLang.value = code;
  view.langOverride = '';
  try {
    localStorage.setItem(LANG_KEY, code);
  } catch { /* see above */ }
}

const t = computed(() => translator(lang.value));
const idx = computed(() => buildIndex(sheet.value));
// Without wallets only the setup page makes sense.
const page = computed(() => (sheet.value.wallets.length ? view.page : 'setup'));

watch(lang, (l) => {
  document.documentElement.lang = l;
  document.title = translator(l)('appName');
}, { immediate: true });

// ---------- undo / redo ----------

watch(() => JSON.stringify(sheet.value), (now, before) => {
  if (restoring) {
    restoring = false;
  } else {
    const field = Date.now() - typing.at < 100 ? typing.el : null;
    if (!field || field !== lastField || Date.now() - lastUndoAt > 1500 || !undoStack.value.length) undoStack.value.push(before);
    lastField = field;
    if (undoStack.value.length > 200) undoStack.value.shift();
    lastUndoAt = Date.now();
    redoStack.value = [];
  }
  scheduleSave();
});

// Replaces the sheet without recording an undo step.
function restore(next) {
  if (JSON.stringify(next) === JSON.stringify(sheet.value)) return;
  restoring = true;
  sheet.value = next;
}

function undoRedo(from, to) {
  if (!from.value.length) return;
  to.value.push(JSON.stringify(sheet.value));
  restore(JSON.parse(from.value.pop()));
  lastField = null;
}

const undo = () => undoRedo(undoStack, redoStack);
const redo = () => undoRedo(redoStack, undoStack);

// ---------- URL sync ----------

function viewParams(p = view.page, me = view.me) {
  return { view: p === 'items' ? '' : p, me: p === 'result' ? me : 0 };
}

let saveTimer = 0;
let saveSeq = 0;

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 250);
}

async function save() {
  clearTimeout(saveTimer);
  const seq = ++saveSeq;
  const s = await encodeState(sheet.value);
  if (seq !== saveSeq) return;
  encoded.value = s;
  history.replaceState(null, '', writeHash({ s, lang: view.langOverride, ...viewParams() }) || location.pathname);
}

watch(() => [view.page, view.me, view.langOverride], () => save());

async function load() {
  const { s, lang: l, view: v, me } = readHash(location.hash);
  view.langOverride = l === 'en' || l === 'hu' ? l : '';
  view.page = PAGES.includes(v) ? v : 'items';
  view.me = me;
  view.loadError = false;
  if (s && s === encoded.value) return;
  if (!s) {
    restore(emptyState());
    encoded.value = '';
    return;
  }
  try {
    restore(await decodeState(s));
    encoded.value = s;
  } catch {
    view.loadError = true;
    restore(emptyState());
  }
}

const shareUrl = (p, me) => location.origin + location.pathname + writeHash({ s: encoded.value, lang: '', ...viewParams(p, me) });

// ---------- helpers ----------

function toast(msg) {
  view.toast = msg;
  setTimeout(() => (view.toast = ''), 1800);
}

async function copy(text, msg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch {
    window.prompt('', text);
  }
}

function goPage(p, me = 0) {
  view.page = p;
  view.me = me;
  window.scrollTo(0, 0);
}

function money(units) {
  const dec = decimalsFor(sheet.value.cur);
  const v = units / 10 ** dec;
  const loc = navigator.languages?.find((l) => l.toLowerCase().startsWith(lang.value)) ?? (lang.value === 'hu' ? 'hu-HU' : 'en-GB');
  try {
    return new Intl.NumberFormat(loc, { style: 'currency', currency: sheet.value.cur, minimumFractionDigits: dec, maximumFractionDigits: dec }).format(v);
  } catch {
    return `${v.toFixed(dec)} ${sheet.value.cur}`;
  }
}

const moneyOf = (amount) => money(toUnits(amount, decimalsFor(sheet.value.cur)));

function wname(w) {
  return w?.name || w?.people.map((p) => p.name).filter(Boolean).join(', ') || `#${w?.id}`;
}

const walletLabel = (id) => wname(idx.value.wallets.get(id));

const walletOptions = () => sheet.value.wallets.map((w) => ({ value: w.id, label: wname(w) }));

function refCount(ids) {
  const set = new Set(ids);
  return sheet.value.items.filter((it) => [it.kid, it.by, it.from, it.to, ...(it.among ?? [])].some((x) => set.has(x))).length;
}

function togglePaid(item, key, on) {
  item.paid = on ? [...new Set([...item.paid, key])] : item.paid.filter((x) => x !== key);
}

function removeItem(item) {
  sheet.value.items = sheet.value.items.filter((x) => x !== item);
}

function removePool(pool) {
  const n = sheet.value.items.filter((it) => it.t === 'g' && it.pool === pool.id).length;
  if (n && !confirm(t.value('confirmRemovePool', { n }))) return;
  sheet.value.items = sheet.value.items.filter((it) => it.pool !== pool.id);
  sheet.value.pools = sheet.value.pools.filter((p) => p !== pool);
}

const add = {
  wallet() {
    const s = sheet.value;
    const w = { id: newId(s), name: '', people: [], cash: false, acct: '', rev: '', other: '', pref: '' };
    w.people.push({ id: newId(s), name: '', kid: false });
    s.wallets.push(w);
  },
  person(w) {
    w.people.push({ id: newId(sheet.value), name: '', kid: false });
  },
  // A new pool starts with the settings of the last one.
  pool() {
    const s = sheet.value;
    const last = s.pools.at(-1);
    s.pools.push({ id: newId(s), name: '', per: last?.per ?? 5000, own: last?.own ?? false, out: [...(last?.out ?? [])] });
  },
  gift(pool, kid = 0) {
    const s = sheet.value;
    s.items.push({ id: newId(s), t: 'g', name: '', paid: [], pool: pool.id, kid, by: 0, price: 0, split: false });
  },
  kidGifts(pool) {
    const have = new Set(sheet.value.items.filter((it) => it.t === 'g' && it.pool === pool.id).map((it) => it.kid));
    for (const w of sheet.value.wallets) for (const p of w.people) if (p.kid && !have.has(p.id)) add.gift(pool, p.id);
  },
  expense() {
    const s = sheet.value;
    s.items.push({ id: newId(s), t: 'e', name: '', paid: [], by: 0, amount: 0, among: s.wallets.map((w) => w.id), mode: '', wt: {}, ex: {} });
  },
  debt() {
    const s = sheet.value;
    s.items.push({ id: newId(s), t: 'd', name: '', paid: [], from: 0, to: 0, amount: 0 });
  },
  payment(from = 0, to = 0, amount = 0) {
    const s = sheet.value;
    s.items.push({ id: newId(s), t: 'p', name: '', paid: [], from, to, amount });
  },
};

function replaceSheet(make) {
  if (!sheet.value.wallets.length || confirm(t.value('confirmNew'))) sheet.value = make();
}

export function useStore() {
  return {
    sheet, view, page, lang, t, idx, encoded, undoStack, redoStack,
    setLang, undo, redo, save, load, shareUrl, copy, toast, goPage,
    money, moneyOf, wname, walletLabel, walletOptions, refCount, togglePaid, removeItem, removePool, add,
    replaceSheet, exampleState, emptyState,
  };
}
