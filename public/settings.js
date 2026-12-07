/* تطوع غراس — الإعدادات الرئيسية: المدراء والمدير المالي، المواثيق، الأختام والتواقيع، بيانات الجمعية.
 * تُسجَّل الأقسام في ADM.settingsSections، ويعرضها admin.js داخل صفحة «الإعدادات الرئيسية». كل قسم يحفظ بنفسه. */
(function () {
  "use strict";
  const K = GherasKit, $ = K.$, $$ = K.$$, T = TG, esc = T.esc, toAr = T.toAr;
  const call = (a, d) => ADM.call(a, d);
  let M = null; // آخر حالة من الخادم
  async function load() { M = await call("mainSettings"); return M; }
  const pickImg = async (file, max) => T.transparentPng(file, max || 700);
  const thumb = (src, empty) => `<span class="sig-thumb">${src ? `<img src="${esc(src)}" alt="">` : `<em>${empty || "لم يُرفع"}</em>`}</span>`;
  const R = { exec: "المدير التنفيذي", programs: "مدير إدارة البرامج والأثر التنموي", finance: "المدير المالي" };
  const HINT = { exec: "يعتمد المسير في مرحلته الأخيرة.", programs: "يعتمد مسير البرامج والأثر التنموي.", finance: "يراجع المسير ويصدّره للصرف، ويرى بيانات الصرف." };

  // ===================== المدراء والمدير المالي =====================
  async function managers(el) {
    el.innerHTML = '<p class="empty">جار التحميل…</p>';
    try { await load(); } catch (e) { el.innerHTML = `<p class="empty">${esc(e.message)}</p>`; return; }
    const card = (a) => `<div class="card"><h2 class="card-title">${esc(R[a.role] || a.label)}</h2><p class="hint" style="margin:-10px 0 14px">${HINT[a.role] || ""} يدخل برمز تحقق يصله على جواله.</p>
      <div class="sup-list">${a.people.map((x) => `<div class="sup-row" style="${x.active ? "" : "opacity:.55"}"><div><h4>${esc(x.name)}${x.active ? "" : " (معطّل)"}</h4><small>${esc(x.title || "")} — <bdi dir="ltr">${esc(x.phone || "بلا جوال")}</bdi></small></div>
        <span class="sup-sigs">${thumb(x.signature, "بلا توقيع")}${thumb(x.stamp, "بلا ختم")}</span>
        <button class="btn btn-line btn-sm" type="button" data-ap-edit="${esc(a.role)}|${esc(x.id)}">تعديل</button></div>`).join("") || '<p class="empty">لم يُعيَّن أحد بعد</p>'}</div>
      <div class="row-actions" style="margin-top:14px"><button class="btn btn-primary btn-sm btn-icon" type="button" data-ap-new="${esc(a.role)}">${ADM.ic.plus}إضافة</button></div></div>`;
    el.innerHTML = `<p class="hint" style="margin:0 0 14px">هنا تُدار حسابات المعتمدين الثلاثة. المشاريع ومديروها ونوابهم يُعيَّنون من تبويب «المشاريع»، وبقية الحسابات من تبويب «الحسابات».</p>${M.approvers.map(card).join("")}`;
    el.onclick = (e) => {
      const ed = e.target.closest("[data-ap-edit]"), nw = e.target.closest("[data-ap-new]");
      if (ed) { const [role, id] = ed.dataset.apEdit.split("|"); approverForm(role, M.approvers.find((a) => a.role === role).people.find((x) => x.id === id)); }
      else if (nw) approverForm(nw.dataset.apNew, null);
    };
  }
  function approverForm(role, x) {
    const f = ADM.fld, i = ADM.inp;
    let sig = "", stamp = "", clearSig = false, clearStamp = false;
    ADM.modal((x ? "تعديل: " : "إضافة ") + R[role], `<div class="grid">
      ${f("apName", "الاسم الكامل", i("apName", x && x.name))}
      <div class="grid grid-2">${f("apTitle", "الصفة", i("apTitle", x && x.title || R[role]))}${f("apPhone", "الجوال", i("apPhone", x && x.phone, 'inputmode="tel" dir="ltr" maxlength="10" placeholder="05xxxxxxxx"'), "يدخل به برمز تحقق")}</div>
      <div class="grid grid-2">${f("apEmail", "البريد الإلكتروني", i("apEmail", x && x.email, 'type="email" dir="ltr"'))}${f("apNid", "رقم الهوية (اختياري)", i("apNid", x && x.nationalId, 'inputmode="numeric" dir="ltr" maxlength="10"'))}</div>
      <div class="field"><span class="field-label">التوقيع</span><div class="img-pick"><span id="apSigBox">${thumb(x && x.signature)}</span><label class="btn btn-line btn-sm">ارفع صورة<input type="file" id="apSig" accept="image/*" hidden></label>${x && x.signature ? '<button class="btn btn-ghost btn-sm" type="button" id="apSigDel">حذف</button>' : ""}</div></div>
      <div class="field"><span class="field-label">الختم الشخصي (اختياري)</span><div class="img-pick"><span id="apStampBox">${thumb(x && x.stamp)}</span><label class="btn btn-line btn-sm">ارفع صورة<input type="file" id="apStamp" accept="image/*" hidden></label>${x && x.stamp ? '<button class="btn btn-ghost btn-sm" type="button" id="apStampDel">حذف</button>' : ""}</div><p class="hint">نشيل البياض من الصورة تلقائيا.</p></div>
      <p class="form-msg" id="apMsg" role="alert"></p></div>`,
      `${x ? '<button class="btn btn-danger" type="button" id="apRemove">إزالة الصفة</button>' : ""}<span class="grow"></span><button class="btn btn-ghost" type="button" data-close>إلغاء</button><button class="btn btn-primary" type="button" id="apSave">حفظ</button>`);
    $("#apSig").onchange = async (e) => { const fl = e.target.files[0]; if (!fl) return; sig = await pickImg(fl); clearSig = false; $("#apSigBox").innerHTML = thumb(sig); };
    $("#apStamp").onchange = async (e) => { const fl = e.target.files[0]; if (!fl) return; stamp = await pickImg(fl); clearStamp = false; $("#apStampBox").innerHTML = thumb(stamp); };
    if ($("#apSigDel")) $("#apSigDel").onclick = () => { sig = ""; clearSig = true; $("#apSigBox").innerHTML = thumb(""); };
    if ($("#apStampDel")) $("#apStampDel").onclick = () => { stamp = ""; clearStamp = true; $("#apStampBox").innerHTML = thumb(""); };
    if ($("#apRemove")) $("#apRemove").onclick = async (e) => {
      const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "اضغط مرة ثانية للتأكيد"; return; }
      try { await call("approverRemove", { id: x.id, role }); ADM.closeModal(); K.toast("أُزيلت الصفة"); managers($("#setSecBody")); } catch (err) { $("#apMsg").textContent = err.message; }
    };
    $("#apSave").onclick = async (e) => {
      e.target.disabled = true;
      try {
        await call("approverSave", { role, person: { id: x ? x.id : "", name: $("#apName").value.trim(), title: $("#apTitle").value.trim(), phone: T.toEn($("#apPhone").value).replace(/\D/g, ""),
          email: $("#apEmail").value.trim(), nationalId: T.toEn($("#apNid").value).replace(/\D/g, ""), signature: sig, stamp, clearSignature: clearSig, clearStamp } });
        ADM.closeModal(); K.toast("حُفظ"); managers($("#setSecBody"));
      } catch (err) { $("#apMsg").textContent = err.message; e.target.disabled = false; }
    };
  }

  // ===================== المواثيق =====================
  async function charters(el) {
    el.innerHTML = '<p class="empty">جار التحميل…</p>';
    try { await load(); } catch (e) { el.innerHTML = `<p class="empty">${esc(e.message)}</p>`; return; }
    const hasDef = M.charters.some((c) => c.isDefault);
    const row = (c) => `<div class="sup-row" style="${c.active ? "" : "opacity:.55"}"><div><h4>${esc(c.name)}</h4><small>${c.isDefault ? "الافتراضي — " : ""}${c.usedBy ? "مستخدم في " + toAr(c.usedBy) + " برنامج/مشروع" : "غير مستخدم"}${c.active ? "" : " — معطّل"}</small>${c.unknown.length ? `<div class="chips" style="margin-top:6px">${c.unknown.map((k) => `<span class="chip warn" title="مكان متغير بلا قيمة، اكتب قيمته من تعديل الميثاق">{${esc(k)}}</span>`).join("")}</div>` : ""}</div>
      ${c.isDefault ? '<span class="chip">افتراضي</span>' : `<button class="btn btn-ghost btn-sm" type="button" data-ch-def="${esc(c.id)}" ${c.active ? "" : "disabled"}>اجعله الافتراضي</button>`}
      <button class="btn btn-line btn-sm" type="button" data-ch-edit="${esc(c.id)}">تعديل</button></div>`;
    el.innerHTML = `<div class="card"><h2 class="card-title">مكتبة المواثيق</h2>
      <p class="hint" style="margin:-10px 0 14px">اكتب الميثاق مرة واحدة هنا واختره لأي برنامج أو مشروع من نموذج البرنامج. الميثاق الافتراضي يُستخدم للبرامج التي لا تحدد ميثاقا. أي تعديل على الميثاق يسري على البرامج التي تستخدمه.</p>
      <div class="sup-list">
        <div class="sup-row"><div><h4>الميثاق المدمج</h4><small>${hasDef ? "غير مفعّل حاليا" : "الافتراضي الحالي"} — نسخة النظام الأساسية</small></div>${hasDef ? '<button class="btn btn-ghost btn-sm" type="button" data-ch-def="">اجعله الافتراضي</button>' : '<span class="chip">افتراضي</span>'}<button class="btn btn-line btn-sm" type="button" data-ch-copy>نسخ كبداية</button></div>
        ${M.charters.map(row).join("")}</div>
      <div class="row-actions" style="margin-top:14px"><button class="btn btn-primary btn-sm btn-icon" type="button" data-ch-new>${ADM.ic.plus}ميثاق جديد</button></div></div>`;
    el.onclick = async (e) => {
      const ed = e.target.closest("[data-ch-edit]"), df = e.target.closest("[data-ch-def]");
      if (e.target.closest("[data-ch-new]")) charterForm(null);
      else if (e.target.closest("[data-ch-copy]")) charterForm({ name: "", text: M.builtinCharter || "", copy: true });
      else if (ed) charterForm(M.charters.find((c) => c.id === ed.dataset.chEdit));
      else if (df) { try { await call("charterDefault", { id: df.dataset.chDef }); K.toast("تغيّر الميثاق الافتراضي"); charters(el); } catch (x) { K.toast(x.message); } }
    };
  }
  const SYSTEM_KEYS = () => new Set(T.PLACEHOLDERS.flatMap(([, ks]) => ks));
  const tokensOf = (txt) => { const seen = [], re = /\{([^{}\n]{1,60})\}/g; let m; while ((m = re.exec(txt))) { const k = m[1].trim(); if (!seen.includes(k)) seen.push(k); } return seen; };
  function charterForm(c) {
    const isNew = !c || !c.id, f = ADM.fld, groups = T.PLACEHOLDERS, sys = SYSTEM_KEYS();
    const vals = Object.assign({}, c && c.vars || {});
    const starters = isNew ? (M.starters || []) : [];
    ADM.modal(isNew ? "ميثاق جديد" : "تعديل: " + c.name, `<div class="grid">
      ${starters.length ? f("chStart", "ابدأ من قالب جاهز", `<select class="select" id="chStart"><option value="">— ميثاق فارغ</option>${starters.map((x, i) => `<option value="${i}">${esc(x.name)}</option>`).join("")}</select>`, "يملأ النص تحت، وتعدّله كما تريد.") : ""}
      ${f("chName", "اسم الميثاق", ADM.inp("chName", c && c.name, 'placeholder="مثال: ميثاق المخيمات"'))}
      ${f("chText", "نص الميثاق", `<textarea class="input" id="chText" rows="10" style="min-height:200px;line-height:1.9">${esc(c && c.text || "")}</textarea>`, "اكتب النص كاملا. أي كلمة بين أقواس { } مكانٌ يتغير: بيانات المتطوع والبرنامج يملؤها النظام وقت الإصدار، وغيرها (مثل {المبلغ}) تكتب قيمتها في الخانات التالية.")}
      <div id="chVars"></div>
      <details><summary class="field-label" style="cursor:pointer">أماكن جاهزة للإدراج (اضغط لإدراجها في النص)</summary><div style="margin-top:10px">${groups.map(([g, ks]) => `<div class="ph-group"><h5>${g}</h5><div class="chips">${ks.map((k) => `<button type="button" class="ph ${T.IMAGE_KEYS.includes(k) ? "img" : ""}" data-ins="${esc(k)}">{${esc(k)}}</button>`).join("")}</div></div>`).join("")}</div></details>
      ${isNew ? `<label class="toggle"><span class="t">اجعله الميثاق الافتراضي<small>يُستخدم للبرامج التي لا تحدد ميثاقا</small></span><input type="checkbox" id="chDef"><span class="sw" aria-hidden="true"></span></label>`
        : `<label class="toggle"><span class="t">مفعّل<small>المعطّل لا يظهر في نموذج البرنامج</small></span><input type="checkbox" id="chActive" ${c.active ? "checked" : ""}><span class="sw" aria-hidden="true"></span></label>`}
      <p class="form-msg" id="chMsg" role="alert"></p></div>`,
      `${isNew ? "" : '<button class="btn btn-danger" type="button" id="chDel">حذف</button>'}<button class="btn btn-line" type="button" id="chPrev">معاينة PDF</button><span class="grow"></span><button class="btn btn-ghost" type="button" data-close>إلغاء</button><button class="btn btn-primary" type="button" id="chSave">حفظ</button>`, { wide: true });
    const drawVars = () => {
      collectVals();
      const keys = tokensOf($("#chText").value).filter((k) => !sys.has(k));
      $("#chVars").innerHTML = keys.length ? `<div class="field"><span class="field-label">قيم الأماكن المتغيرة</span><div class="grid grid-2">${keys.map((k) => `<div class="field"><label>{${esc(k)}}</label><input class="input" data-var="${esc(k)}" value="${esc(vals[k] || "")}"></div>`).join("")}</div><p class="hint">هذه القيم تظهر في كل ميثاق يصدر من هذا القالب. غيّرها هنا متى احتجت.</p></div>` : "";
    };
    const collectVals = () => document.querySelectorAll("#chVars [data-var]").forEach((i) => { vals[i.dataset.var] = i.value; });
    drawVars();
    $("#chText").addEventListener("input", () => { clearTimeout(drawVars.t); drawVars.t = setTimeout(drawVars, 400); });
    if ($("#chStart")) $("#chStart").onchange = (e) => { const x = starters[e.target.value]; if (!x) return; $("#chText").value = x.text; if (!$("#chName").value.trim()) $("#chName").value = x.name; Object.assign(vals, x.vars || {}); drawVars(); };
    $("#modalBody").onclick = (e) => {
      const b = e.target.closest("[data-ins]"); if (!b) return;
      const ta = $("#chText"), s = ta.selectionStart == null ? ta.value.length : ta.selectionStart, ins = "{" + b.dataset.ins + "}";
      ta.value = ta.value.slice(0, s) + ins + ta.value.slice(ta.selectionEnd == null ? s : ta.selectionEnd); ta.focus(); ta.selectionStart = ta.selectionEnd = s + ins.length;
    };
    $("#chPrev").onclick = async (e) => {
      const w = window.open("", "_blank"); e.target.disabled = true; collectVals();
      try { const r = await call("letterheadPreview", { text: $("#chText").value, vars: vals }); const u = URL.createObjectURL(T.b64ToBlob(r.b64, r.mime)); if (w) w.location = u; else K.toast("اسمح بالنوافذ المنبثقة للمعاينة"); }
      catch (x) { if (w) w.close(); $("#chMsg").textContent = x.message; } finally { e.target.disabled = false; }
    };
    if ($("#chDel")) $("#chDel").onclick = async (e) => {
      const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "اضغط مرة ثانية للتأكيد"; return; }
      try { await call("charterRemove", { id: c.id }); ADM.closeModal(); K.toast("حُذف الميثاق"); charters($("#setSecBody")); } catch (x) { $("#chMsg").textContent = x.message; }
    };
    $("#chSave").onclick = async (e) => {
      e.target.disabled = true; collectVals();
      try {
        const r = await call("charterSave", { charter: { id: isNew ? "" : c.id, name: $("#chName").value.trim(), text: $("#chText").value, vars: vals, active: isNew ? true : $("#chActive").checked }, makeDefault: isNew && $("#chDef").checked });
        ADM.closeModal(); K.toast(r.updatedPrograms ? `حُفظ وسرى على ${toAr(r.updatedPrograms)} برنامج` : "حُفظ الميثاق");
        charters($("#setSecBody"));
      } catch (x) { $("#chMsg").textContent = x.message; e.target.disabled = false; }
    };
  }

  // ===================== الكليشة =====================
  async function letterhead(el) {
    el.innerHTML = '<p class="empty">جار التحميل…</p>';
    try { await load(); } catch (e) { el.innerHTML = `<p class="empty">${esc(e.message)}</p>`; return; }
    const L = M.letterhead, f = ADM.fld, i = ADM.inp, num = (id, label, v, unit) => f(id, label, `<div class="unit-in">${i(id, String(v), 'inputmode="decimal" dir="ltr"')}<span>${unit}</span></div>`);
    el.innerHTML = `<div class="card"><h2 class="card-title">كليشة الميثاق</h2>
      <p class="hint" style="margin:-10px 0 14px">الورقة الرسمية (الترويسة والتذييل) التي يُكتب عليها كل ميثاق يصدر. ارفعها صورة PNG أو JPG، أو ملف PDF (تُستخدم صفحته الأولى) بمقاس A4.</p>
      <div class="img-pick"><span class="sig-thumb" id="lhBox" style="height:200px;min-width:142px">${L.image ? `<img src="${esc(L.image)}" alt="الكليشة" style="max-height:188px">` : L.has ? `<em>${esc(L.name || "PDF")}</em>` : "<em>لم تُرفع</em>"}</span>
        <div><label class="btn btn-line btn-sm">${L.has ? "استبدال الكليشة" : "ارفع الكليشة"}<input type="file" id="lhFile" accept="image/png,image/jpeg,application/pdf" hidden></label>${L.has ? ' <button class="btn btn-ghost btn-sm" type="button" id="lhDel">حذف</button>' : ""}
        <p class="hint" style="margin-top:8px">${L.has ? "مرفوعة: " + esc(L.name) : "بلا كليشة يصدر الميثاق على ورقة بيضاء."}</p></div></div>
      <h3 class="p2-h">مكان الكتابة على الورقة</h3><p class="hint" style="margin:-4px 0 10px">اترك المسافة التي تغطيها الترويسة والتذييل فارغة حتى لا يتداخل النص معهما.</p>
      <div class="grid grid-2">${num("lhTop", "من الأعلى", L.top, "ملم")}${num("lhBottom", "من الأسفل", L.bottom, "ملم")}${num("lhSide", "من الجانبين", L.side, "ملم")}${num("lhSize", "حجم الخط", L.size, "نقطة")}</div>
      <div class="row-actions" style="margin-top:14px"><button class="btn btn-primary" type="button" id="lhSave">حفظ</button><button class="btn btn-line" type="button" id="lhPrev">معاينة ميثاق تجريبي</button></div>
      <p class="form-msg" id="lhMsg" role="alert"></p></div>`;
    let file = null;
    const layout = () => ({ top: T.toEn($("#lhTop").value), bottom: T.toEn($("#lhBottom").value), side: T.toEn($("#lhSide").value), size: T.toEn($("#lhSize").value) });
    $("#lhFile").onchange = async (e) => {
      const fl = e.target.files[0]; if (!fl) return;
      if (fl.size > 8 * 1048576) { K.toast("الملف كبير (الحد ٨ ميغابايت)"); return; }
      file = { b64: await T.readAsDataURL(fl), name: fl.name };
      $("#lhBox").innerHTML = /^image\//.test(fl.type) ? `<img src="${file.b64}" alt="" style="max-height:188px">` : `<em>${esc(fl.name)}</em>`;
      $("#lhMsg").textContent = "اضغط «حفظ» لاعتماد الكليشة الجديدة.";
    };
    $("#lhSave").onclick = async (e) => {
      e.target.disabled = true;
      try { await call("letterheadSave", { file, layout: layout() }); K.toast("حُفظت الكليشة"); letterhead(el); } catch (x) { $("#lhMsg").textContent = x.message; e.target.disabled = false; }
    };
    if ($("#lhDel")) $("#lhDel").onclick = async (e) => {
      const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "اضغط مرة ثانية للتأكيد"; return; }
      try { await call("letterheadClear"); K.toast("حُذفت الكليشة"); letterhead(el); } catch (x) { K.toast(x.message); }
    };
    $("#lhPrev").onclick = async (e) => {
      const w = window.open("", "_blank"); e.target.disabled = true;
      try {
        if (file || JSON.stringify(layout()) !== JSON.stringify({ top: String(L.top), bottom: String(L.bottom), side: String(L.side), size: String(L.size) })) await call("letterheadSave", { file, layout: layout() }), file = null;
        const r = await call("letterheadPreview", {}); const u = URL.createObjectURL(T.b64ToBlob(r.b64, r.mime)); if (w) w.location = u; else K.toast("اسمح بالنوافذ المنبثقة للمعاينة");
      } catch (x) { if (w) w.close(); $("#lhMsg").textContent = x.message; } finally { e.target.disabled = false; }
    };
  }

  // ===================== الأختام والتواقيع =====================
  async function seals(el) {
    el.innerHTML = '<p class="empty">جار التحميل…</p>';
    try { await load(); } catch (e) { el.innerHTML = `<p class="empty">${esc(e.message)}</p>`; return; }
    const S = M.seals, tr = (sig) => thumb(sig, "بلا توقيع");
    const people = M.approvers.flatMap((a) => a.people.filter((p) => p.active).map((p) => ({ role: a.role, p })));
    el.innerHTML = `<div class="card"><h2 class="card-title">ختم الجمعية</h2><div class="img-pick"><span class="sig-thumb" id="stampBox" style="height:120px;min-width:120px">${S.stamp ? `<img src="${esc(S.stamp)}" alt="الختم" style="max-height:108px">` : "<em>لم يُرفع</em>"}</span>
      <div><label class="btn btn-line btn-sm">${S.stamp ? "استبدال الختم" : "ارفع صورة الختم"}<input type="file" id="stampFile" accept="image/*" hidden></label>${S.stamp ? ' <button class="btn btn-ghost btn-sm" type="button" id="stampDel">حذف</button>' : ""}<p class="hint" style="margin-top:8px">يوضع على كل ميثاق معتمد. صورة واضحة على خلفية بيضاء، ونشيل البياض تلقائيا.</p></div></div></div>
      <div class="card"><h2 class="card-title">تواقيع المعتمدين وأختامهم</h2><p class="hint" style="margin:-10px 0 14px">تُرفع من «تعديل» في قسم المدراء. للمراجعة السريعة:</p>
        <div class="sup-list">${people.map(({ role, p }) => `<div class="sup-row"><div><h4>${esc(p.name)}</h4><small>${esc(R[role])}</small></div><span class="sup-sigs">${tr(p.signature)}${thumb(p.stamp, "بلا ختم")}</span><button class="btn btn-line btn-sm" type="button" data-ap-edit="${esc(role)}|${esc(p.id)}">رفع/تعديل</button></div>`).join("") || '<p class="empty">لا يوجد معتمدون بعد</p>'}</div></div>
      <div class="card"><h2 class="card-title">تواقيع المشرفين</h2><p class="hint" style="margin:-10px 0 14px">المشرف يعتمد العقود برمزه وتوقيعه. يُدار من تبويب «المشرفون».</p>
        <div class="sup-list">${S.supervisors.map((s) => `<div class="sup-row"><div><h4>${esc(s.name)}</h4><small>${esc(s.title)}</small></div>${tr(s.signature)}<button class="btn btn-line btn-sm" type="button" data-go="supervisors">فتح</button></div>`).join("") || '<p class="empty">لا يوجد مشرفون بعد</p>'}</div></div>`;
    $("#stampFile").onchange = async (e) => {
      const fl = e.target.files[0]; if (!fl) return;
      try { const img = await pickImg(fl, 700); await call("saveSettings", { stamp: img }); K.toast("حُفظ الختم"); seals(el); } catch (x) { K.toast(x.message); }
    };
    if ($("#stampDel")) $("#stampDel").onclick = async (e) => {
      const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "اضغط مرة ثانية للتأكيد"; return; }
      try { await call("stampClear"); K.toast("حُذف الختم"); seals(el); } catch (x) { K.toast(x.message); }
    };
    el.onclick = (e) => {
      const ed = e.target.closest("[data-ap-edit]"), g = e.target.closest("[data-go]");
      if (ed) { const [role, id] = ed.dataset.apEdit.split("|"); approverForm(role, M.approvers.find((a) => a.role === role).people.find((x) => x.id === id)); }
      else if (g) ADM.go(g.dataset.go);
    };
  }

  // ===================== بيانات الجمعية =====================
  async function org(el) {
    el.innerHTML = '<p class="empty">جار التحميل…</p>';
    try { await load(); } catch (e) { el.innerHTML = `<p class="empty">${esc(e.message)}</p>`; return; }
    const o = M.org, f = ADM.fld, i = ADM.inp;
    el.innerHTML = `<div class="card"><h2 class="card-title">بيانات الجمعية</h2><p class="hint" style="margin:-10px 0 14px">تظهر في ذيل الرسائل البريدية وفي الشهادات.</p><div class="grid">
      <div class="grid grid-2">${f("orgName", "اسم الجمعية", i("orgName", o.orgName))}${f("orgSender", "اسم المرسل في الرسائل", i("orgSender", o.senderName))}</div>
      <div class="grid grid-2">${f("orgPhone", "الهاتف", i("orgPhone", o.phone, 'dir="ltr" inputmode="tel"'))}${f("orgMail", "بريد الدعم", i("orgMail", o.supportEmail, 'type="email" dir="ltr"'))}</div>
      <div class="grid grid-2">${f("orgWeb", "الموقع", i("orgWeb", o.website, 'dir="ltr"'))}${f("orgLic", "رقم الترخيص", i("orgLic", o.license))}</div>
      ${f("orgAddr", "العنوان", i("orgAddr", o.address))}
      <div class="row-actions"><button class="btn btn-primary" type="button" id="orgSave">حفظ بيانات الجمعية</button></div></div></div>`;
    $("#orgSave").onclick = async (e) => {
      e.target.disabled = true;
      try {
        await call("orgSave", { org: { orgName: $("#orgName").value, senderName: $("#orgSender").value, phone: $("#orgPhone").value, supportEmail: $("#orgMail").value, website: $("#orgWeb").value, license: $("#orgLic").value, address: $("#orgAddr").value } });
        K.toast("حُفظت بيانات الجمعية");
      } catch (x) { K.toast(x.message); } finally { e.target.disabled = false; }
    };
  }

  ADM.settingsSections = { managers, charters, letterhead, seals, org };
})();
