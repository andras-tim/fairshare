import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupAmount, parseAmount, regroup } from '../src/lib/amount.js';

const sp = (s) => s.replace(/ /g, ' ');

test('amounts are grouped by thousands, the decimals are not', () => {
  assert.deepEqual(['', '0', '999', '1000', '1234567', '12345,678', '1000.', '12x4'].map(groupAmount), ['', '0', '999', '1 000', '1 234 567', '12 345,678', '1 000.', '12x4'].map(sp));
});

test('a grouped amount is parsed back', () => {
  assert.deepEqual([sp('1 234 567'), '1 000', '12,5', '12.5', '', 'x', '-5'].map(parseAmount), [1234567, 1000, 12.5, 12.5, 0, 0, 0]);
});

test('the caret stays behind the same character', () => {
  assert.deepEqual(regroup('1000', 4), { text: sp('1 000'), caret: 5 });
  assert.deepEqual(regroup(sp('91 000'), 1), { text: sp('91 000'), caret: 1 });
  assert.deepEqual(regroup(sp('1 5000'), 3), { text: sp('15 000'), caret: 2 }); // typed 5 after the separator
  assert.deepEqual(regroup('1000', 1), { text: sp('1 000'), caret: 1 }); // the separator was deleted: the caret passes it
});
