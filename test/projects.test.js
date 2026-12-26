import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropProject, findProject, putProject, readProjects } from '../src/lib/projects.js';

function memory(text) {
  const map = new Map(text === undefined ? [] : [['fairshare.projects', text]]);
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
}
const own = { id: 'a', title: 'A', at: 1, s: 'sss' };
const shared = { id: 'b', title: 'B', at: 2, s: 'ttt', r: 'rrr', exp: 9 };

test('projects are kept, replaced by id, listed by their last change, and removed', () => {
  const m = memory();
  assert.deepEqual(readProjects(m), []);
  assert.ok(putProject(m, own) && putProject(m, shared));
  assert.deepEqual(readProjects(m).map((p) => p.id), ['b', 'a']);
  putProject(m, { ...own, at: 3, s: 'new' });
  assert.deepEqual(readProjects(m).map((p) => p.s), ['new', 'ttt']);
  dropProject(m, 'a');
  assert.deepEqual(readProjects(m), [shared]);
});

test('damaged or blocked storage is an empty list, and a failed write is told', () => {
  for (const text of ['{', '5', 'null', '[null,{"id":1},{"id":"x"}]']) assert.deepEqual(readProjects(memory(text)), []);
  const blocked = { getItem() { throw new Error(); }, setItem() { throw new Error(); } };
  assert.deepEqual(readProjects(blocked), []);
  assert.equal(putProject(blocked, own), false);
});

test('a link finds its project; an own one never matches a shared one', () => {
  const list = [own, shared];
  assert.equal(findProject(list, { s: 'sss' }), own);
  assert.equal(findProject(list, { s: 'older', id: 'a' }), own);
  assert.equal(findProject(list, { r: 'rrr' }), shared);
  assert.equal(findProject(list, { s: 'ttt', id: 'b' }), undefined);
  assert.equal(findProject(list, { s: '', id: '' }), undefined);
});
