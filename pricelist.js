// The printed price list: the owner's chosen five-page A4 design, drawn as SVG so it prints sharp.
// Every position, size and colour comes from the chosen PDF's own layout (A4 in points, y counted from the bottom).
// This file holds no prices. pages() gets the rows ready to print: { fin: ['Nickel', 'Black', 'Antique'], dw: [[size, pieces, one rate for each of fin]], csk: [[size, pieces, rate]], ... }
// A kind with no rows is left out, with its page and its tile on the cover, so a list for one customer can hold only what they buy.
// Kinds without a page in the chosen design (S.S. and self tapping) come as more: [{ name, vars: ['CSK', 'PAN'], rows: [[size, pieces, rate, rate]] }] and use the same table style.
// name = the customer on the cover, lang = 'en' or 'gu' for the labels (product and brand names stay in English).
// incl = the words "All rates include GST" on a list with GST in its rates: on the cover and at the top of every page with rates. Without it the pages are exactly the chosen design.
// estimatePages() at the end draws an estimate on the same paper.

const W = 595.276, H = 841.89, M = 34, CW = W - 2 * M;
const NAVY = '#0E2A57', NAVY_DK = '#0B2150', GOLD = '#BE9640', GOLD_LT = '#E6D4A3', GOLD_DK = '#8F6A2B', INK = '#1B2A41', MUTE = '#55647C', CREAM = '#FCF8EC';
// The two chosen versions: ivory pages and white pages
export const LOOKS = {
  ivory: { bg: '#FAF4E3', head: '#F1E6C8', stage: '#F0E5C6', zebra: '#F3F0E7', hair: '#E2D8BF', rateA: '#F7EBC6', rateB: '#F0E0AE' },
  white: { bg: '#FFFFFF', head: '#EDF0F6', stage: '#E9EDF4', zebra: '#F4F6FA', hair: '#D8DFEA', rateA: CREAM, rateB: '#F7F0DA' },
};
const PRAVIN = ['Pravin Patel', '+91 97120 90645'], ASHISH = ['Ashish Patel', '+91 90990 24756']; // Pravin first, always
const FONTS = `Montserrat, 'Noto Sans Gujarati', sans-serif`;
const WORDS = {
  en: { title: 'PRICE LIST', size: 'SIZE', pcs: 'PIECES', rate: 'RATE', byFinish: 'RATE BY FINISH', to: 'PREPARED FOR', page: 'PAGE',
    estimate: 'ESTIMATE', notBill: 'NOT A TAX INVOICE', date: 'DATE', sr: 'SR', item: 'PRODUCT', order: 'ORDER', pcsBox: 'PCS / BOX', boxes: 'BOXES', amount: 'AMOUNT', total: 'TOTAL', grand: 'GRAND TOTAL', words: 'AMOUNT IN WORDS', more: 'Continued on the next page' },
  gu: { title: 'ભાવ લિસ્ટ', size: 'સાઇઝ', pcs: 'પીસ', rate: 'ભાવ', byFinish: 'ફિનિશ પ્રમાણે ભાવ', to: 'આ પાર્ટી માટે', page: 'પેજ',
    estimate: 'એસ્ટિમેટ', notBill: 'આ પાકું બિલ નથી', date: 'તારીખ', sr: 'નં.', item: 'પ્રોડક્ટ', order: 'ઓર્ડર', pcsBox: 'પીસ / બોક્સ', boxes: 'બોક્સ', amount: 'રકમ', total: 'કુલ', grand: 'કુલ રકમ', more: 'બાકીનું પછીના પેજ પર' },
};
const isGu = s => /[\u0A80-\u0AFF]/.test(s);
const REG = 400, MED = 500, SEMI = 600, BOLD = 700, XBOLD = 800;

// Photos cut from the chosen price list, with their soft shadow baked in. ar = width / height of the product itself, px and py = the shadow's margin.
const IMG = {
  logo: ['logo-icon', .7, 0, 0], five: ['five-screws', 1.72333, .05812, .09239], chip: ['chip-hero', 3.79107, .03868, .1206],
  nickel: ['fin-nickel', .7087, .13288, .10208], black: ['fin-black', .71957, .1314, .10208], antique: ['fin-antique', .7087, .13288, .10208],
  csk: ['sds-csk', 2.39333, 0, 0], truss: ['sds-truss', 1.73333, 0, 0], pan: ['sds-pan', 2.55333, 0, 0], hex: ['sds-hex', 3.18667, 0, 0],
};
const CHIP_LOWER = [.1041, .5506, .0018]; // the lower left screw inside chip-hero, for the length line

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n = v => Math.round(v * 100) / 100;
const pen = document.createElement('canvas').getContext('2d');
// Gujarati letters join, so they get no letter spacing, and the font has no weight above 600
const wide = (s, weight, size, sp = 0) => { const gu = isGu(s); pen.font = `${gu ? Math.min(weight, SEMI) : weight} 100px ${FONTS}`; return pen.measureText(s).width * size / 100 + (gu ? 0 : sp * Math.max(0, s.length - 1)); };
const fit = (s, weight, size, max, sp = 0, least = 5) => { while (size > least && wide(s, weight, size, sp) > max) size -= .25; return size; };
const wrap = (s, weight, size, max) => { const lines = ['']; for (const word of s.split(' ')) { const l = `${lines.at(-1)} ${word}`.trim(); if (wide(l, weight, size) > max) lines.push(word); else lines[lines.length - 1] = l; } return lines; };

