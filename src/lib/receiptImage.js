// Draws a receipt as a picture that can be sent. docs: see docOf() in receipts.js; they stand under each other.
const W = 420;
const PAD = 26;
const GREY = '#6a6a63';
const SANS = 'Figtree, system-ui, sans-serif';
const FONT = '"Courier Prime", "Courier New", monospace';

export async function receiptImage(docs) {
  // Not longer than a second: the share dialog opens only shortly after the tap.
  await Promise.race([Promise.all([FONT, SANS].flatMap((f) => [document.fonts.load(`16px ${f}`), document.fonts.load(`700 16px ${f}`)])).catch(() => {}), new Promise((done) => setTimeout(done, 1000))]);
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d');
  let y = 0;
  let draw = false;
  const font = (size, bold, sans) => (c.font = `${bold ? 700 : 400} ${size}px ${sans ? SANS : FONT}`);

  function wrap(text, width) {
    const rows = [''];
    for (const word of text.split(' ')) {
      const next = rows.at(-1) ? `${rows.at(-1)} ${word}` : word;
      if (c.measureText(next).width <= width || !rows.at(-1)) rows[rows.length - 1] = next;
      else rows.push(word);
    }
    return rows;
  }
  // One paragraph on the left (or centred), with an amount at the end of its first row. cap: a small label in capitals.
  function text(left, { right = '', size = 16, bold = false, color = '#1c1c1a', center = false, gap = 6, cap = false, sans = cap, tight = false } = {}) {
    font(size, bold, sans);
    c.letterSpacing = cap ? '0.9px' : '0px';
    c.wordSpacing = '0px';
    const free = W - 2 * PAD - (right ? c.measureText(right).width + 14 : 0);
    wrap(cap ? left.toUpperCase() : left, free).forEach((row, i) => {
      y += size;
      if (draw) {
        c.fillStyle = color;
        c.textAlign = center ? 'center' : 'left';
        if (tight) c.wordSpacing = `${-0.3 * size}px`;
        c.fillText(row, center ? W / 2 : PAD, y);
        c.textAlign = 'right';
        c.wordSpacing = `${-0.3 * size}px`;
        if (!i && right) c.fillText(right, W - PAD, y);
        c.wordSpacing = '0px';
      }
      y += gap;
    });
  }
  const label = (s, more) => text(s, { size: 12, bold: true, color: GREY, cap: true, ...more });
  function rule(solid) {
    if (draw) {
      c.strokeStyle = solid ? '#1c1c1a' : '#c4c4bd';
      c.lineWidth = solid ? 2 : 1;
      c.setLineDash(solid ? [] : [5, 4]);
      c.beginPath();
      c.moveTo(PAD, y);
      c.lineTo(W - PAD, y);
      c.stroke();
    }
  }
  function content(doc) {
    y += 26;
    label(`${doc.title} · ${doc.date}`, { center: true, gap: 8 });
    text(doc.payer, { size: 24, bold: true, center: true });
    y += 12;
    for (const g of doc.groups) {
      rule();
      y += 11;
      label(g.head);
      for (const l of g.lines) text(l.label, { right: l.amount });
      y += 7;
    }
    rule(true);
    y += 17;
    label(doc.totalLabel, { center: true, gap: 5 });
    text(doc.total, { size: 36, bold: true, center: true, tight: true, gap: 16 });
    rule(true);
    y += 17;
    label(doc.payLabel);
    text(doc.receiver, { size: 19, bold: true });
    for (const m of doc.methods) {
      text(m.label + (m.hint ? ` (${m.hint})` : ''), { size: 14, color: GREY, sans: true, gap: 3 });
      if (m.value) text(m.value, { gap: 8 });
    }
    y += 10;
    y += 26;
  }

  const GAP = 18;
  const heights = docs.map((doc) => {
    y = 0;
    content(doc);
    return Math.ceil(y);
  });
  canvas.width = W * 2;
  canvas.height = (heights.reduce((a, b) => a + b, 0) + GAP * (docs.length - 1)) * 2;
  c.scale(2, 2);
  draw = true;
  let top = 0;
  docs.forEach((doc, k) => {
    const end = top + heights[k];
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(0, top);
    c.lineTo(W, top);
    c.lineTo(W, end);
    for (let x = W; x > 0; x -= 14) {
      c.lineTo(x - 7, end - 9);
      c.lineTo(x - 14, end);
    }
    c.fill();
    y = top;
    content(doc);
    top = end + GAP;
  });
  // Not toBlob(): Chrome encodes there in its idle time, which took up to 7 seconds.
  const bytes = atob(canvas.toDataURL('image/png').split(',')[1]);
  return new Blob([Uint8Array.from(bytes, (ch) => ch.charCodeAt(0))], { type: 'image/png' });
}
