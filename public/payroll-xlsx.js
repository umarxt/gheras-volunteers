/* كشف مكافآت المتعاونين بصيغة Excel، مطابق لنموذج الجمعية الحالي:
   الورقة «MM - الشهر» بالأعمدة A–AA (م، الرقم الوظيفي، الاسم، الوظيفة، الساعات، أجر الساعة، مكافأة، سلف، غياب، الصافي بمعادلته،
   البرنامج الأساسي، البنك، الاسم للتحويل، توزيع مراكز التكلفة، الإجمالي، داخلي، ملاحظات)، وصف الإجمالي بـ SUBTOTAL، وصف التواقيع.
   وورقة «Data» بأعمدة سجل المتعاونين.
   يبني الملف بلا مكتبات (OOXML + zip بلا ضغط)، فيعمل في المتصفح وفي Node للاختبار: PayrollXlsx.build(data) → Uint8Array */
(function (root) {
  "use strict";
  const enc = new TextEncoder();
  const xe = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  const col = (n) => { let s = ""; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

  // ——— zip (تخزين بلا ضغط) ———
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const out = [], cen = []; let off = 0;
    const T = 0, D = (2026 - 1980) << 9 | 1 << 5 | 1;
    files.forEach((f) => {
      const name = enc.encode(f.name), data = typeof f.data === "string" ? enc.encode(f.data) : f.data, crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, T, true); h.setUint16(12, D, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
      h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      out.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, T, true); c.setUint16(14, D, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      cen.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    });
    const cenSize = cen.reduce((t, b) => t + b.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cenSize, true); e.setUint32(16, off, true);
    const all = out.concat(cen, [new Uint8Array(e.buffer)]);
    const buf = new Uint8Array(all.reduce((t, b) => t + b.length, 0));
    let p = 0; all.forEach((b) => { buf.set(b, p); p += b.length; });
    return buf;
  }

  // ——— الأنماط ———
  function Styles() {
    const fonts = ['<font><sz val="10"/><color rgb="FF000000"/><name val="Noto Sans Arabic"/><family val="2"/></font>'];
    const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
    const fmts = [], xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], memo = {};
    const idx = (arr, x) => { let i = arr.indexOf(x); if (i < 0) { arr.push(x); i = arr.length - 1; } return i; };
    const BUILTIN = { "General": 0, "0": 1, "0.00": 2, "#,##0": 3, "@": 49 };
    return {
      id(o) {
        const k = JSON.stringify(o); if (memo[k] != null) return memo[k];
        const f = o.font || {};
        const font = idx(fonts, `<font>${f.b ? "<b/>" : ""}<sz val="${f.sz || 10}"/><color rgb="${f.color || "FF000000"}"/><name val="${f.name || "Noto Sans Arabic"}"/><family val="2"/></font>`);
        const fill = o.fill ? idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="${o.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
        const b = o.border || "", side = (k) => (b.indexOf(k) >= 0 ? `<${k} style="thin"><color auto="1"/></${k}>` : `<${k}/>`);
        const border = b ? idx(borders, `<border>${side("left")}${side("right")}${side("top")}${side("bottom")}<diagonal/></border>`) : 0;
        let num = 0;
        if (o.fmt) { num = BUILTIN[o.fmt]; if (num == null) { num = 164 + idx(fmts, o.fmt); } }
        const al = `<alignment${o.h ? ` horizontal="${o.h}"` : ""} vertical="${o.v || "center"}"${o.wrap ? ' wrapText="1"' : ""} readingOrder="2"/>`;
        xfs.push(`<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al}</xf>`);
        return (memo[k] = xfs.length - 1);
      },
      xml() {
        return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${fmts.length ? `<numFmts count="${fmts.length}">${fmts.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xe(f)}"/>`).join("")}</numFmts>` : ""}<fonts count="${fonts.length}">${fonts.join("")}</fonts><fills count="${fills.length}">${fills.join("")}</fills><borders count="${borders.length}">${borders.join("")}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
      }
    };
  }

  // ——— ورقة ———
  function Sheet() {
    const rows = {}, merges = [];
    return {
      rows, merges,
      set(r, c, v, s) { const row = rows[r] = rows[r] || { cells: {} }; row.cells[c] = [v, s]; },
      height(r, h) { (rows[r] = rows[r] || { cells: {} }).ht = h; },
      merge(a) { merges.push(a); },
      xml(o) {
        const body = Object.keys(rows).map(Number).sort((a, b) => a - b).map((r) => {
          const row = rows[r];
          const cells = Object.keys(row.cells).map(Number).sort((a, b) => a - b).map((c) => {
            const [v, s] = row.cells[c], ref = col(c) + r, st = s ? ` s="${s}"` : "";
            if (v == null || v === "") return `<c r="${ref}"${st}/>`;
            if (typeof v === "number") return `<c r="${ref}"${st}><v>${isFinite(v) ? v : 0}</v></c>`;
            if (String(v)[0] === "=") return `<c r="${ref}"${st}><f>${xe(String(v).slice(1))}</f></c>`;
            return `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${xe(v)}</t></is></c>`;
          }).join("");
          return `<row r="${r}"${row.ht ? ` ht="${row.ht}" customHeight="1"` : ""}>${cells}</row>`;
        }).join("");
        const cols = (o.widths || []).map(([c, w, hidden]) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"${hidden ? ' hidden="1"' : ""}/>`).join("");
        const pane = o.freeze ? `<pane${o.freeze.x ? ` xSplit="${o.freeze.x}"` : ""} ySplit="${o.freeze.y}" topLeftCell="${col(o.freeze.x || 0)}${o.freeze.y + 1}" activePane="bottomLeft" state="frozen"/>` : "";
        return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView rightToLeft="1" showGridLines="0" workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${cols ? `<cols>${cols}</cols>` : ""}<sheetData>${body}</sheetData>${o.filter ? `<autoFilter ref="${o.filter}"/>` : ""}${merges.length ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : ""}<pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
      }
    };
  }

  const NAVY = "FF1C3979", TEAL = "FF12B8B7", GRAY = "FF6F6F6E", ORANGE = "FFFF9900", PEACH = "FFFCE5CD", WHITE = "FFFFFFFF", ALL = "left right top bottom";

  function build(d) {
    const S = Styles(), sh = Sheet();
    const P = d.programs || [], n = P.length;
    const C = { m: 0, code: 1, name: 2, role: 3, hours: 4, rate: 5, bonus: 6, adv: 7, abs: 8, net: 9, paid: 10, main: 11, bank: 12, tname: 13, dist: 14 };
    C.total = C.dist + n; C.internal = C.total + 1; C.monthly = C.total + 2; C.kind = C.total + 3; C.notes = C.total + 4;
    const L = (c) => col(c), last = C.notes;
    // ——— الترويسة ———
    const hidden = S.id({ font: { b: 1, sz: 9, color: WHITE }, h: "center" });
    sh.height(1, 14.25); sh.height(2, 14.25);
    sh.set(2, 2, d.month, hidden); sh.set(2, 3, "صفحة رقم ( 1 )", hidden); sh.set(2, 4, "من ( 1 )", S.id({ font: { b: 1, sz: 9, color: WHITE }, h: "right" }));
    sh.height(3, 51.75); sh.set(3, 0, `="كشف مكافآت المتعاونين عن شهر "&C2&" ${d.year}مـ"`, S.id({ font: { b: 1, sz: 22, color: NAVY }, h: "center" })); sh.merge(`A3:${L(C.net)}3`);
    sh.height(4, 39.75); sh.set(4, 0, "البرامج والمشاريع", S.id({ font: { b: 1, sz: 18, color: "FF4BACC6" }, h: "center" })); sh.merge(`A4:${L(C.net)}4`);
    sh.height(5, 32.25);
    sh.set(5, C.hours, "", 0); sh.merge(`${L(C.hours)}5:${L(C.rate)}5`);
    sh.set(5, C.bonus, "إضافات", S.id({ font: { b: 1, sz: 14, color: NAVY }, fill: "FFF3F3F3", border: "left top", h: "center" }));
    sh.set(5, C.adv, "خصومات", S.id({ font: { b: 1, sz: 14, color: "FFFF0000" }, fill: "FFF3F3F3", border: "right top", h: "center" })); sh.set(5, C.abs, "", S.id({ fill: "FFF3F3F3", border: "right top" }));
    sh.merge(`${L(C.adv)}5:${L(C.abs)}5`);
    if (n) { sh.set(5, C.dist, "توزيع مراكز التكلفة ", S.id({ font: { b: 1, sz: 9, color: "FF4BACC6" }, fill: "FFF3F3F3", h: "center", wrap: 1 })); for (let i = 1; i < n; i++) sh.set(5, C.dist + i, "", S.id({ fill: "FFF3F3F3" })); if (n > 1) sh.merge(`${L(C.dist)}5:${L(C.dist + n - 1)}5`); }
    sh.height(6, 54);
    const head = (c, t, o) => sh.set(6, c, t, S.id(Object.assign({ font: { b: 1, sz: 11, color: WHITE }, fill: TEAL, border: "left right bottom", h: "center", wrap: 1 }, o || {})));
    head(C.m, "م"); head(C.code, "الرقم\nالوظيفي"); head(C.name, "اسم الموظف/ة", { font: { b: 1, sz: 14, color: WHITE } }); head(C.role, "الوظيفة");
    head(C.hours, "عدد الساعات"); head(C.rate, "أجر الساعة"); head(C.bonus, "مكافأة\n(بالريال)"); head(C.adv, "سلف\n(بالريال)"); head(C.abs, "غياب أو جزاء (بالساعات)");
    head(C.net, "صافي المستحق", { font: { b: 1, sz: 12, color: WHITE }, fill: GRAY }); head(C.paid, "المكافأة المدفوعة"); head(C.main, "البرنامج الأساسي");
    head(C.bank, "اسم البنك "); head(C.tname, "الاسم للتحويل ");
    P.forEach((p, i) => head(C.dist + i, p, { font: { b: 1, sz: 9, color: WHITE }, fill: ORANGE, border: "" }));
    const plain = { font: { b: 1, sz: 9, color: "FF000000" }, fill: null, border: "left right bottom" };
    head(C.total, "الاجمالي ", plain); head(C.internal, "داخلي ", plain); head(C.monthly, "إجمالي الأجر الشهري", plain); head(C.kind, "نوع الدوام", plain); head(C.notes, "ملاحظات", plain);
    // ——— الصفوف ———
    const st = {
      m: S.id({ font: { b: 1, sz: 14, color: NAVY }, fill: WHITE, border: ALL, h: "center", fmt: "@" }),
      code: S.id({ font: { b: 1, sz: 12, color: NAVY }, fill: WHITE, border: ALL, h: "center" }),
      name: S.id({ font: { b: 1, sz: 11, color: NAVY }, fill: WHITE, border: "left top bottom", h: "right" }),
      text: S.id({ font: { b: 1, sz: 11, color: NAVY }, border: ALL, h: "center", wrap: 1 }),
      hours: S.id({ font: { b: 1, sz: 12, color: NAVY }, border: ALL, h: "center", fmt: "0.##" }),
      rate: S.id({ font: { b: 1, sz: 12, color: NAVY }, border: "left right bottom", h: "right", fmt: "0.##" }),
      money: S.id({ font: { b: 1, sz: 12, color: NAVY }, border: ALL, h: "center", fmt: "#,##0" }),
      net: S.id({ font: { b: 1, sz: 14, color: WHITE }, fill: GRAY, border: ALL, h: "right", fmt: "#,##0" }),
      dist: S.id({ font: { b: 1 }, fill: PEACH, border: ALL, h: "center", fmt: "#,##0" }),
      sum: S.id({ font: { b: 1 }, border: ALL, h: "center", fmt: "0" }),
      diff: S.id({ font: { b: 1 }, border: ALL, h: "center", fmt: "0.00" }),
      notes: S.id({ font: { sz: 10, name: "Calibri" }, border: "left right bottom", wrap: 1 })
    };
    const rows = d.rows || [], first = 7, lastRow = first + Math.max(rows.length, 1) - 1;
    rows.forEach((x, i) => {
      const r = first + i;
      sh.height(r, 42.75);
      sh.set(r, C.m, String(i + 1), st.m); sh.set(r, C.code, x.code || "", st.code); sh.set(r, C.name, x.name, st.name); sh.set(r, C.role, x.role || "", st.text);
      sh.set(r, C.hours, x.hours, st.hours); sh.set(r, C.rate, x.rate, st.rate); sh.set(r, C.bonus, x.bonus || 0, st.money); sh.set(r, C.adv, x.deduct || "", st.money);
      sh.set(r, C.abs, x.absent || 0, st.money);
      sh.set(r, C.net, `=ROUND((${L(C.hours)}${r}*${L(C.rate)}${r})-(${L(C.adv)}${r}+(${L(C.abs)}${r}*${L(C.rate)}${r}))+${L(C.bonus)}${r},0)`, st.net);
      sh.set(r, C.paid, "", st.money); sh.set(r, C.main, x.mainProgram || "", st.text); sh.set(r, C.bank, x.bankName || "", st.text); sh.set(r, C.tname, x.transferName || "", st.text);
      P.forEach((p, k) => sh.set(r, C.dist + k, (x.dist || {})[p] || "", st.dist));
      if (n) sh.set(r, C.total, `=sum(${L(C.dist)}${r}:${L(C.dist + n - 1)}${r})`, st.sum);
      sh.set(r, C.internal, `=${L(C.net)}${r}-${L(C.total)}${r}`, st.diff);
      sh.set(r, C.monthly, "", st.sum); sh.set(r, C.kind, "", st.sum); sh.set(r, C.notes, x.notes || "", st.notes);
    });
    // ——— الإجمالي والتواقيع ———
    const tr = lastRow + 1;
    sh.height(tr, 42.75);
    sh.set(tr, 0, "الإجمالى", S.id({ font: { b: 1, sz: 14, color: NAVY }, fill: WHITE, border: "left top bottom", h: "center" })); sh.set(tr, 1, "", st.code); sh.set(tr, 2, "", st.name); sh.merge(`A${tr}:C${tr}`);
    sh.set(tr, C.role, "", st.text);
    const subtotal = (c, s) => sh.set(tr, c, `=SUBTOTAL(9,${L(c)}${first}:${L(c)}${lastRow})`, s);
    [C.hours, C.rate].forEach((c) => subtotal(c, st.hours)); [C.bonus, C.adv, C.abs].forEach((c) => subtotal(c, st.money)); subtotal(C.net, st.net);
    for (let k = 0; k < n; k++) subtotal(C.dist + k, st.dist);
    if (n) subtotal(C.total, st.sum);
    sh.set(tr, C.internal, `=${L(C.net)}${tr}-${L(C.total)}${tr}`, st.diff);
    const sr = tr + 1, sig = S.id({ font: { b: 1, sz: 14, color: "FF1C4587" }, h: "center", wrap: 1 });
    sh.height(sr, 81.75);
    sh.set(sr, 0, "مدير البرنامج", sig); sh.merge(`A${sr}:B${sr}`); sh.set(sr, C.role, "المحاسب", sig);
    sh.set(sr, C.rate, "المدير التنفيذي", sig); sh.merge(`${L(C.rate)}${sr}:${L(C.bonus)}${sr}`);
    sh.set(sr, C.abs, "المدير المالي", sig); sh.merge(`${L(C.abs)}${sr}:${L(C.net)}${sr}`);
    sh.height(sr + 1, 38.25);
    const widths = [[0, 8], [1, 11.1], [2, 38.4], [3, 25], [4, 12.4], [5, 11.3], [6, 14.4], [C.paid, 15, true], [C.main, 21.3], [C.bank, 16.1], [C.tname, 20.9], [C.notes, 31]];
    P.forEach((p, k) => widths.push([C.dist + k, k === 4 ? 11.7 : 12.9]));
    widths.sort((a, b) => a[0] - b[0]);
    const main = sh.xml({ widths, freeze: { y: 6 }, filter: `A6:${L(last + 1)}${lastRow}` });

    // ——— ورقة Data ———
    const ds = Sheet();
    const DH = ["م", "كود الموظف", "اسم الموظف/ ـة", "البرامج التي شارك فيها", "رقم الهوية", "رقم الجوال", "تاريخ الميلاد", "الجنسية", "البريد الإلكتروني", "المؤهل", "التخصص",
      "المهنة في الاقامة :", "الحي السكني", "تاريخ نهاية الإقامة", "اسم الكفيل", "البنك", "رقم الحساب البنكي\n(IBAN)", "صورة الحساب", "صاحب الحساب", "صورة من الهوية /اقامة",
      "صورة من المؤهل ", "السيرة الذاتية ", "العمل الحالي", "سنوات الخبرة ", "تاريخ / أول المباشرة", "تاريخ / آخر المباشرة"];
    ds.height(1, 45);
    ds.set(1, 4, `سجل بيانات المتعاونين والمتطوعين في الجمعية\nكشف ${d.month} ${d.year}`, S.id({ font: { b: 1, sz: 14, color: NAVY }, h: "center", wrap: 1 })); ds.merge("E1:N1");
    ds.set(1, 15, "بــيانات الحساب البنكي", S.id({ font: { b: 1, sz: 12, color: WHITE }, fill: GRAY, h: "center" })); ds.merge("P1:S1");
    ds.height(2, 42);
    const dh = S.id({ font: { b: 1, sz: 11, color: WHITE }, fill: TEAL, border: ALL, h: "center", wrap: 1 });
    DH.forEach((t, i) => ds.set(2, i, t, dh));
    const dc = S.id({ border: ALL, h: "center", wrap: 1 }), dt = S.id({ border: ALL, h: "center", fmt: "@" });
    (d.data || []).forEach((x, i) => {
      const r = 3 + i, v = [String(i + 1), x.code, x.name, x.programs, x.nationalId, x.phone, x.birthDate, x.nationality, x.email, x.qualification, x.major, "", x.district, "", "", x.bankName, x.iban, "", x.holder];
      v.forEach((val, c) => ds.set(r, c, val == null ? "" : String(val), c === 4 || c === 5 || c === 16 ? dt : dc));
    });
    const dw = [7, 19.4, 42, 29, 17.6, 25.1, 22.7, 17.9, 38.9, 17.9, 24, 32, 16.4, 20.6, 22.3, 18.3, 36.4, 30.6, 22].map((w, i) => [i, w]);
    const data = ds.xml({ widths: dw, freeze: { x: 3, y: 2 } });

    const name = String(d.sheetName || "المسير").replace(/[\[\]:*?\/\\]/g, "-").slice(0, 31);
    const files = [
      { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
      { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
      { name: "docProps/core.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe("كشف مكافآت المتعاونين — " + d.month + " " + d.year)}</dc:title><dc:creator>تطوع غراس</dc:creator></cp:coreProperties>` },
      { name: "xl/workbook.xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="${xe(name)}" sheetId="1" r:id="rId1"/><sheet name="Data" sheetId="2" r:id="rId2"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${xe(name).replace(/'/g, "''")}'!$A$6:$${L(last + 1)}$${lastRow}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` },
      { name: "xl/_rels/workbook.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { name: "xl/worksheets/sheet1.xml", data: main },
      { name: "xl/worksheets/sheet2.xml", data: data },
      { name: "xl/styles.xml", data: S.xml() }
    ];
    return zip(files);
  }

  const api = { build };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PayrollXlsx = api;
})(typeof window !== "undefined" ? window : this);