let out, T, L, id, page, count, parts; // the page being drawn, its look and labels, a prefix that keeps gradient names unique, its number, how many there are, and the product pages in this list
const put = s => { out += s; };
const shown = (s, size) => isGu(s) && size < 12 ? size * 1.35 : size; // the small labels are capitals in English; Gujarati needs more height to read as well
const text = (s, x, y, weight, size, fill = NAVY, align = 'l', sp = 0) => {
  size = shown(s, size);
  if (isGu(s)) { sp = 0; weight = Math.min(weight, SEMI); }
  const w = wide(s, weight, size, sp);
  if (align !== 'l') x -= align === 'c' ? w / 2 : w;
  put(`<text x="${n(x)}" y="${n(H - y)}" font-weight="${weight}" font-size="${n(size)}" fill="${fill}"${sp ? ` letter-spacing="${sp}"` : ''} xml:space="preserve">${esc(s)}</text>`);
  return w;
};
const rect = (x, y, w, h, fill, extra = '') => put(`<rect x="${n(x)}" y="${n(H - y - h)}" width="${n(w)}" height="${n(h)}" fill="${fill}" ${extra}/>`);
const line = (x0, y0, x1, y1, stroke, w, extra = '') => put(`<path d="M${n(x0)} ${n(H - y0)}L${n(x1)} ${n(H - y1)}" stroke="${stroke}" stroke-width="${w}" fill="none" ${extra}/>`);
const path = (pts, attrs, close = true) => put(`<path d="M${pts.map(([x, y]) => `${n(x)} ${n(H - y)}`).join('L')}${close ? 'Z' : ''}" ${attrs}/>`);
const poly = (pts, fill) => path(pts, `fill="${fill}"`);
const image = (name, x, y, h) => {
  const [file, ar, px, py] = IMG[name], w = h * ar, fw = w / (1 - 2 * px), fh = h / (1 - 2 * py);
  put(`<image href="img/${file}.webp" x="${n(x - (fw - w) / 2)}" y="${n(H - y - h - (fh - h) / 2)}" width="${n(fw)}" height="${n(fh)}" preserveAspectRatio="none"/>`);
  return w;
};
const grad = (key, a, b) => put(`<linearGradient id="${id}${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`);
const shadow = (x, y, w, h, layers, spread, alpha) => { for (let i = 0; i < layers; i++) { const g = i * spread; rect(x - g + 1, y - g - 1.5, w + 2 * g, h + 2 * g, NAVY, `opacity="${alpha}"`); } };
const phone = ([name, num], x, y, weight, size) => { put(`<a href="tel:${num.replace(/ /g, '')}">`); text(`${name}  ${num}`, x, y, weight, size, '#fff'); put('</a>'); };
const twoPhones = (y, weight, size, gap) => {
  const a = wide(PRAVIN.join('  '), weight, size), b = wide(ASHISH.join('  '), weight, size), x = W / 2 - (a + b + gap) / 2;
  phone(PRAVIN, x, y, weight, size); phone(ASHISH, x + a + gap, y, weight, size);
};
const QUALITY = 'PREMIUM QUALITY   •   STRONG GRIP   •   HIGH PERFORMANCE';

