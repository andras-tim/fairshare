// Three-way merge of two sheets that were both changed from the same `base`.
// Only one side changed a value: that one counts. Both did: `mine` wins. Removed on one side and changed on the
// other: it stays, so no edit gets lost.

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isRecords = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => isObject(x) && x.id);

// Keyed values: the order of `theirs`, then what only `mine` has.
function mergeKeys(base, mine, theirs) {
  const out = new Map();
  for (const k of new Set([...theirs.keys(), ...mine.keys()])) {
    const [b, m, t] = [base.get(k), mine.get(k), theirs.get(k)];
    if (m !== undefined && t !== undefined) out.set(k, merge(b, m, t));
    else if (b === undefined || !same(b, m ?? t)) out.set(k, m ?? t);
  }
  return out;
}

const byId = (list) => new Map((list ?? []).map((x) => [x.id, x]));
const byKey = (o) => new Map(Object.entries(o ?? {}));

export function merge(base, mine, theirs) {
  if (same(mine, theirs) || same(base, mine)) return theirs;
  if (same(base, theirs)) return mine;
  if (isRecords(mine) || isRecords(theirs)) return [...mergeKeys(byId(base), byId(mine), byId(theirs)).values()];
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const before = base ?? [];
    return [...theirs.filter((x) => mine.includes(x) || !before.includes(x)), ...mine.filter((x) => !theirs.includes(x) && !before.includes(x))];
  }
  if (isObject(mine) && isObject(theirs)) return Object.fromEntries(mergeKeys(byKey(base), byKey(mine), byKey(theirs)));
  return mine;
}
