// Reads a sales or purchase bill (a PDF made by the billing software) and works out which stock sizes and how many boxes it means.
// Pure functions, no page access, so they can be tested on their own. The page (index.html) loads this file when the Bills tab is used.
// Nothing here talks to Supabase. The bill is only read in this browser.

export const FORCE_GSTIN = '24AALFF2913J1ZH';
const FORCE_NAME = /force\s*(fast|estim)/i; // FORCE FASTENERS, FORCE FASTNERS ESTIMATE, FORCE ESTIMET
const GSTIN = /\b\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]\b/;

const num = s => { const n = parseFloat(String(s).replace(/,/g, '')); return Number.isFinite(n) ? n : null; };
const clean = s => String(s).replace(/\s+/g, ' ').trim();
const cx = it => it.x + it.w / 2;

// ---------- PDF to text pieces ----------
// pdfjs is the pdf.js module (the page passes its own copy, the tests pass the one from npm).
// Returns one array per page, each piece is { s, x, y, w } with y measured from the top of the page.
export async function pdfPieces(pdfjs, data) {
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false, useSystemFonts: true, verbosity: 0 }).promise;
  const pages = [];
  try {
    for (let p = 1; p <= Math.min(doc.numPages, 6); p++) {
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      pages.push(tc.items.filter(it => typeof it.str === 'string' && it.str.trim()).map(it => ({ s: it.str.trim(), x: it.transform[4], y: vp.height - it.transform[5], w: it.width })));
    }
  } finally { doc.destroy?.(); }
  return pages;
}

// Join pieces of one row that were cut in the middle of a phrase (a gap of a few points or less)
function mergeClose(pieces) {
  const rows = clusterRows(pieces, 2);
  const out = [];
  for (const r of rows) {
    let cur = null;
    for (const it of r.items) {
      if (cur && it.x - (cur.x + cur.w) < 3.5 && it.x >= cur.x) { cur = { s: cur.s + (it.x - (cur.x + cur.w) > 1.2 ? ' ' : '') + it.s, x: cur.x, y: cur.y, w: it.x + it.w - cur.x }; }
      else { if (cur) out.push(cur); cur = { ...it }; }
    }
    if (cur) out.push(cur);
  }
  return out;
}

// Group pieces into rows by their height on the page
function clusterRows(pieces, tol = 3.5) {
  const sorted = [...pieces].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = [];
  for (const it of sorted) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(it.y - last.y) <= tol) { last.items.push(it); last.y = last.items.reduce((s, i) => s + i.y, 0) / last.items.length; }
    else rows.push({ y: it.y, items: [it] });
  }
  for (const r of rows) r.items.sort((a, b) => a.x - b.x);
  return rows;
}

// ---------- Header words and column roles ----------
const ROLE_WORDS = [
  ['sr', /^(sr\.?\s*no\.?|s\.?\s*no\.?|sl\.?\s*no\.?|sr)$/i],
  ['name', /^(product(\s*name)?|description(\s*of\s*goods)?|particulars|item(\s*name)?|goods)$/i],
  ['hsn', /^(hsn(\s*\/\s*sac)?|hsn\s*code|sac)$/i],
  ['qty', /^(qty\.?|quantity)$/i],
  ['unit', /^(unit|uom)$/i],
  ['rate', /^(rate|price)$/i],
  ['gst', /^((i|c|s)?gst\s*%?|tax\s*%|gst\s*rate)$/i],
  ['amount', /^(amount|amt\.?|total)$/i]
];
const roleOf = s => ROLE_WORDS.find(([, re]) => re.test(clean(s)))?.[0] ?? null;

