import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGS } from '../src/lib/i18n.js';

const flat = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, `${at}${k}.`) : [[at + k, v]]));
const fields = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test('the languages have the same strings, with the same fields in them', () => {
  const en = new Map(flat(LANGS.en));
  const hu = new Map(flat(LANGS.hu));
  assert.deepEqual([...hu.keys()].sort(), [...en.keys()].sort());
  for (const [k, v] of en) assert.deepEqual(fields(hu.get(k)), fields(v), k);
});

test('one thing has one name: words that were replaced do not come back', () => {
  const gone = { en: /\bcollection|\btransfers?\b|\bsheet/i, hu: /közös projekt|közös lap|utalás|gyűjtés|közös költség/i };
  for (const [code, words] of Object.entries(gone)) for (const [k, v] of flat(LANGS[code])) assert.doesNotMatch(v, words, `${code}.${k}`);
});