function header(title, sub, strap = QUALITY, sp = 1.7) {
  const b = H - 100;
  grad('head', T.bg, T.head);
  rect(0, b, W, 100, `url(#${id}head)`);
  poly([[W - 170, b], [W, b + 24], [W, b - 40], [W - 170, b - 40]], T.bg);
  path([[0, b], [W - 170, b], [W, b + 24]], `stroke="${GOLD}" stroke-width="2.4" fill="none"`, false);
  path([[0, b - 6], [W - 176, b - 6], [W, b + 16]], `stroke="${GOLD}" stroke-width=".7" stroke-opacity=".7" fill="none"`, false);
  rect(0, b - 1.2, 22, 3.6, NAVY);
  const tx = M + image('logo', M, H - 84, 60) + 12;
  const right = tx + text('FORCE FASTENERS', tx, H - 50, XBOLD, 17, NAVY, 'l', .3);
  text('STRENGTH IN EVERY TURN', tx, H - 65, SEMI, 6.6, GOLD_DK, 'l', 1.5);
  let size = 26;
  while (wide(title, XBOLD, size) > W - M - right - 22 && size > 18) size -= .5;
  text(title, W - M, H - 52, XBOLD, size, NAVY, 'r');
  text(sub, W - M, H - 68, SEMI, 7.4, GOLD_DK, 'r', 2);
  if (!L.incl) text(strap, W / 2, b - 20, SEMI, 7, GOLD_DK, 'c', sp);
  else { // the usual line, then what the rates include, in the darker colour
    const gap = 26, a = wide(strap, SEMI, 7, sp), size = shown(L.incl, 7.6), x = W / 2 - (a + gap + wide(L.incl, XBOLD, size, 1.2)) / 2;
    text(strap, x, b - 20, SEMI, 7, GOLD_DK, 'l', sp); text('•', x + a + gap / 2, b - 20, SEMI, 7, GOLD_DK, 'c'); text(L.incl, x + a + gap, b - 20, XBOLD, 7.6, NAVY, 'l', 1.2);
  }
  return b;
}
function footer() {
  rect(0, 0, W, 26, NAVY_DK); rect(0, 26, W, 2.2, GOLD);
  text('FORCE FASTENERS', M, 9.5, BOLD, 6.8, '#fff', 'l', .9);
  twoPhones(9.5, MED, 7, 20);
  text(`${page} / ${count}`, W - M, 9.5, SEMI, 7, GOLD_LT, 'r');
}
function tab(label, x, y, size = 10.2) {
  const h = 21, w = wide(label, XBOLD, size, .6) + 28;
  poly([[x, y], [x + w, y], [x + w - 8, y + h], [x, y + h]], CREAM);
  rect(x, y, 4.5, h, GOLD);
  path([[x, y + h], [x + w - 8, y + h], [x + w, y]], `stroke="${GOLD_LT}" stroke-width=".6" fill="none"`, false);
  text(label, x + 14, y + 7, XBOLD, size, NAVY, 'l', .6);
}
// room = the height left for the rows; more rows than the design had make every row a little lower
function table(x, y, widths, head, rows, { rowH, headH, fs, headFs, room, over }) {
  const tw = widths.reduce((a, b) => a + b, 0);
  if (over) {
    const sx = x + widths[0] + widths[1], sw = tw - widths[0] - widths[1], by = y - 14.4;
    text(over, sx + sw / 2, y - 10.5, SEMI, 6.4, GOLD_DK, 'c', 1.9);
    path([[sx + 3, by + 3.4], [sx + 3, by], [sx + sw - 3, by], [sx + sw - 3, by + 3.4]], `stroke="${GOLD}" fill="none"`, false);
    y -= 16;
  }
  const top = y;
  rect(x, y - headH, tw, headH, NAVY_DK);
  let cx = x;
  head.forEach((h, i) => { text(h, cx + widths[i] / 2, y - headH / 2 - headFs * .36, BOLD, headFs, '#fff', 'c', 1); cx += widths[i]; });
  y -= headH;
  const h = Math.min(rowH, room / Math.max(rows.length, 1)), size = Math.min(fs, h * .62), from = y;
  rows.forEach((r, k) => {
    cx = x;
    r.forEach((v, i) => {
      rect(cx, y - h, widths[i], h, i > 1 ? (k % 2 ? T.rateB : T.rateA) : k % 2 ? T.zebra : '#fff');
      text(v, cx + widths[i] / 2, y - h / 2 - size * .36, i === 1 ? REG : BOLD, size, i === 1 ? MUTE : NAVY, 'c');
      cx += widths[i];
    });
    y -= h;
    const next = rows[k + 1];
    if (next) next[0].split('×')[0] === r[0].split('×')[0] ? line(x, y, x + tw, y, T.hair, .4) : line(x, y, x + tw, y, GOLD, 1.1);
  });
  rect(x, from - 1.6, tw, 1.6, GOLD);
  cx = x;
  widths.slice(0, -1).forEach(w => { cx += w; line(cx, from, cx, y, T.hair, .4); });
  rect(x, y, tw, top - y, 'none', `stroke="${NAVY_DK}" stroke-width=".9"`);
  return y;
}
function stage(x, y, w, h) {
  shadow(x, y, w, h, 4, 1, .035);
  grad('stage', '#FFFFFF', T.stage);
  rect(x, y, w, h, `url(#${id}stage)`, `rx="8" stroke="${GOLD_LT}" stroke-width=".8"`);
  rect(x + 14, y + h - 2.4, 48, 2.4, GOLD);
}
function lockup(y, size) {
  text('FORCE FASTENERS', W / 2, y, XBOLD, size, NAVY, 'c', .6);
  y -= 24;
  const w = text('STRENGTH IN EVERY TURN', W / 2, y, SEMI, 11, GOLD_DK, 'c', 2.4);
  line(W / 2 - w / 2 - 78, y + 4, W / 2 - w / 2 - 12, y + 4, GOLD, 1);
  line(W / 2 + w / 2 + 12, y + 4, W / 2 + w / 2 + 78, y + 4, GOLD, 1);
  return y;
}
function ghostScrew(cx, top) {
  const L = 250, hw = 34, sx = 5.5, th = 3.08, hh = 10.2, end = top - L + 17.6, pitch = 13;
  const left = [[cx - sx, top - hh]], right = [[cx + sx, top - hh]];
  for (let y = top - hh; y - pitch > end; y -= pitch) {
    left.push([cx - sx - th, y - pitch * .35], [cx - sx, y - pitch]);
    right.push([cx + sx + th, y - pitch * .65], [cx + sx, y - pitch]);
  }
  put(`<g stroke="${GOLD}" stroke-opacity=".38" stroke-width=".8" stroke-linejoin="round" fill="none">`);
  path([[cx - sx, top - hh], [cx - hw / 2, top], [cx + hw / 2, top], [cx + sx, top - hh]], '', false);
  path([[cx - hw * .38, top - hh * .25], [cx + hw * .38, top - hh * .25]], '', false);
  path([...left, [cx, top - L], ...right.reverse()], '', false);
  put('</g>');
}
function frame(haloY, r) {
  put(`<radialGradient id="${id}halo"><stop offset="0" stop-color="#F2E6C4"/><stop offset="1" stop-color="${T.bg}"/></radialGradient><circle cx="${n(W / 2)}" cy="${n(H - haloY)}" r="${r}" fill="url(#${id}halo)"/>`);
  let grid = '';
  for (let x = 24; x <= W - 24; x += 24) grid += `M${n(x)} 24V${n(H - 24)}`;
  for (let y = 24; y <= H - 24; y += 24) grid += `M24 ${n(H - y)}H${n(W - 24)}`;
  put(`<path d="${grid}" stroke="${NAVY}" stroke-opacity=".045" stroke-width=".4"/>`);
  for (const [d, w, c] of [[160, 16, GOLD_LT], [138, 6, GOLD], [126, 3, NAVY], [116, 1.2, GOLD]]) {
    poly([[0, H - d], [0, H - d + w], [d - w, H], [d, H]], c);
    poly([[W, d], [W, d - w], [W - d + w, 0], [W - d, 0]], c);
  }
  ghostScrew(54, H - 300); ghostScrew(W - 54, H - 360);
  rect(24, 24, W - 48, H - 48, 'none', `stroke="${GOLD}" stroke-width=".9"`);
  for (const [x, y, dx, dy] of [[24, 24, 1, 1], [W - 24, 24, -1, 1], [24, H - 24, 1, -1], [W - 24, H - 24, -1, -1]]) path([[x + dx * 32, y], [x, y], [x, y + dy * 32]], `stroke="${NAVY}" stroke-width="2.8" fill="none"`, false);
}
function fiveScrews(y, h, reach) {
  const w = h * IMG.five[1];
  put(`<ellipse cx="${n(W / 2)}" cy="${n(H - y + 1)}" rx="${n(w / 2 + reach)}" ry="7" fill="${NAVY}" opacity=".05"/>`);
  image('five', (W - w) / 2, y, h);
}

