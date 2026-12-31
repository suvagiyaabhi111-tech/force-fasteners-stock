// Self-check for rate-logic.js: run with `node rate-logic.test.mjs`. Prints "rate-logic: all checks passed" or throws.
// The numbers come from the Rate Book app's own tests (test/logic_test.dart), so both apps give the same rates.
import assert from 'node:assert/strict';
import { parseDisc, roundTo, rateInfo, gstOf, fmtNum, fmtRs, paiseForInput, parseNum, fmtSize, matches, parseBackup, toPaise, lineAmount, orderBoxes, estimateTotal, inWords } from './rate-logic.js';

// discounts and margins
assert.equal(parseDisc({ value: '' }), null);
assert.equal(parseDisc({ value: '0' }), null);
assert.ok(Math.abs(parseDisc({ value: '5+2' }).factor - 0.95 * 0.98) < 1e-12);
assert.equal(parseDisc({ value: '100' }).error, true);
assert.equal(parseDisc({ value: 'abc' }).error, true);
assert.equal(parseDisc({ value: '5+' }).error, true);
assert.equal(parseDisc({ value: '150', up: true }).error, undefined);
assert.equal(parseDisc({ type: 'amt', value: '₹ 5' }).amount, 500);
assert.equal(parseDisc({ type: 'amt', value: '-5' }).error, true);
assert.equal(parseDisc({ type: 'amt', value: 'x' }).error, true);
assert.equal(parseDisc({ type: 'amt', value: '0' }), null);

// rounding steps
assert.equal(roundTo(14249, 500), 14000);
assert.equal(roundTo(14250, 500), 14500);
assert.equal(roundTo(14249.6, 1), 14250);
assert.equal(roundTo(14024, 50), 14000);
assert.equal(roundTo(14026, 50), 14050);
assert.equal(roundTo(14049.9999999, 100), 14100); // 140.4999999 is really 140.5 (float noise), so it rounds up like 140.5
assert.equal(roundTo(14050, 100), 14100);
assert.equal(roundTo(14049.4, 100), 14000);

// rates: made-up prices, dw-6x25 nickel regular is 213
const prices = { 'dw-6x25|nickel|regular': 21300, 'dw-6x25|black|regular': 19000, 'dw-6x25|nickel|bill': 18500, 'ss-4x13|csk|regular': 8000 };
const specials = {};
const ctx = { firstList: 'regular', price: (i, l) => prices[`${i}|${l}`] ?? null, special: (v, l, i) => specials[`${v}|${l}|${i}`] ?? null };
const N = 'dw-6x25|nickel';
assert.equal(rateInfo(ctx, null, N, 'regular').rate, 21300);
const c = { id: 'c', disc: { type: 'pct', value: '5', up: false } };
let ri = rateInfo(ctx, c, N, 'regular');
assert.equal(ri.basis, 'pct');
assert.equal(ri.rate, 20200); // 213 - 5% = 202.35, rounded to 202
c.disc = { type: 'pct', value: '10', up: true };
assert.equal(rateInfo(ctx, c, N, 'regular').rate, 23400); // 213 + 10% = 234.30 -> 234
c.disc = { type: 'amt', value: '5', up: false };
assert.equal(rateInfo(ctx, c, N, 'regular').rate, 20800);
c.disc = { type: 'amt', value: '5', up: true };
assert.equal(rateInfo(ctx, c, N, 'regular').rate, 21800);
c.disc = { type: 'amt', value: '500', up: false };
assert.equal(rateInfo(ctx, c, N, 'regular').rate, 0); // never below 0
c.disc = { type: 'pct', value: 'abc', up: false };
assert.equal(rateInfo(ctx, c, N, 'regular').basis, 'list'); // a bad discount is ignored, the list price stands
c.disc = { type: 'pct', value: '5', up: false };
specials['c|regular|' + N] = 12345;
ri = rateInfo(ctx, c, N, 'regular');
assert.equal(ri.basis, 'special');
assert.equal(ri.rate, 12345);
assert.equal(ri.list, 21300);
delete specials['c|regular|' + N];