// ---------- Parse the bill ----------
// pages: the result of pdfPieces()
export function parseBill(pages) {
  const warnings = [];
  const bill = { issuer: '', issuerGstin: '', party: '', partyGstin: '', partyAddress: [], invoiceNo: '', date: null, dateText: '', title: '', credit: false, direction: null, items: [], subTotal: null, grandTotal: null, linesTotal: null, totalCheck: 'none', warnings };
  if (!pages?.length || !pages[0].length) { warnings.push('noText'); return bill; }

  const first = mergeClose(pages[0]);
  const rows = clusterRows(first);

  // Table header row: the row with the most column words
  let head = null, headScore = 0;
  for (const r of rows) {
    const roles = new Set(r.items.map(i => roleOf(i.s)).filter(Boolean));
    if (roles.has('name') && roles.has('qty') && roles.size > headScore) { head = r; headScore = roles.size; }
  }
  if (!head) { warnings.push('noTable'); return bill; }
  const headY = head.y;

  // Top of the page: the issuer is the first line above the title
  const titleRow = rows.find(r => r.y < headY && r.items.some(i => /tax\s*invoice|credit\s*(memo|note)|debit\s*(memo|note)|invoice|estimate/i.test(i.s)));
  const titleY = titleRow?.y ?? headY;
  const above = rows.filter(r => r.y < titleY - 4);
  bill.issuer = clean(above[0]?.items.map(i => i.s).join(' ') ?? '');
  bill.title = clean(titleRow?.items.map(i => i.s).join(' ') ?? '');
  bill.credit = /credit\s*(memo|note)|sales?\s*return|purchase\s*return/i.test(bill.title);

  // Labelled values on the right: Invoice No., Date
  const labelValue = (re, maxX = Infinity) => {
    const lab = first.find(i => re.test(clean(i.s)) && i.y < headY);
    if (!lab) return '';
    const vals = first.filter(i => Math.abs(i.y - lab.y) <= 3.5 && i.x > lab.x + lab.w + 1 && i.x < maxX && clean(i.s) !== ':').sort((a, b) => a.x - b.x);
    return clean(vals.map(v => v.s).join(' ')).replace(/^:\s*/, '');
  };
  const invLabel = first.find(i => /^invoice\s*no/i.test(clean(i.s)) && i.y < headY);
  const rightX = invLabel ? invLabel.x - 4 : Infinity;
  bill.invoiceNo = labelValue(/^invoice\s*no\.?/i);
  bill.dateText = labelValue(/^date\.?$/i);
  bill.date = parseDate(bill.dateText);

  // Party block on the left: the "M/s." label, then the name and address lines to its right
  const msLabel = first.find(i => /^m\s*\/\s*s\.?\s*:?$/i.test(clean(i.s)) && i.y < headY);
  if (msLabel) {
    const startX = msLabel.x + msLabel.w;
    const partyRows = rows.filter(r => r.y >= msLabel.y - 3 && r.y < headY - 3);
    const lines = [];
    let nameX = null;
    for (const r of partyRows) {
      const left = r.items.filter(i => i.x < rightX && i !== msLabel);
      const mine = left.filter(i => i.x >= startX - 2 && clean(i.s) !== ':');
      if (!mine.length) continue;
      if (nameX == null) nameX = mine[0].x;
      if (left[0].x < nameX - 8) continue; // a row that starts with a label ("Mob.", "GSTIN No.", "Place of Supply") is not part of the address
      lines.push(clean(mine.map(i => i.s).join(' ')));
    }
    bill.party = lines[0] ?? '';
    bill.partyAddress = lines.slice(1);
  }

  // GSTINs: the first one above the table belongs to the party, the one below to the issuer
  const gstAbove = first.find(i => i.y < headY && GSTIN.test(i.s));
  bill.partyGstin = gstAbove ? gstAbove.s.match(GSTIN)[0] : '';
  const gstBelow = first.find(i => i.y > headY && GSTIN.test(i.s));
  bill.issuerGstin = gstBelow ? gstBelow.s.match(GSTIN)[0] : '';

  // Item rows from every page
  let carry = null;
  pages.forEach((pg, pi) => {
    const items = pi === 0 ? first : mergeClose(pg);
    const pr = clusterRows(items);
    const h = pi === 0 ? head : pr.find(r => { const roles = new Set(r.items.map(i => roleOf(i.s)).filter(Boolean)); return roles.has('name') && roles.has('qty'); });
    if (!h) return;
    const read = readTable(pr, h);
    for (const it of read.items) {
      if (it.cont && carry) { carry.desc = clean(carry.desc + ' ' + it.desc); continue; }
      if (!it.cont) { carry = it; bill.items.push(it); }
    }
    if (read.subTotal != null) bill.subTotal = read.subTotal;
    if (read.grandTotal != null) bill.grandTotal = read.grandTotal;
  });
  if (!bill.items.length) warnings.push('noLines');

  bill.linesTotal = Math.round(bill.items.reduce((s, i) => s + (i.amount ?? 0), 0) * 100) / 100;
  if (bill.subTotal != null && bill.items.length) bill.totalCheck = Math.abs(bill.linesTotal - bill.subTotal) < 0.5 ? 'ok' : 'diff';

  bill.direction = directionOf(bill);
  return bill;
}

