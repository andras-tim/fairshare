// App state: the sheet (synced to the URL hash), the view (page, wallet focus, language) and undo / redo.

import { reactive, ref, computed, watch } from 'vue';
import { PAY_METHODS, emptyState, exampleState, newId, normalize, randomId, templateOf } from './lib/state.js';
import { encodeState, decodeState, readHash, writeHash } from './lib/url.js';
import { detectLang, translator } from './lib/i18n.js';
import { buildIndex, decimalsFor, toUnits } from './lib/calc.js';
import { createSync, isSecret, newSecret, putView } from './lib/share.js';
import { WITHDRAWN, isWithdrawn, receivedIn, viewOf } from './lib/view.js';
import { merge } from './lib/merge.js';
import { PROJECTS_KEY, dropProject, findProject, putProject, readProjects } from './lib/projects.js';

export const PAGES = ['setup', 'items', 'result'];

const sheet = ref(emptyState());
const view = reactive({ page: 'items', me: 0, langOverride: '', panel: '', openItem: 0, fresh: 0, closedPools: [], loadError: false, toast: '', kept: '' }); // fresh: the id of what was just added, it gets the cursor (fresh.js); kept: the id of the open project on this device
// The shared sheet, if the page shows one. `ready`: its contents have arrived.
const SHARE_API = import.meta.env.VITE_SHARE_API ?? '';
const shared = reactive({ available: !!SHARE_API, busy: false, secret: '', ready: false, status: '', exp: 0 });
let sync = null;
const encoded = ref('');
const undoStack = ref([]);
const redoStack = ref([]);
let lastUndoAt = 0;
let lastField = null;
let restoring = false;
let typing = null;