// no Bill price: the first list's price is used
ri = rateInfo(ctx, null, 'ss-4x13|csk', 'bill');
assert.equal(ri.fallback, true);
// a list with GST in its prices: its own price is taken as it is, and what it does not have is the first list's price plus GST
const inCtx = { ...ctx, price: (i, l) => `${i}|${l}` === `${N}|incl` ? 25000 : ctx.price(i, l), gst: l => l === 'incl' ? 18 : 0 }, S = 'ss-4x13|csk';
const rateOf = (cust, item, list) => { const r = rateInfo(inCtx, cust, item, list); return [r.rate, r.list, r.fallback]; };
assert.deepEqual(rateOf(null, N, 'incl'), [25000, 25000, false]);
assert.deepEqual(rateOf(null, S, 'incl'), [9400, 9400, true]); // 80 + 18% = 94.40 -> 94
assert.deepEqual(rateOf({ id: 'c', disc: { type: 'pct', value: '10' } }, S, 'incl'), [8500, 9400, true]); // the discount comes off the price with GST: 84.60 -> 85
assert.deepEqual(rateOf(null, S, 'bill'), [8000, 8000, true]); // the other lists take the first list's price as it is
assert.equal(rateInfo(inCtx, null, 'no such item', 'incl').basis, 'none');
assert.equal(ri.rate, 8000);
assert.equal(rateInfo(ctx, null, 'nope|x', 'bill').basis, 'none');
assert.equal(rateInfo(ctx, null, 'nope|x', 'bill').rate, null);
// 5% off with a special on black, and the bill list with 5 rupees off
specials['ex1|regular|' + 'dw-6x25|black'] = 17500;
assert.equal(rateInfo(ctx, { id: 'ex1', disc: { type: 'pct', value: '5' } }, 'dw-6x25|black', 'regular').rate, 17500);
assert.equal(rateInfo(ctx, { id: 'ex2', disc: { type: 'amt', value: '5' } }, N, 'bill').rate, 18000);

// GST
assert.equal(gstOf(10000, 0), null);
assert.equal(gstOf(10000, 18), 11800);

// numbers shown and typed
assert.equal(fmtNum(14800), '148');
assert.equal(fmtNum(110500), '1,105');
assert.equal(fmtNum(12500000), '1,25,000');
assert.equal(fmtNum(13150), '131.50');
assert.equal(fmtRs(null), '—');
assert.equal(fmtRs(19000), '₹190');
assert.equal(paiseForInput(13150), '131.5');
assert.equal(paiseForInput(13105), '131.05');
assert.equal(paiseForInput(null), '');
assert.equal(parseNum(''), null);
assert.equal(parseNum('₹ 1,250'), 1250);
assert.ok(Number.isNaN(parseNum('abc')));
assert.equal(toPaise(131.05), 13105);
assert.equal(fmtSize('6x25'), '6×25');

// search
const item = { cat: 'Drywall Screw', size: '6x25', variant: 'Black' };
assert.ok(matches(item, ''));
assert.ok(matches(item, '6x25'));
assert.ok(matches(item, '6×25'));
assert.ok(matches(item, '6 25'));
assert.ok(matches(item, 'black'));
assert.ok(matches(item, 'drywall 6x25'));
assert.ok(!matches(item, '6x26'));
assert.ok(!matches(item, 'nickel'));
assert.ok(matches({ cat: 'S.S. Screw', size: '4x13', variant: 'PAN' }, 'ss pan'));

