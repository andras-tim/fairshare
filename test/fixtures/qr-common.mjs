import { createHash } from 'node:crypto';

// Deterministic URL-like text of the given length.
export function qrText(n) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let s = 'https://example.org/#s=';
  let x = 7;
  while (s.length < n) {
    x = (x * 1103515245 + 12345) % 2147483648;
    s += abc[x % 64];
  }
  return s;
}

export function qrHash({ modules, remainder }) {
  const m = modules.map((row) => [...row]);
  for (const [x, y] of remainder) m[y][x] = false;
  return createHash('sha256').update(m.map((row) => row.map((v) => (v ? 1 : 0)).join('')).join('\n')).digest('hex');
}
