/* تطوع غراس — بوابة الحسابات (المرحلة الثانية): المشاريع والحسابات.
   يعتمد على admin.js (window.ADM). */
(function () {
  "use strict";
  const K = GherasKit, $ = K.$, $$ = K.$$, T = TG, esc = T.esc, toAr = T.toAr;
  const A = window.ADM, ic = A.ic;
  const PS = { DRAFT: "مسودة", SUBMITTED: "بانتظار التعميد", RETURNED: "معاد للتعديل", APPROVED: "معمّد", CLOSED: "منتهي" };
  const ROLES = { admin: "الإدارة", pm: "مدير مشروع", deputy: "نائب مدير مشروع", platform: "مسؤول المنصة الوطنية", programs: "مدير إدارة البرامج والأثر التنموي", exec: "المدير التنفيذي", finance: "المالية" };
  const money = (n) => (Number(n) ? toAr(Math.round(Number(n) * 100) / 100) + " ريال" : "—");
  const BASIS = { day: "عن كل يوم حضور", hour: "عن كل ساعة", month: "شهريا", program: "للبرنامج كاملا" };
  const loading = (h) => { $("#view").innerHTML = `<div class="wrap step">${A.hero(A.isAdmin() ? "لوحة الإدارة" : "البوابة", h, "")}<p class="empty">جار التحميل…</p></div>`; };
  let LIST = null, PF = "";

  // ===================== قائمة المشاريع =====================
  async function viewProjects() {
    const mine = !A.isAdmin() && (A.me().roles.includes("pm") || A.me().roles.includes("deputy"));
    loading(mine ? "مشاريعي" : "المشاريع");
    try { LIST = await A.call("projects"); } catch (e) { K.toast(e.message); return; }
    LIST.pendingTasks = [];
    LIST.pendingAdj = [];
    if (A.isAdmin()) { try { LIST.pendingTasks = (await A.call("tasks")).tasks; LIST.pendingAdj = (await A.call("adjList")).adjustments; } catch (e) {} }
    drawList(mine);
  }
  function drawList(mine) {
    const all = LIST.projects, n = (s) => all.filter((p) => !s || p.projStatus === s).length;
    const stats = [["", "الكل", "var(--accent)"], [PS.DRAFT, "مسودة", "var(--muted)"], [PS.SUBMITTED, "بانتظار التعميد", "var(--st-pending)"], [PS.RETURNED, "معاد للتعديل", "var(--st-changes)"], [PS.APPROVED, "معمّد", "var(--st-approved)"], [PS.CLOSED, "منتهي", "var(--muted)"]];
    const list = all.filter((p) => !PF || p.projStatus === PF);
    const lead = mine ? "أضف مشروعك بأدواره وساعات أيامه، ثم اطلب تنفيذه من الإدارة" : "مشاريع المتطوعين وأدوارها وتعميدها";
    $("#view").innerHTML = `<div class="wrap step">${A.hero(A.isAdmin() ? "لوحة الإدارة" : "البوابة", mine ? "مشاريعي" : "المشاريع", lead, n(PS.SUBMITTED) || null)}
      <div class="stat-row" role="group" aria-label="تصفية حسب الحالة">${stats.map(([s, t, c]) => `<button class="stat" type="button" data-pf="${esc(s)}" aria-pressed="${PF === s}" style="--c:${c}"><b>${toAr(n(s))}</b><span>${t}</span></button>`).join("")}</div>
      ${(LIST.pendingTasks || []).length ? `<div class="card"><h2 class="card-title">مهام طارئة بانتظار اعتمادك</h2><div class="task-list">${LIST.pendingTasks.map((t) => taskRow(t, true, (all.find((p) => p.id === t.projectId) || {}).name)).join("")}</div></div>` : ""}
      ${(LIST.pendingAdj || []).length ? `<div class="card"><h2 class="card-title">إضافات على المسير بانتظار اعتمادك</h2><div class="task-list">${LIST.pendingAdj.map((a) => adjRow(a, true, (all.find((p) => p.id === a.projectId) || {}).name)).join("")}</div></div>` : ""}
      ${LIST.canCreate ? `<div class="pj-actions"><button class="btn btn-primary btn-icon" type="button" id="pjNew">${ic.plus}مشروع جديد</button></div>` : ""}
      <div class="pj-list">${list.map(card).join("") || `<p class="empty">${all.length ? "لا نتائج مطابقة" : mine ? "لا توجد مشاريع بعد. ابدأ بمشروع جديد، أو انتظر تعيينك من الإدارة." : "لا توجد مشاريع بعد"}</p>`}</div></div>`;
    $(".stat-row").onclick = (e) => { const b = e.target.closest("[data-pf]"); if (!b) return; PF = b.dataset.pf; drawList(mine); };
    $("#view").onclick = (e) => {
      const td = e.target.closest("[data-task]");
      if (td) { decideTask(td.dataset.task, td.dataset.d, td, () => viewProjects()); return; }
      const ad = e.target.closest("[data-adj]");
      if (ad) { decideAdj(ad.dataset.adj, ad.dataset.d, ad, () => viewProjects()); return; }
      const b = e.target.closest("[data-pj]"); if (b) openProject(b.dataset.pj);
    };
    if ($("#pjNew")) $("#pjNew").onclick = () => A.editProject(null, { gherasPrograms: LIST.gherasPrograms, policy: LIST.policy, back: () => A.go("projects") });
  }
  function card(p) {
    const dates = p.startDate ? `${T.fmtDate(p.startDate)} — ${T.fmtDate(p.endDate)}` : "بلا تاريخ";
    const pend = (p.byStatus || {})["بانتظار مدير المشروع"] || 0;
    return `<button class="pj-card" type="button" data-pj="${esc(p.id)}">
      <span class="prog-img" aria-hidden="true">${p.image ? `<img src="${esc(p.image)}" alt="">` : A.tree}</span>
      <span><h4>${esc(p.name)}</h4><span class="chips">
        ${p.gherasProgram ? `<span class="chip">${esc(p.gherasProgram)}</span>` : ""}<span class="chip">${dates}</span>
        <span class="chip">${toAr(p.roles)} أدوار — ${toAr(p.seats)} مقعد</span><span class="chip">${toAr(p.regs)} مسجل</span>
        ${p.manager ? `<span class="chip">المدير: ${esc(p.manager)}</span>` : '<span class="chip warn">بلا مدير</span>'}
        ${p.mine === "deputy" ? '<span class="chip">أنت النائب</span>' : ""}${pend ? `<span class="chip warn">${toAr(pend)} بانتظار موافقتك</span>` : ""}
      </span></span>
      <span class="st" data-s="${esc(p.projStatus)}">${esc(p.projStatus)}</span></button>`;
  }

  // ===================== صفحة المشروع =====================
  let G = null;
  async function openProject(id) {
    if (!G || G.project.id !== id) SHEET_DATE = "";
    $("#dock").hidden = true; $("#view").onclick = null;
    loading("المشروع");
    try { G = await A.call("projectGet", { id }); } catch (e) { K.toast(e.message); A.go("projects"); return; }
    G.tasks = [];
    G.adjs = [];
    if ((G.can.staff || G.can.admin) && G.project.projStatus === PS.APPROVED) { try { G.tasks = (await A.call("tasks", { projectId: id })).tasks; } catch (e) {} }
    if ((G.can.staff || G.can.admin) && [PS.APPROVED, PS.CLOSED].includes(G.project.projStatus)) { try { G.adjs = (await A.call("adjList", { projectId: id })).adjustments; } catch (e) {} }
    drawProject();
    window.scrollTo(0, 0);
  }
  A.open.project = openProject;
  function drawProject() {
    const p = G.project, c = G.can, st = p.projStatus || PS.DRAFT;
    if (p.inviteLink && !/^https?:/.test(p.inviteLink)) p.inviteLink = new URL(p.inviteLink, location.href).href;
    const kv = (k, v) => (v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : "");
    const acts = [];
    if (c.edit) acts.push(`<button class="btn btn-line btn-icon" type="button" data-act="edit">${ic.doc}تعديل</button>`);
    else if (c.manage && st === PS.APPROVED) acts.push(`<button class="btn btn-line" type="button" data-act="edit">النطاق والحضور</button>`);
    if (c.manage && [PS.DRAFT, PS.RETURNED].includes(st)) acts.push(`<button class="btn btn-primary" type="button" data-act="submit">طلب التنفيذ</button>`);
    if (c.admin && st === PS.SUBMITTED) acts.push(`<button class="btn btn-ok btn-icon" type="button" data-act="approve">${ic.tick}تعميد</button><button class="btn btn-line" type="button" data-act="return">إعادة للتعديل</button>`);
    if (c.manage && st === PS.APPROVED) acts.push(`<button class="btn btn-line" type="button" data-act="state">${p.state === "مفتوح" ? "إيقاف التسجيل مؤقتا" : "فتح التسجيل"}</button>`);
    if (c.manage && (A.me().roles.includes("pm") || c.admin)) acts.push(`<button class="btn btn-ghost btn-icon" type="button" data-act="clone">${ic.copy}نسخ كمشروع جديد</button>`);
    if (c.admin && st === PS.APPROVED) acts.push(`<button class="btn btn-ghost" type="button" data-act="close">إنهاء المشروع</button>`);
    if (c.admin && st === PS.CLOSED) acts.push(`<button class="btn btn-ghost" type="button" data-act="reopen">إعادة فتح</button>`);
    const roleRows = G.roles.map((r) => `<tr><td>${esc(r.title)}${r.tasks ? `<small>${esc(r.tasks)}</small>` : ""}${r.hourRate ? `<small>أجر الساعة ${money(r.hourRate)}</small>` : ""}</td><td>${toAr(r.taken || 0)} من ${toAr(r.count)}</td><td>${toAr(r.hours)}</td>
      <td>${money(r.transport)}${r.transport ? `<small>${BASIS[r.costBasis] || ""}</small>` : ""}</td><td>${money(r.meal)}${r.meal ? `<small>${BASIS[r.costBasis] || ""}</small>` : ""}</td><td>${r.childContact ? '<span class="chip warn">نعم</span>' : "لا"}</td></tr>`).join("");
    const regRows = (G.regs || []).map((r) => `<button class="reg-row" type="button" data-reg="${esc(r.regId)}"><span><span class="nm">${esc(r.name)}</span><small><bdi dir="ltr">${esc(r.regId)}</bdi> — ${esc(r.nationality)}</small></span>
      <span class="pg">${esc(r.roleTitle || "")}</span><span class="dt"><small>${T.fmtDate(r.created)}</small></span><span class="st" data-s="${esc(r.status)}">${esc(r.status)}</span></button>`).join("");
    const t = G.totals || {};
    $("#view").innerHTML = `<div class="wrap step">
      <div class="step-hero"><div><p class="eyebrow">${esc(p.gherasProgram || "مشروع")}${p.size ? " — مبادرة " + esc(p.size) : ""}</p><h1>${esc(p.name)}</h1><p class="lead"><span class="st" data-s="${esc(st)}">${esc(st)}</span>${st === PS.APPROVED ? ` &nbsp;التسجيل ${esc(p.state)}` : ""}</p></div></div>
      <div class="band" aria-hidden="true"></div>
      ${st === PS.RETURNED && p.returnNote ? `<div class="note-box"><strong>ملاحظة الإدارة</strong>${esc(p.returnNote)}</div>` : ""}
      ${st === PS.SUBMITTED ? `<div class="note-box"><strong>بانتظار التعميد</strong>طُلب التنفيذ ${A.fmtDT(p.submittedAt)}${c.admin ? "، راجع البيانات ثم عمّد أو أعد بملاحظة." : "، ويصلك تنبيه عند قرار الإدارة."}</div>` : ""}
      <div class="pj-actions">${acts.join("")}<span class="grow"></span><button class="btn btn-ghost" type="button" data-act="back">كل المشاريع</button></div>
      ${p.inviteLink ? `<div class="card"><h2 class="card-title">رابط الدعوة</h2><p class="hint" style="margin:-10px 0 12px">أرسله للمتطوعين: يرى كل واحد الأدوار ومهامها وساعاتها وتكاليفها قبل أن يلتزم.</p>
        <div class="invite-box"><code>${esc(p.inviteLink)}</code><button class="btn btn-line btn-sm btn-icon" type="button" data-act="copy">${ic.copy}نسخ</button>
        <a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent("سجّل متطوعا في " + p.name + " مع جمعية غراس: " + p.inviteLink)}">مشاركة واتساب</a></div></div>` : ""}
      <div class="card"><h2 class="card-title">الفريق</h2><dl class="kv">
        <div><dt>مدير المشروع</dt><dd>${G.manager ? esc(G.manager.name) : '<span class="chip warn">لم يُعيّن</span>'} ${c.admin ? '<button class="link-btn" type="button" data-act="manager">' + (G.manager ? "تغيير" : "تعيين") + "</button>" : ""}</dd></div>
        <div><dt>النائب</dt><dd>${G.deputy ? esc(G.deputy.name) : "—"} ${c.manage ? '<button class="link-btn" type="button" data-act="deputy">' + (G.deputy ? "تغيير" : "اختيار") + "</button>" + (G.deputy ? ' <button class="link-btn" type="button" data-act="nodeputy">إزالة</button>' : "") : ""}</dd></div>
      </dl></div>
      <div class="card"><h2 class="card-title">المواعيد والمكان</h2><dl class="kv">
        ${kv("التاريخ", p.startDate ? T.fmtDate(p.startDate) + " — " + T.fmtDate(p.endDate) : "")}
        ${kv("ساعات الأيام", esc(G.scheduleText))}
        ${kv("أيام الدوام", t.sessions ? toAr(t.sessions) + " يوم، " + toAr(t.hours) + " ساعة" : "")}
        ${kv("المكان", esc(p.location || ""))}
        ${kv("نطاق الحضور", p.geo ? `${esc(p.geo.label || "")} — ${toAr(p.geo.radius)} متر <a class="link-btn" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${p.geo.lat},${p.geo.lng}">الخريطة</a>` : '<span class="chip warn">لم يُحدد</span>')}
        ${kv("تأكيد منتصف الدوام", p.midCheck ? "مفعّل" : "غير مفعّل")}
        ${kv("تصنيف البرنامج", esc(G.audienceText || ""))}
        ${kv("جنس المتطوعين", esc(p.gender))}
      </dl>${p.desc ? `<p style="margin:14px 0 0">${esc(p.desc)}</p>` : ""}</div>
      <div class="card"><h2 class="card-title">الأدوار</h2>${G.roles.length ? `<div class="table-wrap"><table class="role-table"><thead><tr><th>الدور</th><th>المسجلون</th><th>الساعات</th><th>النقل</th><th>الإعاشة</th><th>مع الأطفال</th></tr></thead><tbody>${roleRows}</tbody></table></div>` : '<p class="hint">لا توجد أدوار بعد</p>'}</div>
      ${c.staff || c.admin ? `<div class="card"><h2 class="card-title">المتطوعون</h2>${regSummary()}<div class="reg-list" id="pjRegs">${regRows || `<p class="empty">${st === PS.APPROVED ? "لا تسجيلات بعد. أرسل رابط الدعوة." : "تبدأ التسجيلات بعد التعميد."}</p>`}</div></div>` : ""}
      ${(c.staff || c.admin) && st === PS.APPROVED ? `<div class="card" id="attSheet"><h2 class="card-title">كشف الحضور</h2><p class="empty">جار التحميل…</p></div>` : ""}
      ${(c.staff || c.admin) && st === PS.APPROVED ? `<div class="card"><h2 class="card-title">المهام الطارئة</h2><p class="hint" style="margin:-10px 0 12px">مهمة خارج ساعات الأيام: تضاف قبل موعدها ولو في نفس اليوم، بمبرر، وتعتمدها الإدارة قبل أن تُحتسب.</p>
        ${c.staff ? `<div class="pj-actions"><button class="btn btn-line btn-icon" type="button" data-act="task">${ic.plus}طلب مهمة طارئة</button></div>` : ""}
        <div class="task-list">${(G.tasks || []).map((t) => taskRow(t, c.admin && t.status === TS.PENDING)).join("") || '<p class="empty">لا توجد مهام طارئة</p>'}</div></div>` : ""}
      ${(c.staff || c.admin) && [PS.APPROVED, PS.CLOSED].includes(st) ? `<div class="card" id="adjCard"><h2 class="card-title">الإضافات على المسير</h2><p class="hint" style="margin:-10px 0 12px">مكافأة أو ساعات إضافية أو خصم لمتطوع، بمبرر. تعتمدها الإدارة، ثم تختار: نُعلم المتطوع، أو تُعلمه بنفسك.</p>
        ${c.staff ? `<div class="pj-actions"><button class="btn btn-line btn-icon" type="button" data-act="adj">${ic.plus}طلب إضافة</button><span class="grow"></span><button class="btn btn-ghost btn-sm" type="button" data-act="payroll">مسير المشروع</button></div>` : ""}
        <div class="task-list">${(G.adjs || []).map((a) => adjRow(a, c.admin && a.status === TS.PENDING)).join("") || '<p class="empty">لا توجد إضافات</p>'}</div></div>` : ""}
    </div>`;
    $("#view").onclick = onProjectClick;
    if ($("#attSheet")) loadSheet(SHEET_DATE);
  }
  // ——— كشف الحضور اليومي (مدير المشروع ونائبه) ———
  let SHEET_DATE = "", SH = null;
  const ATT_CLS = { "مكتمل": "ok", "حاضر الآن": "wait", "بانتظار تأكيد المدير": "bad", "غائب": "bad" };
  async function loadSheet(date) {
    const box = $("#attSheet"); if (!box) return;
    try { SH = await A.call("attSheet", { projectId: G.project.id, date: date || "" }); } catch (e) { box.innerHTML = `<h2 class="card-title">كشف الحضور</h2><p class="hint">${esc(e.message)}</p>`; return; }
    SHEET_DATE = SH.date;
    const days = SH.days, i = days.indexOf(SH.date);
    const prev = i > 0 ? days[i - 1] : days.filter((d) => d < SH.date).pop(), next = i >= 0 && i < days.length - 1 ? days[i + 1] : days.find((d) => d > SH.date);
    const rows = SH.rows.map((x) => {
      const s = x.session, r = s.row, cls = r ? ATT_CLS[r.status] || "" : "";
      const info = r ? [r.inAt ? "حضر " + T.fmtTime(String(r.inAt).slice(11, 16)) : "", r.outAt ? "خرج " + T.fmtTime(String(r.outAt).slice(11, 16)) : "", r.midAt ? "أكّد المنتصف" : "", r.method, r.note].filter(Boolean).map(esc).join(" — ") : (SH.date < SH.today || (SH.date === SH.today && Date.now() > s.closesAt) ? "لم يسجل حضورا" : "لم يبدأ التحضير");
      return `<div class="sheet-row"><div><strong>${esc(x.name)}</strong> <small style="display:inline">— ${esc(x.roleTitle || "")}${s.kind === "task" ? " — مهمة: " + esc(s.title) : ""}</small>
        <small>من ${esc(T.fmtTime(s.from))} إلى ${esc(T.fmtTime(s.to))} (${toAr(s.hours)} س) — ${info}</small></div>
        <div class="sheet-acts">${r ? `<span class="st-chip ${cls}">${esc(r.status)}${r.hours ? "، " + toAr(r.hours) + " س" : ""}</span>` : ""}
        ${SH.editable && G.can.staff ? `<button class="btn btn-ok btn-sm" type="button" data-man="${esc(x.regId)}" data-task="${esc(s.taskId)}" data-p="1">${r && r.status === "بانتظار تأكيد المدير" ? "تأكيد الحضور" : "حاضر"}</button><button class="btn btn-ghost btn-sm" type="button" data-man="${esc(x.regId)}" data-task="${esc(s.taskId)}" data-p="0">غائب</button><button class="btn btn-ghost btn-sm" type="button" data-man="${esc(x.regId)}" data-task="${esc(s.taskId)}" data-p="custom">وقت آخر</button>` : ""}</div></div>`;
    }).join("");
    box.innerHTML = `<h2 class="card-title">كشف الحضور</h2>
      <div class="pj-actions" style="align-items:center">${prev ? `<button class="btn btn-ghost btn-sm" type="button" data-sd="${prev}">→ ${esc(T.fmtDate(prev))}</button>` : ""}
        <input class="input" type="date" id="shDate" value="${esc(SH.date)}" style="max-width:180px">${next ? `<button class="btn btn-ghost btn-sm" type="button" data-sd="${next}">${esc(T.fmtDate(next))} ←</button>` : ""}
        <span class="grow"></span><small class="hint">الدورة ${esc(T.fmtDate(SH.cycle.start))} — ${esc(T.fmtDate(SH.cycle.end))}، والسقف ${toAr(SH.cap)} ساعة لكل متطوع</small></div>
      <div class="task-list">${rows || `<p class="empty">${days.includes(SH.date) ? "لا يوجد متطوعون معتمدون" : "لا يوجد دوام في هذا اليوم"}</p>`}</div>
      ${!SH.editable && SH.rows.length ? `<p class="hint" style="margin-top:10px">${SH.date > SH.today ? "التحضير اليدوي متاح في يوم الدوام أو بعده." : "اعتُمد مسير هذه الفترة، فلا يعدل حضورها."}</p>` : ""}`;
    $("#shDate").onchange = (e) => loadSheet(e.target.value);
    box.onclick = (e) => {
      e.stopPropagation();
      const d = e.target.closest("[data-sd]"); if (d) { loadSheet(d.dataset.sd); return; }
      const m = e.target.closest("[data-man]"); if (m) manualAtt(m);
    };
  }
  function manualAtt(b) {
    const x = SH.rows.find((r) => r.regId === b.dataset.man && (r.session.taskId || "") === (b.dataset.task || "")); if (!x) return;
    const s = x.session, self = s.row && s.row.method === "ذاتي", p = b.dataset.p;
    const send = async (body, btn) => {
      btn.disabled = true;
      try { const r = await A.call("attManual", Object.assign({ regId: x.regId, date: SH.date, taskId: s.taskId || "" }, body)); A.closeModal(); K.toast(r.status === "غائب" ? "سُجّل غائبا" : `سُجّل حاضرا: ${toAr(r.hours)} ساعة`, 3500); loadSheet(SH.date); }
      catch (e) { K.toast(e.message, 5000); btn.disabled = false; }
    };
    if (p !== "custom" && !self) { send({ present: p === "1" }, b); return; }
    A.modal(p === "custom" ? "حضور بوقت آخر" : p === "1" ? "تأكيد الحضور" : "تسجيل غياب", `<p style="margin:0 0 12px;color:var(--ink-2)">${esc(x.name)} — ${esc(T.fmtDate(SH.date))}، الموعد من ${esc(T.fmtTime(s.from))} إلى ${esc(T.fmtTime(s.to))}</p>
      ${p !== "0" ? `<div class="grid grid-2">${A.fld("mnFrom", "من", `<input class="input" id="mnFrom" type="time" value="${esc(s.from)}">`)}${A.fld("mnTo", "إلى", `<input class="input" id="mnTo" type="time" value="${esc(s.to)}">`)}</div>` : ""}
      ${A.fld("mnNote", self ? "سبب التعديل (مطلوب لتعديل التحضير الذاتي)" : "ملاحظة", '<textarea class="textarea" id="mnNote" style="min-height:80px"></textarea>')}
      <p class="hint">تُحتسب الساعات داخل الموعد المجدول فقط، بربع الساعة، وضمن سقف غراس الشهري.</p>`,
      `<button class="btn btn-ghost" type="button" data-close>إلغاء</button><span class="grow"></span><button class="btn btn-primary" type="button" id="mnGo">حفظ</button>`);
    $("#mnGo").onclick = (e) => send({ present: p !== "0", from: $("#mnFrom") ? $("#mnFrom").value : "", to: $("#mnTo") ? $("#mnTo").value : "", note: $("#mnNote").value.trim() }, e.currentTarget);
  }
  function regSummary() {
    const regs = G.regs || [], n = (s) => regs.filter((r) => r.status === s).length;
    const pm = n("بانتظار مدير المشروع"), asg = n("مسكّن بانتظار الإرسال");
    if (!pm && !asg) return "";
    return `<div class="invite-box" style="margin:-4px 0 14px">${pm ? `<span class="chip warn">${toAr(pm)} بانتظار موافقتك وتسكينك</span>` : ""}${asg ? `<span class="chip">${toAr(asg)} مسكّن بانتظار الإرسال</span><span class="grow"></span>${G.can.staff ? `<button class="btn btn-primary btn-sm" type="button" data-act="sendAll">أرسل المسكّنين للتعميد (${toAr(asg)})</button>` : ""}` : ""}</div>`;
  }
  // ——— المهام الطارئة ———
  const TS = { PENDING: "بانتظار الاعتماد", APPROVED: "معتمدة", REJECTED: "مرفوضة" };
  function taskRow(t, decide, projName) {
    const cls = t.status === TS.APPROVED ? "ok" : t.status === TS.REJECTED ? "bad" : "wait";
    return `<div class="task-row"><div><strong>${esc(t.title)}</strong>${projName ? ` <small>— ${esc(projName)}</small>` : ""}
      <small>${esc(T.fmtDate(t.date))}، من ${esc(T.fmtTime(t.timeFrom))} إلى ${esc(T.fmtTime(t.timeTo))} (${toAr(t.hours)} ساعة) — ${toAr((t.regs || []).length)} متطوع</small>
      <small>المبرر: ${esc(t.reason || "")}</small><small>طلبها ${esc(t.requestedBy || "")} ${A.fmtDT(t.requestedAt)}${t.decidedBy ? ` — ${esc(t.status)} من ${esc(t.decidedBy)}` : ""}${t.note ? `: ${esc(t.note)}` : ""}</small></div>
      <div class="task-end"><span class="st-chip ${cls}">${esc(t.status)}</span>${decide ? `<button class="btn btn-ok btn-sm" type="button" data-task="${esc(t.id)}" data-d="approve">اعتماد</button><button class="btn btn-ghost btn-sm" type="button" data-task="${esc(t.id)}" data-d="reject">رفض</button>` : ""}</div></div>`;
  }
  function decideTask(id, d, b, done) {
    const go = async (note) => { b.disabled = true; try { await A.call("taskDecide", { id, decision: d, note: note || "" }); K.toast(d === "approve" ? "اعتُمدت المهمة ووصل مدير المشروع تنبيه" : "رُفضت المهمة", 4000); done(); } catch (x) { K.toast(x.message, 5000); b.disabled = false; } };
    if (d === "reject") noteBox("رفض المهمة الطارئة", "سبب الرفض", go); else go("");
  }
  // ——— الإضافات على المسير ———
  function adjRow(a, decide, projName) {
    const cls = a.status === TS.APPROVED ? "ok" : a.status === TS.REJECTED ? "bad" : "adj-wait";
    const stText = a.status === TS.APPROVED || a.status === TS.REJECTED ? a.status : "بانتظار اعتماد الإضافة في المسير";
    const choose = !decide && a.status === TS.APPROVED && !a.notify && G && G.can && G.can.staff;
    return `<div class="task-row"><div><strong>${esc(a.text)}</strong> <small style="display:inline">— ${esc(a.name || "")}${projName ? " — " + esc(projName) : ""}</small>
      <small>المبرر: ${esc(a.reason || "")}</small><small>طلبها ${esc(a.requestedBy || "")} ${A.fmtDT(a.requestedAt)}${a.decidedBy ? ` — ${esc(a.status)} من ${esc(a.decidedBy)}` : ""}${a.note ? `: ${esc(a.note)}` : ""}${a.status === TS.APPROVED ? ` — دورة ${esc(a.cycleId)}` : ""}${a.notify ? ` — ${esc(a.notify)}` : ""}</small></div>
      <div class="task-end"><span class="st-chip ${cls}">${esc(stText)}</span>${decide ? `<button class="btn btn-ok btn-sm" type="button" data-adj="${esc(a.id)}" data-d="approve">اعتماد</button><button class="btn btn-ghost btn-sm" type="button" data-adj="${esc(a.id)}" data-d="reject">رفض</button>` : ""}
      ${choose ? `<button class="btn btn-primary btn-sm" type="button" data-adjn="${esc(a.id)}" data-c="volunteer">إعلام المتطوع</button><button class="btn btn-ghost btn-sm" type="button" data-adjn="${esc(a.id)}" data-c="self">سأعلمه بنفسي</button>` : ""}</div></div>`;
  }
  function decideAdj(id, d, b, done) {
    const go = async (note) => { b.disabled = true; try { await A.call("adjDecide", { id, decision: d, note: note || "" }); K.toast(d === "approve" ? "اعتُمدت الإضافة ووصل مدير المشروع واتساب للإعلام" : "رُفضت الإضافة", 4000); done(); } catch (x) { K.toast(x.message, 5000); b.disabled = false; } };
    if (d === "reject") noteBox("رفض الإضافة", "سبب الرفض", go); else go("");
  }
  const ADJ_T = [["bonus", "مكافأة (ريال)"], ["hours", "ساعات إضافية"], ["deduct", "خصم (ريال)"]];
  function adjForm() {
    const ok = (G.regs || []).filter((r) => r.status === "معتمد" || r.status === "منتهي");
    if (!ok.length) { K.toast("لا يوجد متطوعون معتمدون في المشروع بعد"); return; }
    A.modal("طلب إضافة على المسير", `<div class="grid">
      <div class="grid grid-2">${A.fld("adType", "النوع", `<select class="select" id="adType">${ADJ_T.map(([k, t]) => `<option value="${k}">${t}</option>`).join("")}</select>`)}${A.fld("adValue", "القيمة", '<input class="input" id="adValue" inputmode="decimal" dir="ltr" placeholder="100">')}</div>
      ${A.fld("adReason", "المبرر", '<textarea class="textarea" id="adReason" placeholder="مثال: تحقيق البند (٥) من لائحة المكافآت «التميز في إدارة المجموعة»: أدار مجموعة من ٢٠ طفلا طوال الأسبوع دون أي غياب أو ملاحظة"></textarea>')}
      <div class="field"><span class="field-label">المتطوعون</span><div class="chk-grid">${ok.map((r) => `<label class="agree"><input type="checkbox" value="${esc(r.regId)}" data-adreg><span class="box" aria-hidden="true">${ic.tick}</span><span>${esc(r.name)}<small style="display:block;color:var(--muted)">${esc(r.roleTitle || "")}</small></span></label>`).join("")}</div></div>
      <p class="hint">اذكر في المبرر رقم البند من لائحة المكافآت ونصه. الساعات الإضافية تبقى ضمن سقف غراس الشهري، والإضافة تدخل مسير الدورة الحالية، ولا يُعتمد مسير المشروع حتى تعتمدها الإدارة.</p>
    </div>`, `<button class="btn btn-ghost" type="button" data-close>إلغاء</button><span class="grow"></span><button class="btn btn-primary" type="button" id="adGo">أرسل للاعتماد</button>`);
    $("#modalBody").onchange = (e) => { const l = e.target.closest(".agree"); if (l) l.classList.toggle("checked", e.target.checked); };
    $("#adGo").onclick = async (e) => {
      const adj = { type: $("#adType").value, value: T.toEn($("#adValue").value), reason: $("#adReason").value.trim(), regIds: $$("[data-adreg]:checked").map((x) => x.value) };
      if (!(Number(adj.value) > 0)) { K.toast("اكتب القيمة"); return; }
      if (!adj.reason) { K.toast("اكتب المبرر"); return; }
      if (!adj.regIds.length) { K.toast("اختر المتطوعين"); return; }
      e.target.disabled = true;
      try { await A.call("adjRequest", { projectId: G.project.id, adj }); A.closeModal(); K.toast("أُرسلت الإضافة إلى الإدارة للاعتماد", 3600); openProject(G.project.id); }
      catch (x) { K.toast(x.message, 5000); e.target.disabled = false; }
    };
  }
  async function adjNotify(id, choice, b, done) {
    b.disabled = true;
    try { const r = await A.call("adjNotify", { id, choice }); K.toast(r.already ? "اخترت من قبل: " + r.notify : r.notify === "أُعلم المتطوع" ? "أرسلنا للمتطوع " + r.name : "تمام، ستُعلمه بنفسك", 4000); if (done) done(r); }
    catch (x) { K.toast(x.message, 5000); b.disabled = false; }
  }
  A.adjNotify = adjNotify;
  function taskForm() {
    const ok = (G.regs || []).filter((r) => r.status === "معتمد");
    if (!ok.length) { K.toast("لا يوجد متطوعون معتمدون في المشروع بعد"); return; }
    const today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
    A.modal("طلب مهمة طارئة", `<div class="grid">
      ${A.fld("tkTitle", "المهمة", '<input class="input" id="tkTitle" placeholder="مثال: تجهيز القاعة قبل الحفل">')}
      <div class="grid grid-3">${A.fld("tkDate", "التاريخ", `<input class="input" id="tkDate" type="date" min="${today}" value="${today}">`)}${A.fld("tkFrom", "من الساعة", '<input class="input" id="tkFrom" type="time" value="16:00">')}${A.fld("tkHours", "عدد الساعات", '<input class="input" id="tkHours" inputmode="decimal" dir="ltr" value="2">')}</div>
      ${A.fld("tkReason", "المبرر", '<textarea class="textarea" id="tkReason" placeholder="لماذا تحتاج هذه المهمة خارج ساعات الأيام؟"></textarea>')}
      <div class="field"><span class="field-label">المتطوعون</span><div class="chk-grid">${ok.map((r) => `<label class="agree"><input type="checkbox" value="${esc(r.regId)}" data-tkreg><span class="box" aria-hidden="true">${ic.tick}</span><span>${esc(r.name)}<small style="display:block;color:var(--muted)">${esc(r.roleTitle || "")}</small></span></label>`).join("")}</div></div>
    </div>`, `<button class="btn btn-ghost" type="button" data-close>إلغاء</button><span class="grow"></span><button class="btn btn-primary" type="button" id="tkGo">أرسل للاعتماد</button>`);
    $("#modalBody").onchange = (e) => { const l = e.target.closest(".agree"); if (l) l.classList.toggle("checked", e.target.checked); };
    $("#tkGo").onclick = async (e) => {
      const task = { title: $("#tkTitle").value.trim(), date: $("#tkDate").value, timeFrom: $("#tkFrom").value, hours: T.toEn($("#tkHours").value), reason: $("#tkReason").value.trim(), regIds: $$("[data-tkreg]:checked").map((x) => x.value) };
      if (!task.title || !task.reason) { K.toast("اكتب المهمة والمبرر"); return; }
      if (!task.regIds.length) { K.toast("اختر المتطوعين"); return; }
      e.target.disabled = true;
      try { await A.call("taskRequest", { projectId: G.project.id, task }); A.closeModal(); K.toast("أُرسلت المهمة للإدارة للاعتماد", 4000); openProject(G.project.id); }
      catch (x) { K.toast(x.message, 5000); e.target.disabled = false; }
    };
  }
  async function onProjectClick(e) {
    const b = e.target.closest("[data-act]");
    const rr = e.target.closest("[data-reg]");
    if (rr && A.open.reg) { A.open.reg(rr.dataset.reg, G); return; }
    const td = e.target.closest("[data-task]");
    if (td) { decideTask(td.dataset.task, td.dataset.d, td, () => openProject(G.project.id)); return; }
    const ad = e.target.closest("[data-adj]");
    if (ad) { decideAdj(ad.dataset.adj, ad.dataset.d, ad, () => openProject(G.project.id)); return; }
    const an = e.target.closest("[data-adjn]");
    if (an) { adjNotify(an.dataset.adjn, an.dataset.c, an, () => openProject(G.project.id)); return; }
    if (!b) return;
    const p = G.project, act = b.dataset.act;
    const busy = async (fn, ok) => { b.disabled = true; try { const r = await fn(); if (ok) K.toast(typeof ok === "function" ? ok(r) : ok, 4500); await openProject(p.id); } catch (x) { K.toast(x.message, 5000); b.disabled = false; } };
    if (act === "back") A.go("projects");
    else if (act === "edit") A.editProject(G, { back: () => openProject(p.id) });
    else if (act === "copy") A.copyText(p.inviteLink, "نُسخ رابط الدعوة");
    else if (act === "submit") busy(() => A.call("projectSubmit", { id: p.id }), "أُرسل طلب التنفيذ للإدارة");
    else if (act === "approve") confirmBox("تعميد المشروع", `بعد التعميد يُفتح التسجيل في <strong>${esc(p.name)}</strong> عبر رابط الدعوة، ويصل مدير المشروع تنبيه.`, "تعميد", () => busy(() => A.call("projectDecide", { id: p.id, decision: "approve" }), "عُمّد المشروع"));
    else if (act === "return") noteBox("إعادة المشروع للتعديل", "ملاحظتك لمدير المشروع", (note) => busy(() => A.call("projectDecide", { id: p.id, decision: "return", note }), "أُعيد المشروع لمديره"));
    else if (act === "state") busy(() => A.call("projectState", { id: p.id, open: p.state !== "مفتوح" }), (r) => "التسجيل الآن " + r.state);
    else if (act === "clone") { b.disabled = true; try { const r = await A.call("projectClone", { id: p.id }); K.toast("نُسخ المشروع بأدواره. حدّد التواريخ الجديدة."); const g = await A.call("projectGet", { id: r.id }); A.editProject(g, { back: () => openProject(r.id) }); } catch (x) { K.toast(x.message); b.disabled = false; } }
    else if (act === "close") confirmBox("إنهاء المشروع", "يُغلق التسجيل وينتقل المشروع إلى «منتهي». تبقى بياناته وسجلاته كما هي.", "إنهاء", () => busy(() => A.call("projectClose", { id: p.id }), "انتهى المشروع"));
    else if (act === "reopen") busy(() => A.call("projectClose", { id: p.id, reopen: true }), "أُعيد فتح المشروع");
    else if (act === "manager") pickPerson("اختر مدير المشروع", "من أسماء المنصة (المتطوعين والحسابات)", (pick) => busy(() => A.call("projectSetManager", { id: p.id, pick }), "عُيّن مدير المشروع ووصله تنبيه"));
    else if (act === "deputy") pickPerson("اختر نائبك", "من أسماء المنصة (المتطوعين والحسابات)", (pick) => busy(() => A.call("projectSetDeputy", { id: p.id, pick }), "اختير النائب ووصله تنبيه"));
    else if (act === "task") taskForm();
    else if (act === "adj") adjForm();
    else if (act === "payroll" && A.open.payroll) A.open.payroll("");
    else if (act === "sendAll") confirmBox("إرسال التسكين للتعميد", "يُرسل كل المسكّنين بانتظار الإرسال إلى الإدارة للتعميد، ويصل كل متطوع تنبيه.", "أرسل", () => busy(() => A.call("pmSend", { projectId: p.id }), (r) => `أُرسل ${toAr(r.sent)} للتعميد`));
    else if (act === "nodeputy") busy(() => A.call("projectSetDeputy", { id: p.id, pick: null }), "أُزيل النائب");
  }

  // ——— نوافذ مساعدة ———
  function confirmBox(title, html, okText, fn) {
    A.modal(title, `<p class="lead" style="margin:0">${html}</p>`, `<button class="btn btn-ghost" type="button" data-close>إلغاء</button><span class="grow"></span><button class="btn btn-primary" type="button" id="cfOk">${okText}</button>`);
    $("#cfOk").onclick = () => { A.closeModal(); fn(); };
  }
  function noteBox(title, label, fn) {
    A.modal(title, A.fld("nbText", label, '<textarea class="textarea" id="nbText"></textarea>'), `<button class="btn btn-ghost" type="button" data-close>إلغاء</button><span class="grow"></span><button class="btn btn-primary" type="button" id="nbOk">إرسال</button>`);
    setTimeout(() => $("#nbText").focus(), 60);
    $("#nbOk").onclick = () => { const v = $("#nbText").value.trim(); if (!v) { K.toast("اكتب الملاحظة"); return; } A.closeModal(); fn(v); };
  }
  A.confirmBox = confirmBox; A.noteBox = noteBox;
  function pickPerson(title, hint, fn) {
    A.modal(title, `<p class="hint" style="margin:0 0 10px">${hint}</p><input class="input" id="ppQ" type="search" placeholder="اكتب الاسم أو الجوال أو رقم الهوية" aria-label="بحث"><div class="pick-list" id="ppList"></div>`, null);
    let h = 0, people = [];
    $("#ppQ").addEventListener("input", (e) => {
      clearTimeout(h); const q = e.target.value.trim();
      if (q.length < 2) { $("#ppList").innerHTML = ""; return; }
      h = setTimeout(async () => {
        try { people = (await A.call("peopleSearch", { q })).people; } catch (x) { K.toast(x.message); return; }
        $("#ppList").innerHTML = people.map((x, i) => `<button class="pick-row" type="button" data-pi="${i}"><span>${esc(x.name)}<small> — ${esc(x.source)}${x.roles && x.roles.length ? "، " + x.roles.map((r) => ROLES[r] || r).join("، ") : ""}</small></span><small dir="ltr">${esc(x.phone || "")}</small></button>`).join("") || '<p class="hint">لا نتائج. أضف الشخص في «المتطوعون» أو «الحسابات» أولا.</p>';
      }, 250);
    });
    $("#ppList").onclick = (e) => { const b = e.target.closest("[data-pi]"); if (!b) return; const x = people[+b.dataset.pi]; A.closeModal(); fn(x.id ? { id: x.id } : { nationalId: x.nationalId }); };
    setTimeout(() => $("#ppQ").focus(), 60);
  }
  A.pickPerson = pickPerson;

  // ===================== الحسابات (الإدارة) =====================
  let STAFF = [];
  async function viewStaff() {
    loading("الحسابات");
    try { STAFF = (await A.call("staffList")).staff; } catch (e) { K.toast(e.message); return; }
    const noPhone = STAFF.filter((s) => s.active && !s.phone).length;
    const noPass = STAFF.filter((s) => s.active && !s.hasPassword).length;
    const by = (r) => STAFF.filter((s) => s.roles.includes(r)).length;
    $("#view").innerHTML = `<div class="wrap step">${A.hero("لوحة الإدارة", "الحسابات", "مديرو المشاريع ونوابهم والمعتمدون ومسؤول المنصة الوطنية. يدخلون بجوالهم وكلمة المرور.", STAFF.filter((s) => s.active).length)}
      ${noPhone ? `<div class="note-box"><strong>أكمل أرقام الجوال</strong>${toAr(noPhone)} حساب بلا جوال، فلا يستطيع الدخول ولا تصله تنبيهات الاعتماد. اضغط عليه وأضف رقمه.</div>` : ""}
      ${noPass ? `<div class="note-box"><strong>كلمات مرور ناقصة</strong>${toAr(noPass)} حساب بلا كلمة مرور، فلا يدخل إلا من رابط يصله في رسالة. اضغط عليه واضبط له كلمة مرور.</div>` : ""}
      <div class="stat-row">${["pm", "deputy", "programs", "exec", "finance", "platform"].map((r) => `<div class="stat"><b>${toAr(by(r))}</b><span>${ROLES[r]}</span></div>`).join("")}</div>
      <div class="pj-actions"><button class="btn btn-primary btn-icon" type="button" id="stNew">${ic.plus}حساب جديد</button></div>
      <div class="pj-list">${STAFF.map((s) => `<button class="staff-row" type="button" data-st="${esc(s.id)}" style="${s.active ? "" : "opacity:.55"}"><span>${esc(s.name)}<small>${esc(s.title || "")}${s.title ? " — " : ""}${s.roles.map((r) => ROLES[r] || r).join("، ") || "بلا صلاحية"}</small></span>
        <span class="chips">${s.phone ? `<span class="chip" dir="ltr">${esc(s.phone)}</span>` : '<span class="chip warn">بلا جوال</span>'}${s.active && !s.hasPassword ? '<span class="chip warn">بلا كلمة مرور</span>' : ""}${s.active ? "" : '<span class="chip">موقوف</span>'}</span></button>`).join("") || '<p class="empty">لا توجد حسابات</p>'}</div></div>`;
    $("#stNew").onclick = () => editStaff(null);
    $("#view").onclick = (e) => { const b = e.target.closest("[data-st]"); if (b) editStaff(STAFF.find((s) => s.id === b.dataset.st)); };
  }
  function editStaff(s) {
    s = s || { name: "", phone: "", email: "", nationalId: "", roles: [], title: "", active: true };
    A.modal(s.id ? "تعديل حساب" : "حساب جديد", `<div class="grid">
      ${A.fld("sfName", "الاسم", A.inp("sfName", s.name))}
      <div class="grid grid-2">${A.fld("sfPhone", "الجوال", A.inp("sfPhone", s.phone, 'inputmode="tel" dir="ltr" placeholder="05xxxxxxxx"'))}${A.fld("sfEmail", "البريد", A.inp("sfEmail", s.email, 'dir="ltr"'))}</div>
      <div class="grid grid-2">${A.fld("sfId", "رقم الهوية (اختياري)", A.inp("sfId", s.nationalId, 'inputmode="numeric" dir="ltr"'))}${A.fld("sfTitle", "الصفة", A.inp("sfTitle", s.title))}</div>
      ${A.fld("sfPass", s.hasPassword ? "كلمة مرور جديدة" : "كلمة المرور", A.inp("sfPass", "", 'type="password" autocomplete="new-password" dir="ltr"'), s.hasPassword ? "اتركها فارغة لإبقاء الحالية." : "٨ خانات على الأقل. أعطها لصاحب الحساب، ويقدر يغيّرها من «حسابي».")}
      <div class="field"><span class="field-label">الصلاحيات</span><div class="chk-grid">${Object.keys(ROLES).map((r) => `<label class="toggle"><span class="t">${ROLES[r]}</span><input type="checkbox" data-role="${r}" ${s.roles.includes(r) ? "checked" : ""}><span class="sw" aria-hidden="true"></span></label>`).join("")}</div>
        <p class="hint">المعتمدون في المسير: مدير إدارة البرامج، ثم المدير التنفيذي، ثم المالية.</p></div>
      ${s.id ? `<label class="toggle"><span class="t">الحساب نشط</span><input type="checkbox" id="sfActive" ${s.active ? "checked" : ""}><span class="sw" aria-hidden="true"></span></label>` : ""}
    </div>`, `<button class="btn btn-ghost" type="button" data-close>إلغاء</button><span class="grow"></span><button class="btn btn-primary" type="button" id="sfSave">حفظ</button>`);
    $("#sfSave").onclick = async (e) => {
      const v = (id) => $("#" + id).value.trim();
      const out = { id: s.id, name: v("sfName"), phone: T.toEn(v("sfPhone")).replace(/\D/g, ""), email: v("sfEmail"), nationalId: T.toEn(v("sfId")).replace(/\D/g, ""), title: v("sfTitle"), password: $("#sfPass").value,
        roles: $$("[data-role]").filter((i) => i.checked).map((i) => i.dataset.role) };
      if ($("#sfActive")) out.active = $("#sfActive").checked;
      e.target.disabled = true;
      try { await A.call("saveStaff", { staff: out }); A.closeModal(); K.toast("حُفظ الحساب"); viewStaff(); } catch (x) { K.toast(x.message, 4500); e.target.disabled = false; }
    };
  }

  A.VIEWS.projects = viewProjects;
  A.VIEWS.staff = viewStaff;
})();
