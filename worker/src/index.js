// Shared sheets: one Durable Object per sheet holds the latest encrypted copy with a revision number.
// It never sees the key or the contents, only the id that the page derives from the secret in the link.
//
//   GET /s/<id>?rev=<known>  200 { rev, exp, data } | 204 not changed | 404 none or expired
//   PUT /s/<id> { rev, data }  200 { rev, exp } | 412 { rev, exp, data } changed meanwhile | 404
//   rev 0 creates the sheet.

import { DurableObject } from 'cloudflare:workers';

const TTL = 14 * 24 * 60 * 60 * 1000; // counted from the last change
const MAX_DATA = 64 * 1024;

export class Sheet extends DurableObject {
  async read() {
    const s = await this.ctx.storage.get('sheet');
    return s && s.exp > Date.now() ? s : null;
  }

  async write(rev, data) {
    const cur = await this.read();
    if (!cur && rev) return { status: 404 };
    if (cur && cur.rev !== rev) return { status: 412, body: cur };
    const next = { rev: rev + 1, exp: Date.now() + TTL, data };
    await this.ctx.storage.put('sheet', next);
    // The alarm moves itself later if the sheet changed since, which saves a write per change.
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(next.exp);
    return { status: 200, body: { rev: next.rev, exp: next.exp } };
  }

  async alarm() {
    const s = await this.read();
    if (s) await this.ctx.storage.setAlarm(s.exp);
    else await this.ctx.storage.deleteAll();
  }
}

async function handle(req, env) {
  const url = new URL(req.url);
  const id = url.pathname.match(/^\/s\/([A-Za-z0-9_-]{22})$/)?.[1];
  if (!id) return { status: 404 };
  const { success } = await env.LIMIT.limit({ key: req.headers.get('CF-Connecting-IP') ?? '' });
  if (!success) return { status: 429 };
  const sheet = env.SHEETS.get(env.SHEETS.idFromName(id));

  if (req.method === 'GET') {
    const s = await sheet.read();
    if (!s) return { status: 404 };
    return String(s.rev) === url.searchParams.get('rev') ? { status: 204 } : { status: 200, body: s };
  }
  if (req.method === 'PUT') {
    if (Number(req.headers.get('Content-Length')) > MAX_DATA + 100) return { status: 413 };
    const { rev, data } = (await req.json().catch(() => null)) ?? {};
    if (!Number.isSafeInteger(rev) || rev < 0 || typeof data !== 'string' || !/^[A-Za-z0-9_-]+$/.test(data)) return { status: 400 };
    if (data.length > MAX_DATA) return { status: 413 };
    return sheet.write(rev, data);
  }
  return { status: 405 };
}

export default {
  async fetch(req, env) {
    const headers = { 'Access-Control-Allow-Origin': env.ORIGIN, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...headers, 'Access-Control-Allow-Methods': 'GET, PUT', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' },
      });
    }
    const { status, body } = await handle(req, env);
    return body ? Response.json(body, { status, headers }) : new Response(null, { status, headers });
  },
};
