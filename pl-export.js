// Turns the price list pages on screen (the <svg> pages from pricelist.js) into pictures or one PDF, to send from the phone.
// The pages are painted on a canvas shape by shape, so the page's own fonts and photos are used as they are.
const W = 595.276, H = 841.89;

async function paint(svg, width) {
  const cv = Object.assign(document.createElement('canvas'), { width, height: Math.round(width * H / W) }), c = cv.getContext('2d');
  c.scale(width / W, width / W);
  const at = (el, ...names) => names.map(a => Number(el.getAttribute(a) ?? 0));
  const photos = new Map(await Promise.all([...svg.querySelectorAll('image')].map(async el => { const im = new Image(); im.src = el.getAttribute('href'); await im.decode(); return [el, im]; })));
  const colour = (v, [x, y, , h]) => { // a plain colour, or one of the page's two kinds of gradient
    const g = v.startsWith('url') && svg.querySelector(v.match(/#[\w-]+/)[0]);
    if (!g) return v;
    const out = g.tagName === 'radialGradient' ? c.createRadialGradient(x, y, 0, x, y, h) : c.createLinearGradient(0, y, 0, y + h);
    g.querySelectorAll('stop').forEach(s => out.addColorStop(at(s, 'offset')[0], s.getAttribute('stop-color')));
    return out;
  };
  for (const el of svg.querySelectorAll('rect, circle, ellipse, path, text, image')) {
    const s = getComputedStyle(el);
    c.globalAlpha = Number(s.opacity);
    if (el.tagName === 'image') { c.drawImage(photos.get(el), ...at(el, 'x', 'y', 'width', 'height')); continue; }
    if (el.tagName === 'text') {
      let [x, y] = at(el, 'x', 'y'); const gap = parseFloat(s.letterSpacing) || 0;
      c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; c.fillStyle = s.fill;
      if (!gap) c.fillText(el.textContent, x, y);
      else for (const ch of el.textContent) { c.fillText(ch, x, y); x += c.measureText(ch).width + gap; } // Safari's canvas has no letter spacing of its own
      continue;
    }
    let p, box = [0, 0, W, H];
    if (el.tagName === 'path') p = new Path2D(el.getAttribute('d'));
    else {
      p = new Path2D();
      if (el.tagName === 'rect') { box = at(el, 'x', 'y', 'width', 'height'); const [r] = at(el, 'rx'); r && p.roundRect ? p.roundRect(...box, r) : p.rect(...box); }
      else { const [x, y, r, rx, ry] = at(el, 'cx', 'cy', 'r', 'rx', 'ry'); box = [x, y, r || rx, r || ry]; p.ellipse(x, y, r || rx, r || ry, 0, 0, 7); }
    }
    if (s.fill !== 'none') { c.fillStyle = colour(s.fill, box); c.fill(p); }
    if (s.stroke !== 'none') { c.globalAlpha *= Number(s.strokeOpacity); c.strokeStyle = s.stroke; c.lineWidth = parseFloat(s.strokeWidth); c.lineJoin = s.strokeLinejoin; c.stroke(p); }
  }
  return cv;
}
const blobOf = (cv, type, q) => new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('page not drawn')), type, q));

// One JPEG picture on each A4 page: the smallest kind of PDF there is
export function pdfOf(pics, title) {
  const enc = new TextEncoder(), parts = [], starts = []; let size = 0;
  const add = d => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); size += b.length; };
  const obj = (id, head, stream) => { starts[id] = size; add(`${id} 0 obj\n${head}\n`); if (stream) { add('stream\n'); add(stream); add('\nendstream\n'); } add('endobj\n'); };
  const hex = '<FEFF' + [...title].flatMap(ch => ch.split('')).map(u => u.charCodeAt(0).toString(16).padStart(4, '0')).join('') + '>';
  add('%PDF-1.4\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Count ${pics.length} /Kids [${pics.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`);
  obj(3, `<< /Title ${hex} >>`);
  pics.forEach(({ w, h, bytes }, i) => {
    const id = 4 + i * 3, draw = `q ${W} 0 0 ${H} 0 0 cm /P Do Q`;
    obj(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /P ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`);
    obj(id + 1, `<< /Length ${draw.length} >>`, draw);
    obj(id + 2, `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>`, bytes);
  });
  const from = size, n = starts.length;
  add(`xref\n0 ${n}\n0000000000 65535 f \n${starts.slice(1).map(s => `${String(s).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${n} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${from}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

export async function filesOf(svgs, fmt, base) {
  const out = [];
  for (const [i, svg] of svgs.entries()) { // one page at a time, so a phone never holds them all
    const cv = await paint(svg, fmt === 'pdf' ? 2480 : 1654), blob = await blobOf(cv, fmt === 'pdf' ? 'image/jpeg' : 'image/png', .9);
    out.push(fmt === 'pdf' ? { w: cv.width, h: cv.height, bytes: new Uint8Array(await blob.arrayBuffer()) } : new File([blob], `${base}${svgs.length > 1 ? `-${i + 1}` : ''}.png`, { type: 'image/png' }));
    cv.width = 0;
  }
  return fmt === 'pdf' ? [new File([pdfOf(out, base)], `${base}.pdf`, { type: 'application/pdf' })] : out;
}
