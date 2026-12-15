/* تبويب «المسير» (الجزء الرابع): الدورة من ٢١ إلى ٢٠، واعتمادها بالترتيب:
   مدير كل مشروع ← مدير إدارة البرامج ← المدير التنفيذي ← المالية، والتصدير بنموذج كشف المكافآت.
   يعتمد على admin.js (window.ADM) و payroll-xlsx.js. */
(function () {
  "use strict";
  const K = GherasKit, $ = K.$, T = TG, esc = T.esc, toAr = T.toAr;
  const A = window.ADM;
  const money = (n) => toAr(Math.round(Number(n) || 0).toLocaleString("en-US")) + " ريال";
  const num = (n) => toAr(Math.round((Number(n) || 0) * 100) / 100);
  let CUR = "", FOCUS = "", D = null;

  async function view(cycleId) {
    if (cycleId != null) CUR = cycleId;
    $("#dock").hidden = true;
    $("#view").innerHTML = `<div class="wrap step">${A.hero("المسير", "مسير المكافآت", "من الحضور المثبت، والإضافات المعتمدة، وبترتيب الاعتماد", null)}<p class="empty">جار التحميل…</p></div>`;
    try { D = await A.call("payroll", { cycleId: CUR }); } catch (e) { K.toast(e.message, 5000); return; }
    CUR = D.cycle.id;
    draw();
  }
  function stepper(c) {
    const order = D.stages.map((s) => s.key), at = c.stage === "done" ? order.length : order.indexOf(c.stage);
    return `<ol class="pay-steps">${D.stages.map((s, i) => `<li class="${!c.opened ? "" : i < at ? "done" : i === at ? "now" : ""}"><span class="dot">${i < at && c.opened ? "✓" : toAr(i + 1)}</span><span>${esc(s.text)}</span></li>`).join("")}</ol>`;
  }
  function draw() {
    const c = D.cycle, sm = D.summary, me = A.me();
    const opts = D.cycles.map((x) => `<option value="${esc(x.id)}" ${x.id === c.id ? "selected" : ""}>${esc(toAr(x.title))} — ${esc(x.status)}</option>`);
    if (!D.cycles.some((x) => x.id === D.current)) opts.unshift(`<option value="${esc(D.current)}" ${D.current === c.id ? "selected" : ""}>الدورة الجارية (معاينة)</option>`);
    const byProj = {}; D.lines.forEach((l) => (byProj[l.projectId] = byProj[l.projectId] || []).push(l));
    const projCards = D.projects.map((p) => {
      const ls = byProj[p.id] || [], open = FOCUS === p.id || D.projects.length === 1;
      return `<div class="card pay-proj${FOCUS === p.id ? " focus" : ""}${p.pendingAdj ? " adj-wait" : ""}" id="pp-${esc(p.id)}"><div class="pay-head"><div><h3>${esc(p.name)}</h3><small>${esc(p.gherasProgram || "")}${p.manager ? " — المدير: " + esc(p.manager) : ""}</small></div>
        <div class="pay-kpi"><b>${toAr(p.summary.people)}</b><span>متطوع</span></div><div class="pay-kpi"><b>${num(p.summary.hours)}</b><span>ساعة</span></div><div class="pay-kpi"><b>${money(p.summary.total)}</b><span>الإجمالي</span></div>
        <div class="pay-act">${p.approvedBy ? `<span class="st-chip ok">اعتمده ${esc(p.approvedBy)}</span>` : p.pendingAdj ? `<span class="st-chip adj-wait" title="${esc((p.pendingAdjText || []).join("، "))}">بانتظار اعتماد الإضافة في المسير${p.pendingAdj > 1 ? ` (${toAr(p.pendingAdj)})` : ""}</span>` : c.opened ? '<span class="st-chip wait">بانتظار مدير المشروع</span>' : ""}
          ${p.canApprove ? `<button class="btn btn-ok btn-sm" type="button" data-pa="${esc(p.id)}">اعتماد مسير المشروع</button>` : ""}
          ${p.blocked ? `<button class="btn btn-line btn-sm" type="button" data-pblock="${esc(p.id)}">⚠ اعتماد مسير المشروع</button>` : ""}
          ${c.canReturn && p.approvedBy ? `<button class="btn btn-ghost btn-sm" type="button" data-pr="${esc(p.id)}">إعادة لمديره</button>` : ""}
          <button class="btn btn-ghost btn-sm" type="button" data-pt="${esc(p.id)}">${open ? "إخفاء البنود" : "البنود"}</button></div></div>
        ${open ? lineTable(ls) : ""}</div>`;
    }).join("");
    const warn = D.canExport && D.warnings.length ? `<div class="note-box"><strong>قبل الصرف: بيانات ناقصة</strong>${D.warnings.map((w) => `${esc(w.name)} (${esc(w.issues.join("، "))})`).join("، ")}. تُستكمل من «ورقة Data» أو كود المتطوع.</div>` : "";
    const canOpen = A.isAdmin() && !c.opened && c.id !== D.current;
    const log = c.log.length ? `<details class="card pay-log"><summary>سجل الدورة (${toAr(c.log.length)})</summary><ul>${c.log.slice().reverse().map((x) => `<li><span>${A.fmtDT(x.at)}</span> ${esc(x.action)}${x.project ? " — " + esc(x.project) : ""}${x.by ? " — " + esc(x.by) : ""}${x.note ? `: ${esc(x.note)}` : ""}</li>`).join("")}</ul></details>` : "";
    $("#view").innerHTML = `<div class="wrap step">${A.hero("المسير", "مسير المكافآت", `دورة ${esc(toAr(c.title))}: من ${esc(T.fmtDate(c.start))} إلى ${esc(T.fmtDate(c.end))}`, null)}
      <div class="pj-actions" style="align-items:center"><select class="select" id="payCycle" style="max-width:280px" aria-label="الدورة">${opts.join("")}</select><span class="grow"></span>
        ${canOpen ? '<button class="btn btn-line" type="button" id="payOpen">فتح الدورة</button>' : ""}
        ${D.canExport && c.opened ? `<button class="btn btn-primary btn-icon" type="button" id="payExport">${A.ic.down || ""}تصدير كشف المكافآت</button>` : ""}</div>
      <div class="card"><div class="pay-top">
        <div class="pay-kpi big"><b>${toAr(sm.people)}</b><span>متطوع</span></div><div class="pay-kpi big"><b>${num(sm.hours)}</b><span>ساعة محتسبة</span></div>
        <div class="pay-kpi big"><b>${money(sm.total)}</b><span>إجمالي المستحق</span></div><div class="pay-kpi big"><b>${esc(T.fmtDate(c.payoutDate))}</b><span>موعد الصرف المتوقع</span></div></div>
        ${stepper(c)}
        <p class="hint" style="margin:12px 0 0">${!c.opened ? (c.id === D.current ? "الدورة جارية: البنود معاينة حية من الحضور المثبت، وتُفتح للاعتماد يوم بدء الدورة التالية." : "لم تُفتح هذه الدورة بعد.") : c.status === "معتمد" ? "اكتمل اعتماد المسير، وتصل كل متطوع رسالة بساعاته قبل الصرف بيوم." : `المسير الآن عند: <strong>${esc(c.stageText)}</strong>`}</p>
        ${c.canApprove ? `<div class="pj-actions" style="margin:14px 0 0"><button class="btn btn-ok btn-lg" type="button" id="payApprove">اعتماد المسير — ${esc(c.stageText)}</button></div>` : ""}
        ${!c.canApprove && c.opened && c.status !== "معتمد" ? `<p class="hint" style="margin:8px 0 0">${c.stage === "pm" && D.projects.some((p) => p.canApprove) ? "اعتمد مسير كل مشروع من زر «اعتماد مسير المشروع» في بطاقته أدناه، وينتقل المسير للمرحلة التالية بعد اعتماد كل المشاريع." : `المسير الآن بانتظار <strong>${esc(c.stageText)}</strong>، ويظهر زر الاعتماد لصاحب المرحلة عند دخوله بحسابه.`}</p>` : ""}
        ${D.approvals.length ? `<p class="hint" style="margin:10px 0 0">${D.approvals.map((a) => `${esc(stageName(a.stage))}: ${esc(a.by)} ${A.fmtDT(a.at)}${a.note ? " (" + esc(a.note) + ")" : ""}`).join(" — ")}</p>` : ""}
      </div>
      ${warn}
      ${projCards || `<p class="empty">${D.all ? "لا يوجد في هذه الدورة من يدخل المسير (ميثاق معتمد ودور وحضور مثبت)." : "لا يوجد في مشاريعك من يدخل مسير هذه الدورة بعد."}</p>`}
      ${log}</div>`;
    $("#payCycle").onchange = (e) => { FOCUS = ""; view(e.target.value); };
    if ($("#payOpen")) $("#payOpen").onclick = (e) => act(e.target, () => A.call("payrollOpen", { cycleId: c.id }), "فُتحت الدورة ووصلت روابط الاعتماد");
    if ($("#payApprove")) $("#payApprove").onclick = (e) => A.confirmBox("اعتماد المسير", `تعتمد مسير دورة <strong>${esc(toAr(c.title))}</strong> بإجمالي ${money(sm.total)} لـ ${toAr(sm.people)} متطوع، فينتقل للمرحلة التالية.`, "اعتماد", () => act(e.target, () => A.call("payrollApprove", { cycleId: c.id }), "اعتُمد المسير وانتقل للمرحلة التالية"));
    if ($("#payExport")) $("#payExport").onclick = (e) => exportXlsx(e.currentTarget);
    $("#view").onclick = (e) => {
      const pa = e.target.closest("[data-pa]"), pr = e.target.closest("[data-pr]"), pt = e.target.closest("[data-pt]"), pb = e.target.closest("[data-pblock]");
      if (pb) { const p = D.projects.find((x) => x.id === pb.dataset.pblock); A.modal("لا يمكن اعتماد المسير الآن", `<div class="note-box" style="margin:0"><strong>على مسير «${esc(p.name)}» ${p.pendingAdj > 1 ? toAr(p.pendingAdj) + " إضافات" : "إضافة"} بانتظار اعتماد الإدارة</strong>${(p.pendingAdjText || []).map(esc).join("، ")}</div><p style="margin:12px 0 0">يُعتمد مسير المشروع بعد أن تعتمد الإدارة الإضافات المرفوعة عليه أو ترفضها، حتى يُعتمد المسير بمبالغه النهائية.</p>`, `<span class="grow"></span><button class="btn btn-primary" type="button" data-close>حسنا</button>`); return; }
      if (pa) { const p = D.projects.find((x) => x.id === pa.dataset.pa); A.confirmBox("اعتماد مسير المشروع", `تعتمد مسير <strong>${esc(p.name)}</strong>: ${toAr(p.summary.people)} متطوع، ${num(p.summary.hours)} ساعة، ${money(p.summary.total)}. بعد الاعتماد يُقفل حضور هذه الفترة.`, "اعتماد", () => act(pa, () => A.call("payrollApprove", { cycleId: c.id, projectId: p.id }), "اعتمدت مسير المشروع")); }
      else if (pr) A.noteBox("إعادة مسير المشروع لمديره", "سبب الإعادة", (note) => act(pr, () => A.call("payrollReturn", { cycleId: c.id, projectId: pr.dataset.pr, note }), "أُعيد المسير لمدير المشروع"));
      else if (pt) { FOCUS = FOCUS === pt.dataset.pt ? "-" : pt.dataset.pt; draw(); }
    };
    if (FOCUS && FOCUS !== "-") { const el = document.getElementById("pp-" + FOCUS); if (el) el.scrollIntoView({ block: "start" }); }
    void me;
  }
  const stageName = (k) => ({ programs: "مدير إدارة البرامج", exec: "المدير التنفيذي", finance: "المالية" }[k] || k);
  function lineTable(ls) {
    if (!ls.length) return "";
    return `<div class="table-wrap"><table class="pay-table"><thead><tr><th>المتطوع</th><th>الساعات</th><th>أجر الساعة</th><th>النقل والإعاشة</th><th>الإضافات</th><th>المستحق</th></tr></thead><tbody>${ls.map((l) => `<tr>
      <td>${esc(l.name)}<small>${esc(l.roleTitle)}${l.code ? ` — <bdi dir="ltr">${esc(l.code)}</bdi>` : ' — <span style="color:var(--danger)">بلا كود</span>'}</small></td>
      <td data-l="الساعات">${num(l.credited)}<small>${toAr(l.days)} يوم${l.extraHours ? ` + ${num(l.extraHours)} إضافية` : ""}${l.plannedHours && l.plannedHours !== l.hours ? ` من ${num(l.plannedHours)} مجدولة` : ""}</small></td>
      <td data-l="أجر الساعة">${num(l.rate)}</td><td data-l="النقل والإعاشة">${num(l.transport + l.meal)}</td>
 <td${l.bonus || l.deduct || l.adjs.length || l.notes.length ? ' data-l="الإضافات"' : ""}>${l.bonus ? `<bdi dir="ltr">+${num(l.bonus)}</bdi>` : ""}${l.deduct ? ` <bdi dir="ltr">−${num(l.deduct)}</bdi>` : ""}${l.adjs.length ? `<small>${l.adjs.map((a) => esc(a.reason)).join("، ")}</small>` : ""}${l.notes.length ? `<small>${esc(l.notes.join("، "))}</small>` : ""}</td>
      <td data-l="المستحق"><strong>${money(l.total)}</strong></td></tr>`).join("")}</tbody></table></div>`;
  }
  async function act(b, fn, ok) {
    b.disabled = true;
    try { await fn(); K.toast(ok, 4000); await view(CUR); } catch (x) { K.toast(x.message, 5000); b.disabled = false; }
  }
  async function exportXlsx(b) {
    b.disabled = true;
    try {
      const d = await A.call("payrollExport", { cycleId: CUR });
      const bytes = window.PayrollXlsx.build(d);
      const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `كشف مكافآت المتعاونين - ${d.month} ${d.year}.xlsx`;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      K.toast(d.cycle.status === "معتمد" ? `صُدّر الكشف (${toAr(d.rows.length)} صف)` : `صُدّر الكشف (${toAr(d.rows.length)} صف) — تنبيه: المسير لم يكتمل اعتماده`, 4500);
    } catch (x) { K.toast(x.message, 5000); }
    b.disabled = false;
  }

  A.addTab("payroll", "المسير", ["admin", "pm", "deputy", "programs", "exec", "finance"], () => view(), { adminIndex: 3 });
  // من رسائل الاعتماد بضغطة: payroll|<الدورة>[:<المشروع>]
  A.open.payroll = (ref) => {
    const [cy, pj] = String(ref || "").split(":");
    FOCUS = pj || ""; if (cy) CUR = cy; A.go("payroll");
  };
  // من رسالة «اعتُمدت الإضافة»: adj|<المعرف>:volunteer|self
  A.open.adj = async (ref) => {
    const [id, choice] = String(ref || "").split(":");
    A.go("projects");
    try {
      const r = await A.call("adjNotify", { id, choice });
      A.modal("الإضافة على المسير", `<p class="lead" style="margin:0">${r.already ? `اخترت من قبل: <strong>${esc(r.notify)}</strong>.` : r.notify === "أُعلم المتطوع" ? `أرسلنا لـ <strong>${esc(r.name)}</strong> رسالة بإضافة ${esc(r.text)} في ${esc(r.project)}.` : `تمام، ستُعلم <strong>${esc(r.name)}</strong> بنفسك بإضافة ${esc(r.text)}.`}</p>`, '<span class="grow"></span><button class="btn btn-primary" type="button" data-close>تمام</button>');
    } catch (x) { K.toast(x.message, 5000); }
  };
})();