// Read the item rows that sit under one table header row
function readTable(rows, head) {
  const cols = [];
  for (const i of head.items) { const role = roleOf(i.s); if (role) cols.push({ role, cx: cx(i), x: i.x }); }
  const sr = cols.find(c => c.role === 'sr');
  const dataCols = cols.filter(c => !['sr', 'name'].includes(c.role));
  const nameRight = Math.min(...dataCols.map(c => c.x)) - 2;
  const stop = /^(sub\s*total|total\s*gst|bank\s*name|taxable\s*amount|terms|gstin\s*no|msme|grand\s*total|round\s*off|previous\s*balance)/i;
  const out = { items: [], subTotal: null, grandTotal: null };

  // Footer values: Sub Total and Grand Total sit in the amount column, on the row of their label
  const body = rows.filter(r => r.y > head.y + 5);
  const labelNum = re => {
    for (const r of body) {
      const lab = r.items.find(i => re.test(clean(i.s)));
      if (lab) { const v = r.items.filter(i => i.x > lab.x + lab.w).map(i => num(i.s)).filter(n => n != null).pop(); if (v != null) return v; }
    }
    return null;
  };
  out.subTotal = labelNum(/^sub\s*total/i);
  out.grandTotal = labelNum(/^grand\s*total/i);

  for (const r of body) {
    const firstTok = r.items[0];
    if (!firstTok) continue;
    if (r.items.some(i => stop.test(clean(i.s))) && !(sr && Math.abs(cx(firstTok) - sr.cx) <= 30 && /^\d{1,3}$/.test(firstTok.s))) { if (out.items.length) break; else continue; }
    const hasSr = sr ? Math.abs(cx(firstTok) - sr.cx) <= 30 && /^\d{1,3}$/.test(firstTok.s) : /^\d{1,3}$/.test(firstTok.s) && r.items.length > 2;
    const rest = hasSr ? r.items.slice(1) : r.items;
    const nameToks = rest.filter(i => i.x < nameRight);
    const numToks = rest.filter(i => i.x >= nameRight);
    if (!hasSr) {
      // a wrapped second line of the product name: text only, in the name column
      if (nameToks.length && !numToks.length && out.items.length) out.items.push({ cont: true, desc: clean(nameToks.map(i => i.s).join(' ')) });
      continue;
    }
    const item = { sr: Number(firstTok.s), desc: clean(nameToks.map(i => i.s).join(' ')), hsn: '', qty: null, unit: '', rate: null, gst: null, amount: null };
    for (const t of numToks) {
      let best = null, bd = Infinity;
      for (const c of dataCols) { const d = Math.abs(cx(t) - c.cx); if (d < bd) { bd = d; best = c; } }
      if (!best) continue;
      if (best.role === 'hsn') item.hsn = t.s;
      else if (best.role === 'qty') item.qty = num(t.s);
      else if (best.role === 'unit') item.unit = clean(t.s).toUpperCase();
      else if (best.role === 'rate') item.rate = num(t.s);
      else if (best.role === 'gst') item.gst = num(t.s);
      else if (best.role === 'amount') item.amount = num(t.s);
    }
    if (item.desc) out.items.push(item);
  }
  return out;
}

