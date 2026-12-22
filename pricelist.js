// The printed price list: the owner's chosen five-page A4 design, drawn as SVG so it prints sharp.
// Every position, size and colour comes from the chosen PDF's own layout (A4 in points, y counted from the bottom).
// This file holds no prices. pages() gets the rows ready to print: { dw: [[size, pieces, nickel, black, antique]], csk: [[size, pieces, rate]], ... }

const W = 595.276, H = 841.89, M = 34, CW = W - 2 * M;
const NAVY = '#0E2A57', NAVY_DK = '#0B2150', GOLD = '#BE9640', GOLD_LT = '#E6D4A3', GOLD_DK = '#8F6A2B', INK = '#1B2A41', MUTE = '#55647C', CREAM = '#FCF8EC';
// The two chosen versions: ivory pages and white pages
export const LOOKS = {
  ivory: { bg: '#FAF4E3', head: '#F1E6C8', stage: '#F0E5C6', zebra: '#F3F0E7', hair: '#E2D8BF', rateA: '#F7EBC6', rateB: '#F0E0AE' },
  white: { bg: '#FFFFFF', head: '#EDF0F6', stage: '#E9EDF4', zebra: '#F4F6FA', hair: '#D8DFEA', rateA: CREAM, rateB: '#F7F0DA' },
};
const PRAVIN = ['Pravin Patel', '+91 97120 90645'], ASHISH = ['Ashish Patel', '+91 90990 24756']; // Pravin first, always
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
const wide = (s, weight, size, sp = 0) => { pen.font = `${weight} 100px Montserrat`; return pen.measureText(s).width * size / 100 + sp * Math.max(0, s.length - 1); };

