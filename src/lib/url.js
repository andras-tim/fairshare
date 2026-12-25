// State <-> URL hash: JSON, deflate-raw, base64url. The hash never reaches the web server.

import { compact, expand } from './state.js';

async function pipe(bytes, stream) {
  const out = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export async function encodeState(state) {
  const json = new TextEncoder().encode(JSON.stringify(compact(state)));
  return toBase64Url(await pipe(json, new CompressionStream('deflate-raw')));
}

export async function decodeState(text) {
  const json = await pipe(fromBase64Url(text), new DecompressionStream('deflate-raw'));
  return expand(JSON.parse(new TextDecoder().decode(json)));
}

// Hash params: s = state, lang = language override, view = page, me = the wallet the result is shown for.
export function readHash(hash) {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  return { s: p.get('s') ?? '', lang: p.get('lang') ?? '', view: p.get('view') ?? '', me: Number(p.get('me')) || 0 };
}

export function writeHash({ s, lang, view, me }) {
  const p = new URLSearchParams();
  if (lang) p.set('lang', lang);
  if (view) p.set('view', view);
  if (me) p.set('me', String(me));
  if (s) p.set('s', s);
  const text = p.toString();
  return text ? `#${text}` : '';
}
