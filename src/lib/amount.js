// Amounts as typed text. Groups are separated by a no-break space in every language, because a comma is a decimal sign here.

export function parseAmount(text) {
  const n = Number(String(text).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function groupAmount(text) {
  const [, whole, rest] = String(text).replace(/\s/g, '').match(/^(\d*)(.*)$/);
  return whole.replace(/\B(?=(\d{3})+$)/g, ' ') + rest;
}

// Regroups the text of an input; the caret stays behind the same character.
export function regroup(text, caret) {
  const before = text.slice(0, caret).replace(/\s/g, '').length;
  const out = groupAmount(text);
  let at = 0;
  for (let n = 0; n < before; at++) if (out[at] !== ' ') n++;
  return { text: out, caret: at };
}