const listed = a => a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0];
function cover(D) {
  frame(H - 62 - 89, 150);
  image('logo', (W - 178 * .7) / 2, H - 240, 178);
  let y = lockup(H - 280, 35) - 78;
  text(L.title, W / 2, y, XBOLD, 56, NAVY, 'c', 1);
  y -= 20; rect(W / 2 - 36, y, 72, 3.2, GOLD);
  const kinds = `${parts.map(p => p.name).join('   •   ')} SCREWS`;
  y -= 24; text(kinds, W / 2, y, SEMI, fit(kinds, SEMI, 10.5, CW - 30, 2.2), GOLD_DK, 'c', 2.2);
  const low = L.incl ? 13 : 0; // room for the words about GST: only the customer's name moves, and the photo is as much smaller
  if (L.incl) text(L.incl, W / 2, y - 19, XBOLD, 9, NAVY, 'c', 1.6);
  if (D.name) {
    text(L.to, W / 2, y - 27 - low, SEMI, 7.4, GOLD_DK, 'c', 2);
    text(D.name, W / 2, y - 48 - low, XBOLD, fit(D.name, XBOLD, 19, CW - 60), NAVY, 'c');
  }
  y -= 178; fiveScrews(y, D.name ? 112 - low : 150, 24);
  const k = parts.length, w = k > 3 ? (CW - 36 - 12 * (k - 1)) / k : (CW - 60) / 3, h = 98, cy = y - 132, big = Math.min(...parts.map(p => fit(p.name, XBOLD, 13.5, w - 24)));
  parts.forEach(({ name, about }, i) => {
    const x = (W - parts.length * (w + 12) + 12) / 2 + i * (w + 12);
    shadow(x, cy, w, h, 4, 1, .045);
    rect(x, cy, w, h, '#fff'); rect(x, cy + h - 3.4, w, 3.4, GOLD);
    put(`<circle cx="${n(x + w - 20)}" cy="${n(H - cy - h + 24)}" r="11.5" fill="${NAVY_DK}"/>`);
    text(`0${i + 2}`, x + w - 20, cy + h - 27.2, BOLD, 8.4, '#fff', 'c');
    text(L.page, x + 12, cy + h - 20, SEMI, 6.1, GOLD_DK, 'l', 1.8);
    text(name, x + 12, cy + h - 42, XBOLD, big); text('SCREW', x + 12, cy + h - 57, XBOLD, big);
    wrap(about(D), REG, 7.2, w - 24).forEach((s, k) => text(s, x + 12, cy + 24 - k * 9.5, REG, 7.2, MUTE));
  });
  rect(24, 32, W - 48, 40, NAVY_DK); rect(24, 72, W - 48, 2, GOLD);
  twoPhones(56, SEMI, 8.2, 28);
  text('Kothariya Ring Road, Rajkot, Gujarat, India', W / 2, 42, REG, 7.2, GOLD_LT, 'c');
}
function drywall(D) {
  const b = header('DRYWALL SCREW', L.title), k = D.fin.length, widths = [96, 96, ...D.fin.map(() => (CW - 192) / k)], h = 142, y = b - 32 - h;
  stage(M, y, CW, h);
  D.fin.map(f => f.toLowerCase()).forEach((f, i) => image(f, M + 192 + (i + .5) * widths[2] - 114 * IMG[f][1] / 2, y + 14, 114));
  text(k === 1 ? D.fin[0].toUpperCase() : k === 2 ? 'TWO' : 'THREE', M + 20, y + h - 34, XBOLD, 17, NAVY, 'l', .4); text(k === 1 ? 'FINISH' : 'FINISHES', M + 20, y + h - 53, XBOLD, 17, GOLD_DK, 'l', .4);
  rect(M + 20, y + h - 65, 40, 2.4, GOLD);
  text(D.dw.length > 3 ? `Sizes ${D.dw[0][0]} to ${D.dw.at(-1)[0]}` : `Size${D.dw.length > 1 ? 's' : ''} ${D.dw.map(r => r[0]).join(', ')}`, M + 20, y + h - 81, SEMI, 8.2, MUTE);
  table(M, y - 14, widths, [L.size, L.pcs, ...D.fin.map(f => f.toUpperCase())], D.dw, { rowH: 27, headH: 26, fs: 10, headFs: 8, over: k > 1 ? L.byFinish : L.rate, room: y - 14 - 42 - 42 });
  footer();
}
const SDS = [['SDS CSK', 'csk', 'CSK'], ['SDS TRUSS', 'truss', 'truss'], ['SDS PAN PHILLIPS', 'pan', 'pan'], ['SDS HEX', 'hex', 'hex']];
function sds(D) {
  const top = header('SDS SCREW', 'SELF-DRILLING SCREW SERIES') - 38, kinds = SDS.filter(([, key]) => D[key].length);
  const column = (list, x, w, opt) => {
    const each = (top - 40 - list.length * 45 - (list.length - 1) * 18) / list.reduce((k, [, key]) => k + D[key].length, 0);
    let y = top;
    for (const [label, key] of list) {
      tab(label, x, y - 21); image(key, x + w - 25 * IMG[key][1], y - 22, 25);
      y = table(x, y - 24, [w * .3, w * .37, w * .33], [L.size, L.pcs, L.rate], D[key], { headH: 21, headFs: 7.6, ...opt, room: each * D[key].length }) - 18;
    }
  };
  // CSK beside the others, like the chosen design; without that pair the tables take the full width
  if (kinds.length > 1 && D.csk.length) {
    const w = (CW - 18) / 2;
    column(kinds.slice(0, 1), M, w, { rowH: 22.4, fs: 9.2 }); column(kinds.slice(1), M + w + 18, w, { rowH: 22.4, fs: 9.2 });
  } else column(kinds, M, CW, { rowH: 27, fs: 10 });
  footer();
}
function chipboard(D) {
  const b = header('CHIPBOARD SCREW', 'PREMIUM CHIPBOARD FASTENERS'), h = 196, sy = b - 32 - h;
  stage(M, sy, CW, h);
  const pw = Math.min(124 * IMG.chip[1], CW - 40), ph = pw / IMG.chip[1], x = (W - pw) / 2, y = sy + 44;
  image('chip', x, y, ph);
  const x0 = x + CHIP_LOWER[0] * pw, x1 = x + CHIP_LOWER[1] * pw, ly = y + CHIP_LOWER[2] * ph - 9, mid = (x0 + x1) / 2, gap = wide('LENGTH', SEMI, 6, 1.6) / 2 + 5;
  line(x0, ly, mid - gap, ly, GOLD_DK, .7); line(mid + gap, ly, x1, ly, GOLD_DK, .7);
  for (const [xa, d] of [[x0, 1], [x1, -1]]) { line(xa, ly - 3.5, xa, ly + 3.5, GOLD_DK, .7); poly([[xa, ly], [xa + d * 4, ly + 1.7], [xa + d * 4, ly - 1.7]], GOLD_DK); }
  text('LENGTH', mid, ly - 2.1, SEMI, 6, GOLD_DK, 'c', 1.6);
  text('SILVER ZINC FINISH   •   COUNTERSUNK HEAD   •   DEEP THREAD', W / 2, sy + 12, BOLD, 8.2, NAVY, 'c', 1.2);
  const series = [['3.5 SERIES', D.c35], ['4.0 SERIES', D.c40], ['5.0 SERIES', D.c50]].filter(([, rows]) => rows.length), w = (CW - 12 * (series.length - 1)) / series.length, top = sy - 16;
  const low = Math.min(...series.map(([label, rows], i) => {
    const tx = M + i * (w + 12);
    tab(label, tx, top - 21);
    return table(tx, top - 21, [w * .34, w * .33, w * .33], [L.size, L.pcs, L.rate], rows, { rowH: 32, headH: 23, fs: 10.4, headFs: 7.8, room: top - 44 - 26 - 58 - 40 });
  }));
  const by = low - 26 - 58;
  shadow(M, by, CW, 58, 3, .9, .03);
  rect(M, by, CW, 58, CREAM, `rx="7" stroke="${GOLD}"`); rect(M, by + 9, 4.5, 40, GOLD);
  text('KEY FEATURES', M + 18, by + 36, XBOLD, 7.6, GOLD_DK, 'l', 1.6);
  text('High tensile strength, double countersunk head, deep and sharp threading, and silver zinc plating for rust resistance.', M + 18, by + 22, REG, 8.2, INK);
  text('A good fit for wood and particle boards.', M + 18, by + 10, REG, 8.2, INK);
  footer();
}
// A kind the chosen design has no page for: the same header, table and footer, in two columns when it is long
function plain({ name, vars, rows }) {
  const top = header(`${name} SCREW`, L.title) - 42, room = top - 26 - 42 - 26;
  let cut = rows.length;
  if (rows.length > 24) { // split where the screw width changes, as near to the middle as possible
    const turns = rows.map((_, i) => i).filter(i => i && rows[i][0].split('×')[0] !== rows[i - 1][0].split('×')[0]);
    cut = [...turns, Math.ceil(rows.length / 2)].sort((a, b) => Math.max(a, rows.length - a) - Math.max(b, rows.length - b) || 0).find(i => turns.includes(i) && Math.max(i, rows.length - i) <= rows.length * .65) ?? Math.ceil(rows.length / 2);
  }
  const cols = [rows.slice(0, cut), rows.slice(cut)].filter(c => c.length), w = (CW - 18 * (cols.length - 1)) / cols.length;
  cols.forEach((c, i) => table(M + i * (w + 18), top, [w * .25, w * .23, ...vars.map(() => w * .52 / vars.length)], [L.size, L.pcs, ...(vars.length > 1 ? vars : [L.rate])], c, { rowH: 27, headH: 26, fs: 10, headFs: 7.8, room }));
  footer();
}
function back() {
  frame(H - 76 - 95, 155);
  image('logo', (W - 190 * .7) / 2, H - 266, 190);
  let y = lockup(H - 308, 34) - 26;
  text('MANUFACTURERS OF HIGH-QUALITY SCREWS & FASTENERS', W / 2, y, SEMI, 8, MUTE, 'c', 1.2);
  y -= 70; text('FOR INQUIRIES & ORDERS', W / 2, y, XBOLD, 11.5, NAVY, 'c', 2.4);
  rect(W / 2 - 22, y - 12, 44, 2.6, GOLD);
  y -= 38;
  [PRAVIN, ASHISH].forEach(([name, num], i) => {
    const w = 218, h = 78, x = W / 2 - w - 8 + i * (w + 16);
    shadow(x, y - h, w, h, 4, 1, .045);
    rect(x, y - h, w, h, '#fff'); rect(x, y - 30, w, 30, NAVY_DK); rect(x, y - 32, w, 2.2, GOLD);
    text(name.toUpperCase(), x + w / 2, y - 20, XBOLD, 11.5, '#fff', 'c', 1);
    put(`<a href="tel:${num.replace(/ /g, '')}">`); text(num, x + w / 2, y - 58, XBOLD, 15.5, NAVY, 'c'); put('</a>');
  });
  y -= 112;
  line(W / 2 - 150, y + 14, W / 2 + 150, y + 14, T.hair, .6);
  text('Kishan Industrial Estate, Street No. 1, Behind Muralidhar Weigh Bridge,', W / 2, y - 6, MED, 9.2, INK, 'c');
  text('Kothariya Ring Road, Rajkot – 390002, Gujarat, India', W / 2, y - 20, MED, 9.2, INK, 'c');
  fiveScrews(84, 118, 20);
  text(QUALITY, W / 2, 56, SEMI, 7, GOLD_DK, 'c', 1.7);
}