// Typing into one text field is one undo step; any other change is a step of its own.
document.addEventListener('input', (e) => {
  if (e.target.type !== 'text') return;
  typing = e.target;
  setTimeout(() => (typing = null)); // Vue reports the change of this event before the timer runs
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

// A wallet has the same colour everywhere, by its place in the list.
const COLORS = ['#ffd84d', '#8fe3c0', '#ffb3c7', '#a9d4ff', '#ffbe85', '#d3c1ff', '#c9e27a', '#9fe0e6'];
const walletColor = (id) => COLORS[Math.max(0, sheet.value.wallets.findIndex((w) => w.id === id)) % COLORS.length];

const t = computed(() => translator(lang.value));
const idx = computed(() => buildIndex(sheet.value));
// Without wallets only the setup page makes sense.
const page = computed(() => (sheet.value.only ? 'result' : sheet.value.wallets.length ? view.page : 'setup'));

watch(lang, (l) => {
  document.documentElement.lang = l;
  document.title = translator(l)('appName');
}, { immediate: true });

// ---------- undo / redo ----------

watch(() => JSON.stringify(sheet.value), (now, before) => {
  if (restoring) {
    restoring = false;
  } else {
    if (!shared.secret || shared.ready) view.kept ||= crypto.randomUUID(); // the first change keeps the project here
    const field = typing;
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

function clearUndo() {
  undoStack.value = [];
  redoStack.value = [];
  lastField = null;
}

// ---------- projects kept on this device ----------

let storage = null;
try {
  storage = localStorage;
} catch { /* blocked: nothing is kept */ }
const projects = ref(readProjects(storage));
const kept = computed(() => projects.value.find((p) => p.id === view.kept));

// Writes the open project into the storage, if it is kept there and has changed.
function keep() {
  if (!view.kept || !encoded.value || (shared.secret && !shared.ready)) return;
  const now = { id: view.kept, title: sheet.value.title, at: Date.now(), s: encoded.value, ...(shared.secret && { r: shared.secret, exp: shared.exp }) };
  const old = kept.value;
  if (old && ['title', 's', 'r', 'exp'].every((k) => old[k] === now[k])) return;
  if (old?.s === now.s) now.at = old.at;
  if (!putProject(storage, now)) view.kept = '';
  projects.value = readProjects(storage);
}

// Keeps a project that was only opened, before any change.
async function keepOpen() {
  view.kept ||= crypto.randomUUID();
  await save();
  if (!view.kept) toast(t.value('keepFailed'));
}

async function openProject({ s, r = '', id }) {
  await save();
  Object.assign(view, { panel: '', openItem: 0, closedPools: [] });
  history.pushState({ kept: id }, '', location.pathname + writeHash({ s, r }));
  await load();
  window.scrollTo(0, 0);
}

// The start page. The open project stays one step back in the browser history.
async function goHome() {
  await save();
  Object.assign(view, { panel: '', openItem: 0, closedPools: [] });
  if (sheet.value.wallets.length || sheet.value.title || shared.secret) history.pushState(null, '', location.pathname);
  await load();
  window.scrollTo(0, 0);
}

function removeProject(p) {
  if (!confirm(t.value(p.r ? 'confirmRemoveShared' : 'confirmRemoveHere', { name: p.title || t.value('noName') }))) return;
  const open = p.id === view.kept;
  if (open) view.kept = '';
  dropProject(storage, p.id);
  projects.value = readProjects(storage);
  if (!open) return;
  // The page would only keep it again at the next change.
  clearTimeout(saveTimer);
  saveSeq++;
  view.panel = '';
  history.pushState(null, '', location.pathname);
  load();
}

// The last version of a shared project that is not on the server any more becomes a project of one's own.
function openLastVersion() {
  const { r, exp, ...own } = kept.value;
  putProject(storage, own);
  projects.value = readProjects(storage);
  openProject(own);
}

// Another tab, or the installed app, has changed the list: the open project follows it.
window.addEventListener('storage', (e) => {
  if (e.key !== PROJECTS_KEY && e.key !== null) return;
  projects.value = readProjects(storage);
  if (!kept.value) view.kept = '';
  else if (!shared.secret && kept.value.s !== encoded.value) load();
});

watch(() => shared.exp, keep);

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
  keep();
  sync?.changed();
  history.replaceState({ kept: view.kept }, '', writeHash({ s, r: shared.secret, lang: view.langOverride, ...viewParams() }) || location.pathname);
}

watch(() => [view.page, view.me, view.langOverride], () => save());

async function load() {
  const { s: link, r, lang: l, view: v, me } = readHash(location.hash);
  const known = findProject(projects.value, { s: link, r, id: history.state?.kept });
  const s = r ? '' : known?.s ?? link; // the kept version is the latest one
  view.langOverride = l === 'en' || l === 'hu' ? l : '';
  view.page = PAGES.includes(v) ? v : 'items';
  view.me = me;
  view.loadError = false;
  if (r) {
    if (r !== shared.secret) openShared(r);
    view.kept = known?.id ?? '';
    return;
  }
  if (shared.secret) leaveShared();
  if (s && s === encoded.value) {
    view.kept = known?.id ?? '';
    return;
  }
  clearTimeout(saveTimer); // what is waiting belongs to the project that is left
  saveSeq++;
  clearUndo(); // the steps belong to the sheet that is left
  if (!s) {
    restore(emptyState());
    encoded.value = '';
    view.kept = '';
    return;
  }
  try {
    const next = await decodeState(s);
    view.kept = known?.id ?? '';
    restore(next);
    encoded.value = s;
  } catch {
    view.loadError = true;
    view.kept = '';
    restore(emptyState());
  }
}

const linkTo = (what, p, me) => location.origin + location.pathname + writeHash({ ...what, lang: '', ...viewParams(p, me) });
const shareUrl = (p, me) => linkTo({ s: encoded.value, r: shared.secret }, p, me);
// The link that holds the whole sheet itself, also while a shared one is open.
const ownUrl = () => linkTo({ s: encoded.value });
// A link that starts a new project with the same wallets; as a bookmark it stays the same whatever is done after opening it.
const templateUrl = async () => linkTo({ s: await encodeState(templateOf(sheet.value)) }, 'items');

// ---------- shared sheet ----------

function startSync(secret) {
  [viewsAt, viewsOf] = [0, ''];
  sync = createSync({
    api: SHARE_API,
    secret,
    getState: () => sheet.value,
    setState: takeRemote,
    onStatus: (status, exp) => {
      Object.assign(shared, { status, exp });
      if (status === 'saved' && shared.ready) refreshViews();
    },
  });
}

// What single persons may see of the shared project (lib/view.js). Whoever has the whole project open keeps them up to date.
let viewsAt = 0; // the last time they were looked at
let viewsOf = ''; // for this state of the project
let viewsBusy = false;

async function refreshViews() {
  const text = JSON.stringify(sheet.value);
  if (viewsBusy || sheet.value.only || !sheet.value.views.length || Date.now() - viewsAt < (text === viewsOf ? 20_000 : 8_000)) return; // the store limits the requests
  viewsBusy = true;
  viewsAt = Date.now();
  const mine = sync;
  try {
    for (const { id, r } of sheet.value.views) {
      await putView({ api: SHARE_API, secret: r, exp: shared.exp, make(stored) {
        // Another project is open by now, or somebody has just withdrawn the link and this page does not know it yet.
        if (sync !== mine || isWithdrawn(stored)) return null;
        const got = receivedIn(sheet.value, id, stored);
        sheet.value.items.push(...got);
        // What was received is taken out of the view only once it is stored in the project: the next save comes back here.
        return got.length || sync.unsaved() ? null : viewOf(sheet.value, id);
      } });
    }
    if (sync === mine) viewsOf = text;
  } catch { /* the next save or poll tries again */ }
  viewsBusy = false;
}

const viewUrl = (secret) => linkTo({ r: secret }, 'items');

async function addView(id) {
  const r = newSecret();
  try {
    await putView({ api: SHARE_API, secret: r, make: () => viewOf(sheet.value, id), exp: shared.exp });
    sheet.value.views.push({ id, r });
  } catch {
    toast(t.value('shareFailed'));
  }
}

// The link stays with whoever has it, so what is behind it is emptied.
async function removeView(x) {
  try {
    await putView({ api: SHARE_API, secret: x.r, make: () => WITHDRAWN });
    sheet.value.views = sheet.value.views.filter((y) => y.id !== x.id);
  } catch {
    toast(t.value('viewRemoveFailed'));
  }
}

// Others changed something. The undo steps are carried over, so undo takes back only the changes made here.
function takeRemote(next) {
  const before = JSON.parse(JSON.stringify(sheet.value));
  if (shared.ready) {
    const carry = (step) => JSON.stringify(merge(before, JSON.parse(step), next));
    undoStack.value = undoStack.value.map(carry);
    redoStack.value = redoStack.value.map(carry);
  }
  shared.ready = true;
  restore(next);
}

function openShared(secret) {
  leaveShared();
  clearTimeout(saveTimer);
  saveSeq++;
  restore(emptyState());
  encoded.value = '';
  clearUndo();
  Object.assign(shared, { secret, ready: false, status: 'loading', exp: 0 });
  if (!SHARE_API || !isSecret(secret)) {
    shared.status = 'broken';
    return;
  }
  startSync(secret);
  sync.open();
}

function leaveShared() {
  sync?.stop();
  sync = null;
  Object.assign(shared, { secret: '', ready: false, status: '', exp: 0 });
  clearUndo();
}

// Turns the sheet of the page into a shared one; its own link stays one step back in the browser history.
async function publish() {
  shared.busy = true;
  try {
    await save();
    const secret = newSecret();
    startSync(secret);
    await sync.create();
    clearUndo();
    view.kept ||= crypto.randomUUID();
    Object.assign(shared, { secret, ready: true });
    history.pushState(null, '', location.href);
    await save();
  } catch {
    sync?.stop();
    sync = null;
    toast(t.value('shareFailed'));
  } finally {
    shared.busy = false;
  }
}

// Opens another sheet of one's own; the current one stays one step back in the browser history.
async function openSheet(next, own = false) {
  await save();
  const leaving = sheet.value.wallets.length > 0 && t.value(kept.value ? 'newSheetKept' : 'newSheetDone');
  if (shared.secret) leaveShared();
  history.pushState(null, '', location.href);
  restore(next);
  clearUndo();
  view.kept = own ? crypto.randomUUID() : '';
  view.panel = '';
  view.openItem = 0;
  view.closedPools = [];
  goPage(next.wallets.length ? 'items' : 'setup');
  await save();
  if (leaving) toast(leaving);
}

document.addEventListener('visibilitychange', () => document.hidden || sync?.wake());
window.addEventListener('beforeunload', (e) => sync?.unsaved() && e.preventDefault());

// ---------- helpers ----------

function toast(msg) {
  view.toast = msg;
  setTimeout(() => (view.toast = ''), Math.max(1800, msg.length * 60));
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
    return new Intl.NumberFormat(loc, { style: 'currency', currency: sheet.value.cur, useGrouping: 'always', minimumFractionDigits: dec, maximumFractionDigits: dec }).format(v);
  } catch {
    return `${v.toFixed(dec)} ${sheet.value.cur}`;
  }
}

const moneyOf = (amount) => money(toUnits(amount, decimalsFor(sheet.value.cur)));

function wname(w) {
  return w?.name || w?.people.map((p) => p.name).filter(Boolean).join(', ') || `#${w?.id}`;
}

function payMethods(w) {
  const l = PAY_METHODS.filter((m) => (m === 'cash' ? w.cash : w[m]));
  l.sort((a, b) => (b === w.pref) - (a === w.pref));
  return l.map((m) => ({ m, label: t.value(m), value: m === 'cash' ? '' : w[m], pref: m === w.pref }));
}

const walletLabel = (id) => wname(idx.value.wallets.get(id));

// Who gets a gift, and what: all of it, or what one wallet bought.
const personName = (it) => (it.kid ? idx.value.people.get(it.kid)?.name || walletLabel(idx.value.walletOf(it.kid)) : it.who.trim());
function thingNames(it, buyer = 0) {
  const pool = sheet.value.pools.find((p) => p.id === it.pool);
  const byOf = (x) => idx.value.walletOf(x.by || pool?.by) ?? idx.value.walletOf(it.kid);
  return it.list.filter((x) => !buyer || byOf(x) === buyer).map((x) => x.name).filter(Boolean).join(', ');
}

const walletOptions = () => sheet.value.wallets.map((w) => ({ value: w.id, label: wname(w) }));

function refCount(ids) {
  const set = new Set(ids);
  return [...sheet.value.items, ...sheet.value.pools].filter((it) => [it.kid, it.by, it.from, it.to, ...(it.among ?? []), ...(it.list ?? []).map((x) => x.by)].some((x) => set.has(x))).length;
}

// A gift can have several buyers, so there it is told who has paid whom.
function togglePaid(item, share, on) {
  const [field, key] = item.t === 'g' ? ['paidTo', `${share.debtorWallet}>${share.creditorWallet}`] : ['paid', share.debtor];
  item[field] = on ? [...new Set([...item[field], key])] : item[field].filter((x) => x !== key);
}

const recipientOf = (it) => (it.kid ? `${it.kid}` : it.who.trim());

// Another gift of the group for the same person: one person has one budget, so they belong together.
const twinOf = (gift) => recipientOf(gift) && sheet.value.items.find((it) => it !== gift && it.t === 'g' && it.pool === gift.pool && recipientOf(it) === recipientOf(gift));

// Puts the things of a gift into the other one of the same person. A share stays paid only if it was in both.
function mergeGift(gift) {
  const into = twinOf(gift);
  if (!into) return;
  for (const x of gift.list) if (x.name || x.price || !gift.list[1]) into.list.push({ ...x, id: nextId(sheet.value) });
  into.paidTo = into.paidTo.filter((k) => gift.paidTo.includes(k));
  removeItem(gift);
  view.openItem = into.id;
  view.fresh = into.list.at(-1).name ? 0 : into.list.at(-1).id;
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

// The people without a gift in the pool.
function giftless(pool) {
  const have = new Set(sheet.value.items.filter((it) => it.t === 'g' && it.pool === pool.id).map((it) => it.kid));
  return sheet.value.wallets.flatMap((w) => w.people).filter((p) => !have.has(p.id));
}

const dayText = (d) => (d ? new Intl.DateTimeFormat(lang.value, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(d)) : '');
const today = () => new Date().toLocaleDateString('sv'); // the local day as YYYY-MM-DD

const nextId = (s) => (shared.secret ? randomId() : newId(s));

const add = {
  wallet() {
    const s = sheet.value;
    const w = { id: nextId(s), name: '', people: [], cash: false, acct: '', rev: '', other: '', pref: '' };
    w.people.push({ id: nextId(s), name: '', kid: false });
    s.wallets.push(w);
    view.openItem = view.fresh = w.id;
    view.page = 'setup'; // the first wallet would leave the setup page
  },
  person(w) {
    w.people.push({ id: (view.fresh = nextId(sheet.value)), name: '', kid: false });
  },
  // A new pool starts with the settings of the last one.
  pool() {
    const s = sheet.value;
    const last = s.pools.at(-1);
    s.pools.push({ id: (view.fresh = nextId(s)), name: '', per: last?.per ?? 5000, own: last?.own ?? false, out: [...(last?.out ?? [])], mode: last?.mode ?? '', price: 0, by: 0, over: last?.over ?? '' });
  },
  gift(pool, kid = 0) {
    const s = sheet.value;
    s.items.push({ id: nextId(s), t: 'g', pool: pool.id, kid, who: '', list: [{ id: nextId(s), name: '', price: 0, by: 0 }], over: '', among: [], paidTo: [] });
    view.openItem = view.fresh = s.items.at(-1).id;
  },
  thing(gift) {
    gift.list.push({ id: (view.fresh = nextId(sheet.value)), name: '', price: 0, by: 0 });
  },
  gifts(pool, people) {
    for (const p of people) add.gift(pool, p.id);
    view.openItem = view.fresh = 0;
  },
  expense() {
    const s = sheet.value;
    s.items.push({ id: nextId(s), t: 'e', name: '', paid: [], by: 0, amount: 0, among: s.wallets.map((w) => w.id), mode: '', wt: {}, ex: {} });
    view.openItem = view.fresh = s.items.at(-1).id;
  },
  debt() {
    const s = sheet.value;
    s.items.push({ id: nextId(s), t: 'd', name: '', paid: [], from: 0, to: 0, amount: 0 });
    view.openItem = view.fresh = s.items.at(-1).id;
  },
  payment(from = 0, to = 0, amount = 0) {
    const s = sheet.value;
    s.items.push({ id: nextId(s), t: 'p', name: '', paid: [], from, to, amount, date: today(), ...(s.only && { got: true }) });
    if (!amount) view.openItem = view.fresh = s.items.at(-1).id;
  },
};

export function useStore() {
  return {
    walletColor, dayText, payMethods, sheet, view, page, lang, t, idx, encoded, undoStack, redoStack,
    setLang, undo, redo, save, load, shareUrl, copy, toast, goPage, goHome,
    money, moneyOf, wname, walletLabel, walletOptions, refCount, togglePaid, twinOf, mergeGift, personName, thingNames, removeItem, removePool, giftless, add,
    projects, kept, keepOpen, openProject, removeProject, openLastVersion,
    shared, publish, viewUrl, addView, removeView, ownUrl, templateUrl, openSheet, templateOf, exampleState, emptyState,
  };
}
