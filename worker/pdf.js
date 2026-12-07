// توليد PDF الميثاق داخل الـ Worker: الكليشة خلفية لكل صفحة، والنص العربي من اليمين لليسار،
// والتواقيع والختم صورا تحت الفقرة التي ورد فيها مكانها.
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { shape, visual } from './arabic.js';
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

  // النص بعد دمج الأماكن
  let text = String(job.text || '').replace(/\r\n?/g, '\n');
  (job.append || []).forEach(function (a) { if (text.indexOf('{' + a.key + '}') < 0) text += '\n\n' + a.text; });
  const map = job.map || {};
  const imgKeys = Object.keys(job.images || {});
  text = text.replace(/\{([^{}\n]{1,60})\}/g, function (all, k) {
    k = k.trim();
    if (imgKeys.indexOf(k) >= 0) return all;                 // الصور تعالج لاحقا
    return map[k] == null ? '' : String(map[k]);
  });

  const paras = text.split('\n');
  let first = true;
  for (let pi = 0; pi < paras.length; pi++) {
    let p = paras[pi];
    const picks = [];
    p = p.replace(/\{([^{}\n]{1,60})\}/g, function (all, k) { k = k.trim(); if (imgKeys.indexOf(k) >= 0) { picks.push(k); return ''; } return all; }).replace(/\s+/g, ' ').trim();
    if (!p && !picks.length) { y -= lh * 0.6; continue; }
    // العنوان: أول سطر قصير في وسط الصفحة بحجم أكبر
    const isTitle = first && p && p.length <= 90 && !picks.length;
    first = false;
    const sz = isTitle ? size + 5 : size, step = isTitle ? lh * 1.3 : lh;
    if (p) {
      const words = p.split(' '), lines = [];
      let cur = '';
      for (let i = 0; i < words.length; i++) {
        const t = cur ? cur + ' ' + words[i] : words[i];
        if (cur && font.widthOfTextAtSize(shape(t), sz) > maxW) { lines.push(cur); cur = words[i]; } else cur = t;
      }
      if (cur) lines.push(cur);
      for (let i = 0; i < lines.length; i++) {
        ensure(step);
        const v = visual(shape(lines[i])), w = font.widthOfTextAtSize(v, sz);
        page.drawText(v, { x: isTitle ? (W - w) / 2 : W - side - w, y: y - sz, size: sz, font, color: rgb(0.08, 0.13, 0.23) });
        y -= step;
      }
    }
    if (picks.length) {
      const ims = [];
      for (let i = 0; i < picks.length; i++) { const im = await image(picks[i]); if (im) ims.push(im); }
      if (ims.length) {
        const rowH = Math.max.apply(null, ims.map(function (m) { return m.h; })) + 6;
        ensure(rowH);
        let x = W - side;
        ims.forEach(function (m) { x -= m.w; page.drawImage(m.e, { x: x, y: y - m.h, width: m.w, height: m.h }); x -= 10; });
        y -= rowH;
      }
    }
  }
  return bytesToB64(await pdf.save());
}