// a Rate Book backup
const backup = {
  app: 'force-fastener-rates', v: 2, settings: { rounding: 1 },
  lists: [{ id: 'regular', name: 'Regular' }, { id: 'bill', name: 'Bill' }],
  cats: [{ id: 'drywall', name: 'Drywall Screw', variants: [{ id: 'nickel', name: 'Nickel' }] }],
  products: [{ id: 'dw-6x13', cat: 'drywall', size: '6x13', price: { regular: { nickel: 150 }, bill: { nickel: 140.5 } } }],
  customers: [
    { id: 'a', name: ' Patel Hardware ', phone: '98250 00000', note: 'Morbi', list: 'regular', disc: { type: 'pct', value: '5+2', dir: 'down' }, special: { regular: { 'dw-6x13|nickel': 120, 'dw-6x13|black': '' } } },
    { id: 'b', name: 'Example – Dealer', example: true, list: 'bill', disc: { type: 'amt', value: 10, dir: 'up' } },
    { id: 'c', name: '  ' },
  ],
};
const parsed = parseBackup(backup);
assert.equal(parsed.customers.length, 2); // the nameless one is dropped
assert.equal(parsed.customers[0].name, 'Patel Hardware');
assert.deepEqual(parsed.customers[0].disc, { type: 'pct', value: '5+2', up: false });
assert.deepEqual(parsed.customers[0].special, [{ list: 'regular', item: 'dw-6x13|nickel', paise: 12000 }]); // the empty one is dropped
assert.deepEqual(parsed.customers[1].disc, { type: 'amt', value: '10', up: true });
assert.equal(parsed.customers[1].example, true);
assert.equal(parsed.prices['dw-6x13|nickel|bill'], 14050);
assert.equal(parsed.step, 100);
assert.equal(parseBackup({ app: 'something else' }), null);
assert.equal(parseBackup(null), null);
assert.equal(parseBackup({ ...backup, lists: [] }), null);
assert.equal(parseBackup({ ...backup, customers: 'x' }), null);

// an estimate: made-up rates, in paise
const order = [{ qty: 7, rate: 10350 }, { qty: 3, rate: 9900 }, { qty: null, rate: 25000 }]; // the last line is one sum, like transport
assert.deepEqual(order.map(lineAmount), [72450, 29700, 25000]);
assert.deepEqual(estimateTotal(order), { sub: 127150, tax: 0, round: 50, total: 127200 }); // 1271.50 goes up to 1272
assert.deepEqual(estimateTotal(order, 18), { sub: 127150, tax: 22887, round: -37, total: 150000 }); // 1271.50 + 228.87 = 1500.37
assert.deepEqual(estimateTotal([]), { sub: 0, tax: 0, round: 0, total: 0 });
assert.equal(lineAmount({ qty: 4, rate: null }), 0); // a rate that is not set yet
assert.equal(lineAmount({ item: 'x', qty: 0, rate: 10500 }), 0); // a product whose boxes are not known yet is not a sum of its own
assert.equal(lineAmount({ qty: 12.345, rate: 8550 }), 105550); // KG of something typed by hand: 1055.4975 is whole paise
// an order in boxes, cartons or KG, in whole boxes (made-up sizes)
assert.deepEqual([[22, 'box'], [2.5, 'box'], [5, 'carton', 44], [2.5, 'carton', 34], [.1, 'carton', 24], [100, 'kg', .9], [.6, 'kg', .2], [.5, 'kg', 1.18], [5, 'carton', null], [5, 'kg', 0]].map(a => orderBoxes(...a)), [22, 0, 220, 85, 2, 111, 3, 0, 0, 0]);
for (let g = 500; g <= 2500; g += 5) for (let n = 1; n <= 60; n++) assert.equal(orderBoxes(Number((n * g / 1000).toFixed(3)), 'kg', g / 1000), n, `${n} boxes of ${g} g`); // the exact weight of n boxes is n boxes
assert.equal(inWords(0), 'Zero');
assert.equal(inWords(19), 'Nineteen');
assert.equal(inWords(40), 'Forty');
assert.equal(inWords(100), 'One Hundred');
assert.equal(inWords(1005), 'One Thousand Five');
assert.equal(inWords(125340), 'One Lakh Twenty Five Thousand Three Hundred Forty');
assert.equal(inWords(20000000), 'Two Crore');
assert.equal(inWords(123456789), 'Twelve Crore Thirty Four Lakh Fifty Six Thousand Seven Hundred Eighty Nine');

console.log('rate-logic: all checks passed');
