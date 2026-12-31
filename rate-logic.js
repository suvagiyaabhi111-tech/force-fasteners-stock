// How a customer's rate and an estimate are worked out, and how a Rate Book backup file is read. Pure functions, no page access,
// so they can be tested on their own (the same rules as the Rate Book app's lib/logic/rates.dart).
// Money is a whole number of paise, per box.
//
// 1. Start from the price in the customer's list. An item with no price there uses the first list's price, plus GST when the customer's list is one with GST in its prices.
// 2. A % discount comes off that price; "5+2" means 5% off, then 2% off that. A rupee discount takes that many rupees off every box.
// 3. A margin works the other way: a % or a rupee amount per box on top of the list price.
// 4. A special rate replaces all of that for one item.
// 5. The result is rounded to the step (1 rupee).

export const STEP = 100; // shortcut: the Rate Book lets the owner pick 1, 50, 100 or 500 paise; this app keeps 1 rupee until that is asked for

export const toPaise = rupees => Math.round(Number(rupees) * 100);

// What was typed, read: null = no discount or margin, { error: true } = not a valid number.
export function parseDisc({ type = 'pct', value = '', up = false } = {}) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (type === 'amt') {
    const n = Number(raw.replace(/[₹,\s]/g, ''));
    if (!raw.replace(/[₹,\s]/g, '') || !Number.isFinite(n) || n < 0) return { error: true };
    return n === 0 ? null : { isAmount: true, up, amount: toPaise(n) };
  }
  const parts = raw.replace(/%/g, '').split('+').map(s => s.trim());
  if (parts.some(s => !/^\d+(\.\d+)?$/.test(s))) return { error: true };
  const nums = parts.map(Number);
  if (nums.some(n => (up ? n > 1000 : n >= 100))) return { error: true };
  let factor = 1;
  for (const p of nums) factor *= up ? 1 + p / 100 : 1 - p / 100;
  return factor === 1 ? null : { isAmount: false, up, parts: nums, factor };
}

// Rounds paise to the step. Fixing to 6 decimals first keeps 140.4999999 from rounding down.
export function roundTo(paise, step = STEP) {
  const r = step < 1 ? 1 : step;
  return Math.round(Number((paise / r).toFixed(6))) * r;
}

// ctx = { firstList, price(itemId, listId) -> paise|null, special(vendorId, listId, itemId) -> paise|null, gst(listId) -> the percent of GST that is in that list's prices, 0 = none }
// cust = { id, disc: { type, value, up } } or null for the plain list price.
// basis: 'special' | 'none' (no price at all) | 'list' | 'pct' | 'amt'
export function rateInfo(ctx, cust, itemId, listId, step = STEP) {
  let list = ctx.price(itemId, listId), fallback = false;
  if (list == null && listId !== ctx.firstList) {
    const base = ctx.price(itemId, ctx.firstList), gst = ctx.gst?.(listId);
    list = gst ? gstOf(base, gst, step) : base;
    fallback = list != null;
  }
  const sp = cust ? ctx.special(cust.id, listId, itemId) : null;
  if (sp != null) return { rate: sp, list, basis: 'special', fallback };
  if (list == null) return { rate: null, list: null, basis: 'none', fallback: false };
  const d = cust ? parseDisc(cust.disc) : null;
  if (!d || d.error) return { rate: list, list, basis: 'list', fallback };
  const raw = d.isAmount ? (d.up ? list + d.amount : Math.min(Math.max(list - d.amount, 0), list)) : list * d.factor;
  return { rate: roundTo(raw, step), list, basis: d.isAmount ? 'amt' : 'pct', raw, disc: d, fallback };
}

// With GST on top, when the list adds GST (gst > 0), otherwise null.
export const gstOf = (rate, gst, step = STEP) => (!gst || rate == null ? null : roundTo(rate * (1 + gst / 100), step));

// How many whole boxes an order makes, 0 when it cannot be told. per = boxes in one carton, or KG in one box. KG is counted as in the stock: what does not fill a box is left out.
export function orderBoxes(n, unit, per) {
  if (unit === 'box') return Number.isInteger(n) ? n : 0;
  return per > 0 ? Math.floor((unit === 'kg' ? n / per : n * per) + 1e-9) : 0; // epsilon: 0.6 / 0.2 is 2.9999999999999996 in floating point
}

