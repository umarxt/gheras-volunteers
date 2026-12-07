// توليد PDF الميثاق داخل الـ Worker: الكليشة خلفية لكل صفحة، والنص العربي من اليمين لليسار،
// والتواقيع والختم صورا تحت الفقرة التي ورد فيها مكانها.
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { shape, visualChars } from './arabic.js';
import FONT from './din-next-arabic.bin';

const W = 595.28, H = 841.89, MM = 72 / 25.4;

function b64ToBytes(b64) { const s = atob(String(b64).split(',').pop()); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function bytesToB64(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
const isPng = function (u) { return u[0] === 0x89 && u[1] === 0x50; };

/* job: { text, map: {مفتاح: قيمة}, images: { مفتاح: { b64, w, h } }, append: [{ key, text }],
 *        letterhead: { b64, mime } | null, layout: { top, bottom, side, size } (ملم ونقاط) }
 * يرجع base64 لملف PDF */
export async function renderCharter(job) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(FONT);
  // نرسم النص بترتيب العرض الذي جهزناه (arabic.js)، فنعطّل ترتيب fontkit الخاص: حرف ← glyph مباشرة
  const fk = font.embedder.font;
  fk.layout = function (str) {
    const glyphs = Array.from(String(str)).map(function (ch) { const g = fk.glyphForCodePoint(ch.codePointAt(0)); return Object.create(g, { codePoints: { value: [ch.codePointAt(0)] } }); });
    return { glyphs: glyphs };
  };
  const L = Object.assign({ top: 45, bottom: 30, side: 20, size: 13 }, job.layout || {});
  const top = L.top * MM, bottom = L.bottom * MM, side = L.side * MM, size = Math.min(22, Math.max(9, Number(L.size) || 13)), lh = size * 1.85;
  const maxW = W - side * 2;

  // الكليشة: صورة (png/jpg) أو أول صفحة من PDF
  let drawBg = null;
  if (job.letterhead && job.letterhead.b64) {
    const bytes = b64ToBytes(job.letterhead.b64);
    if (/pdf/i.test(job.letterhead.mime || '') || (bytes[0] === 0x25 && bytes[1] === 0x50)) {
      const [emb] = await pdf.embedPdf(bytes, [0]);
      drawBg = function (page) { page.drawPage(emb, { x: 0, y: 0, width: W, height: H }); };
    } else {
      const img = isPng(bytes) ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
      drawBg = function (page) { page.drawImage(img, { x: 0, y: 0, width: W, height: H }); };
    }
  }
  const imgCache = {};
  async function image(key) {
    const im = (job.images || {})[key]; if (!im || !im.b64) return null;
    if (!imgCache[key]) { const u = b64ToBytes(im.b64); imgCache[key] = { e: isPng(u) ? await pdf.embedPng(u) : await pdf.embedJpg(u), w: im.w, h: im.h }; }
    return imgCache[key];
  }

  let page = null, y = 0;
  const newPage = function () { page = pdf.addPage([W, H]); if (drawBg) drawBg(page); y = H - top; };
  newPage();
  const ensure = function (need) { if (y - need < bottom) newPage(); };

  // ——— النص: وسوم تنسيق بسيطة ———
  // [b] عريض، [u] تسطير، [size=18] الحجم بالنقطة، [color=#1C437D] اللون، وللفقرة: [center] [left] [right] [justify]
  let text = String(job.text || '').replace(/\r\n?/g, '\n');
  (job.append || []).forEach(function (a) { if (text.indexOf('{' + a.key + '}') < 0) text += '\n\n' + a.text; });
  const map = job.map || {};
  const imgKeys = Object.keys(job.images || {});
  const fill = function (t) { return t.replace(/\{([^{}\n]{1,60})\}/g, function (all, k) { k = k.trim(); return imgKeys.indexOf(k) >= 0 ? all : (map[k] == null ? '' : String(map[k])); }); };
  const hex = function (h) { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()); if (!m) return null; const n = parseInt(m[1], 16); return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
  const BASE = rgb(0.08, 0.13, 0.23);

  // فقرة → { align, runs: [{ t, b, u, size, color }] }
  function parse(p) {
    let align = '';
    const runs = [], st = { b: 0, u: 0, sizes: [], colors: [] };
    const re = /\[(\/?)(b|u|size|color|center|left|right|justify)(?:=([^\]]*))?\]/g;
    let last = 0, m;
    const push = function (t) { if (t) runs.push({ t: t, b: st.b > 0, u: st.u > 0, size: st.sizes.length ? st.sizes[st.sizes.length - 1] : 0, color: st.colors.length ? st.colors[st.colors.length - 1] : null }); };
    while ((m = re.exec(p))) {
      push(p.slice(last, m.index)); last = re.lastIndex;
      const close = m[1] === '/', tag = m[2], val = m[3];
      if (tag === 'center' || tag === 'left' || tag === 'right' || tag === 'justify') { if (!close) align = tag; }
      else if (tag === 'b') st.b = Math.max(0, st.b + (close ? -1 : 1));
      else if (tag === 'u') st.u = Math.max(0, st.u + (close ? -1 : 1));
      else if (tag === 'size') { if (close) st.sizes.pop(); else { const n = Number(String(val).replace(/[^\d.]/g, '')); st.sizes.push(n >= 7 && n <= 40 ? n : 0); } }
      else if (tag === 'color') { if (close) st.colors.pop(); else st.colors.push(hex(val)); }
    }
    push(p.slice(last));
    return { align: align, runs: runs };
  }
  const spaceW = function (sz) { return font.widthOfTextAtSize(' ', sz); };

  const paras = text.split('\n');
  let first = true;
  for (let pi = 0; pi < paras.length; pi++) {
    const pr = parse(paras[pi]);
    const picks = [];
    pr.runs.forEach(function (r) { r.t = r.t.replace(/\{([^{}\n]{1,60})\}/g, function (all, k) { k = k.trim(); if (imgKeys.indexOf(k) >= 0) { picks.push(k); return ''; } return all; }); r.t = fill(r.t).replace(/\s+/g, ' '); });
    const plain = pr.runs.map(function (r) { return r.t; }).join('').trim();
    if (!plain && !picks.length) { y -= lh * 0.6; continue; }
    const styled = pr.runs.some(function (r) { return r.b || r.u || r.size || r.color; }) || pr.align;
    const isTitle = first && plain && plain.length <= 90 && !picks.length && !styled;
    first = false;
    const align = pr.align || (isTitle ? 'center' : 'right');
    const pieceSize = function (r) { return r.size || (isTitle ? size + 5 : size); };

    // كلمات: كل كلمة قطع بأنماطها (القطعة بين مسافتين)
    const words = []; let cur = [];
    pr.runs.forEach(function (r) {
      const parts = r.t.split(' ');
      parts.forEach(function (w, k) {
        if (k > 0) { if (cur.length) words.push(cur); cur = []; }
        if (w) cur.push({ t: w, b: r.b, u: r.u, size: pieceSize(r), color: r.color });
      });
    });
    if (cur.length) words.push(cur);
    const wordW = function (wd) { return wd.reduce(function (a, c) { return a + font.widthOfTextAtSize(shape(c.t), c.size) + (c.b ? 0.4 : 0); }, 0); };
    const lines = []; let line = [], lw = 0;
    words.forEach(function (wd) {
      const ww = wordW(wd), sp = line.length ? spaceW(wd[0].size) : 0;
      if (line.length && lw + sp + ww > maxW) { lines.push(line); line = [wd]; lw = ww; } else { line.push(wd); lw += sp + ww; }
    });
    if (line.length) lines.push(line);

    for (let li = 0; li < lines.length; li++) {
      // السطر المنطقي بأنماط كل حرف ثم ترتيب العرض
      let str = '', sty = [];
      lines[li].forEach(function (wd, wi) {
        if (wi > 0) { str += ' '; sty.push({ b: false, u: false, size: wd[0].size, color: null }); }
        wd.forEach(function (c) { const sh = shape(c.t); Array.from(sh).forEach(function () { sty.push(c); }); str += sh; });
      });
      const vis = visualChars(str);
      // مجموعات: حروف متتالية بنفس النمط (بلا مسافات)
      const groups = []; let g = null, maxSz = size;
      vis.forEach(function (x) {
        const c = sty[x.i] || sty[sty.length - 1];
        maxSz = Math.max(maxSz, c.size);
        if (x.c === ' ') { g = null; groups.push({ sp: true, size: c.size }); return; }
        if (!g || g.st !== c) { g = { st: c, s: '' }; groups.push(g); }
        g.s += x.c;
      });
      groups.forEach(function (q) { q.w = q.sp ? spaceW(q.size) : font.widthOfTextAtSize(q.s, q.st.size) + (q.st.b ? 0.4 : 0); });
      const total = groups.reduce(function (a, q) { return a + q.w; }, 0), nsp = groups.filter(function (q) { return q.sp; }).length;
      const step = Math.max(lh, maxSz * 1.85) * (isTitle ? 1.3 : 1);
      ensure(step);
      let extra = 0, x0;
      if (align === 'center') x0 = (W - total) / 2;
      else if (align === 'left') x0 = side;
      else if (align === 'justify' && li < lines.length - 1 && nsp) { extra = (maxW - total) / nsp; x0 = side; }
      else x0 = W - side - total;
      let x = x0;
      groups.forEach(function (q) {
        if (q.sp) { x += q.w + extra; return; }
        const col = q.st.color || BASE, yy = y - q.st.size;
        page.drawText(q.s, { x: x, y: yy, size: q.st.size, font: font, color: col });
        if (q.st.b) page.drawText(q.s, { x: x + 0.4, y: yy, size: q.st.size, font: font, color: col });
        if (q.st.u) page.drawLine({ start: { x: x, y: yy - 2 }, end: { x: x + q.w, y: yy - 2 }, thickness: Math.max(0.6, q.st.size / 20), color: col });
        x += q.w;
      });
      y -= step;
    }
    if (picks.length) {
      const ims = [];
      for (let i = 0; i < picks.length; i++) { const im = await image(picks[i]); if (im) ims.push(im); }
      if (ims.length) {
        const rowH = Math.max.apply(null, ims.map(function (m) { return m.h; })) + 6;
        ensure(rowH);
        const tw = ims.reduce(function (a, m) { return a + m.w + 10; }, -10);
        let x = align === 'center' ? (W + tw) / 2 : align === 'left' ? side + tw : W - side;
        ims.forEach(function (m) { x -= m.w; page.drawImage(m.e, { x: x, y: y - m.h, width: m.w, height: m.h }); x -= 10; });
        y -= rowH;
      }
    }
  }
  return bytesToB64(await pdf.save());
}
