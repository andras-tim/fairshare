// State <-> URL hash: JSON, deflate-raw, base64url. The hash never reaches the web server.

import { compact, expand } from './state.js';

async function pipe(bytes, stream) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text) {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function packState(state) {
  const json = new TextEncoder().encode(JSON.stringify(compact(state)));
  return pipe(json, new CompressionStream('deflate-raw'));
}

export async function unpackState(bytes) {
  const json = await pipe(bytes, new DecompressionStream('deflate-raw'));
  return expand(JSON.parse(new TextDecoder().decode(json)));
}

// The secrets of the views belong to the shared project, a copy of it does not get them.
export const encodeState = async (state) => toBase64Url(await packState({ ...state, views: [] }));
export const decodeState = async (text) => unpackState(fromBase64Url(text));

// Hash params: s = state, or r = secret of a shared sheet, lang = language override, view = page, me = the wallet the result is shown for.
export function readHash(hash) {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  return { s: p.get('s') ?? '', r: p.get('r') ?? '', lang: p.get('lang') ?? '', view: p.get('view') ?? '', me: Number(p.get('me')) || 0 };
}

export function writeHash({ s, r, lang, view, me }) {
  const p = new URLSearchParams();
  if (lang) p.set('lang', lang);
  if (view) p.set('view', view);
  if (me) p.set('me', String(me));
  if (r) p.set('r', r);
  else if (s) p.set('s', s);
  const text = p.toString();
  return text ? `#${text}` : '';
}