export function parseDate(text) {
  const m = String(text).match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
  if (!m) return null;
  let [, d, mo, y] = m.map(Number);
  if (y < 100) y += 2000;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// Sale when Force Fasteners (or its estimate book) issued the bill, purchase when Force Fasteners is the party. A credit note turns it around.
export function directionOf(b) {
  const issuerForce = FORCE_NAME.test(b.issuer) || b.issuerGstin === FORCE_GSTIN;
  const partyForce = FORCE_NAME.test(b.party) || b.partyGstin === FORCE_GSTIN;
  let dir = null;
  if (issuerForce && !partyForce) dir = 'sale';
  else if (partyForce && !issuerForce) dir = 'purchase';
  if (dir && b.credit) dir = dir === 'sale' ? 'purchase' : 'sale';
  return dir;
}

// ---------- Names ----------
export function cleanPartyName(s) {
  let n = clean(s).replace(/^(m\s*\/\s*s\.?|messrs\.?|ms\.?)\s+/i, '').trim();
  if (n && n === n.toUpperCase()) n = n.toLowerCase().replace(/(^|[\s(&.\/-])([a-z])/g, (_, p, c) => p + c.toUpperCase());
  return n;
}
export const partyKey = s => cleanPartyName(s).toLowerCase().replace(/\b(pvt|private|ltd|limited|llp|co|company)\b\.?/g, '').replace(/[^a-z0-9]+/g, '');
export function sameParty(a, b) {
  const x = partyKey(a), y = partyKey(b);
  return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 6 && (x.includes(y) || y.includes(x))));
}
// "INDORE - 452002" -> "Indore"
export function guessCity(addressLines) {
  for (const l of [...addressLines].reverse()) {
    const m = clean(l).match(/^([A-Za-z][A-Za-z .]{2,30}?)\s*[-–,]?\s*\d{6}$/) || clean(l).match(/^([A-Za-z][A-Za-z .]{2,30})$/);
    if (m) return cleanPartyName(m[1]);
  }
  return '';
}
export const billKey = b => [b.direction, clean(b.issuer).toUpperCase(), clean(b.invoiceNo).toUpperCase(), b.date ?? ''].join('|');

// ---------- Product text to a stock size ----------
const sizeKey = s => String(s).toLowerCase().replace(/\s+/g, '').replace(/[*×]/g, 'x').replace(/(\d)\.0+(?=x|$)/g, '$1').replace(/\bx0+(?=\d)/g, 'x');
const FIN = [['Nickel', /\bnick?e?l(e)?\b|\bnikle\b|\bnickle\b/i], ['Black', /\bblack\b|\bblk\b/i], ['Antique', /\bantiq(ue)?\b|\bantic\b/i]];

// What the product text says: size like 6x19, pieces per box in brackets, category, finish
export function describeProduct(text) {
  const t = String(text).toUpperCase();
  const m = t.match(/(\d+(?:\.\d+)?)\s*(?:X|\*|×)\s*(\d+(?:\.\d+)?)/);
  const size = m ? sizeKey(`${m[1]}x${m[2]}`) : null;
  const p = [...t.matchAll(/\(\s*(\d{2,5})\s*\)/g)].pop();
  let category = null;
  if (/CHIP\s*BOARD|CHIPBOARD|\bCBS\b|\bC\/B\b/.test(t)) category = 'CHIP BOARD';
  else if (/DRY\s*WALL|DRYWALL|\bDW\b|\bD\/W\b/.test(t)) category = 'DRY WALL';
  else if (/\bSDS\b|SELF\s*DRILL/.test(t)) category = /HEX/.test(t) ? 'SDS HEX' : /TRUSS|TRUSH|\bTRUS\b/.test(t) ? 'SDS TRUSH' : /\bPAN\b/.test(t) ? 'SDS PAN PHILIPS' : /CSK|COUNTER/.test(t) ? 'SDS CSK' : 'SDS';
  const finish = FIN.find(([, re]) => re.test(String(text)))?.[0] ?? null;
  const raw = /\b(RAW|PLAIN|ZINC|WHITE)\b/.test(t);
  return { size, pieces: p ? Number(p[1]) : null, category, finish, raw };
}

