// node pricelist.test.mjs   Made-up prices: the real ones are only in the database.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
globalThis.document = { createElement: () => ({ getContext: () => ({ font: '', measureText: s => ({ width: s.length * 60 }) }) }), fonts: { load: async () => [] } };
const { pages } = await import('./pricelist.js');

const one = [['6×13', '1,000', '11'], ['8×13', '500', '—']], rows = { dw: [['6×13', '1,000', '21', '22', '23'], ['8×19', '500', '24', '25', '26']], csk: one, truss: one, pan: one, hex: one, c35: one, c40: one, c50: one };
const out = await pages(rows, 'white');
assert.equal(out.length, 5);
for (const v of ['21', '22', '23', '26', 'Sizes 6×13 to 8×19']) assert.ok(out[1].includes(`>${v}</text>`), v);
assert.ok(out[2].includes('>—</text>'), 'a missing rate prints as a dash');
for (const p of [0, 1, 4]) assert.ok(out[p].toLowerCase().indexOf('pravin') < out[p].toLowerCase().indexOf('ashish'), 'Pravin comes first');
assert.ok(out[4].includes('390002'));
assert.ok((await pages(rows, 'ivory'))[0].includes('#FAF4E3') && out[0].includes('fill="#FFFFFF"'));
// a list longer than the design still ends above the footer (26 pt at the bottom of the page)
const long = Array.from({ length: 60 }, (_, i) => [`${6 + Math.floor(i / 10)}×${i}`, '1', '2']), longDw = long.map(r => [...r, '3', '4']);
for (const p of (await pages({ dw: longDw, csk: long, truss: long, pan: long, hex: long, c35: long, c40: long, c50: long })).slice(1, 4)) {
  assert.ok(!/NaN|undefined|Infinity/.test(p));
  assert.ok(Math.max(...[...p.matchAll(/<text x="[\d.]+" y="([\d.]+)"/g)].map(m => +m[1]).filter(y => y < 830)) < 814, 'rows stay above the footer');
}
// every photo is in the repo, and no page is broken by an empty list
for (const src of new Set(out.join('').match(/img\/[\w-]+\.webp/g))) assert.ok(existsSync(new URL(src, import.meta.url)), src);
const none = await pages({ dw: [], csk: [], truss: [], pan: [], hex: [], c35: [], c40: [], c50: [] });
assert.ok(!none.join('').includes('NaN') && !none.join('').includes('Infinity'));
console.log('pricelist: all checks passed');
