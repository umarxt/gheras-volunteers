/* تطوع غراس — الجزء الثاني في لوحة الإدارة: متطلبات حماية الطفل، وورقة Data (الأكواد وبيانات الصرف).
   يعتمد على admin.js (window.ADM). */
(function () {
  "use strict";
  const K = GherasKit, $ = K.$, $$ = K.$$, T = TG, esc = T.esc, toAr = T.toAr;
  const A = window.ADM, ic = A.ic;
  const PC = { "مستوفى": "ok", "بانتظار التحقق": "wait", "مرفوض": "bad", "منتهي": "bad" };
  const loading = (t) => { $("#view").innerHTML = `<div class="wrap step">${A.hero("لوحة الإدارة", t, "")}<p class="empty">جار التحميل…</p></div>`; };
  const addMonths = (m) => { const d = new Date(Date.now() + 3 * 3600e3); d.setUTCDate(d.getUTCDate() + Math.round(Number(m) * 30.4)); return d.toISOString().slice(0, 10); };

  // ===================== الحماية =====================
  let PQ = null, PALL = false;
  async function viewProtection() {
    loading("حماية الطفل");
    try { PQ = await A.call("protQueue", { all: PALL }); } catch (e) { K.toast(e.message); return; }
    const items = PQ.items, pend = items.filter((x) => x.status === "بانتظار التحقق").length;
    $("#view").innerHTML = `<div class="wrap step">${A.hero("لوحة الإدارة", "حماية الطفل", "لا يُسكّن متطوع في دور فيه تعامل مباشر مع الأطفال قبل استيفاء هذه المتطلبات", pend || null)}
      <div class="card"><h2 class="card-title">المرفقات ${PALL ? "(كل السجل)" : "بانتظار التحقق"}</h2>
        <div class="pj-actions"><button class="btn btn-ghost btn-sm" type="button" id="pqAll">${PALL ? "بانتظار التحقق فقط" : "عرض كل السجل"}</button></div>
        <div class="task-list">${items.map((x) => `<div class="task-row"><div><strong>${esc(x.name || x.nationalId)}</strong> <small>— ${esc(x.req)}</small>
            <small>رُفع ${A.fmtDT(x.submittedAt)}${x.verifiedBy ? ` — ${esc(x.verifiedBy)}` : ""}${x.expiresAt ? ` — سارٍ حتى ${esc(T.fmtDate(x.expiresAt))}` : ""}${x.note ? ` — ${esc(x.note)}` : ""}</small></div>
          <div class="task-end"><span class="st-chip ${PC[x.status] || ""}">${esc(x.status)}</span>${x.hasFile ? `<button class="btn btn-line btn-sm" type="button" data-pv="${esc(x.id)}">عرض ومراجعة</button>` : ""}</div></div>`).join("") || '<p class="empty">لا توجد مرفقات بانتظار التحقق</p>'}</div></div>
      <div class="card"><h2 class="card-title">المتطلبات المعتمدة</h2>
        <p class="hint" style="margin:-10px 0 14px">المتطلبات المقترحة مبنية على نظام حماية الطفل (الطفل: من لم يتم ١٨ سنة، وواجب الإبلاغ الفوري في المادة ٢١). عدّلها حسب سياسة الجمعية المعتمدة؛ المتطلب المحذوف يتوقف ولا يُمسح سجله.</p>
        <div id="prList" class="grid">${PQ.reqs.map(reqEditor).join("")}</div>
        <div class="pj-actions" style="margin-top:14px"><button class="btn btn-line btn-icon" type="button" id="prAdd">${ic.plus}متطلب جديد</button><span class="grow"></span><button class="btn btn-primary" type="button" id="prSave">حفظ المتطلبات</button></div></div></div>`;
    $("#pqAll").onclick = () => { PALL = !PALL; viewProtection(); };
    $("#prAdd").onclick = () => { $("#prList").insertAdjacentHTML("beforeend", reqEditor({ id: "", title: "", desc: "", needsFile: true, validMonths: "" })); };
    $("#prSave").onclick = saveReqs;
    $("#view").onclick = (e) => {
      const v = e.target.closest("[data-pv]"); if (v) { reviewFile(items.find((x) => x.id === v.dataset.pv)); return; }
      const rm = e.target.closest("[data-prrm]"); if (rm) rm.closest(".req-ed").remove();
    };
  }
  function reqEditor(q) {
    return `<div class="req-ed" data-id="${esc(q.id || "")}">
      <div class="grid grid-2">${A.fld("", "العنوان", `<input class="input" data-k="title" value="${esc(q.title)}">`)}
        <div class="grid grid-2">${A.fld("", "الصلاحية (أشهر)", `<input class="input" data-k="validMonths" inputmode="numeric" dir="ltr" value="${esc(q.validMonths || "")}" placeholder="بلا انتهاء">`)}
        <label class="toggle" style="align-self:end"><span class="t">يحتاج مرفقا</span><input type="checkbox" data-k="needsFile" ${q.needsFile ? "checked" : ""}><span class="sw" aria-hidden="true"></span></label></div></div>
      ${A.fld("", "الوصف أو نص الإقرار", `<textarea class="textarea" data-k="desc">${esc(q.desc || "")}</textarea>`)}
      <div style="text-align:end"><button class="link-btn" type="button" data-prrm>حذف المتطلب</button></div></div>`;
  }
  async function saveReqs(e) {
    const reqs = $$(".req-ed").map((el) => ({ id: el.dataset.id, title: $('[data-k="title"]', el).value.trim(), desc: $('[data-k="desc"]', el).value.trim(),
      needsFile: $('[data-k="needsFile"]', el).checked, validMonths: T.toEn($('[data-k="validMonths"]', el).value).replace(/\D/g, "") }));
    e.target.disabled = true;
    try { await A.call("protReqsSave", { reqs }); K.toast("حُفظت المتطلبات"); viewProtection(); } catch (x) { K.toast(x.message, 5000); e.target.disabled = false; }
  }
  async function reviewFile(x) {
    A.modal(x.req, '<p class="empty">جار تحميل المرفق…</p>', null, { wide: true });
    let f; try { f = await A.call("protFile", { id: x.id }); } catch (e) { A.closeModal(); K.toast(e.message); return; }
    const url = URL.createObjectURL(T.b64ToBlob(f.b64, f.mime));
    const view = /pdf/.test(f.mime) ? `<iframe class="pdf-frame" src="${url}" title="${esc(x.req)}"></iframe>` : `<img src="${url}" alt="${esc(x.req)}" style="max-width:100%;margin:0 auto;border-radius:12px">`;
    const q = PQ.reqs.find((r) => r.title === x.req) || {};
    const pending = x.status === "بانتظار التحقق";
    A.modal(`${x.req} — ${x.name}`, view + (pending ? `<div class="grid grid-2" style="margin-top:16px">${A.fld("pvExp", "سارٍ حتى", `<input class="input" id="pvExp" type="date" value="${q.validMonths ? addMonths(q.validMonths) : ""}">`)}${A.fld("pvNote", "سبب الرفض (عند الرفض)", '<input class="input" id="pvNote">')}</div>` : ""),
      pending ? `<button class="btn btn-ghost" type="button" data-close>إغلاق</button><span class="grow"></span><button class="btn btn-danger" type="button" id="pvRej">رفض</button><button class="btn btn-ok" type="button" id="pvOk">قبول</button>` : `<span class="grow"></span><button class="btn btn-ghost" type="button" data-close>إغلاق</button>`, { wide: true });
    A.setOnModalClose(() => URL.revokeObjectURL(url));
    const go = async (b, decision) => {
      const note = $("#pvNote").value.trim();
      if (decision === "reject" && !note) { $("#pvNote").classList.add("bad"); K.toast("اكتب سبب الرفض"); return; }
      b.disabled = true;
      try { await A.call("protReview", { id: x.id, decision, expiresAt: $("#pvExp").value, note }); A.closeModal(); K.toast(decision === "approve" ? "قُبل المرفق ووصل المتطوع تنبيه" : "رُفض المرفق ووصل المتطوع السبب", 4000); viewProtection(); }
      catch (e) { K.toast(e.message, 5000); b.disabled = false; }
    };
    if ($("#pvOk")) { $("#pvOk").onclick = (e) => go(e.currentTarget, "approve"); $("#pvRej").onclick = (e) => go(e.currentTarget, "reject"); }
  }

  // ===================== ورقة Data =====================
  // أعمدة ورقة Data في ملف المكافآت (يُبحث عنها بالعنوان، فلا يهم ترتيبها)
  const DATA_COLS = [
    ["code", /كود/], ["name", /^الاسم|اسم الموظف|^اسم/], ["programs", /البرامج|البرنامج/], ["nationalId", /هوية|إقامة|اقامة/], ["phone", /جوال/],
    ["birthDate", /ميلاد/], ["nationality", /جنسية/], ["email", /بريد|إيميل|ايميل/], ["qualification", /مؤهل/], ["major", /تخصص/],
    ["district", /حي/], ["bankName", /بنك|مصرف/], ["iban", /iban|آيبان|ايبان|رقم الحساب/i], ["holder", /صاحب الحساب|اسم الحساب|المستفيد/]
  ];
  const pad = (n) => String(n).padStart(2, "0");
  // تاريخ هجري (أم القرى) → ميلادي، بالبحث حول التقدير مع Intl
  function hijriToIso(hy, hm, hd) {
    let fmt;
    try { fmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" }); } catch (e) { return ""; }
    const parts = (d) => { const o = {}; fmt.formatToParts(d).forEach((p) => (o[p.type] = p.value)); return [parseInt(o.year, 10), parseInt(o.month, 10), parseInt(o.day, 10)]; };
    const est = Date.UTC(Math.round(hy * 0.970229 + 621.5643), 0, 1) + ((hm - 1) * 29.53 + hd) * 864e5;
    for (let k = -420; k <= 420; k++) {
      const d = new Date(est + k * 864e5), p = parts(d);
      if (p[0] === hy && p[1] === hm && p[2] === hd) return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
    }
    return "";
  }
  function birthIso(v) {
    if (v == null || v === "") return "";
    if (typeof v === "number") {
      const d = new Date(Math.round((v - 25569) * 864e5)), y = d.getUTCFullYear();
      if (y < 1600) return hijriToIso(y, d.getUTCMonth() + 1, d.getUTCDate()); // تاريخ هجري حفظه Excel كتاريخ
      return y + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
    }
    const t = T.toEn(String(v)).trim();
    let m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
    if (m && +m[3] < 1600) return hijriToIso(+m[3], +m[1], +m[2]); // هجري: شهر/يوم/سنة
    m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m && +m[1] < 1600) return hijriToIso(+m[1], +m[2], +m[3]);
    return T.isoDate(t);
  }
  function cleanId(v) {
    if (typeof v === "number") return String(Math.round(v));
    return T.toEn(String(v || "")).replace(/\D/g, "");
  }
  function cleanPhone(v) {
    let p = T.toEn(String(v == null ? "" : typeof v === "number" ? Math.round(v) : v)).replace(/\D/g, "");
    if (/^9665\d{8}$/.test(p)) p = "0" + p.slice(3);
    if (/^5\d{8}$/.test(p)) p = "0" + p;
    return /^05\d{8}$/.test(p) ? p : "";
  }
  async function readDataSheet(file) {
    const XLSX = await T.loadXlsx();
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const name = wb.SheetNames.find((n) => /^data$/i.test(n.trim())) || wb.SheetNames.find((n) => {
      const a = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" }).slice(0, 6);
      return a.some((r) => r.some((c) => /كود/.test(String(c))) && r.some((c) => /هوية/.test(String(c))));
    });
    if (!name) throw new Error("ما لقينا ورقة Data (أعمدة الكود ورقم الهوية)");
    const aoa = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: "" });
    const hi = aoa.findIndex((r) => r.some((c) => /كود/.test(String(c))) && r.some((c) => /هوية/.test(String(c))));
    if (hi < 0) throw new Error("ما لقينا صف العناوين في ورقة Data");
    const head = aoa[hi].map((c) => String(c).trim()), col = {};
    DATA_COLS.forEach(([k, re]) => { const i = head.findIndex((h, j) => h && re.test(h) && !Object.values(col).includes(j)); if (i >= 0) col[k] = i; });
    if (col.nationalId == null || col.code == null) throw new Error("ورقة Data تحتاج عمودي الكود ورقم الهوية");
    const rows = [];
    aoa.slice(hi + 1).forEach((r, n) => {
      const g = (k) => (col[k] == null ? "" : r[col[k]]);
      const id = cleanId(g("nationalId")), code = String(g("code") || "").trim();
      if (!id && !code) return;
      rows.push({ row: hi + n + 2, code, nationalId: id, name: String(g("name") || "").replace(/\s+/g, " ").trim(), programs: String(g("programs") || "").trim(),
        phone: cleanPhone(g("phone")), email: String(g("email") || "").trim().toLowerCase(), birthDate: birthIso(g("birthDate")), nationality: String(g("nationality") || "").trim(),
        qualification: String(g("qualification") || "").trim(), major: String(g("major") || "").trim(), district: String(g("district") || "").trim(),
        bankName: String(g("bankName") || "").trim(), iban: String(g("iban") || "").replace(/\s+/g, "").toUpperCase(), holder: String(g("holder") || "").trim() });
    });
    return { sheet: name, rows, cols: Object.keys(col) };
  }
  let DS = null, DQ = "";
  async function viewData() {
    loading("ورقة Data");
    try { DS = await A.call("dataSummary", { q: DQ }); } catch (e) { K.toast(e.message); return; }
    $("#view").innerHTML = `<div class="wrap step">${A.hero("لوحة الإدارة", "ورقة Data", "أكواد المتطوعين وبيانات صرفهم من ورقة Data في ملف المكافآت. الكود يربط المتطوع بالمسير", DS.noCode.length || null)}
      <div class="stat-row"><div class="stat" style="cursor:default"><b>${toAr(DS.payees)}</b><span>في ورقة Data</span></div><div class="stat" style="cursor:default"><b>${toAr(DS.withIban)}</b><span>بآيبان صحيح</span></div>
        <div class="stat" style="cursor:default"><b>${toAr(DS.coded)}</b><span>متطوع مربوط بكوده</span></div><div class="stat" style="cursor:default;--c:var(--st-changes)"><b>${toAr(DS.noCode.length)}</b><span>معتمد بلا كود</span></div></div>
      <div class="card"><h2 class="card-title">استيراد ورقة Data</h2>
        <p class="hint" style="margin:-10px 0 14px">ارفع ملف المكافآت كما هو، ونقرأ منه ورقة Data فقط: الكود والهوية والجوال والبنك والآيبان. نكمل الفارغ في سجل المتطوعين ولا نمسح شيئا.${DS.lastImport ? ` آخر استيراد: ${A.fmtDT(DS.lastImport)}.` : ""}</p>
        <label class="btn btn-primary btn-icon" style="display:inline-flex;cursor:pointer">${ic.up || ""}اختر ملف Excel<input type="file" id="dsFile" hidden accept=".xlsx,.xls"></label></div>
      <div class="card"><h2 class="card-title">بحث</h2><div class="verify-row"><input class="input" id="dsQ" value="${esc(DQ)}" placeholder="الاسم أو الكود أو جزء من الهوية"><button class="btn btn-line btn-sm" type="button" id="dsGo">ابحث</button></div>
        ${DS.found.length ? `<div class="task-list" style="margin-top:12px">${DS.found.map((x) => `<div class="task-row"><div><strong>${esc(x.name)}</strong><small><bdi dir="ltr">${esc(x.code)}</bdi> — ${esc(x.bankName || "بلا بنك")} — <bdi dir="ltr">${esc(x.iban || "بلا آيبان")}</bdi></small></div></div>`).join("")}</div>` : DQ ? '<p class="empty">لا نتائج</p>' : ""}</div>
      ${DS.noCode.length ? `<div class="card"><h2 class="card-title">معتمدون بلا كود</h2><p class="hint" style="margin:-10px 0 12px">لا يدخل المسير إلا متطوع مربوط بكوده. أضفهم في ورقة Data ثم أعد الاستيراد، أو اربط الكود هنا.</p>
        <div class="task-list">${DS.noCode.map((x) => `<div class="task-row"><div><strong>${esc(x.name)}</strong><small>${esc(x.programName)} — <bdi dir="ltr">${esc(x.regId)}</bdi></small></div>
          <div class="task-end"><div class="verify-row"><input class="input" data-codefor="${esc(x.nationalId)}" placeholder="الكود" dir="ltr" style="width:120px"><button class="btn btn-line btn-sm" type="button" data-setcode="${esc(x.nationalId)}">ربط</button></div></div></div>`).join("")}</div></div>` : ""}
    </div>`;
    $("#dsFile").onchange = (e) => { const f = e.target.files[0]; if (f) importData(f); };
    const search = () => { DQ = $("#dsQ").value.trim(); viewData(); };
    $("#dsGo").onclick = search;
    $("#dsQ").onkeydown = (e) => { if (e.key === "Enter") search(); };
    $("#view").onclick = async (e) => {
      const b = e.target.closest("[data-setcode]"); if (!b) return;
      const id = b.dataset.setcode, code = $(`[data-codefor="${id}"]`).value.trim();
      if (!code) { K.toast("اكتب الكود"); return; }
      b.disabled = true;
      try { await A.call("setCode", { nationalId: id, code }); K.toast("رُبط الكود"); viewData(); } catch (x) { K.toast(x.message, 5000); b.disabled = false; }
    };
  }
  async function importData(file) {
    let d;
    try { d = await readDataSheet(file); } catch (e) { K.toast(e.message || "تعذر قراءة الملف", 5000); return; }
    const bad = d.rows.filter((r) => !/^[12]\d{9}$/.test(r.nationalId) || !r.code);
    const noIban = d.rows.filter((r) => r.iban && !/^SA\d{22}$/.test(r.iban));
    const noBirth = d.rows.filter((r) => !r.birthDate).length;
    A.modal("مراجعة ورقة Data قبل الحفظ", `<div class="stat-row">
        <div class="stat" style="cursor:default;--c:var(--st-approved)"><b>${toAr(d.rows.length - bad.length)}</b><span>صف صالح</span></div>
        <div class="stat" style="cursor:default;--c:var(--st-rejected)"><b>${toAr(bad.length)}</b><span>صف يُتجاوز</span></div>
        <div class="stat" style="cursor:default;--c:var(--st-changes)"><b>${toAr(noIban.length)}</b><span>آيبان غير صحيح</span></div></div>
      <p class="hint">الورقة: «${esc(d.sheet)}». الأعمدة المقروءة: ${toAr(d.cols.length)} من ${toAr(DATA_COLS.length)}.${noBirth ? ` ${toAr(noBirth)} بلا تاريخ ميلاد مفهوم.` : ""}</p>
      ${bad.length ? `<ul class="hint" style="max-height:180px;overflow:auto">${bad.slice(0, 40).map((r) => `<li>صف ${toAr(r.row)} — ${esc(r.name || "")}: ${!r.code ? "بلا كود" : "رقم الهوية غير صحيح"}</li>`).join("")}</ul>` : ""}`,
      `<button class="btn btn-ghost" type="button" data-close>إلغاء</button><span class="grow"></span><button class="btn btn-primary" type="button" id="dsSave">احفظ ${toAr(d.rows.length - bad.length)} صف</button>`);
    $("#dsSave").onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = "جار الحفظ…";
      try {
        const r = await A.call("importData", { rows: d.rows.filter((x) => !bad.includes(x)) });
        A.closeModal(); K.toast(`حُفظت ورقة Data: ${toAr(r.added || 0)} جديد، ${toAr(r.updated || 0)} محدّث${r.linkedRegs ? `، ورُبط ${toAr(r.linkedRegs)} تسجيل بكوده` : ""}`, 5000); viewData();
      } catch (x) { K.toast(x.message, 5000); e.target.disabled = false; e.target.textContent = "احفظ"; }
    };
  }

  A.addTab("protection", "الحماية", ["admin"], viewProtection, { adminIndex: 3 });
  A.addTab("datasheet", "ورقة Data", ["admin"], viewData, { adminIndex: 4 });
  // للاختبار
  A.dataSheet = { birthIso, hijriToIso, cleanPhone };
})();