// An estimate: lines = [{ item, qty, rate }], gst = percent on top (0 = none). A line typed by hand (no item) without a quantity is one sum, like transport.
// The total goes to the whole rupee and shows the difference, like the firm's own bills.
export const lineAmount = l => Math.round((l.rate ?? 0) * (l.qty || (l.item ? 0 : 1)));
export function estimateTotal(lines, gst = 0) {
  const sub = lines.reduce((n, l) => n + lineAmount(l), 0), tax = Math.round(sub * gst / 100), total = roundTo(sub + tax);
  return { sub, tax, round: total - sub - tax, total };
}

// Whole rupees in words, the Indian way: 125340 -> "One Lakh Twenty Five Thousand Three Hundred Forty"
const ONES = 'Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' ');
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
export function inWords(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : '');
  const [unit, name] = [[1e7, 'Crore'], [1e5, 'Lakh'], [1e3, 'Thousand'], [100, 'Hundred']].find(([u]) => n >= u);
  return `${inWords(Math.floor(n / unit))} ${name}${n % unit ? ` ${inWords(n % unit)}` : ''}`;
}

// 14800 -> "148", 110500 -> "1,105", 13150 -> "131.50", 12500000 -> "1,25,000"
export function fmtNum(paise) {
  return new Intl.NumberFormat('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(paise / 100);
}
export const fmtRs = paise => (paise == null ? '—' : '₹' + fmtNum(paise));
// What goes in a price box: 13150 -> "131.5"
export const paiseForInput = paise => (paise == null ? '' : String(paise / 100));

// A number typed by a person ("₹ 1,250"): null when empty, NaN when it is not a number.
export function parseNum(text) {
  const t = String(text ?? '').replace(/[₹,\s]/g, '');
  return t ? Number(t) : null;
}

// 6x25 -> 6×25
export const fmtSize = size => String(size).replace(/x/gi, '×');

// "6 × 25", "6*25", "625"-less typing: separators between numbers become x, dots and spaces are ignored in words
const norm = s => String(s).toLowerCase().replace(/(\d)\s*[×*x\s]\s*(?=\d)/g, '$1x').replace(/\./g, '');
// Does the item match what was typed? Every word has to appear in "category size finish".
export function matches(item, query) {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = norm(`${item.cat} ${item.size} ${item.variant}`);
  return words.every(w => hay.includes(w));
}

// A Rate Book backup file (Settings > Save backup). Returns null when the file is something else.
// { customers: [{ name, phone, note, list, disc: { type, value, up }, special: [{ list, item, paise }], example }],
//   prices: { 'dw-6x13|nickel|regular': paise }, step }
export function parseBackup(json) {
  const j = json;
  if (!j || typeof j !== 'object' || j.app !== 'force-fastener-rates' || !j.settings || typeof j.settings !== 'object') return null;
  if (!Array.isArray(j.lists) || !j.lists.length || !Array.isArray(j.cats) || !Array.isArray(j.products) || !Array.isArray(j.customers)) return null;
  const rupees = v => { const n = Number(String(v ?? '').replace(/[₹,\s]/g, '')); return String(v ?? '').trim() !== '' && Number.isFinite(n) && n >= 0 ? toPaise(n) : null; };
  const prices = {};
  for (const p of j.products) {
    for (const [list, cells] of Object.entries(p?.price ?? {})) {
      for (const [variant, v] of Object.entries(cells ?? {})) {
        const paise = rupees(v);
        if (paise != null) prices[`${p.id}|${variant}|${list}`] = paise;
      }
    }
  }
  const customers = j.customers.filter(c => c && typeof c === 'object' && String(c.name ?? '').trim()).map(c => ({
    name: String(c.name).trim(),
    phone: String(c.phone ?? '').trim(),
    note: String(c.note ?? '').trim(),
    list: String(c.list ?? ''),
    disc: { type: c.disc?.type === 'amt' ? 'amt' : 'pct', value: c.disc?.value == null ? '' : String(c.disc.value), up: c.disc?.dir === 'up' },
    special: Object.entries(c.special ?? {}).flatMap(([list, row]) => Object.entries(row ?? {}).map(([item, v]) => ({ list, item, paise: rupees(v) })).filter(s => s.paise != null)),
    example: c.example === true,
  }));
  const step = Number(j.settings.rounding);
  return { customers, prices, step: Number.isFinite(step) && step > 0 ? Math.round(step * 100) : STEP };
}