let out, T, id; // the page being drawn, its look, and a prefix that keeps gradient names unique
const put = s => { out += s; };
const text = (s, x, y, weight, size, fill = NAVY, align = 'l', sp = 0) => {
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

function header(title, sub) {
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
  text(QUALITY, W / 2, b - 20, SEMI, 7, GOLD_DK, 'c', 1.7);
  return b;
}
function footer(page) {
  rect(0, 0, W, 26, NAVY_DK); rect(0, 26, W, 2.2, GOLD);
  text('FORCE FASTENERS', M, 9.5, BOLD, 6.8, '#fff', 'l', .9);
  twoPhones(9.5, MED, 7, 20);
  text(`${page} / 5`, W - M, 9.5, SEMI, 7, GOLD_LT, 'r');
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

function cover() {
  frame(H - 62 - 89, 150);
  image('logo', (W - 178 * .7) / 2, H - 240, 178);
  let y = lockup(H - 280, 35) - 78;
  text('PRICE LIST', W / 2, y, XBOLD, 56, NAVY, 'c', 1);
  y -= 20; rect(W / 2 - 36, y, 72, 3.2, GOLD);
  y -= 24; text('DRYWALL   •   SDS   •   CHIPBOARD SCREWS', W / 2, y, SEMI, 10.5, GOLD_DK, 'c', 2.2);
  y -= 178; fiveScrews(y, 150, 24);
  const w = (CW - 60) / 3, h = 98, cy = y - 132;
  [['02', 'DRYWALL', 'Nickel, black and antique finish'], ['03', 'SDS', 'Self-drilling: CSK, truss, pan and hex'], ['04', 'CHIPBOARD', 'Silver zinc finish, countersunk head']].forEach(([pg, name, about], i) => {
    const x = M + 18 + i * (w + 12);
    shadow(x, cy, w, h, 4, 1, .045);
    rect(x, cy, w, h, '#fff'); rect(x, cy + h - 3.4, w, 3.4, GOLD);
    put(`<circle cx="${n(x + w - 20)}" cy="${n(H - cy - h + 24)}" r="11.5" fill="${NAVY_DK}"/>`);
    text(pg, x + w - 20, cy + h - 27.2, BOLD, 8.4, '#fff', 'c');
    text('PAGE', x + 12, cy + h - 20, SEMI, 6.1, GOLD_DK, 'l', 1.8);
    text(name, x + 12, cy + h - 42, XBOLD, 13.5); text('SCREW', x + 12, cy + h - 57, XBOLD, 13.5);
    const lines = [''];
    for (const word of about.split(' ')) { const s = `${lines.at(-1)} ${word}`.trim(); if (wide(s, REG, 7.2) > w - 24) lines.push(word); else lines[lines.length - 1] = s; }
    lines.forEach((s, k) => text(s, x + 12, cy + 24 - k * 9.5, REG, 7.2, MUTE));
  });
  rect(24, 32, W - 48, 40, NAVY_DK); rect(24, 72, W - 48, 2, GOLD);
  twoPhones(56, SEMI, 8.2, 28);
  text('Kothariya Ring Road, Rajkot, Gujarat, India', W / 2, 42, REG, 7.2, GOLD_LT, 'c');
}
function drywall(D) {
  const b = header('DRYWALL SCREW', 'PRICE LIST'), widths = [96, 96, (CW - 192) / 3, (CW - 192) / 3, (CW - 192) / 3], h = 142, y = b - 32 - h;
  stage(M, y, CW, h);
  ['nickel', 'black', 'antique'].forEach((f, i) => image(f, M + 192 + (i + .5) * widths[2] - 114 * IMG[f][1] / 2, y + 14, 114));
  text('THREE', M + 20, y + h - 34, XBOLD, 17, NAVY, 'l', .4); text('FINISHES', M + 20, y + h - 53, XBOLD, 17, GOLD_DK, 'l', .4);
  rect(M + 20, y + h - 65, 40, 2.4, GOLD);
  if (D.dw.length) text(`Sizes ${D.dw[0][0]} to ${D.dw.at(-1)[0]}`, M + 20, y + h - 81, SEMI, 8.2, MUTE);
  table(M, y - 14, widths, ['SIZE', 'PIECES', 'NICKEL', 'BLACK', 'ANTIQUE'], D.dw, { rowH: 27, headH: 26, fs: 10, headFs: 8, over: 'RATE BY FINISH', room: y - 14 - 42 - 42 });
  footer(2);
}
function sds(D) {
  const b = header('SDS SCREW', 'SELF-DRILLING SCREW SERIES'), w = (CW - 18) / 2, widths = [w * .3, w * .37, w * .33], top = b - 38;
  const opt = { rowH: 22.4, headH: 21, fs: 9.2, headFs: 7.6 }, cols = ['SIZE', 'PIECES', 'RATE'];
  const block = (label, key, x, y, room) => { tab(label, x, y - 21); image(key, x + w - 25 * IMG[key][1], y - 22, 25); return table(x, y - 24, widths, cols, D[key], { ...opt, room }); };
  block('SDS CSK', 'csk', M, top, top - 45 - 40);
  const right = [['SDS TRUSS', 'truss'], ['SDS PAN PHILLIPS', 'pan'], ['SDS HEX', 'hex']], rows = right.reduce((k, [, key]) => k + D[key].length, 0);
  const each = Math.min(22.4, (top - 40 - 3 * 45 - 36) / Math.max(rows, 1));
  let y = top;
  for (const [label, key] of right) y = block(label, key, M + w + 18, y, each * D[key].length) - 18;
  footer(3);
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
  const w = (CW - 24) / 3, top = sy - 16;
  const low = Math.min(...[['3.5 SERIES', D.c35], ['4.0 SERIES', D.c40], ['5.0 SERIES', D.c50]].map(([label, rows], i) => {
    const tx = M + i * (w + 12);
    tab(label, tx, top - 21);
    return table(tx, top - 21, [w * .34, w * .33, w * .33], ['SIZE', 'PIECES', 'RATE'], rows, { rowH: 32, headH: 23, fs: 10.4, headFs: 7.8, room: top - 44 - 26 - 58 - 40 });
  }));
  const by = low - 26 - 58;
  shadow(M, by, CW, 58, 3, .9, .03);
  rect(M, by, CW, 58, CREAM, `rx="7" stroke="${GOLD}"`); rect(M, by + 9, 4.5, 40, GOLD);
  text('KEY FEATURES', M + 18, by + 36, XBOLD, 7.6, GOLD_DK, 'l', 1.6);
  text('High tensile strength, double countersunk head, deep and sharp threading, and silver zinc plating for rust resistance.', M + 18, by + 22, REG, 8.2, INK);
  text('A good fit for wood and particle boards.', M + 18, by + 10, REG, 8.2, INK);
  footer(4);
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

const NAMES = ['Cover', 'Drywall screw', 'SDS screw', 'Chipboard screw', 'Contact'];
// Five <svg> pages. The text is measured to be placed, so the font has to be there first.
export async function pages(rows, look = 'ivory', prefix = 'pl') {
  await Promise.all([REG, MED, SEMI, BOLD, XBOLD].map(w => document.fonts.load(`${w} 20px Montserrat`))).catch(() => {});
  T = LOOKS[look] ?? LOOKS.ivory;
  return [cover, drywall, sds, chipboard, back].map((draw, i) => {
    out = ''; id = `${prefix}${i + 1}`;
    draw(rows);
    return `<svg class="pl-page" viewBox="0 0 ${W} ${H}" role="img" aria-label="${NAMES[i]}" font-family="Montserrat, sans-serif" style="font-variant-numeric: normal"><rect width="${W}" height="${H}" fill="${T.bg}"/>${out}</svg>`;
  });
}
