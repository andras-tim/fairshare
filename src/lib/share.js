// A shared sheet: the store keeps an encrypted copy, every open page syncs with it. The link holds one random secret;
// the id of the sheet and the encryption key are both derived from it, so the store cannot read the contents.

import { packState, unpackState, toBase64Url, fromBase64Url } from './url.js';
import { normalize } from './state.js';
import { merge } from './merge.js';

const random = (n) => crypto.getRandomValues(new Uint8Array(n));

export const newSecret = () => toBase64Url(random(16));
export const isSecret = (text) => /^[A-Za-z0-9_-]{22}$/.test(text);

export async function deriveKeys(secret) {
  const root = await crypto.subtle.importKey('raw', fromBase64Url(secret), 'HKDF', false, ['deriveBits', 'deriveKey']);
  const hkdf = (info) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: new TextEncoder().encode(info) });
  return {
    id: toBase64Url(new Uint8Array(await crypto.subtle.deriveBits(hkdf('fairshare id'), root, 128))),
    key: await crypto.subtle.deriveKey(hkdf('fairshare key'), root, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
  };
}

export async function seal(key, state) {
  const iv = random(12);
  const text = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await packState(state)));
  const out = new Uint8Array(iv.length + text.length);
  out.set(iv);
  out.set(text, iv.length);
  return toBase64Url(out);
}

export async function unseal(key, data) {
  const bytes = fromBase64Url(data);
  return unpackState(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12))));
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Stores a view (view.js) under its own secret, unless the stored one is the same and lasts as long as the project (`exp`).
// make(stored) gives the new one from the one in the store (or null), or nothing if it is not the time to store it.
export async function putView({ api, secret, make, exp = 0 }) {
  const { id, key } = await deriveKeys(secret);
  const request = async (init) => {
    const res = await fetch(`${api}/s/${id}`, { signal: AbortSignal.timeout(10000), ...init });
    if (![200, 404, 412].includes(res.status)) throw new Error(`HTTP ${res.status}`);
    return { code: res.status, body: res.status === 404 ? null : await res.json() };
  };
  let { body } = await request({ method: 'GET' });
  for (let i = 0; i < 3; i++) {
    const old = body && (await unseal(key, body.data).catch(() => null));
    const state = make(old);
    if (!state) return;
    if (same(old, state) && body.exp > exp - 24 * 3600e3) return;
    const res = await request({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rev: body?.rev ?? 0, data: await seal(key, state) }) });
    if (res.code === 200) return;
    body = res.body; // another page was faster, or it has just expired
  }
  throw new Error('view not stored');
}

// Keeps the page and the stored sheet in step.
//   getState()        the sheet of the page
//   setState(next)    called when others changed something; `next` already holds the unsaved local changes
//   onStatus(status, exp)  loading | saved | saving | offline | gone | broken
export function createSync({ api, secret, getState, setState, onStatus, pollMs = 5000, pushMs = 600 }) {
  let keys;
  let base = null; // the last state known to be stored
  let rev = 0;
  let exp = 0;
  let status = 'loading';
  let running = null;
  let again = false;
  let stopped = false;
  let timer = 0;

  const snapshot = () => normalize(JSON.parse(JSON.stringify(getState())));
  const dirty = () => base !== null && !same(snapshot(), base);
  const report = (s) => {
    status = s;
    if (!stopped) onStatus(s, exp);
  };
  const schedule = (ms) => {
    clearTimeout(timer);
    if (!stopped) timer = setTimeout(cycle, ms);
  };

  async function request(method, body) {
    keys ??= await deriveKeys(secret);
    const known = method === 'GET' && base ? `?rev=${rev}` : '';
    const res = await fetch(`${api}/s/${keys.id}${known}`, {
      method,
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(10000),
    });
    if (![200, 204, 404, 412].includes(res.status)) throw new Error(`HTTP ${res.status}`);
    return { code: res.status, body: res.status === 200 || res.status === 412 ? await res.json() : null };
  }

  async function put(state) {
    keys ??= await deriveKeys(secret);
    const res = await request('PUT', { rev, data: await seal(keys.key, state) });
    if (res.code === 200) {
      base = state;
      ({ rev, exp } = res.body);
    }
    return res;
  }

  async function take(body) {
    let theirs;
    try {
      theirs = await unseal(keys.key, body.data);
    } catch {
      stopped = true;
      onStatus((status = 'broken'), exp);
      return;
    }
    if (stopped) return;
    // normalize() also makes a copy: the page edits `next`, and `base` must not change with it.
    const next = normalize(base ? merge(base, snapshot(), theirs) : theirs);
    base = theirs;
    ({ rev, exp } = body);
    setState(next);
  }

  async function step() {
    const pushing = dirty();
    if (pushing) report('saving');
    const res = pushing ? await put(snapshot()) : await request('GET');
    if (stopped) return;
    if (res.code === 404) {
      report('gone');
      stop();
      return;
    }
    if (res.body?.data) await take(res.body);
    if (stopped) return;
    if (dirty()) again = true;
    else report('saved');
  }

  function cycle() {
    again = true;
    running ??= (async () => {
      try {
        while (again && !stopped) {
          again = false;
          await step();
        }
      } catch {
        report('offline');
      } finally {
        running = null;
        // A page in the background does not poll, only saves; wake() resumes it.
        if (!globalThis.document?.hidden || dirty()) schedule(pollMs);
      }
    })();
    return running;
  }

  function stop() {
    stopped = true;
    clearTimeout(timer);
  }

  return {
    secret,
    // Stores the sheet of the page as a new shared one; throws if it cannot.
    async create() {
      const res = await put(snapshot());
      if (res.code !== 200) throw new Error(`HTTP ${res.code}`);
      report('saved');
      schedule(pollMs);
    },
    open: cycle,
    wake: () => !stopped && cycle(),
    changed() {
      if (stopped || !dirty()) return;
      report(status === 'offline' ? 'offline' : 'saving');
      schedule(pushMs);
    },
    unsaved: dirty,
    stop,
  };
}
