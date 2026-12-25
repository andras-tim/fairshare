// Regenerates qr.json from libqrencode's `qrencode` CLI: node test/fixtures/make-qr.mjs > test/fixtures/qr.json
// Each case stores the mask qrencode chose and a hash of its modules, with the remainder modules cleared.

import { execFileSync } from 'node:child_process';
import { encodeQr } from '../../src/lib/qr.js';
import { qrText, qrHash } from './qr-common.mjs';

const cases = [];
for (const ecl of ['L', 'M', 'Q', 'H'])
  for (const len of [10, 30, 60, 100, 150, 220, 300, 400, 520, 650, 800, 1000, 1200, 1400, 1700, 2000, 2300, 2600, 2900]) {
    const text = qrText(len);
    const mine = encodeQr(text, { ecl, boost: false });
    if (!mine) continue;
    const out = execFileSync('qrencode', ['-8', '-l', ecl, '-v', String(mine.version), '-t', 'ASCII', '-m', '0', text], { encoding: 'utf8' });
    // qrencode trims the trailing spaces of a row, so a light last module is missing
    const modules = out.replace(/\n+$/, '').split('\n').map((l) => l.padEnd(mine.size * 2).match(/../g).map((c) => c === '##'));
    const mask = [0, 1, 2, 3, 4, 5, 6, 7].find((m) => qrHash({ ...encodeQr(text, { ecl, boost: false, mask: m }) }) === qrHash({ modules, remainder: mine.remainder }));
    cases.push({ len, ecl, version: mine.version, mask, hash: qrHash({ modules, remainder: mine.remainder }) });
  }
console.log(JSON.stringify(cases, null, 1));
