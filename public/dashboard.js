/* تبويب «اللوحة» (الجزء الخامس): أرقام حية لكل برنامج ومشروع وللجمعية كلها، تتحدث كل دقيقة.
   يعتمد على admin.js (window.ADM). */
(function () {
  "use strict";
  const K = GherasKit, $ = K.$, T = TG, esc = T.esc, toAr = T.toAr;
  const A = window.ADM;
  const n = (v) => toAr(Math.round((Number(v) || 0) * 100) / 100);
  const money = (v) => toAr(Math.round(Number(v) || 0).toLocaleString("en-US")) + " ريال";
  // تدرج لون واحد (فيروزي غراس) من الفاتح للداكن: حالة المنصة مراحل متتالية
  const PL_COLORS = { none: "var(--chip)", "دُعي": "#9ADDE3", "قبل الدعوة": "#4CC3CD", "أُضيف": "#137F88" };
  let D = null, timer = null;

  async function view(quiet) {
    if (!quiet) $("#view").innerHTML = `<div class="wrap step">${A.hero("اللوحة", "اللوحة", "أرقام حية لكل برنامج ومشروع", null)}<p class="empty">جار التحميل…</p></div>`;
    try { D = await A.call("dashboard"); } catch (e) { if (!quiet) { const w = $("#view .wrap"); if (w && window.UX) UX.retry(w.querySelector(".ux-skel") || w.querySelector(".empty") || w, () => view(), "تعذر تحميل اللوحة. تأكد من الاتصال وحاول مرة أخرى."); else K.toast(e.message, 5000); } return; }
    if (A.tab !== "dashboard") return;
    draw();
    clearInterval(timer);
    timer = setInterval(() => { if (A.tab !== "dashboard" || document.hidden) { if (A.tab !== "dashboard") clearInterval(timer); return; } view(true); }, 60000);
  }
  const tile = (v, label, sub) => `<div class="dash-tile"><b>${v}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ""}</div>`;
  function platformBar(c, total) {
    const keys = ["none"].concat(D.platformStates);
    const label = (k) => (k === "none" ? "لم يُدعَ" : k);
    const segs = keys.filter((k) => c[k]).map((k) => `<span style="flex:${c[k]};background:${PL_COLORS[k]}" title="${esc(label(k))}: ${toAr(c[k])}"></span>`).join("");
    return `<div class="dash-bar" role="img" aria-label="حالة المنصة الوطنية">${segs || '<span style="flex:1;background:var(--chip)"></span>'}</div>
      <ul class="dash-legend">${keys.map((k) => `<li><i style="background:${PL_COLORS[k]}"></i>${esc(label(k))} <b>${toAr(c[k] || 0)}</b>${total ? ` <small>(${toAr(Math.round((c[k] || 0) * 100 / total))}٪)</small>` : ""}</li>`).join("")}</ul>`;
  }
  function draw() {
    const t = D.totals, m = D.money;
    const pl = D.platform, plTotal = Object.keys(pl).reduce((s, k) => s + pl[k], 0);
    const pipe = Object.keys(D.pipeline).filter((k) => D.pipeline[k]).map((k) => `<span class="chip">${esc(k)}: ${toAr(D.pipeline[k])}</span>`).join("") || '<span class="hint">لا طلبات قيد المراحل</span>';
    const rows = D.items.map((x) => {
      const plDone = x.approved ? Math.round((x.platform["أُضيف"] || 0) * 100 / x.approved) : null;
      const rate = x.present + x.absent ? Math.round(x.present * 100 / (x.present + x.absent)) : null;
      return `<tr><td><strong>${esc(x.name)}</strong><small>${esc(x.kind)}${x.gherasProgram ? " — " + esc(x.gherasProgram) : ""} — ${esc(x.status || "")}</small></td>
        <td data-l="المعتمدون">${toAr(x.approved)}${x.pipeline ? `<small>+${toAr(x.pipeline)} قيد المراحل</small>` : ""}</td>
        <td data-l="حاضر الآن">${x.kind === "مشروع" ? `${x.presentNow ? `<span class="st-chip ok">${toAr(x.presentNow)}</span>` : "٠"}${x.todayExpected ? `<small>من ${toAr(x.todayExpected)} اليوم</small>` : ""}` : "—"}</td>
        <td data-l="ساعات الدورة">${x.kind === "مشروع" ? n(x.hours) : "—"}</td>
        <td data-l="نسبة الحضور">${rate == null ? "—" : `<span class="dash-meter" style="--v:${rate}%"></span>${toAr(rate)}٪`}</td>
        <td data-l="أُضيف للمنصة">${plDone == null ? "—" : toAr(plDone) + "٪"}</td>
        ${m ? `<td data-l="تكلفة الدورة">${x.cost == null ? "—" : money(x.cost)}</td>` : ""}</tr>`;
    }).join("");
    const byP = D.byProgram.map((x) => `<tr><td><strong>${esc(x.name)}</strong><small>${toAr(x.projects)} مشروع</small></td><td data-l="المعتمدون">${toAr(x.approved)}</td><td data-l="حاضر الآن">${toAr(x.presentNow)}</td><td data-l="ساعات الدورة">${n(x.hours)}</td>${m ? `<td data-l="تكلفة الدورة">${money(x.cost)}</td>` : ""}</tr>`).join("");
    const p = D.payroll;
    $("#view").innerHTML = `<div class="wrap step">${A.hero("اللوحة", "اللوحة", `دورة ${esc(toAr(D.cycle.title))}: من ${esc(T.fmtDate(D.cycle.start))} إلى ${esc(T.fmtDate(D.cycle.end))}`, null)}
      <div class="dash-tiles">
        ${tile(toAr(t.presentNow), "حاضر الآن", t.todayExpected ? `المتوقع اليوم: ${toAr(t.todayExpected)}` : "لا دوام الآن")}
        ${tile(toAr(t.volunteers), "متطوع معتمد", `عقود معتمدة: ${toAr(t.approved)} · في السجل: ${toAr(t.registry)}`)}
        ${tile(toAr(t.projects), "مشروع قائم", `ضمن ${toAr(t.programs)} برنامج`)}
        ${tile(n(t.hours), "ساعة في الدورة", t.attendanceRate == null ? "" : `نسبة الحضور ${toAr(t.attendanceRate)}٪`)}
        ${m ? tile(money(t.cost), "تكلفة الدورة التقديرية", "محسوبة من الحضور المثبت والإضافات المعتمدة") : ""}
        ${tile(toAr(t.pipeline), "طلب قيد المراحل", "لم تكتمل مراحل اعتمادها بعد")}
      </div>
      <div class="grid grid-2 dash-pair">
        <div class="card"><h2 class="card-title">المنصة الوطنية</h2>${platformBar(pl, plTotal)}</div>
        <div class="card"><h2 class="card-title">الطلبات قيد المراحل</h2><div class="chips">${pipe}</div>
          ${p ? `<p class="hint" style="margin:14px 0 0">آخر مسير: <strong>${esc(toAr(p.title))}</strong> — ${esc(p.status)}${p.status !== "معتمد" ? " (عند " + esc(p.stage) + ")" : ""}، والصرف ${esc(T.fmtDate(p.payoutDate))} ${A.VIEWS.payroll ? '<button class="link-btn" type="button" data-tab="payroll">فتح المسير</button>' : ""}</p>` : ""}</div>
      </div>
      ${byP ? `<div class="card"><h2 class="card-title">حسب برامج غراس</h2><div class="table-wrap"><table class="dash-table"><thead><tr><th>البرنامج</th><th>المعتمدون</th><th>حاضر الآن</th><th>ساعات الدورة</th>${m ? "<th>تكلفة الدورة</th>" : ""}</tr></thead><tbody>${byP}</tbody></table></div></div>` : ""}
      <div class="card"><h2 class="card-title">كل البرامج والمشاريع</h2>${rows ? `<div class="table-wrap"><table class="dash-table"><thead><tr><th>البرنامج أو المشروع</th><th>المعتمدون</th><th>حاضر الآن</th><th>ساعات الدورة</th><th>نسبة الحضور</th><th>أُضيف للمنصة</th>${m ? "<th>تكلفة الدورة</th>" : ""}</tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="empty">لا توجد برامج بعد</p>'}</div>
      <p class="hint" style="text-align:center">تتحدث كل دقيقة — آخر تحديث ${esc(T.fmtTime(String(D.at).slice(11, 16)))}</p></div>`;
  }

  A.addTab("dashboard", "اللوحة", ["admin", "programs", "exec", "finance", "platform"], () => view(), { adminIndex: 1 });
})();