// ---------- Products that are not in the six built-in screw categories (carriage bolts and so on) ----------
// They are added from a bill with a category of the owner's own. Their bill text is matched by words, so a typo in the bill
// ("CARRIGE BOLT") still finds "Carriage bolt": vowels and doubled letters are left out before comparing.
const BUILT_IN = new Set(['CHIP BOARD', 'DRY WALL', 'SDS CSK', 'SDS TRUSH', 'SDS PAN PHILIPS', 'SDS HEX']);
const NOISE = new Set(['BOX', 'BOXES', 'PCS', 'PC', 'NOS', 'NO', 'KG', 'KGS', 'CARTON', 'CTN', 'OF', 'THE', 'AND', 'WITH', 'X', 'INCH', 'IN', 'MM']);
const FIN_WORDS = /\b(NICKEL|NICKLE|NIKLE|NICKL|NICK|BLACK|BLK|ANTIQUE|ANTIQ|ANTIC|ZINC|RAW|PLAIN|WHITE)\b/g;
const nums = n => (String(n).match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
const productWords = text => String(text).toUpperCase().replace(/\([^)]*\)/g, ' ').replace(FIN_WORDS, ' ').replace(/[^A-Z]+/g, ' ').trim().split(' ').filter(w => w.length > 1 && !NOISE.has(w));
const skeleton = w => w.replace(/[AEIOU]/g, '').replace(/(.)\1+/g, '$1');
const skeletonOf = text => productWords(text).map(skeleton).join('');
// The measure of a product: 8x100, or 2 inch ("2''"), or a lone number
function measureOf(text) {
  const t = String(text).toUpperCase().replace(/\([^)]*\)/g, ' ');
  const wl = t.match(/(\d+(?:\.\d+)?)\s*(?:X|\*|×)\s*(\d+(?:\.\d+)?)/);
  if (wl) return { nums: [Number(wl[1]), Number(wl[2])], inch: false };
  const inch = [...t.matchAll(/(\d+(?:\.\d+)?)\s*(?:''|"|”|“|’’|‘‘|INCH\b|IN\b)/g)].map(m => Number(m[1]));
  if (inch.length) return { nums: inch, inch: true };
  const all = nums(t);
  return { nums: all.length === 1 ? all : [], inch: false };
}
function matchCustom(text, d, sizes) {
  const own = sizes.filter(s => !BUILT_IN.has(s.category));
  const sk = skeletonOf(text);
  if (!own.length || !sk) return null;
  const cats = own.filter(s => { const ck = skeletonOf(s.category); return ck && sk.includes(ck); });
  if (!cats.length) return null;
  const mine = measureOf(text).nums.join('x');
  const notes = [];
  let c = cats.filter(s => mine && nums(s.name).join('x') === mine);
  if (!c.length) return { ...d, status: 'none', candidates: [], pick: null, notes };
  if (d.finish && c.some(s => s.finish)) {
    const f = c.filter(s => s.finish === d.finish);
    if (f.length) c = f;
  } else if (c.length > 1 && c.every(s => s.finish)) notes.push(d.raw ? 'rawFinish' : 'noFinish');
  if (d.pieces) {
    const byP = c.filter(s => s.pieces === d.pieces);
    if (byP.length) c = byP; else notes.push('piecesDiffer');
  }
  const ids = c.map(s => s.id);
  if (c.length > 1) {
    if (!notes.includes('rawFinish') && !notes.includes('noFinish')) notes.push('several');
    return { ...d, status: 'pick', candidates: ids, pick: null, notes };
  }
  // Sure only when the bill text is the category and nothing else (the product name is the whole of the words)
  const whole = skeletonOf(c[0].category) === sk;
  if (!whole) notes.push('check');
  return { ...d, status: notes.length ? 'check' : 'exact', candidates: ids, pick: ids[0], notes };
}

// What to suggest when the owner adds a product from a bill to the stock list: { category, finish, name, pieces }.
// category is a stock key for a built-in category, or the product words ("CARRIGE BOLT") for a new one.
export function guessNewSize(text, sizes = []) {
  const d = describeProduct(text), sk = skeletonOf(text);
  const own = sizes.find(s => !BUILT_IN.has(s.category) && sk && sk.includes(skeletonOf(s.category) || '\u0000'));
  const category = d.category && d.category !== 'SDS' ? d.category : own ? own.category : productWords(text).join(' ');
  const m = measureOf(text);
  const name = d.size ? d.size : m.inch && m.nums.length === 1 ? `${m.nums[0]}"` : '';
  return { category, finish: d.finish ?? '', name, pieces: d.pieces };
}

// sizes: the stock list [{ id, category, name, finish, pieces, ... }].
// status: exact (one size, sure), check (one size, but look at it), pick (several fit, choose), none (not in the stock list).
export function matchProduct(text, sizes) {
  const d = describeProduct(text);
  const notes = [];
  const own = matchCustom(text, d, sizes);
  if (own) return own;
  if (!d.size) return { ...d, status: 'none', candidates: [], pick: null, notes };
  let c = sizes.filter(s => sizeKey(s.name) === d.size);
  if (d.category === 'SDS') c = c.filter(s => s.category.startsWith('SDS'));
  else if (d.category) c = c.filter(s => s.category === d.category);
  else if (c.length) notes.push('noCategory');
  if (d.pieces && c.length) {
    const byP = c.filter(s => s.pieces === d.pieces);
    if (byP.length) c = byP; else notes.push('piecesDiffer');
  }
  if (d.finish && c.some(s => s.finish)) {
    const f = c.filter(s => s.finish === d.finish);
    if (f.length) c = f;
  } else if (c.length > 1 && c.every(s => s.finish)) notes.push(d.raw ? 'rawFinish' : 'noFinish');
  if (!c.length) return { ...d, status: 'none', candidates: [], pick: null, notes };
  const ids = c.map(s => s.id);
  if (c.length > 1) {
    // Several finishes of one size: keep a note why, the user chooses
    if (!notes.includes('rawFinish') && !notes.includes('noFinish')) notes.push('several');
    return { ...d, status: 'pick', candidates: ids, pick: null, notes };
  }
  const sure = !notes.length;
  return { ...d, status: sure ? 'exact' : 'check', candidates: ids, pick: ids[0], notes };
}

// ---------- Quantity to boxes ----------
export function unitKind(unit) {
  const u = clean(unit).toUpperCase().replace(/\./g, '');
  if (!u) return '';
  if (/^(BOX|BOXES|BX|BXS|BOXE)$/.test(u)) return 'box';
  if (/^(CTN|CTNS|CARTON|CARTONS|CARTOON|CARTOONS|CRT|CASE|CASES)$/.test(u)) return 'carton';
  if (/^(KG|KGS|KILO|KILOS|KGM|KILOGRAM|KILOGRAMS)$/.test(u)) return 'kg';
  if (/^(NOS|NO|PCS|PC|PIECE|PIECES|NUMBERS)$/.test(u)) return 'pcs';
  return 'other';
}

// How many whole boxes a bill quantity is, for a size. Same rule as the Calculator: KG goes by the box weight and only whole boxes count.
export function toBoxes(qty, kind, size) {
  const q = Number(qty);
  if (!(q > 0) || !size) return { boxes: 0, extra: 0, note: null };
  if (kind === 'carton') return { boxes: Math.floor(q + 1e-9) * size.boxesPerCartoon, extra: 0, note: null };
  if (kind === 'kg') {
    if (!(size.boxWeightKg > 0)) return { boxes: 0, extra: 0, note: 'noWeight' };
    const boxes = Math.floor(q / size.boxWeightKg + 1e-9);
    return { boxes, extra: Math.round((q - boxes * size.boxWeightKg) * 1000) / 1000, note: null };
  }
  if (kind === 'pcs') {
    const boxes = Math.floor(q / size.pieces + 1e-9);
    return { boxes, extra: Math.round(q - boxes * size.pieces), note: null };
  }
  // box, or no unit on the bill (taken as boxes)
  const whole = Math.floor(q + 1e-9);
  return { boxes: whole, extra: 0, note: whole !== q ? 'notWhole' : null };
}
