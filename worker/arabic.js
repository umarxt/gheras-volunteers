// تشكيل الحروف العربية (الأشكال السياقية) وإعادة ترتيب النص ثنائي الاتجاه لكتابته في PDF.
// الجدول مولَّد من بيانات Unicode (أشكال العرض FE70–FEFF)، والكود كتابتنا بلا اعتماد على مكتبة تشكيل خارجية.
import bidiFactory from 'bidi-js';

const TABLE = {"f":{"621":["fe80","","",""],"622":["fe81","fe82","",""],"623":["fe83","fe84","",""],"624":["fe85","fe86","",""],"625":["fe87","fe88","",""],"626":["fe89","fe8a","fe8b","fe8c"],"627":["fe8d","fe8e","",""],"628":["fe8f","fe90","fe91","fe92"],"629":["fe93","fe94","",""],"62a":["fe95","fe96","fe97","fe98"],"62b":["fe99","fe9a","fe9b","fe9c"],"62c":["fe9d","fe9e","fe9f","fea0"],"62d":["fea1","fea2","fea3","fea4"],"62e":["fea5","fea6","fea7","fea8"],"62f":["fea9","feaa","",""],"630":["feab","feac","",""],"631":["fead","feae","",""],"632":["feaf","feb0","",""],"633":["feb1","feb2","feb3","feb4"],"634":["feb5","feb6","feb7","feb8"],"635":["feb9","feba","febb","febc"],"636":["febd","febe","febf","fec0"],"637":["fec1","fec2","fec3","fec4"],"638":["fec5","fec6","fec7","fec8"],"639":["fec9","feca","fecb","fecc"],"63a":["fecd","fece","fecf","fed0"],"641":["fed1","fed2","fed3","fed4"],"642":["fed5","fed6","fed7","fed8"],"643":["fed9","feda","fedb","fedc"],"644":["fedd","fede","fedf","fee0"],"645":["fee1","fee2","fee3","fee4"],"646":["fee5","fee6","fee7","fee8"],"647":["fee9","feea","feeb","feec"],"648":["feed","feee","",""],"649":["feef","fef0","",""],"64a":["fef1","fef2","fef3","fef4"]},"l":{"622":["fef5","fef6"],"623":["fef7","fef8"],"625":["fef9","fefa"],"627":["fefb","fefc"]}};
const F = {}, LIG = {};
Object.keys(TABLE.f).forEach(function (k) { F[parseInt(k, 16)] = TABLE.f[k].map(function (x) { return x ? parseInt(x, 16) : 0; }); });
Object.keys(TABLE.l).forEach(function (k) { LIG[parseInt(k, 16)] = TABLE.l[k].map(function (x) { return x ? parseInt(x, 16) : 0; }); });
const bidi = bidiFactory();

const isMark = function (c) { return (c >= 0x64B && c <= 0x65F) || c === 0x670 || (c >= 0x6D6 && c <= 0x6ED); };
const isArabic = function (c) { return F[c] || c === 0x640; };
const joinsNext = function (c) { return c === 0x640 || (F[c] && F[c][2] > 0); };       // يتصل بما بعده (له شكل بداية)
const joinsPrev = function (c) { return c === 0x640 || (F[c] && F[c][1] > 0); };       // يتصل بما قبله (له شكل نهاية)

// منطقي → منطقي مشكَّل (أشكال العرض)
export function shape(text) {
  const cs = Array.from(String(text)).map(function (c) { return c.codePointAt(0); }), out = [];
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    if (!isArabic(c)) { out.push(c); continue; }
    let p = -1, n = -1;
    for (let j = i - 1; j >= 0; j--) { if (isMark(cs[j])) continue; p = cs[j]; break; }
    for (let j = i + 1; j < cs.length; j++) { if (isMark(cs[j])) continue; n = cs[j]; break; }
    const prevJoin = p > 0 && joinsNext(p), nextJoin = n > 0 && joinsPrev(n);
    // لام + ألف
    if (c === 0x644 && n > 0 && LIG[n]) {
      let j = i + 1; while (isMark(cs[j])) j++;
      out.push(LIG[n][prevJoin ? 1 : 0] || c); i = j; continue;
    }
    if (c === 0x640) { out.push(c); continue; }
    const f = F[c], canNext = f[2] > 0;
    const form = prevJoin && canNext && nextJoin ? 3 : prevJoin ? 1 : canNext && nextJoin ? 2 : 0;
    out.push(f[form] || f[0] || c);
  }
  return String.fromCodePoint.apply(null, out);
}

// سطر منطقي مشكَّل → حروف بترتيب العرض (من اليسار لليمين)، كل حرف معه فهرسه الأصلي ليُعرف تنسيقه
export function visualChars(line) {
  const levels = bidi.getEmbeddingLevels(line, 'rtl');
  const chars = Array.from(line), idx = chars.map(function (_, i) { return i; }), seg = bidi.getReorderSegments(line, levels);
  // الأقواس وأمثالها تُقلب أولا في مواضعها المنطقية ثم يُعاد الترتيب (الفهرسان متطابقان: النص كله في BMP)
  bidi.getMirroredCharactersMap(line, levels.levels, 0, line.length - 1).forEach(function (v, i) { chars[i] = v; });
  seg.forEach(function (s) {
    const a = chars.slice(s[0], s[1] + 1).reverse(), b = idx.slice(s[0], s[1] + 1).reverse();
    for (let k = 0; k < a.length; k++) { chars[s[0] + k] = a[k]; idx[s[0] + k] = b[k]; }
  });
  return chars.map(function (c, k) { return { c: c, i: idx[k] }; });
}
export function visual(line) { return visualChars(line).map(function (x) { return x.c; }).join(''); }
