// node pricelist.test.mjs   Made-up prices: the real ones are only in the database.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
globalThis.document = { createElement: () => ({ getContext: () => ({ font: '', measureText: s => ({ width: s.length * 60 }) }) }), fonts: { load: async () => [] } };
const { pages, estimatePages } = await import('./pricelist.js');

const one = [['6×13', '1,000', '11'], ['8×13', '500', '—']], rows = { dw: [['6×13', '1,000', '21', '22', '23'], ['8×19', '500', '24', '25', '26']], csk: one, truss: one, pan: one, hex: one, c35: one, c40: one, c50: one };
const out = await pages(rows, 'white');
assert.equal(out.length, 5);
for (const v of ['21', '22', '23', '26', 'Sizes 6×13, 8×19', 'RATE BY FINISH', '2 / 5']) assert.ok(out[1].includes(`>${v}</text>`), v);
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
// only what was picked: one finish, one kind of SDS, a kind without a page in the design, the customer's name, Gujarati labels
const empty = { dw: [], csk: [], truss: [], pan: [], hex: [], c35: [], c40: [], c50: [] };
const few = await pages({ ...empty, fin: ['Black'], dw: [['6×13', '1,000', '31']], hex: one, more: [{ name: 'S.S.', vars: ['CSK', 'PAN'], rows: Array.from({ length: 43 }, (_, i) => [`${4 + Math.floor(i / 8)}×${i}`, '1', '2', '3']) }], name: 'Made & Up Traders' });
assert.deepEqual(few.map(p => p.match(/aria-label="([^"]+)"/)[1]), ['Cover', 'Drywall screw', 'SDS screw', 'S.S. screw', 'Contact']);
assert.ok(few[0].includes('>Made &amp; Up Traders</text>') && few[0].includes('>DRYWALL   •   SDS   •   S.S. SCREWS</text>') && !few[0].includes('CHIPBOARD'));
assert.ok(few[1].includes('>FINISH</text>') && few[1].includes('>Size 6×13</text>') && !few[1].includes('NICKEL') && few[1].includes('>2 / 5</text>'));
assert.ok(few[2].includes('>SDS HEX</text>') && !few[2].includes('>SDS CSK</text>'));
assert.equal(few[3].match(/>\d+×\d+<\/text>/g).length, 43);
for (const p of few) assert.ok(!/NaN|undefined|Infinity/.test(p));
assert.ok((await pages({ ...empty, hex: one, lang: 'gu' }))[0].includes('>ભાવ લિસ્ટ</text>'));
const none = await pages({ dw: [], csk: [], truss: [], pan: [], hex: [], c35: [], c40: [], c50: [] });
assert.ok(!none.join('').includes('NaN') && !none.join('').includes('Infinity'));
// a list with GST in its rates says so on the cover and on every page with rates; any other list is the chosen design to the letter
const same = async (extra, look) => assert.deepEqual(await pages({ ...rows, ...extra }, look), await pages(rows, look));
await same({ incl: '' }, 'white'); await same({ incl: undefined }, 'ivory');
for (const [incl, shown, extra] of [['All rates include GST', 'ALL RATES INCLUDE GST', {}], ['બધા ભાવ GST સાથેના છે', 'બધા ભાવ GST સાથેના છે', { lang: 'gu', name: 'Made & Up Traders' }]]) {
  const p = await pages({ ...rows, more: [{ name: 'S.S.', vars: ['CSK'], rows: one }], incl, ...extra });
  assert.deepEqual(p.map(x => x.split(`>${shown}</text>`).length - 1), [1, 1, 1, 1, 1, 0]);
  assert.ok(p[1].includes('>PREMIUM QUALITY   •   STRONG GRIP   •   HIGH PERFORMANCE</text>') && !/NaN|undefined/.test(p.join('')));
}
// an estimate: 26 rows a page, 22 with the totals under them, and the numbering runs on
const bill = { lang: 'en', name: 'Made & Up Traders', place: 'Ahmedabad', date: '23/12/2026', boxes: '12', sub: '900.00', sums: [['GST 18%', '162.00']], total: '₹1,062.00', words: 'Rupees One Thousand Sixty Two Only', note: 'Made-up note.' };
const lines = n => Array.from({ length: n }, (_, i) => [`Made-up screw ${i + 1}`, '500', '2', '37.50', '75.00']), has = (p, ...a) => a.every(x => p.includes(`>${x}</text>`));
for (const [n, count] of [[1, 1], [22, 1], [23, 2], [26, 2], [48, 2], [49, 3], [200, 8]]) {
  const e = await estimatePages({ ...bill, rows: lines(n) });
  assert.equal(e.length, count, `${n} lines`);
  assert.deepEqual(e.flatMap(p => [...p.matchAll(/>Made-up screw (\d+)</g)].map(m => +m[1])), lines(n).map((_, i) => i + 1), 'every line once, in order');
  e.forEach((p, i) => {
    assert.ok(!/NaN|undefined|Infinity/.test(p));
    assert.ok(has(p, 'ESTIMATE', 'NOT A TAX INVOICE', 'Made &amp; Up Traders', 'Ahmedabad', '23/12/2026', `${i + 1} / ${count}`) && p.includes('390002') && p.indexOf('Pravin') < p.indexOf('Ashish'));
    assert.equal(has(p, 'GRAND TOTAL', '₹1,062.00', 'GST 18%', '162.00', '900.00', 'Rupees One Thousand Sixty Two Only', 'Made-up note.'), i === count - 1, 'the totals are on the last page only');
    assert.equal(has(p, 'Continued on the next page'), i < count - 1);
  });
}
// cartons or KG in it: one more column says how each line was ordered. With boxes only the page has no such column.
const mixed = (await estimatePages({ ...bill, rows: [['Made-up screw', '500', '170', '37.50', '6,375.00', '5 carton'], ['Made-up nails', '', '', '85.00', '1,062.50', '12.5 KG']] }))[0];
assert.ok(has(mixed, 'ORDER', '5 carton', '170', '12.5 KG', '1,062.50') && !/NaN|undefined/.test(mixed));
assert.ok(!(await estimatePages({ ...bill, rows: lines(3) }))[0].includes('ORDER'));
assert.match((await estimatePages({ ...bill, lang: 'gu', words: '', rows: [['Made-up screw', '500', '170', '37.50', '6,375.00', '5 બોક્સ']] }))[0], /font-size="9"[^>]*>5 બોક્સ</); // as high as "50 KG"
const gu = (await estimatePages({ ...bill, lang: 'gu', name: '', place: '', sums: [], words: '', note: 'નોંધ', rows: lines(2) }))[0];
assert.ok(has(gu, 'એસ્ટિમેટ', 'આ પાકું બિલ નથી', 'કુલ રકમ', 'નોંધ') && !/ESTIMATE|TOTAL|AMOUNT|NaN|undefined/.test(gu));
assert.ok(!(await estimatePages({ ...bill, name: '<b>&', rows: [['<img src=x>', '', '', '', '5.00']] }))[0].includes('<img src=x>'));
console.log('pricelist: all checks passed');