const PARTS = [
  { name: 'DRYWALL', label: 'Drywall screw', draw: drywall, has: D => D.dw.length && D.fin.length, about: D => { const s = listed(D.fin).toLowerCase(); return `${s[0].toUpperCase()}${s.slice(1)} finish`; } },
  { name: 'SDS', label: 'SDS screw', draw: sds, has: D => SDS.some(([, key]) => D[key].length), about: D => `Self-drilling: ${listed(SDS.filter(([, key]) => D[key].length).map(k => k[2]))}` },
  { name: 'CHIPBOARD', label: 'Chipboard screw', draw: chipboard, has: D => D.c35.length + D.c40.length + D.c50.length, about: () => 'Silver zinc finish, countersunk head' },
];
// The text is measured to be placed, so the fonts have to be there first.
async function fonts(gu) {
  await Promise.all([REG, MED, SEMI, BOLD, XBOLD].map(w => document.fonts.load(`${w} 20px Montserrat`))).catch(() => {});
  if (gu) await document.fonts.load(`${SEMI} 20px "Noto Sans Gujarati"`, 'ભાવ').catch(() => {});
}
// One <svg> for each page. Nothing here waits, so two documents never mix.
const sheets = (list, prefix, D) => list.map(({ label, draw }, i) => {
  out = ''; page = i + 1; count = list.length; id = `${prefix}${page}`;
  draw(D);
  return `<svg class="pl-page" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}" font-family="${FONTS}" style="font-variant-numeric: normal"><rect width="${W}" height="${H}" fill="${T.bg}"/>${out}</svg>`;
});
// The price list: cover, the product pages that have rows, contact.
export async function pages(rows, look = 'ivory', prefix = 'pl') {
  const D = { fin: ['Nickel', 'Black', 'Antique'], more: [], ...rows }, words = WORDS[D.lang] ?? WORDS.en;
  await fonts(isGu(words.title + (D.name ?? '')));
  T = LOOKS[look] ?? LOOKS.ivory; L = { ...words, incl: D.incl?.toUpperCase() };
  parts = [...PARTS.filter(p => p.has(D)), ...D.more.filter(m => m.rows.length && m.vars.length).map(m => ({ name: m.name, label: `${m.name} screw`, draw: () => plain(m), about: () => m.vars.length > 1 ? `${listed(m.vars)} heads` : `${m.vars[0]} head` }))];
  return sheets([{ label: 'Cover', draw: cover }, ...parts, { label: 'Contact', draw: back }], prefix, D);
}

