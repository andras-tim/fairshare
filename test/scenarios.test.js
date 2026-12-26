import test from 'node:test';
import assert from 'node:assert/strict';
import { receipts } from '../src/lib/calc.js';
import { normalize } from '../src/lib/state.js';
import { SCENARIOS, scenarioState } from './scenarios.js';

const sum = (list) => list.reduce((n, x) => n + x.units, 0);

for (const c of SCENARIOS) {
  test(`scenario: ${c.title}`, () => {
    const s = normalize(scenarioState(c));
    const name = (id) => s.wallets.find((w) => w.id === id).name;
    const list = receipts(s);
    const out = list.map((r) => [name(r.from), name(r.to), r.total, sum(r.moves.filter((m) => m.kind === 'in'))]);
    assert.deepEqual(out.sort(), [...c.transfers].sort());
    for (const r of list) assert.equal(sum(r.lines) + sum(r.moves), r.total); // the items add up to the total
  });
}