// ---------- The estimate: laid out like the firm's bill, with party and date on top, a ruled table to the foot of the page and the totals on the last page ----------
const ADDRESS = 'Kishan Industrial Estate, Street No. 1, Behind Muralidhar Weigh Bridge, Kothariya Ring Road, Rajkot – 390002, Gujarat, India';
const ROW = 21, ROWS = 26, LAST_ROWS = 22; // a page holds 26 rows, or 22 with the totals under them
const snug = (s, weight, size, max) => { while (size > 5 && wide(s, weight, shown(s, size)) > max) size -= .25; return size; }; // a long name gets smaller, never wider than its column
function bill(D, from, rows, last) {
  const b = header(L.estimate, L.notBill, ADDRESS, .2), top = b - 34, head = top - 58, y0 = head - 24, low = 44, box = D.sums.length ? 96 : 70, foot = last ? low + box + 22 : low, right = M + CW;
  const asked = D.rows.some(r => r[5]) ? 60 : 0, cols = [[L.sr, 28, 'c'], [L.item, CW - 312 - asked, 'l'], [L.order, asked, 'r'], [L.pcsBox, 62, 'r'], [L.boxes, 54, 'r'], [L.rate, 72, 'r'], [L.amount, 96, 'r']].filter(c => c[1]);
  let x = M;
  for (const c of cols) { c.push(x, c[2] === 'l' ? x + 8 : c[2] === 'r' ? x + c[1] - 8 : x + c[1] / 2); x += c[1]; } // [label, width, align, left edge, where the text goes]
  const cell = (i, s, y, weight, size, fill = NAVY, c = cols.at(i)) => s && text(s, c[4], y, weight, snug(s, weight, size, c[1] - 12), fill, c[2]);
  // who it is for, and the date
  const dx = right - 150;
  rect(M, head, CW, 58, CREAM);
  line(dx, head, dx, top, GOLD_LT, .8);
  text(L.to, M + 12, top - 16, SEMI, 6.6, GOLD_DK, 'l', 1.6);
  if (D.name) text(D.name, M + 12, top - 34, XBOLD, snug(D.name, XBOLD, 14, dx - M - 24));
  else line(M + 12, top - 36, M + 240, top - 36, MUTE, .5); // room to write a name on paper
  if (D.place) text(D.place, M + 12, top - 48, REG, snug(D.place, REG, 8.6, dx - M - 24), MUTE);
  text(L.date, dx + 12, top - 16, SEMI, 6.6, GOLD_DK, 'l', 1.6);
  text(D.date, dx + 12, top - 34, XBOLD, 12);
  // the table
  rect(M, y0, CW, 24, NAVY_DK);
  cols.forEach((c, i) => text(c[0], c[4], y0 + 9.2, BOLD, 7.4, '#fff', c[2], i === 1 ? 1 : .6));
  rows.forEach((r, k) => {
    const y = y0 - (k + 1) * ROW, ty = y + ROW / 2 - 3.3;
    rect(M, y, CW - 96, ROW, k % 2 ? T.zebra : '#fff'); rect(right - 96, y, 96, ROW, k % 2 ? T.rateB : T.rateA);
    line(M, y, right, y, T.hair, .4);
    // shown() makes Gujarati larger, which is for labels: "5 કાર્ટૂન" stays as high as "50 KG"
    cell(0, String(from + k + 1), ty, REG, 8.4, MUTE); cell(1, r[0], ty, SEMI, 9.4); cell(2, r[5], ty, SEMI, isGu(r[5]) ? 9 / 1.35 : 9); cell(-4, r[1], ty, REG, 8.8, MUTE);
    cell(-3, r[2], ty, BOLD, 9.4); cell(-2, r[3], ty, MED, 9.4); cell(-1, r[4], ty, BOLD, 9.4);
  });
  rect(M, y0 - 1.6, CW, 1.6, GOLD);
  cols.slice(1).forEach(c => line(c[3], y0, c[3], foot, T.hair, .6));
  if (last) {
    const by = foot - 22, sx = cols.at(-3)[3];
    rect(M, by, CW, 22, T.head); line(M, foot, right, foot, NAVY_DK, .6); line(M, by, right, by, NAVY_DK, .6);
    text(L.total, cols[1][4], by + 8, BOLD, 7.6, NAVY, 'l', 1); cell(-3, D.boxes, by + 7.6, BOLD, 9.6); cell(-1, D.sub, by + 7.6, BOLD, 9.6);
    line(sx, low, sx, by, NAVY_DK, .6);
    D.sums.forEach(([label, amount], i) => { text(label, sx + 10, by - 16 - i * 17, MED, 8.6, MUTE); cell(-1, amount, by - 16 - i * 17, MED, 9.4); });
    const band = D.sums.length ? 36 : box; // with nothing to add, the total has the whole box
    rect(sx, low, right - sx, band, NAVY_DK); rect(sx, low + band, right - sx, 1.8, GOLD);
    const w = text(L.grand, sx + 10, low + band / 2 - 3.4, BOLD, 7.8, '#fff', 'l', .8);
    text(D.total, right - 8, low + band / 2 - 5.6, XBOLD, fit(D.total, XBOLD, 16, right - sx - w - 32), '#fff', 'r');
    const max = sx - M - 24;
    if (D.words) { text(L.words, M + 12, by - 16, SEMI, 6.6, GOLD_DK, 'l', 1.6); wrap(D.words, SEMI, 9, max).forEach((s, i) => text(s, M + 12, by - 30 - i * 12, SEMI, 9)); }
    const note = wrap(D.note, REG, shown(D.note, 7.8), max), step = shown(D.note, 9.6);
    note.forEach((s, i) => text(s, M + 12, low + 9 + (note.length - 1 - i) * step, REG, 7.8, MUTE));
  } else text(L.more, right - 8, low + 5, REG, 7.4, MUTE, 'r');
  rect(M, low, CW, top - low, 'none', `stroke="${NAVY_DK}" stroke-width=".9"`);
  footer();
}
// D holds text ready to print: { lang, name, place, date, rows: [[product, pieces, boxes, rate, amount, order]], boxes, sub, sums: [[label, amount]], total, words, note }
// order ("5 carton", "100 KG") is for an estimate with cartons or KG in it: the page gets one more column. Without it the page has boxes only.
export async function estimatePages(D, prefix = 'es') {
  const words = WORDS[D.lang] ?? WORDS.en, chunks = [];
  await fonts(isGu([words.title, D.name, D.place, D.note, ...D.rows.map(r => r[0])].join('')));
  await document.fonts.load(`${XBOLD} 20px Montserrat`, '₹').catch(() => {});
  T = LOOKS.white; L = words;
  let rest = D.rows;
  while (rest.length > LAST_ROWS) { const n = Math.min(ROWS, rest.length - 1); chunks.push(rest.slice(0, n)); rest = rest.slice(n); } // at least one row stays with the totals
  chunks.push(rest);
  return sheets(chunks.map((rows, i) => ({ label: `Estimate, page ${i + 1}`, draw: () => bill(D, chunks.slice(0, i).reduce((n, c) => n + c.length, 0), rows, i === chunks.length - 1) })), prefix, D);
}
