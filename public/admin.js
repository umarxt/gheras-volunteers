/* تطوع غراس — لوحة الإدارة */
(function () {
  "use strict";
  const K = GherasKit, $ = K.$, $$ = K.$$, T = TG, esc = T.esc, toAr = T.toAr, S_ = T.STATUS;
  const SK = "tg-admin";
  const SK_SESS = "tg-sess";
  let CODE = "", SESS = "", ROLE = "admin", ME = { name: "", roles: [], kind: "" }, ENV = "";
  const isAdmin = () => ME.roles.includes("admin");
  let D = { programs: [], supervisors: [], settings: {}, regs: [] };
  let tab = "regs";
  const F = { status: "", q: "", program: "", nat: "" };
  const ic = {
    tick: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/></svg>',
    doc: '<svg viewBox="0 0 24 24"><path d="M7 3h7l5 5v13H7Z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M4 17v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1"/></svg>',
    ext: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>'
  };
  const tree = '<svg class="ss ss-large" viewBox="0 0 80 60"><path class="ground" d="M14 54h52"/><path class="trunk" d="M40 54V30M40 41l-7-6M40 37l6-5"/><g class="sway" style="transform-origin:40px 40px"><circle class="c-lime" cx="27" cy="26" r="11"/><circle class="c-teal" cx="53" cy="25" r="11"/><circle class="c-green" cx="40" cy="17" r="14"/></g></svg>';
  const sapling = '<svg class="ss ss-small" viewBox="0 0 80 60"><path class="ground" d="M22 52h36"/><g class="sway" style="transform-origin:40px 52px"><path class="trunk" d="M40 52V33"/><path class="leaf leaf-l" d="M40 38c-3-8-10-11-17-10 1 7 7 12 17 10Z"/><path class="leaf leaf-r" d="M40 33c2-9 9-13 17-12-1 8-7 13-17 12Z"/></g></svg>';
  const ADMIN_TABS = [["regs", "العقود"], ["projects", "المشاريع"], ["volunteers", "المتطوعون"], ["programs", "البرامج"], ["platform", "منصة التطوع"], ["staff", "الحسابات"], ["supervisors", "المشرفون"], ["settings", "الإعدادات"]];
  // تبويبات كل صلاحية (الأجزاء التالية تضيف تبويباتها عبر ADM.addTab)
  const EXTRA_TABS = [];
  function tabsFor(roles) {
    if (roles.includes("admin")) return ADMIN_TABS.concat(EXTRA_TABS.filter((t) => t[2].includes("admin")).map((t) => [t[0], t[1]]));
    const t = [];
    if (["pm", "deputy", "programs", "exec", "finance"].some((r) => roles.includes(r))) t.push(["projects", roles.includes("pm") || roles.includes("deputy") ? "مشاريعي" : "المشاريع"]);
    if (roles.includes("platform")) t.push(["platform", "منصة التطوع"]);
    EXTRA_TABS.forEach((x) => { if (x[2].some((r) => roles.includes(r))) t.push([x[0], x[1]]); });
    return t;
  }
  let TABS = ADMIN_TABS;
  const QTYPES = [["text", "نص قصير"], ["long", "نص طويل"], ["number", "رقم"], ["choice", "اختيار واحد"], ["multi", "اختيار متعدد"], ["yesno", "نعم أو لا"], ["date", "تاريخ"], ["file", "رفع ملف"]];
  const call = (a, d) => T.call(a, Object.assign(CODE ? { admin: CODE } : SESS ? { sess: SESS } : {}, d || {}));
  // عنوان الصفحة (التنقل كله في القائمة الجانبية shell.js). eb وnum باقيان في التوقيع لتوافق الملفات الأخرى
  const hero = (eb, h, lead) => `<div class="step-hero"><div><h1>${h}</h1>${lead ? `<p class="lead">${lead}</p>` : ""}</div></div>`;
  const fmtDT = (v) => { if (!v) return ""; const d = new Date(String(v).replace(" ", "T")); return isNaN(d) ? esc(v) : `${T.fmtDate(d)} — ${toAr(String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"))}`; };

  // ——— الدخول ———
  K.theme.init();
  // رمز الإدارة (المرحلة الأولى) أو الجوال/الهوية لأصحاب الحسابات (ثم كلمة المرور، بدون رمز تحقق على الجوال)
  // الجوال بأي صيغة (05… أو 5… أو 966… أو +966…) أو رقم الهوية
  const normLogin = (v) => { let d = T.toEn(v).replace(/\D/g, ""); if (/^009665\d{8}$/.test(d)) d = d.slice(2); if (/^9665\d{8}$/.test(d)) return "0" + d.slice(3); if (/^5\d{8}$/.test(d)) return "0" + d; return d; };
  const looksLikeLogin = (v) => /^[+\d\s-]{9,16}$/.test(T.toEn(v).trim()) && /^(05\d{8}|[12]\d{9})$/.test(normLogin(v));
  function setMe(r) { ME = Object.assign({ name: "", roles: [], kind: "" }, r.me || {}); ROLE = isAdmin() ? "admin" : "uploader"; }
  K.portalGate({
    emptyMsg: "أدخل رمز الدخول أو جوالك",
    verify: async (val) => {
      if (looksLikeLogin(val)) return passFlow(normLogin(val));
      try { const r = await T.call("adminLogin", { admin: val, siteUrl: location.href }); CODE = val; SESS = ""; setMe(r); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
    },
    onEnter: async () => { try { if (CODE) sessionStorage.setItem(SK, CODE); } catch (e) {} await enter(); }
  });
  function passFlow(login) {
    return new Promise((resolve) => {
      modal("كلمة المرور", `<p class="lead" style="margin:0 0 14px">الدخول بالرقم <bdi dir="ltr">${esc(login)}</bdi></p>
        <div class="field"><label for="pwIn">كلمة المرور</label><input class="input" id="pwIn" type="password" autocomplete="current-password" dir="ltr"></div>
        <p class="hint" style="margin:0">نسيتها؟ اطلب من الإدارة ضبط كلمة مرور جديدة لحسابك.</p><p class="form-msg" id="pwMsg" role="alert"></p>`,
        `<button class="btn btn-ghost" type="button" data-close>إلغاء</button><span class="grow"></span><button class="btn btn-primary" type="button" id="pwGo">دخول</button>`);
      onModalClose = () => resolve({ ok: false, error: "لم يكتمل الدخول" });
      const go = async () => {
        const password = $("#pwIn").value;
        if (!password) { $("#pwMsg").textContent = "اكتب كلمة المرور"; return; }
        $("#pwGo").disabled = true;
        try {
          const r = await T.call("staffLogin", { login, password });
          SESS = r.sess; CODE = ""; try { localStorage.setItem(SK_SESS, SESS); } catch (e) {}
          const me = await T.call("adminLogin", { sess: SESS, siteUrl: location.href }); setMe(me);
          onModalClose = null; closeModal(); resolve({ ok: true });
        } catch (e) { $("#pwMsg").textContent = e.message; $("#pwGo").disabled = false; }
      };
      $("#pwGo").onclick = go;
      $("#pwIn").addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
      setTimeout(() => $("#pwIn").focus(), 60);
    });
  }
  let afterEnter = null; // { purpose, ref } من رابط الدخول بضغطة
  async function enter() {
    $("#screenGate").hidden = true; $("#screenApp").hidden = false; $("#topbar").hidden = false;
    document.body.classList.remove("stage-mode"); K.stage.stop();
    $("#view").innerHTML = '<div class="wrap step"><p class="empty" style="padding-top:80px">جار التحميل…</p></div>';
    TABS = tabsFor(ME.roles);
    if (!TABS.length) { $("#view").innerHTML = '<div class="wrap step"><p class="empty" style="padding-top:80px">لا توجد صلاحيات على حسابك بعد. تواصل مع الإدارة.</p></div>'; return; }
    if (isAdmin()) await reload();
    const a = afterEnter; afterEnter = null;
    if (a && a.purpose && ADM.open[a.purpose]) { tab = TABS.some((t) => t[0] === "projects") ? "projects" : TABS[0][0]; emitNav(tab); ADM.open[a.purpose](a.ref); return; }
    go(TABS[0][0]);
  }
  async function reload() {
    if (!isAdmin()) return;
    try { const r = await call("adminLoad"); D = r; ENV = (r.settings && r.settings.env) || ENV; }
    catch (e) { K.toast(e.message, 4000); if (e.code === "auth" || /رمز|الجلسة/.test(e.message)) logout(); }
  }
  function logout() {
    try { sessionStorage.removeItem(SK); localStorage.removeItem(SK_SESS); } catch (e) {}
    const done = () => { location.hash = ""; location.reload(); };
    if (SESS) T.call("logout", { sess: SESS }).then(done, done); else done();
  }
  const VIEWS = {};
  function emitNav(t) { document.dispatchEvent(new CustomEvent("gheras:nav", { detail: { tabs: TABS, tab: t, me: ME, badges: { regs: D && D.regs ? (D.regs.filter((r) => r.status === S_.PENDING).length || "") : "" } } })); }
  // ——— صورة الحساب ———
  function cropSquare(file, size) {
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => { const s = Math.min(img.width, img.height), c = document.createElement("canvas"); c.width = c.height = size; c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.86)); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("تعذر قراءة الصورة، جرّب صورة أخرى")); };
      img.src = url;
    });
  }
  const initials = () => esc(String(ME.name || "؟").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join(""));
  function openPhoto() {
    let pending = null;
    const prev = () => `<span class="ph-prev ${ME.photo || pending ? "has" : ""}" id="phPrev">${pending || ME.photo ? `<img alt="" src="${pending || ME.photo}">` : initials()}</span>`;
    modal("صورة حسابي", `<div class="ph-wrap">${prev()}<div class="ph-side"><p class="lead" style="margin:0 0 10px">تظهر صورتك بجانب اسمك <strong style="font-weight:500">${esc(ME.name || "")}</strong> في القائمة.</p><input type="file" id="phFile" accept="image/png,image/jpeg,image/webp" data-max="8388608"><p class="hint" style="margin:8px 0 0">نقصّها لك مربعة من الوسط. الأفضل صورة وجه واضحة.</p></div></div>`,
      `<button class="btn btn-primary" type="button" id="phSave" disabled>حفظ الصورة</button>${ME.photo ? '<button class="btn btn-danger" type="button" id="phDel">حذف الصورة</button>' : ""}${ME.kind === "staff" ? '<button class="btn btn-line" type="button" id="phPass">كلمة المرور</button>' : ""}<span class="grow"></span><button class="btn btn-line" type="button" data-close>إغلاق</button>`);
    if ($("#phPass")) $("#phPass").onclick = openPassword;
    $("#phFile").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { pending = await cropSquare(f, 320); $("#phPrev").outerHTML = prev(); $("#phSave").disabled = false; } catch (x) { K.toast(x.message, 4000); }
    };
    const apply = (photo) => { ME.photo = photo; emitNav(tab); closeModal(); };
    $("#phSave").onclick = async (e) => {
      e.currentTarget.disabled = true; e.currentTarget.textContent = "جار الحفظ…";
      try { const r = await call("mePhotoSave", { photo: pending }); apply(r.photo); K.toast("تم حفظ صورتك، تظهر الآن بجانب اسمك"); } catch (x) { K.toast(x.message, 4200); e.currentTarget.disabled = false; e.currentTarget.textContent = "حفظ الصورة"; }
    };
    if ($("#phDel")) $("#phDel").onclick = async (e) => {
      e.currentTarget.disabled = true; e.currentTarget.textContent = "جار الحذف…";
      try { await call("mePhotoSave", { clear: true }); apply(""); K.toast("حذفنا صورتك"); } catch (x) { K.toast(x.message, 4200); e.currentTarget.disabled = false; e.currentTarget.textContent = "حذف الصورة"; }
    };
  }
  function openPassword() {
    modal("تغيير كلمة المرور", `<div class="grid">${fld("npw1", "كلمة المرور الجديدة", inp("npw1", "", 'type="password" autocomplete="new-password" dir="ltr"'), "٨ خانات على الأقل.")}${fld("npw2", "أعد كتابتها", inp("npw2", "", 'type="password" autocomplete="new-password" dir="ltr"'))}<p class="form-msg" id="npwMsg" role="alert"></p></div>`,
      `<button class="btn btn-ghost" type="button" data-close>إلغاء</button><span class="grow"></span><button class="btn btn-primary" type="button" id="npwSave">حفظ</button>`);
    $("#npwSave").onclick = async (e) => {
      const a = $("#npw1").value, b = $("#npw2").value;
      if (a.length < 8) { $("#npwMsg").textContent = "كلمة المرور ٨ خانات على الأقل"; return; }
      if (a !== b) { $("#npwMsg").textContent = "الكلمتان غير متطابقتين"; return; }
      e.currentTarget.disabled = true;
      try { await call("mePassword", { password: a }); closeModal(); K.toast("تم تغيير كلمة المرور"); } catch (x) { $("#npwMsg").textContent = x.message; e.currentTarget.disabled = false; }
    };
    setTimeout(() => $("#npw1").focus(), 60);
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-photo]")) openPhoto(); });
  function go(t) {
    if (!VIEWS[t]) t = TABS[0][0];
    const changed = t !== tab;
    tab = t; $("#dock").hidden = true; $("#view").onclick = null;
    emitNav(t);
    VIEWS[t]();
    if (changed) window.scrollTo(0, 0);
  }
  // أزرار التبويب فقط (الصفحة نفسها تحمل data-tab للتبويب الحالي، فلا تُعامل نقرة داخل المحتوى كتنقّل)
  document.addEventListener("click", (e) => { const b = e.target.closest("button[data-tab], a[data-tab]"); if (b) go(b.dataset.tab); });

  // ===================== العقود =====================
  const STAT_LIST = [["", "الكل", "var(--accent)"], [S_.PENDING, "بانتظار الاعتماد", "var(--st-pending)"], [S_.EMPLOYER, "بانتظار صاحب العمل", "var(--st-employer)"], [S_.CHANGES, "مطلوب تعديل", "var(--st-changes)"], [S_.APPROVED, "معتمد", "var(--st-approved)"], [S_.REJECTED, "مرفوض", "var(--danger)"]];
  function viewRegs() {
    const n = (s) => D.regs.filter((r) => !s || r.status === s).length;
    const progOpts = [...new Set(D.regs.map((r) => r.programName))];
    $("#view").innerHTML = `<div class="wrap step">${hero("لوحة الإدارة", "العقود", "كل تسجيل وميثاقه، واعتماده بالختم والتوقيع", n(S_.PENDING))}
      <div class="stat-row" role="group" aria-label="تصفية حسب الحالة">${STAT_LIST.map(([s, t, c]) => `<button class="stat" type="button" data-st="${esc(s)}" aria-pressed="${F.status === s}" style="--c:${c}"><b>${toAr(n(s))}</b><span>${t}</span></button>`).join("")}</div>
      <div class="filters">
        <input class="input" id="fq" type="search" placeholder="ابحث بالاسم أو الهوية أو الجوال" value="${esc(F.q)}" aria-label="بحث">
        <select class="select" id="fp" aria-label="البرنامج"><option value="">كل البرامج</option>${progOpts.map((p) => `<option ${F.program === p ? "selected" : ""}>${esc(p)}</option>`).join("")}</select>
        <select class="select" id="fn" aria-label="الجنسية"><option value="">كل الجنسيات</option><option value="s" ${F.nat === "s" ? "selected" : ""}>سعودي</option><option value="n" ${F.nat === "n" ? "selected" : ""}>غير سعودي</option></select>
      </div>
      <div class="ux-chips" id="regMeta" aria-live="polite"></div>
      <div class="reg-list" id="regList"></div></div>`;
    drawRegs();
    let fqT; $("#fq").addEventListener("input", (e) => { F.q = e.target.value; clearTimeout(fqT); fqT = setTimeout(drawRegs, 300); });
    $("#regMeta").addEventListener("click", (e) => { const b = e.target.closest("[data-clr]"); if (b) clearFilter(b.dataset.clr); });
    $("#fp").addEventListener("change", (e) => { F.program = e.target.value; drawRegs(); });
    $("#fn").addEventListener("change", (e) => { F.nat = e.target.value; drawRegs(); });
    $(".stat-row").addEventListener("click", (e) => { const b = e.target.closest("[data-st]"); if (!b) return; F.status = b.dataset.st; $$(".stat").forEach((x) => x.setAttribute("aria-pressed", x === b)); drawRegs(); });
    $("#regList").addEventListener("click", (e) => { const b = e.target.closest("[data-reg]"); if (b) openReg(b.dataset.reg, null); });
  }
  function drawRegs() {
    if (!$("#regList")) return; // البحث المؤجل قد يصل بعد مغادرة الصفحة
    const q = T.toEn(F.q.trim()).toLowerCase();
    const list = D.regs.filter((r) => (!F.status || r.status === F.status) && (!F.program || r.programName === F.program) && (!F.nat || (F.nat === "s") === !!r.saudi) &&
      (!q || [r.name, r.nationalId, r.phone, r.regId].some((v) => String(v || "").toLowerCase().includes(q))));
    $("#regList").innerHTML = list.length ? list.map((r) => `<button class="reg-row" type="button" data-reg="${esc(r.regId)}">
        <span><span class="nm">${esc(r.name)}</span><small><bdi dir="ltr">${esc(r.regId)}</bdi> — ${esc(r.nationality)}</small></span>
        <span class="pg">${esc(r.programName)}</span>
        <span class="dt"><small>${T.fmtDate(r.created)}</small></span>
        <span class="st" data-s="${esc(r.status)}">${esc(r.status)}</span></button>`).join("") : (D.regs.length
      ? `<div class="empty"><p style="margin:0">ما لقينا نتائج${F.q ? ` لـ «${esc(F.q)}»` : ""}</p><button class="btn btn-line" type="button" data-clr="all">مسح الفلاتر</button></div>`
      : `<div class="empty"><p style="margin:0">لا توجد تسجيلات بعد. أول ما يسجّل متطوع يظهر هنا.</p><a class="btn btn-line" href="index.html" target="_blank" rel="noopener">فتح صفحة التسجيل</a></div>`);
    const chips = [[F.q && "q", F.q ? `بحث: ${F.q}` : ""], [F.status && "status", F.status], [F.program && "program", F.program], [F.nat && "nat", F.nat === "s" ? "سعودي" : "غير سعودي"]].filter((c) => c[0]);
    const meta = $("#regMeta"); if (meta) meta.innerHTML = (chips.length ? `<span>${toAr(list.length)} نتيجة</span>` : "") + chips.map(([k, t]) => `<span class="ux-chip">${esc(t)}<button type="button" data-clr="${k}" aria-label="إزالة الفلتر">×</button></span>`).join("") + (chips.length > 1 ? '<button class="link-btn" type="button" data-clr="all">مسح الكل</button>' : "");
    const lst = $("#regList"); if (lst && !lst._clr) { lst._clr = 1; lst.addEventListener("click", (e) => { const b = e.target.closest("[data-clr]"); if (b) clearFilter(b.dataset.clr); }); }
  }
  function clearFilter(k) {
    if (k === "all") { F.q = ""; F.status = ""; F.program = ""; F.nat = ""; } else F[k] = "";
    viewRegs();
  }

  function copyText(t, msg) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => K.toast(msg || "نُسخ")).catch(() => K.toast(t)); }
  // ——— النافذة ———
  function modal(title, body, actions, opts) {
    opts = opts || {};
    $("#modalTitle").textContent = title;
    $("#modalHeadExtra").innerHTML = opts.extra || "";
    $("#modalBody").innerHTML = body;
    const a = $("#modalActions"); a.hidden = !actions; a.innerHTML = actions || "";
    $("#modalBox").classList.toggle("wide", !!opts.wide);
    $("#modal").hidden = false; document.body.style.overflow = "hidden";
    $("#modalBox").scrollTop = 0;
  }
  let onModalClose = null;
  function closeModal() { $("#modal").hidden = true; document.body.style.overflow = ""; $$("#modalBody iframe").forEach((f) => URL.revokeObjectURL(f.src)); const f = onModalClose; onModalClose = null; if (f) f(); }
  $("#modal").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#modal").hidden) closeModal(); });

  let cur = null, regFrom = null, regCtx = null; // regFrom: صفحة المشروع التي فُتح منها، regCtx: مشروع التسجيل (لأدواره)
  // بعد أي إجراء: من صفحة المشروع نرجع لها، ومن قائمة التسجيلات نحدّثها
  async function afterRegChange() {
    const g = regFrom;
    if (g && ADM.open.project) { closeModal(); ADM.open.project(g.project.id); return; }
    await reload(); closeModal(); viewRegs();
  }
  async function openReg(regId, g) {
    if (g !== undefined) { regFrom = g || null; regCtx = regFrom; }
    modal("…", '<p class="empty">جار التحميل…</p>');
    let d; try { d = await call("regDetail", { regId }); } catch (e) { closeModal(); K.toast(e.message); return; }
    cur = d;
    if (d.reg.roleId && (!regCtx || regCtx.project.id !== d.reg.programId)) { try { regCtx = await call("projectGet", { id: d.reg.programId }); } catch (e) { regCtx = null; } }
    const r = d.reg, p = d.program || {}, per = r.person || {};
    const kv = (rows) => `<dl class="kv">${rows.filter((x) => x[1] !== "" && x[1] != null).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
    const pf = T.PERSON_FIELDS.map((f) => [f.label, f.k === "nationality" ? esc(T.nationalityText(per)) : f.k === "birthDate" ? T.fmtDate(per.birthDate) : (f.k === "phone" || f.k === "nationalId" || f.k === "email" ? `<bdi dir="ltr">${esc(per[f.k] || "")}</bdi>` : esc(per[f.k] || ""))]);
    const ans = (p.questions || []).map((q) => { const v = (r.answers || {})[q.id]; return [esc(q.label), q.type === "file" ? (v ? `<button class="link-btn" type="button" data-file="${esc(q.id)}">${esc(v)}</button>` : "") : esc(Array.isArray(v) ? v.join("، ") : v || "—")]; });
    const docs = [];
    docs.push(`<button class="btn btn-line btn-sm btn-icon" type="button" data-file="draft">${ic.doc}الميثاق بتوقيع المتطوع</button>`);
    if (r.hasEmployerFile) docs.push(`<button class="btn btn-line btn-sm btn-icon" type="button" data-file="employer">${ic.doc}وثيقة صاحب العمل</button>`);
    if (r.hasPlatformProof) docs.push(`<button class="btn btn-line btn-sm btn-icon" type="button" data-file="platformProof">${ic.doc}إثبات التسجيل في منصة العمل التطوعي</button>`);
    if (r.hasFinal) docs.push(`<button class="btn btn-ok btn-sm btn-icon" type="button" data-file="final">${ic.doc}إظهار الوثيقة المعتمدة</button>`);
    const notes = [];
    if (r.status === S_.CHANGES && r.note) notes.push(`<div class="note-box"><strong>ملاحظة التعديل المرسلة</strong>${esc(r.note)}</div>`);
    if (r.status === S_.REJECTED && r.reason) notes.push(`<div class="note-box bad"><strong>سبب الرفض</strong>${esc(r.reason)}</div>`);
    if (r.status === S_.APPROVED) notes.push(`<div class="note-box" style="border-color:var(--green)"><strong>اعتمده</strong>${esc(r.approvedBy)} — ${fmtDT(r.approvedAt)}</div>`);
    if (r.employerRequired && !r.hasEmployer) notes.push(`<div class="note-box"><strong>صاحب العمل</strong>لم يوقّع صاحب العمل بعد${r.employerPhone ? ` — جواله <bdi dir="ltr">${esc(r.employerPhone)}</bdi>` : ""}${r.employerLink ? `<div class="row-actions" style="margin-top:10px"><button class="btn btn-line btn-sm" type="button" id="copyEmpLink">نسخ رابط التوقيع</button><a class="btn btn-ok btn-sm" target="_blank" rel="noopener" href="https://wa.me/966${esc(String(r.employerPhone || "").replace(/^0/, ""))}?text=${encodeURIComponent("السلام عليكم، رابط التوقيع على ميثاق تطوع " + (per.name || r.name) + " لدى جمعية غراس لتنمية الطفل: " + r.employerLink)}">أرسله من واتسابك</a></div>` : ""}</div>`);
    if (r.govEmployee) notes.push(`<div class="note-box"><strong>موظف حكومي</strong>لا تتجاوز ساعاته في غراس ١٠٠ ساعة في الشهر في كل مشاريعه، فلا يُسكّن إلا في دور ضمن هذا الحد.</div>`);
    if (r.guardianRequired && !r.guardianSignedAt) notes.push(`<div class="note-box"><strong>ولي الأمر</strong>عمر المتطوع ${toAr(r.age || 0)} سنة، ولم يوقّع ولي أمره ${esc(r.guardianName || "")} بعد${r.guardianPhone ? ` — جواله <bdi dir="ltr">${esc(r.guardianPhone)}</bdi>` : ""}${r.guardianLink ? `<div class="row-actions" style="margin-top:10px"><button class="btn btn-line btn-sm" type="button" id="copyGuLink">نسخ رابط التوقيع</button></div>` : ""}</div>`);
    if (r.guardianRequired && r.guardianSignedAt) notes.push(`<div class="note-box" style="border-color:var(--green)"><strong>ولي الأمر</strong>وقّع ${esc(r.guardianName || "")} إلكترونيا — ${fmtDT(r.guardianSignedAt)}</div>`);
    if (r.employerRequired && r.hasEmployer && r.employerSignedAt) notes.push(`<div class="note-box" style="border-color:var(--green)"><strong>صاحب العمل</strong>وقّع إلكترونيا — ${fmtDT(r.employerSignedAt)}</div>`);
    const roleSec = r.roleId ? regRoleSection(r, d) : "";
    const body = notes.join("") + roleSec +
      `<h3 class="sec-title">الوثائق</h3><div class="row-actions">${docs.join("")}</div>` +
      `<h3 class="sec-title">البرنامج</h3>${kv([["البرنامج", esc(r.programName)], ["رقم التسجيل", `<bdi dir="ltr">${esc(r.regId)}</bdi>`], ["تاريخ التسجيل", fmtDT(r.created)], ["توقيع صاحب العمل", r.employerRequired ? "مطلوب" : "غير مطلوب"]])}` +
      `<h3 class="sec-title">بيانات المتطوع</h3>${kv(pf)}` +
      (ans.length ? `<h3 class="sec-title">${p.kind === "general" ? "الاهتمامات والوقت" : "إجابات أسئلة البرنامج"}</h3>${kv(ans)}` : "");
    let acts = "";
    if (r.status === S_.PENDING) acts = `<button class="btn btn-ok" type="button" id="aApprove">اعتماد</button><button class="btn btn-line" type="button" id="aChanges">طلب تعديل</button><span class="grow"></span><button class="btn btn-danger" type="button" id="aReject">رفض</button>`;
    else if (r.status === S_.EMPLOYER) acts = `<button class="btn btn-line" type="button" id="aChanges">طلب تعديل</button><span class="grow"></span><button class="btn btn-danger" type="button" id="aReject">رفض</button>`;
    else if (r.status === S_.CHANGES) acts = `<span class="grow"></span><button class="btn btn-danger" type="button" id="aReject">رفض</button>`;
    else if (r.status === S_.PM || r.status === S_.ASSIGNED) acts = `<button class="btn btn-ok" type="button" id="aAssign">${r.status === S_.PM ? "موافقة وتسكين" : "تحديث التسكين"}</button>${r.status === S_.ASSIGNED ? '<button class="btn btn-primary" type="button" id="aSend">أرسل للتعميد</button>' : ""}<button class="btn btn-line" type="button" id="aChanges">طلب تعديل</button><span class="grow"></span><button class="btn btn-danger" type="button" id="aReject">رفض</button>`;
    else if (r.status === S_.GUARDIAN) acts = `<button class="btn btn-line" type="button" id="aChanges">طلب تعديل</button><span class="grow"></span><button class="btn btn-danger" type="button" id="aReject">رفض</button>`;
    if (!isAdmin()) acts = acts.replace(/<button class="btn btn-ok" type="button" id="aApprove">اعتماد<\/button>/, "");
    if (isAdmin() && r.programId === "general" && r.status !== S_.REJECTED) acts = `<button class="btn btn-line" type="button" id="aMove">تحويل لمشروع</button>` + (acts || "");
    modal(per.name || r.name, body, acts, { extra: `<span class="st" data-s="${esc(r.status)}">${esc(r.status)}</span>` });
    $("#modalBody").addEventListener("click", onFileClick);
    if ($("#copyEmpLink")) $("#copyEmpLink").onclick = () => copyText(r.employerLink, "نُسخ رابط التوقيع");
    if ($("#copyGuLink")) $("#copyGuLink").onclick = () => copyText(r.guardianLink, "نُسخ رابط توقيع ولي الأمر");
    if ($("#aAssign")) $("#aAssign").onclick = async (e) => {
      const roleId = ($("#rgRole") || {}).value || r.roleId, b = e.currentTarget;
      b.disabled = true;
      try { const x = await call("pmAssign", { regId: r.regId, roleId }); K.toast(`سُكّن في دور «${x.roleTitle}». أرسله للتعميد متى ما جهزت.`, 4500); openReg(r.regId); }
      catch (x) { K.toast(x.message, 6000); b.disabled = false; }
    };
    if ($("#aSend")) $("#aSend").onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { await call("pmSend", { projectId: r.programId, regIds: [r.regId] }); K.toast("أُرسل التسكين للإدارة للتعميد، ووصل المتطوع تنبيه", 4500); afterRegChange(); }
      catch (x) { K.toast(x.message, 6000); b.disabled = false; }
    };
    if ($("#aApprove")) $("#aApprove").onclick = () => openApprove();
    if ($("#aMove")) $("#aMove").onclick = () => openMove();
    if ($("#aChanges")) $("#aChanges").onclick = () => askText("طلب تعديل", "اكتب للمتطوع وش المطلوب تعديله. توصله الملاحظة على بريده مع رابط يرجّعه لتسجيله.", "مثال: رقم جوال صاحب العمل غير صحيح، عدّله وأعد الإرسال", "أرسل طلب التعديل", async (t) => { await call("requestChanges", { regId: r.regId, note: t }); return "أُرسل طلب التعديل"; });
    if ($("#aReject")) $("#aReject").onclick = () => askText("رفض التسجيل", "اكتب سبب الرفض. يوصل المتطوع إيميل اعتذار فيه السبب.", "سبب الرفض", "تأكيد الرفض", async (t) => { await call("reject", { regId: r.regId, reason: t }); return "رُفض التسجيل وأُبلغ المتطوع"; }, true);
  }
  // ——— تحويل متطوع من التطوع العام لمشروع: رابط الدعوة أو تسكين مباشر ———
  async function openMove() {
    const r = cur.reg, regId = r.regId;
    modal("تحويل لمشروع", '<p class="empty">جار جلب المشاريع…</p>', null);
    let info; try { info = await call("moveInfo", { regId }); } catch (e) { K.toast(e.message); openReg(regId); return; }
    const ps = info.projects || [];
    if (!ps.length) {
      modal("تحويل لمشروع", '<p class="empty">لا توجد مشاريع معمّدة ومفتوحة للتسجيل الآن.</p>', '<button class="btn btn-ghost" type="button" id="mvBack">رجوع</button>');
      $("#mvBack").onclick = () => openReg(regId); return;
    }
    const roleOpts = (p) => (p ? p.roles : []).map((x) => `<option value="${esc(x.id)}" ${x.left === 0 ? "disabled" : ""}>${esc(x.title)} — ${esc(x.kind)}${x.left == null ? "" : x.left ? " — متبقي " + toAr(x.left) : " — مكتمل"}${x.childContact ? " — مع الأطفال" : ""}</option>`).join("");
    const first = ps.find((p) => !p.already) || ps[0];
    modal("تحويل لمشروع", `<p style="margin:0 0 14px;color:var(--ink-2)">رشّح <strong style="font-weight:500">${esc(r.name)}</strong> لمشروع، وبياناته وإثبات المنصة تنتقل تلقائيا.</p>
      <div class="grid">
        <div class="field"><label for="mvProj">المشروع</label><select class="select" id="mvProj">${ps.map((p) => `<option value="${esc(p.id)}" ${p === first ? "selected" : ""} ${p.already ? "disabled" : ""}>${esc(p.name)}${p.already ? " — مسجل فيه" : ""}</option>`).join("")}</select></div>
        <div class="field"><span class="field-label">الطريقة</span>
          <label class="radio-line"><input type="radio" name="mvMode" value="direct" checked> أختار الدور الآن، والمتطوع يراجع الميثاق ويوقّع فقط</label>
          <label class="radio-line"><input type="radio" name="mvMode" value="invite"> أرسل له رابط الدعوة، ويختار دوره بنفسه</label></div>
        <div class="field" id="mvRoleBox"><label for="mvRole">الدور</label><select class="select" id="mvRole">${roleOpts(first)}</select>
          <p class="hint">بعد توقيعه يصل طلبه لمدير المشروع كأي تسجيل في المشروع.</p></div>
      </div>`,
      '<button class="btn btn-ghost" type="button" id="mvBack">رجوع</button><span class="grow"></span><button class="btn btn-primary" type="button" id="mvGo">تحويل</button>');
    const proj = () => ps.find((p) => p.id === $("#mvProj").value);
    const mode = () => (document.querySelector('input[name="mvMode"]:checked') || {}).value;
    $("#mvProj").onchange = () => { $("#mvRole").innerHTML = roleOpts(proj()); };
    document.querySelectorAll('input[name="mvMode"]').forEach((el) => { el.onchange = () => { $("#mvRoleBox").hidden = mode() !== "direct"; $("#mvGo").textContent = mode() === "direct" ? "تحويل" : "أرسل الدعوة"; }; });
    $("#mvBack").onclick = () => openReg(regId);
    $("#mvGo").onclick = async (e) => {
      const b = e.currentTarget, p = proj(), m = mode();
      if (!p || p.already) { K.toast("اختر مشروعا"); return; }
      if (m === "direct" && !$("#mvRole").value) { K.toast("اختر الدور"); return; }
      b.disabled = true;
      try {
        const x = await call("moveToProject", { regId, projectId: p.id, mode: m, roleId: m === "direct" ? $("#mvRole").value : "" });
        await afterRegChange();
        K.toast(x.mode === "invite" ? "أُرسل رابط الدعوة للمتطوع" : `حُوّل إلى «${p.name}» بدور «${x.roleTitle}» برقم ${x.regId}، ووصله رابط ليراجع الميثاق ويوقّع`, 6000);
      } catch (x) { K.toast(x.message, 6000); b.disabled = false; }
    };
  }
  // الدور ومتطلبات الحماية في نافذة التسجيل (المشاريع)
  function regRoleSection(r, d) {
    const roles = regCtx ? regCtx.roles : [], role = d.role || {};
    const canPick = (r.status === S_.PM || r.status === S_.ASSIGNED) && roles.length;
    const pr = d.protection, PC = { "مستوفى": "ok", "بانتظار التحقق": "wait", "مرفوض": "bad", "منتهي": "bad" };
    const left = (x) => Math.max(0, (x.count || 0) - (x.taken || 0) + (x.id === r.roleId ? 1 : 0));
    return `<h3 class="sec-title">الدور</h3>
      ${canPick ? `<div class="field"><label for="rgRole">دور التسكين</label><select class="select" id="rgRole">${roles.map((x) => `<option value="${esc(x.id)}" ${x.id === r.roleId ? "selected" : ""} ${!left(x) ? "disabled" : ""}>${esc(x.title)} — متبقي ${toAr(left(x))}${x.childContact ? " — مع الأطفال" : ""}</option>`).join("")}</select></div>`
        : `<dl class="kv"><div><dt>الدور</dt><dd>${esc(r.roleTitle || role.title || "")}</dd></div>${r.pmBy ? `<div><dt>سكّنه</dt><dd>${esc(r.pmBy)} — ${fmtDT(r.pmAt)}</dd></div>` : ""}${r.code ? `<div><dt>كود المتطوع</dt><dd><bdi dir="ltr">${esc(r.code)}</bdi></dd></div>` : ""}</dl>`}
      ${pr ? `<div class="note-box ${pr.ok ? "" : "bad"}" style="${pr.ok ? "border-color:var(--green)" : ""}"><strong>متطلبات حماية الطفل${role.childContact ? " (مطلوبة لهذا الدور)" : ""}</strong>
        <ul class="prot-mini">${pr.items.map((x) => `<li><span>${esc(x.title)}</span><span class="st-chip ${PC[x.status] || ""}">${esc(x.status)}</span></li>`).join("")}</ul>
        ${!pr.ok && role.childContact ? '<p class="hint" style="margin:8px 0 0">لا يُسكّن في دور فيه تعامل مباشر مع الأطفال قبل استيفائها. يستوفيها المتطوع من صفحة متابعته، وتتحقق الإدارة من المرفقات في تبويب «الحماية».</p>' : ""}</div>` : ""}`;
  }
  function onFileClick(e) {
    const b = e.target.closest("[data-file]"); if (!b || !cur) return;
    showDoc(cur.reg.regId, b.dataset.file, b.textContent.trim());
  }
  async function showDoc(regId, kind, label) {
    const back = cur;
    modal(label, '<p class="empty">جار تجهيز الوثيقة…</p>', null, { wide: true });
    let f; try { f = await call("adminFile", { regId, kind }); } catch (e) { K.toast(e.message); openReg(regId); return; }
    const blob = T.b64ToBlob(f.b64, f.mime), url = URL.createObjectURL(blob);
    const view = /pdf/.test(f.mime) ? `<iframe class="pdf-frame" src="${url}" title="${esc(label)}"></iframe>` : `<img src="${url}" alt="${esc(label)}" style="max-width:100%;margin:0 auto;border-radius:12px">`;
    modal(label, view, `<button class="btn btn-ghost" type="button" id="docBack">رجوع</button><span class="grow"></span><a class="btn btn-line btn-icon" href="${url}" target="_blank" rel="noopener">${ic.ext}فتح في نافذة</a><a class="btn btn-primary btn-icon" href="${url}" download="${esc(f.name)}">${ic.down}تنزيل</a>`, { wide: true });
    $("#docBack").onclick = () => { if (back) openReg(back.reg.regId); else closeModal(); };
  }
  function askText(title, lead, ph, btn, fn, danger) {
    const regId = cur.reg.regId;
    modal(title, `<p style="margin:0 0 14px;color:var(--ink-2)">${lead}</p><textarea class="textarea" id="askT" placeholder="${esc(ph)}" style="min-height:130px"></textarea>`,
      `<button class="btn btn-ghost" type="button" id="askBack">رجوع</button><span class="grow"></span><button class="btn ${danger ? "btn-danger" : "btn-primary"}" type="button" id="askGo">${btn}</button>`);
    $("#askT").focus();
    $("#askBack").onclick = () => openReg(regId);
    $("#askGo").onclick = async (e) => {
      const t = $("#askT").value.trim(); if (!t) { $("#askT").classList.add("bad"); return; }
      e.target.disabled = true; e.target.textContent = "جار الإرسال…";
      try { const m = await fn(t); await afterRegChange(); K.toast(m); }
      catch (x) { K.toast(x.message); e.target.disabled = false; e.target.textContent = btn; }
    };
  }

  // ——— الاعتماد بأربع خطوات ———
  function openApprove() {
    const r = cur.reg, sig = cur.reg.signature;
    const sups = D.supervisors.filter((s) => s.hasSignature);
    const A = { step: 1, sup: null };
    const body = `<div class="approve">
      <ol class="approve-steps" id="apSteps">
        <li class="ap-step active" data-n="1"><span class="ap-num">١</span><div><h4>الموافقة</h4><div class="ap-body"><p class="ap-done-note">راجعت التسجيل والوثائق، وأوافق على اعتماد ميثاق <strong style="font-weight:500">${esc(r.name)}</strong>.</p><button class="btn btn-primary" type="button" id="ap1">أوافق</button></div></div></li>
        <li class="ap-step" data-n="2"><span class="ap-num">٢</span><div><h4>رمز الاعتماد</h4><div class="ap-body">
          ${sups.length ? `<div class="field"><label for="apSup">المشرف</label><select class="select" id="apSup">${sups.map((s) => `<option value="${esc(s.id)}">${esc(s.name)} — ${esc(s.title)}</option>`).join("")}</select></div>
          <div class="field"><label for="apCode">رمزك الخاص</label><input class="input" id="apCode" type="password" autocomplete="off" dir="ltr"></div>
          <button class="btn btn-primary" type="button" id="ap2">أضع الرمز</button>` : `<p class="ap-done-note" style="color:var(--danger)">لا يوجد مشرف رفع توقيعه. أضفه من صفحة «المشرفون».</p>`}
          <p class="ap-done-note" id="ap2note"></p></div></div></li>
        <li class="ap-step" data-n="3"><span class="ap-num">٣</span><div><h4>ختم الجمعية</h4><div class="ap-body"><button class="btn btn-primary" type="button" id="ap3">أضع الختم</button></div></div></li>
        <li class="ap-step" data-n="4"><span class="ap-num">٤</span><div><h4>توقيع المشرف</h4><div class="ap-body"><button class="btn btn-primary" type="button" id="ap4">أضع التوقيع</button></div></div></li>
      </ol>
      <div class="ap-paper" id="apPaper" aria-hidden="true">
        <span class="ap-check">${ic.tick}</span>
        <img class="ap-logo" src="assets/logo.png" alt="">
        <div class="pl h"></div><div class="pl"></div><div class="pl" style="width:92%"></div><div class="pl"></div><div class="pl" style="width:76%"></div><div class="pl" style="width:88%"></div><div class="pl" style="width:60%"></div>
        <div class="ap-sigs">
          <div class="ap-box"><span>المتطوع</span>${sig ? `<img class="vol-sig" src="${esc(sig)}" alt="">` : ""}</div>
          <div class="ap-box"><span>الجمعية</span><img class="ap-stamp" id="apStamp" alt=""><img class="ap-sign" id="apSign" alt=""></div>
        </div>
      </div></div>`;
    modal("اعتماد الميثاق", body, `<button class="btn btn-ghost" type="button" id="apBack">رجوع</button><span class="grow"></span><span class="ap-done-note" id="apHint">الخطوة ١ من ٤</span>`, { wide: true });
    const setStep = (n) => {
      A.step = n;
      $$(".ap-step").forEach((li) => { const k = +li.dataset.n; li.classList.toggle("done", k < n); li.classList.toggle("active", k === n); if (k < n) $(".ap-num", li).innerHTML = ic.tick; });
      $("#apHint").textContent = n <= 4 ? `الخطوة ${toAr(n)} من ٤` : "";
      const a = $(`.ap-step[data-n="${n}"] .btn`); if (a) a.focus();
    };
    $("#apBack").onclick = () => openReg(r.regId);
    $("#ap1").onclick = () => { $("#apPaper").classList.add("agreed"); setStep(2); if ($("#apCode")) setTimeout(() => $("#apCode").focus(), 50); };
    if ($("#ap2")) {
      const verify = async () => {
        const b = $("#ap2"), code = $("#apCode").value.trim(), id = $("#apSup").value;
        if (!code) { $("#apCode").classList.add("bad"); return; }
        b.disabled = true; b.textContent = "جار التحقق…";
        try {
          const s = await call("checkSupervisor", { supervisorId: id, code });
          A.sup = { id, code, name: s.name, title: s.title };
          $("#apStamp").src = s.stamp; $("#apSign").src = s.signature;
          $("#ap2note").textContent = `${s.name} — ${s.title}`;
          setStep(3);
        } catch (e) { $("#apCode").classList.add("bad"); $("#ap2note").textContent = e.message; $("#ap2note").style.color = "var(--danger)"; }
        finally { b.disabled = false; b.textContent = "أضع الرمز"; }
      };
      $("#ap2").onclick = verify;
      $("#apCode").addEventListener("keydown", (e) => { if (e.key === "Enter") verify(); });
      $("#apCode").addEventListener("input", (e) => { e.target.classList.remove("bad"); $("#ap2note").textContent = ""; $("#ap2note").style.color = ""; });
    }
    $("#ap3").onclick = async () => { $("#apStamp").classList.add("on"); $("#apPaper").classList.add("thump"); await K.W(750); setStep(4); };
    $("#ap4").onclick = async () => { $("#apSign").classList.add("on"); await K.W(1200); setStep(5); finalize(r, A.sup); };
  }
  async function finalize(r, sup) {
    $("#apSteps").outerHTML = `<div class="ap-result" id="apRes"><h3>جار إصدار الوثيقة…</h3><p id="apMsg">نضع الختم والتوقيع على الميثاق</p><div class="mini-bar"><span id="apBar"></span></div></div>`;
    $("#apBack").hidden = true;
    const bar = (p, m) => { $("#apBar").style.width = p + "%"; if (m) $("#apMsg").textContent = m; };
    bar(20);
    try {
      let res = await call("approve", { regId: r.regId, supervisorId: sup.id, code: sup.code });
      if (res.needMerge) {
        bar(60, "ندمج الميثاق مع وثيقة صاحب العمل");
        const merged = await T.mergePdf(res.charter, res.employer);
        bar(80, "نحفظ الوثيقة ونرسلها للمتطوع");
        res = await call("approve", { regId: r.regId, supervisorId: sup.id, code: sup.code, merged });
      }
      bar(100);
      $("#apRes").innerHTML = `<svg class="done-mark" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" fill="none" stroke-width="5"/><path d="M38 62 L54 78 L84 46" fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg><h3>اعتُمد الميثاق</h3><p>انحفظت الوثيقة المعتمدة، وتجدها في تسجيل المتطوع.</p>`;
      $("#modalActions").innerHTML = `<span class="grow"></span><button class="btn btn-line" type="button" id="apShow">إظهار الوثيقة</button><button class="btn btn-primary" type="button" id="apDone">تم</button>`;
      await reload();
      $("#apDone").onclick = () => { closeModal(); viewRegs(); };
      $("#apShow").onclick = async () => { cur = await call("regDetail", { regId: r.regId }); viewRegs(); showDoc(r.regId, "final", "الوثيقة المعتمدة"); };
    } catch (e) {
      $("#apRes").innerHTML = `<h3>ما اكتمل الاعتماد</h3><p style="color:var(--danger)">${esc(e.message)}</p>`;
      $("#modalActions").innerHTML = `<span class="grow"></span><button class="btn btn-primary" type="button" id="apRetry">رجوع للتسجيل</button>`;
      $("#apRetry").onclick = () => openReg(r.regId);
    }
  }

  // ===================== البرامج =====================
  function viewPrograms() {
    const list = D.programs.slice().sort((a, b) => (a.kind === "general" ? -1 : b.kind === "general" ? 1 : (a.order || 0) - (b.order || 0)));
    const card = (p) => `<button class="pa-card" type="button" data-prog="${esc(p.id)}" style="${p.state === "مؤرشف" ? "opacity:.55" : ""}"><span class="prog-img" aria-hidden="true">${p.image ? `<img src="${esc(p.image)}" alt="">` : p.kind === "general" ? sapling : tree}</span><span><h4>${esc(p.name)}</h4><span class="chips"><span class="chip" style="${p.state === "مفتوح" ? "background:rgba(108,189,83,.16)" : ""}">${esc(p.state)}</span><span class="chip">${toAr(p.used || 0)} مسجل${p.seats ? " من " + toAr(p.seats) : ""}</span>${p.employerSig ? '<span class="chip">صاحب العمل</span>' : ""}${p.templateName ? "" : '<span class="chip warn">بلا قالب خاص</span>'}${overChip(p)}</span></span></button>`;
    $("#view").innerHTML = `<div class="wrap step">${hero("لوحة الإدارة", "البرامج", "أضف البرامج بتفاصيلها وأسئلتها وقالب ميثاقها", D.programs.filter((p) => p.state === "مفتوح").length)}
      <div class="prog-admin">${list.map(card).join("")}<button class="pa-card pa-add" type="button" data-prog="">${ic.plus.replace("<svg", '<svg width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"')}إضافة برنامج</button></div></div>`;
    $("#view").onclick = (e) => { const b = e.target.closest("[data-prog]"); if (b) editProgram(b.dataset.prog); };
  }

  const nPeriods = (n) => (n === 2 ? "فترتين" : toAr(n) + " فترات");
  // شارة حمراء إذا تجاوز البرنامج الحد اليومي للمنصة
  function overChip(p) {
    const sp = T.splitPeriods(p);
    let h = sp.over ? `<span class="chip over">تجاوز الحد اليومي — قُسّم إلى ${nPeriods(sp.n)}</span>` : "";
    if (sp.monthOver) h += `<span class="chip over">تجاوز ${toAr(T.LIMITS.govMonth)} ساعة شهريا</span>`;
    return h;
  }
  const PL_DEF = { mainField: "", subField: "", hourValue: "", coordinator: "", coordinatorPhone: "", orgBenefits: "", level: "عام", participation: "جماعي", urgent: false, publishNow: true, publishDate: "", remote: false,
    volunteerType: "الكل", ageFrom: "", ageTo: "", disability: "مناسبة للجميع", disabilityTypes: "", tasks: "", languages: "العربية", interview: "لا", extraReqs: "", volBenefits: "", support: "", supervisor: "", waitlist: "", videoUrl: "", govPartner: false };
  // نصوص مقترحة تُعبّأ تلقائيا إذا كانت الخانة فارغة، ويعدّلها مدير المشروع
  const PL_TEXT = {
    extraReqs: "البذل والعطاء، والالتزام بالمواعيد والحضور، وحسن التعامل مع الأطفال وأولياء أمورهم، والمحافظة على خصوصية المستفيدين وصورهم، والالتزام بأنظمة الجمعية وقيمها وميثاق التطوع.",
    volBenefits: "ساعات تطوعية موثقة في المنصة الوطنية للعمل التطوعي، وشهادة خبرة تطوعية من الجمعية، واكتساب مهارات العمل مع الأطفال والعمل ضمن فريق، والمساهمة في أثر مجتمعي مستدام.",
    support: "تهيئة وتدريب قبل بدء الفرصة، وإشراف ومتابعة طوال الفترة، وتوفير الأدوات والمواد اللازمة للمهام، وتكريم المتميزين في ختام البرنامج."
  };
  // تصنيف البرنامج: الفئات المستفيدة، ولكل فئة حجم (صغرى/كبرى) وجنس
  const AUD_DEF = { children: { name: "الأطفال", genders: ["بنين", "بنات", "الكل"] }, workers: { name: "العاملون مع الطفل", genders: ["رجال", "نساء", "الكل"] }, orgs: { name: "المؤسسات والجهات", genders: [] } };
  let P = null;
  function editProgram(id) {
    $("#view").onclick = null;
    const src = D.programs.find((p) => p.id === id);
    P = JSON.parse(JSON.stringify(src || { kind: "program", state: "مغلق", name: "", desc: "", image: "", location: "", startDate: "", endDate: "", days: [], timeFrom: "", timeTo: "", hours: "", seats: "", gender: "الكل", employerSig: true, extras: [], questions: [] }));
    P.platform = Object.assign({}, PL_DEF, P.platform || {});
    drawEditor();
    $("#dock").hidden = false; $("#dockCount").textContent = P.id ? "تعديل البرنامج" : "برنامج جديد";
    $("#dockBack").onclick = () => { $("#dock").hidden = true; viewPrograms(); };
    $("#dockSave").onclick = saveProgram;
  }
  // ——— المشروع (المرحلة الثانية): نفس المحرر مع ساعات الأيام والأدوار والنطاق الجغرافي ———
  let PJ = null; // { g: رد projectGet أو null, back, saved }
  const ROLE_DEF = () => ({ title: "", count: "", dailyHours: "all", days: "", dates: [], _all: true, hours: "", tasks: "", transport: "", meal: "", costBasis: "day", childContact: false, kind: "ميداني" });
  const ROLE_TASKS_PH = "مثال: استقبال الأطفال عند الوصول وتسجيل حضورهم، وتقسيمهم إلى مجموعات، وتنفيذ فقرات البرنامج اليومية وفق الدليل، ومتابعة سلامتهم أثناء الأنشطة، وتسليمهم لأولياء أمورهم في نهاية اليوم، ورفع ملاحظة يومية لمدير المشروع.";
  const policy = () => ((PJ && PJ.g && PJ.g.policy) || (PJ && PJ.policy) || {});
  const rolePolicy = () => policy().rolePolicy || {};
  const audDef = () => policy().audience || AUD_DEF;
  const setP = (v) => v !== "" && v != null; // قيمة محددة في السياسة
  const COST_BASIS = [["day", "عن كل يوم حضور"], ["hour", "عن كل ساعة"], ["month", "شهريا"], ["program", "للبرنامج كاملا"]];
  function editProject(g, opts) {
    $("#view").onclick = null;
    PJ = Object.assign({ g }, opts || {});
    const src = g ? g.project : null;
    P = JSON.parse(JSON.stringify(src || { kind: "project", name: "", desc: "", image: "", location: "", startDate: "", endDate: "", gender: "الكل", employerSig: true, extras: [], questions: [], schedule: [], geo: null, midCheck: false, gherasProgram: "", size: "", audience: [] }));
    P.kind = "project"; P.employerSig = true;
    P.audience = Array.isArray(P.audience) ? P.audience : [];
    P.platform = Object.assign({}, PL_DEF, P.platform || {});
    Object.keys(PL_TEXT).forEach((k) => { if (!P.platform[k]) P.platform[k] = PL_TEXT[k]; });
    if (!P.platform.supervisor) P.platform.supervisor = (g && g.manager && g.manager.name) || (!g && ME.roles.includes("pm") ? ME.name : "") || "";
    P.roles = g && g.roles.length ? JSON.parse(JSON.stringify(g.roles)).map((r) => Object.assign(r, { _done: !!(r.title && r.count && r.tasks) })) : [ROLE_DEF()];
    // أيام الدور: المختارة، أو أول «عدد الأيام» في البيانات القديمة، أو كل أيام المشروع
    const allD = schedDates().map((x) => x.date);
    P.roles.forEach((r) => { r.dates = Array.isArray(r.dates) ? r.dates : []; if (!r.dates.length) { if (Number(r.days) > 0 && Number(r.days) < allD.length) r.dates = allD.slice(0, Number(r.days)); else r._all = true; } });
    P.geo = P.geo || { lat: "", lng: "", radius: 150, label: "" };
    rqInit();
    drawEditor();
    $("#dock").hidden = false; $("#dockCount").textContent = P.id ? "تعديل المشروع" : "مشروع جديد";
    $("#dockBack").onclick = () => { $("#dock").hidden = true; (PJ.back || (() => go("projects")))(); };
    $("#dockSave").onclick = saveProject;
  }
  function schedRows() {
    const by = {}; (P.schedule || []).forEach((x) => (by[x.day] = x));
    return T.DAYS.map((d, i) => { const x = by[i]; return `<div class="sched-row${x ? " on" : ""}" data-day="${i}">
      <label class="toggle"><span class="t">${d}</span><input type="checkbox" data-sd="on" ${x ? "checked" : ""}><span class="sw" aria-hidden="true"></span></label>
      <input class="input" type="time" data-sd="from" value="${esc(x ? x.from : "16:00")}" aria-label="بداية ${d}" ${x ? "" : "disabled"}>
      <input class="input" data-sd="hours" inputmode="decimal" dir="ltr" value="${esc(x ? x.hours : "")}" placeholder="ساعات" aria-label="ساعات ${d}" ${x ? "" : "disabled"}>
    </div>`; }).join("");
  }
  // عدد أيام الدوام وساعاتها بين التاريخين (نفس حساب الخادم)
  function schedTotals() {
    const by = {}; (P.schedule || []).forEach((x) => (by[x.day] = x));
    if (!P.startDate || !P.endDate || P.endDate < P.startDate) return null;
    let n = 0, h = 0, max = 0;
    for (let d = new Date(P.startDate + "T12:00:00Z"), i = 0; d <= new Date(P.endDate + "T12:00:00Z") && i < 800; d.setUTCDate(d.getUTCDate() + 1), i++) {
      const x = by[d.getUTCDay()]; if (x) { n++; h += Number(x.hours) || 0; max = Math.max(max, Number(x.hours) || 0); }
    }
    return { n, h: Math.round(h * 100) / 100, max };
  }
  // أيام الدوام بتواريخها وساعاتها (لاختيار أيام الدور وحساب ساعاته)
  function schedDates() {
    const by = {}, out = []; (P.schedule || []).forEach((x) => (by[x.day] = x));
    if (!P.startDate || !P.endDate || P.endDate < P.startDate) return out;
    for (let d = new Date(P.startDate + "T12:00:00Z"), i = 0; d <= new Date(P.endDate + "T12:00:00Z") && i < 800; d.setUTCDate(d.getUTCDate() + 1), i++) {
      const x = by[d.getUTCDay()]; if (x && Number(x.hours) > 0) out.push({ date: d.toISOString().slice(0, 10), day: d.getUTCDay(), hours: Number(x.hours) });
    }
    return out;
  }
  const schedSessions = () => schedDates().map((x) => x.hours);
  // أيام الدور المختارة (الكل إن لم يُخصص)
  function roleDays(r) { const all = schedDates(); if (r._all) return all; const set = new Set(r.dates || []); return all.filter((x) => set.has(x.date)); }
  const wholeNum = (v) => { const t = T.toEn(String(v == null ? "" : v)).trim(); return /^\d+$/.test(t) ? Number(t) : NaN; };
  // ساعات الدور: ساعاته في اليوم (أو كل ساعات اليوم) × أيامه الأولى من أيام الدوام
  function roleHoursOf(r) {
    const ds = roleDays(r); if (!ds.length) return 0;
    const daily = r.dailyHours === "all" || r.dailyHours === "" || r.dailyHours == null ? Infinity : wholeNum(r.dailyHours);
    return Math.round(ds.reduce((a, x) => a + Math.min(x.hours, daily), 0) * 100) / 100;
  }
  function drawSched() {
    const box = $("#pSchedSum"); if (!box) return;
    const t = schedTotals();
    const lim = T.LIMITS.day;
    const over = (P.schedule || []).filter((x) => Number(x.hours) > lim);
    let h = t ? `<p class="hint" style="color:var(--green)">أيام الدوام: ${dayWord(t.n)}، مجموعها ${toAr(t.h)} ساعة للمتطوع.</p>` : '<p class="hint">حدد تاريخ البداية والنهاية والأيام، ونحسب أيام الدوام وساعاتها.</p>';
    if (P.startDate && P.endDate && P.endDate >= P.startDate) { const n = Math.round((Date.parse(P.endDate) - Date.parse(P.startDate)) / 864e5) + 1; h += `<p class="hint" style="margin-top:-4px">مدة المشروع ${dayWord(n)}${n >= 14 ? ` (${toAr(Math.round(n / 7 * 10) / 10)} أسبوع)` : ""}.</p>`; }
    if (over.length) h += `<div class="split-alert"><strong>لا تقبل منصة العمل التطوعي أكثر من ${toAr(lim)} ساعات في اليوم للبرنامج الواحد</strong><span>${over.map((x) => T.DAYS[x.day] + " " + toAr(x.hours) + " ساعات").join("، ")}. خفّضها إلى ${toAr(lim)} أو أقل، ولا يُحفظ المشروع وفيه يوم يتجاوزها. وتذكّر أن المهام الطارئة والساعات الإضافية تُحسب ضمن نفس الحد.</span></div>`;
    else if (t) h += `<p class="hint" style="margin-top:-4px">الحد ${toAr(lim)} ساعات في اليوم للبرنامج الواحد، وتدخل فيه المهام الطارئة والساعات الإضافية.</p>`;
    box.innerHTML = h;
  }
  // التكلفة حسب السياسة (الإعدادات)، وما لم تحدده السياسة يكتبه مدير المشروع
  function roleCost(r) {
    const pol = rolePolicy(), pick = (k) => Number(setP(pol[k]) ? pol[k] : r[k]) || 0;
    const basis = setP(pol.transport) || setP(pol.meal) ? pol.costBasis || "day" : r.costBasis || "day";
    const hours = roleHoursOf(r), days = roleDays(r).length;
    const per = (v) => (basis === "hour" ? v * hours : basis === "day" ? v * days : basis === "month" ? v * Math.max(1, Math.ceil(days / 22)) : v);
    const each = per(pick("transport")) + per(pick("meal"));
    return { transport: pick("transport"), meal: pick("meal"), basis, hours, days, each: Math.round(each * 100) / 100, total: Math.round(each * (wholeNum(r.count) || 0) * 100) / 100 };
  }
  const money = (v) => toAr(Math.round(v * 100) / 100) + " ريال";
  const basisText = (b) => (COST_BASIS.find((x) => x[0] === b) || COST_BASIS[0])[1];
  function roleSummaryLine(r) {
    const c = roleCost(r), bits = [];
    bits.push(r.kind || "ميداني");
    bits.push(toAr(wholeNum(r.count) || 0) + " متطوع");
    bits.push(r.dailyHours === "all" || !r.dailyHours ? "كل ساعات اليوم" : T.arCount(Number(r.dailyHours), T.W_HOUR) + " في اليوم");
    if (c.days) bits.push(dayWord(c.days));
    if (c.hours) bits.push(T.arCount(c.hours, T.W_HOUR) + " للمتطوع");
    if (c.each) bits.push("النقل والإعاشة " + money(c.each) + " للمتطوع");
    return bits.join("، ");
  }
  function drawRoles() {
    const ss = schedSessions(), maxDay = Math.min(T.LIMITS.day, Math.ceil(ss.reduce((a, h) => Math.max(a, h), 0))), pol = rolePolicy();
    const polCost = setP(pol.transport) || setP(pol.meal);
    $("#roleList").innerHTML = P.roles.map((r, i) => {
      const head = `<div class="role-head"><strong>الدور ${toAr(i + 1)}${r.title ? ": " + esc(r.title) : ""}</strong><span class="grow"></span>${r._done ? `<button class="btn btn-ghost btn-sm" type="button" data-rledit="${i}">تعديل</button>` : ""}<button class="icon-btn" type="button" data-rlrm="${i}" aria-label="حذف الدور">${ic.trash}</button></div>`;
      if (r._done) return `<div class="rep-item role-item done" data-ri="${i}">${head}<p class="hint" style="margin:6px 0 0">${roleSummaryLine(r)}</p>${r.tasks ? `<p class="role-tasks">${esc(r.tasks)}</p>` : ""}${r.childContact ? '<span class="chip warn">تعامل مباشر مع الأطفال</span>' : ""}${r.taken ? `<p class="hint" style="margin-top:6px">مسجل فيه ${toAr(r.taken)}</p>` : ""}</div>`;
      const dh = r.dailyHours == null || r.dailyHours === "" ? "all" : String(r.dailyHours);
      const hOpts = `<option value="all" ${dh === "all" ? "selected" : ""}>كل ساعات اليوم</option>` + Array.from({ length: maxDay }, (_, k) => k + 1).map((n) => `<option value="${n}" ${dh === String(n) ? "selected" : ""}>${toAr(n)} ${n === 1 ? "ساعة" : n === 2 ? "ساعتان" : n <= 10 ? "ساعات" : "ساعة"}</option>`).join("");
      const c = roleCost(r);
      const costs = polCost
        ? `<div class="note-box" style="margin:10px 0 0"><strong>تكاليف النقل والإعاشة حسب سياسة الجمعية</strong>${[setP(pol.transport) ? "النقل " + money(Number(pol.transport)) + " " + basisText(c.basis) : "", setP(pol.meal) ? "الإعاشة " + money(Number(pol.meal)) + " " + basisText(c.basis) : ""].filter(Boolean).join("، ")}</div>`
        : `<div class="grid grid-2" style="margin-top:10px">
          ${fld("rlb" + i, "أساس تكلفة النقل والإعاشة", `<select class="select" id="rlb${i}" data-rl="costBasis" data-i="${i}">${COST_BASIS.map(([v, t]) => `<option value="${v}" ${r.costBasis === v ? "selected" : ""}>${t}</option>`).join("")}</select>`)}
          ${fld("rlt" + i, "تكلفة النقل (ريال)", `<input class="input" id="rlt${i}" data-rl="transport" data-i="${i}" inputmode="decimal" dir="ltr" value="${esc(r.transport || "")}">`)}
          ${fld("rlm" + i, "تكلفة الإعاشة (ريال)", `<input class="input" id="rlm${i}" data-rl="meal" data-i="${i}" inputmode="decimal" dir="ltr" value="${esc(r.meal || "")}">`)}
        </div><p class="hint" style="margin:4px 0 0">لم تُحدد سياسة النقل والإعاشة بعد في الإعدادات، فاكتبها يدويا.</p>`;
      return `<div class="rep-item role-item" data-ri="${i}">${head}
      <div class="grid grid-2" style="margin-top:10px">
        ${fld("rln" + i, "اسم الدور", `<input class="input" id="rln${i}" data-rl="title" data-i="${i}" placeholder="مثل: ميسّر" value="${esc(r.title)}">`)}
        ${fld("rlc" + i, "عدد المتطوعين", `<input class="input" id="rlc${i}" data-rl="count" data-i="${i}" data-int="1" inputmode="numeric" dir="ltr" value="${esc(r.count)}" placeholder="مثل: ١٠">`)}
        ${fld("rlh" + i, "ساعات الدور في اليوم", `<select class="select" id="rlh${i}" data-rl="dailyHours" data-i="${i}">${hOpts}</select>`, maxDay ? `من ١ إلى ${toAr(maxDay)}، ولا تتجاوز ساعات البرنامج في ذلك اليوم` : "حدد أيام الدوام وساعاتها أعلاه لتظهر الخيارات")}
        ${fld("rlq" + i, "نوع الفرصة", `<select class="select" id="rlq${i}" data-rl="kind" data-i="${i}">${["ميداني", "إداري"].map((v) => `<option ${(r.kind || "ميداني") === v ? "selected" : ""}>${v}</option>`).join("")}</select>`, "يحدد نص «مهام العمل التطوعي» في الميثاق")}
      </div>
      ${dayPickHtml(r, i)}
      ${costs}
      <p class="hint role-est" data-est="${i}" style="margin:8px 0 0;color:var(--green)">${roleEstText(c)}</p>
      ${fld("rlk" + i, "مهام الدور", `<textarea class="textarea" id="rlk${i}" data-rl="tasks" data-i="${i}" placeholder="${esc(ROLE_TASKS_PH)}" style="min-height:90px">${esc(r.tasks)}</textarea>`)}
      <label class="toggle" style="margin-top:10px"><span class="t">تعامل مباشر مع الأطفال<small>لا يُسكّن فيه متطوع حتى يستوفي متطلبات حماية الطفل المعتمدة</small></span><input type="checkbox" data-rl="childContact" data-i="${i}" ${r.childContact ? "checked" : ""}><span class="sw" aria-hidden="true"></span></label>
      ${r.taken ? `<p class="hint" style="margin-top:6px">مسجل فيه ${toAr(r.taken)}</p>` : ""}
      <div class="row-actions" style="margin-top:12px"><button class="btn btn-primary btn-sm" type="button" data-rlsave="${i}">حفظ الدور</button></div>
    </div>`; }).join("") || '<p class="hint">أضف دورا واحدا على الأقل</p>';
    $$("[data-rlrm]").forEach((b) => b.onclick = () => { readEditor(); P.roles.splice(+b.dataset.rlrm, 1); drawRoles(); seatsSync(); });
    $$("[data-rledit]").forEach((b) => b.onclick = () => { readEditor(); P.roles[+b.dataset.rledit]._done = false; drawRoles(); });
    $$("[data-rlall]").forEach((b) => b.onclick = () => { readEditor(); const r = P.roles[+b.dataset.rlall]; r._all = b.dataset.v === "1"; r.dates = []; drawRoles(); });
    $$("[data-rlsave]").forEach((b) => b.onclick = () => { readEditor(); const i = +b.dataset.rlsave; if (checkRole(i, true)) { P.roles[i]._done = true; drawRoles(); seatsSync(); tasksSync(); K.toast("حُفظ الدور، ويُرسل مع المشروع عند الحفظ"); } });
  }
  // التحقق من دور: يعلّم الحقول الناقصة، ويرجع صحيح/خطأ
  function checkRole(i, focus) {
    const r = P.roles[i], ss = schedSessions(), item = $(`.role-item[data-ri="${i}"]`), bad = [];
    const mark = (id, ok) => { const el = $("#" + id); if (el) el.classList.toggle("bad", !ok); if (!ok) bad.push(id); };
    if (!item || r._done) return !!(r.title && wholeNum(r.count) >= 1 && r.tasks);
    mark("rln" + i, !!r.title);
    mark("rlc" + i, wholeNum(r.count) >= 1);
    mark("rld" + i, ss.length ? roleDays(r).length >= 1 : true);
    mark("rlk" + i, String(r.tasks || "").length >= 10);
    if (bad.length && focus) { const el = $("#" + bad[0]); if (el.focus) el.focus(); if (el.scrollIntoView) el.scrollIntoView({ block: "center" }); K.toast(bad[0].startsWith("rlc") ? "العدد يكون رقما صحيحا" : bad[0].startsWith("rld") ? "اختر يوما واحدا على الأقل من أيام الدور" : bad[0].startsWith("rlk") ? "اكتب مهام الدور بالتفصيل" : "اكتب اسم الدور"); }
    return !bad.length;
  }
  // عدد المقاعد = مجموع أعداد الأدوار
  const seatsOf = () => (P.roles || []).reduce((a, r) => a + (wholeNum(r.count) || 0), 0);
  function seatsSync() { const el = $("#plSeats"); if (el) el.value = toAr(seatsOf()); }
  // مهام المتطوع في المنصة: تُولّد من الأدوار ومهامها
  function tasksFromRoles() {
    const rs = (P.roles || []).filter((r) => r.title);
    if (!rs.length) return "";
    const clean = (t) => String(t || "").replace(/^مثال:\s*/, "").replace(/\s+/g, " ").trim().replace(/[.،]$/, "");
    if (rs.length === 1) return `${rs[0].title}: ${clean(rs[0].tasks)}.`;
    return "يشارك المتطوع في أحد الأدوار التالية حسب تسكينه:\n" + rs.map((r) => `- ${r.title}${wholeNum(r.count) ? ` (${toAr(wholeNum(r.count))})` : ""}: ${clean(r.tasks) || "مهام الدور حسب توجيه مدير المشروع"}.`).join("\n");
  }
  function tasksSync(force) {
    const el = $("#plTasks"); if (!el) return;
    if (force || !el.value.trim() || el.dataset.auto === "1") { el.value = tasksFromRoles(); el.dataset.auto = "1"; P.platform.tasks = el.value; }
  }
  const dayWord = (n) => (n === 1 ? "يوم واحد" : n === 2 ? "يومان" : toAr(n) + (n > 2 && n < 11 ? " أيام" : " يوما"));
  const roleEstText = (c) => (c.hours ? `ساعات الدور ${toAr(c.hours)} ساعة للمتطوع في ${dayWord(c.days)}${c.each ? `، والنقل والإعاشة ${money(c.each)} للمتطوع (${money(c.total)} للدور)` : ""}` : "");
  // أيام الدور: تُختار من أيام المشروع الفعلية
  function dayPickHtml(r, i) {
    const all = schedDates();
    if (!all.length) return `<div class="field" id="rld${i}"><span class="field-label">أيام الدور</span><p class="hint" style="margin:0">حدد التاريخين وأيام الدوام أعلاه لتظهر أيام المشروع.</p></div>`;
    const on = new Set(roleDays(r).map((x) => x.date)), months = {};
    all.forEach((x) => { const k = x.date.slice(0, 7); (months[k] = months[k] || []).push(x); });
    const mName = (k) => new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-arab", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(k + "-15T00:00:00Z"));
    return `<div class="field day-pick" id="rld${i}"><span class="field-label">أيام الدور <small class="hint" style="display:inline">${toAr(on.size)} من ${dayWord(all.length)}</small></span>
      <div class="row-actions" style="margin:0 0 8px"><button class="btn btn-ghost btn-sm" type="button" data-rlall="${i}" data-v="1">كل الأيام</button><button class="btn btn-ghost btn-sm" type="button" data-rlall="${i}" data-v="0">إلغاء الكل</button></div>
      ${Object.keys(months).map((k) => `<div class="dp-month"><b>${mName(k)}</b><div class="dp-days">${months[k].map((x) => `<label class="dp-day${on.has(x.date) ? " on" : ""}"><input type="checkbox" data-rldate="${i}" value="${x.date}" ${on.has(x.date) ? "checked" : ""}><span>${T.DAYS[x.day]}<b>${toAr(Number(x.date.slice(8)))}</b></span></label>`).join("")}</div></div>`).join("")}
    </div>`;
  }
  // ——— طلب التنفيذ (منهجية المبادرات): الحقول الأساسية ← أسئلة الحجم ← حقول المشروع الكبير ———
  const RQ = () => policy().request || { items: [], sizeQs: [], reportFreq: [], strategicGoals: [], valuesMatrix: [], stages: [] };
  const RQ_ROWS = { indicators: ["name", "target"], team: ["name", "role"], timeline: ["task", "owner", "from", "to"], risks: ["risk", "likelihood", "impact", "treatment"],
    budget: ["item", "cost"], resources: ["task", "resources"], milestones: ["milestone", "date"] };
  const rqBlank = (k) => Object.fromEntries(RQ_ROWS[k].map((c) => [c, ""]));
  function rqInit() {
    const q = Object.assign({ problem: "", goal: "", strategic: "", valueField: "", beneficiary: "", segAge: "", segGender: "", segStages: [], targetCount: "", admission: "",
      scopeIn: "", scopeOut: "", outputs: "", safetyRatio: "", safetyPlace: "", safetyTransport: "", safetyPhoto: "", licenseExpiry: "", sizeQ: {},
      outreach: "", regMethod: "", regDate: "", logicActivities: "", logicOutputs: "", logicOutcomes: "", logicImpact: "", donor: "", raci: "", volNeeds: "", reportFreq: "", na: {}, files: {} }, P.request || {});
    Object.keys(RQ_ROWS).forEach((k) => { if (!Array.isArray(q[k]) || !q[k].length) q[k] = k === "risks" ? [1, 2, 3].map(() => rqBlank(k)) : [rqBlank(k)]; });
    q.na = q.na || {}; q.files = q.files || {}; q.sizeQ = q.sizeQ || {}; q.segStages = Array.isArray(q.segStages) ? q.segStages : [];
    P.request = q;
  }
  const rqSize = () => { const v = RQ().sizeQs.map((x) => (P.request.sizeQ || {})[x.key] || ""); return v.some((a) => a === "yes" || a === "unsure") ? "كبير" : v.length && v.every((a) => a === "no") ? "صغير" : ""; };
  const rqItem = (k) => RQ().items.find((x) => x.key === k) || { key: k, label: k, required: true };
  const rqT = (f, ph) => `<textarea class="textarea" data-rqf="${f}" placeholder="${esc(ph || "")}" aria-label="${esc(ph || f)}">${esc(P.request[f] || "")}</textarea>`;
  const rqI = (f, attrs) => `<input class="input" data-rqf="${f}" value="${esc(P.request[f] || "")}" ${attrs || ""}>`;
  const rqSel = (f, opts) => `<select class="select" data-rqf="${f}"><option value="">اختر</option>${opts.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${P.request[f] === v ? "selected" : ""}>${esc(t)}</option>`; }).join("")}</select>`;
  const rqF = (label, html, hint) => `<label class="field"><span class="field-label">${label}</span>${html}${hint ? `<span class="hint">${hint}</span>` : ""}</label>`;
  const rqSeg = (f, opts) => `<div class="seg" role="radiogroup">${opts.map(([v, t]) => `<label class="${P.request[f] === v ? "checked" : ""}"><input type="radio" name="rq_${f}" value="${esc(v)}" data-rqf="${f}" ${P.request[f] === v ? "checked" : ""}>${esc(t)}</label>`).join("")}</div>`;
  const rqMulti = (f, opts) => `<div class="seg" role="group">${opts.map((o) => { const on = (P.request[f] || []).includes(o); return `<label class="${on ? "checked" : ""}"><input type="checkbox" name="rqm_${f}" value="${esc(o)}" data-rqm="${f}" ${on ? "checked" : ""}>${esc(o)}</label>`; }).join("")}</div>`;
  // قسم من طلب التنفيذ: عنوانه، وهل هو اختياري، وزر «لا ينطبق»
  function rqSec(k, body, hint, noNa) {
    const it = rqItem(k), na = !noNa && !!P.request.na[k];
    return `<section class="rq-sec${na ? " na" : ""}" id="rq-${k}" data-rq="${k}"><div class="rq-head"><h3>${esc(it.label)}</h3>${it.required ? "" : '<span class="chip">اختياري</span>'}<span class="grow"></span>
      ${noNa ? "" : `<label class="rq-na"><input type="checkbox" data-rqna="${k}" ${na ? "checked" : ""}><span>لا ينطبق</span></label>`}</div>
      ${na ? '<p class="hint" style="margin:0">علّمته «لا ينطبق» على هذا المشروع.</p>' : `${hint ? `<p class="hint" style="margin:0 0 8px">${hint}</p>` : ""}<div class="rq-body">${body}</div>`}</section>`;
  }
  function rqCell(key, i, c, v) {
    const a = `data-rqc="${c.k}" data-rqk="${key}" data-i="${i}" aria-label="${esc(c.label)}"`;
    if (c.type === "n10") return `<select class="select" ${a}><option value="">—</option>${Array.from({ length: 10 }, (_, n) => n + 1).map((n) => `<option value="${n}" ${String(v) === String(n) ? "selected" : ""}>${toAr(n)}</option>`).join("")}</select>`;
    if (c.type === "date") return `<input class="input" type="date" ${a} value="${esc(v || "")}">`;
    if (c.type === "num") return `<input class="input" inputmode="decimal" dir="ltr" ${a} value="${esc(v || "")}">`;
    return `<input class="input" ${a} value="${esc(v || "")}" placeholder="${esc(c.ph || "")}">`;
  }
  function rqTable(key, cols, o) {
    o = o || {};
    const list = P.request[key] || [];
    return `<div class="rq-table-wrap"><table class="rq-table" data-rqt="${key}"><thead><tr>${cols.map((c) => `<th>${c.label}</th>`).join("")}${o.extraHead || ""}<th><span class="sr-only">حذف</span></th></tr></thead>
      <tbody>${list.map((r, i) => `<tr>${cols.map((c) => `<td data-label="${esc(c.label)}">${rqCell(key, i, c, r[c.k])}</td>`).join("")}${o.extraCell ? o.extraCell(r, i) : ""}<td class="rq-del"><button class="icon-btn" type="button" data-rqdel="${key}" data-i="${i}" aria-label="حذف السطر">${ic.trash}</button></td></tr>`).join("")}</tbody></table></div>
      ${o.max && list.length >= o.max ? "" : `<button class="btn btn-line btn-sm btn-icon" type="button" data-rqadd="${key}" style="margin-top:8px">${ic.plus}${o.addText || "إضافة سطر"}</button>`}${o.foot || ""}`;
  }
  const sevOf = (r) => (Number(r.likelihood) || 0) * (Number(r.impact) || 0);
  const sevHtml = (r) => { const v = sevOf(r); return v ? `<b class="sev ${v >= 50 ? "hi" : v >= 25 ? "mid" : "lo"}">${toAr(v)}</b>` : "—"; };
  const budgetSum = () => { const t = (P.request.budget || []).reduce((a, r) => a + (Number(r.cost) || 0), 0); return t ? `المجموع: <b>${toAr(Math.round(t * 100) / 100)} ريال</b>` : ""; };
  // مخطط جانت: كل مهمة بأسابيعها من بداية المشروع
  function ganttHtml() {
    const rows = (P.request.timeline || []).filter((r) => r.task && r.from && r.to && r.to >= r.from);
    if (!rows.length) return '<p class="hint">يظهر مخطط جانت بعد كتابة المهام وتواريخها.</p>';
    const day = 864e5, t = (d) => Date.parse(d + "T00:00:00Z");
    const a = Math.min(...rows.map((r) => t(r.from)), P.startDate ? t(P.startDate) : Infinity);
    const b = Math.max(...rows.map((r) => t(r.to)), P.endDate ? t(P.endDate) : -Infinity);
    const n = Math.min(52, Math.max(1, Math.ceil((b - a + day) / (7 * day))));
    const wk = Array.from({ length: n }, (_, i) => i);
    return `<div class="gantt-wrap"><table class="gantt"><thead><tr><th>المهمة</th>${wk.map((i) => `<th>${toAr(i + 1)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => {
      const s = Math.floor((t(r.from) - a) / (7 * day)), e = Math.floor((t(r.to) - a) / (7 * day));
      return `<tr><th>${esc(r.task)}${r.owner ? `<small>${esc(r.owner)}</small>` : ""}</th>${wk.map((i) => `<td class="${i >= s && i <= e ? "on" : ""}"></td>`).join("")}</tr>`;
    }).join("")}</tbody></table><p class="hint" style="margin:6px 0 0">الأعمدة أسابيع المشروع من ${T.fmtDate(new Date(a).toISOString().slice(0, 10))}.</p></div>`;
  }
  const licState = () => { const q = P.request; if (!(q.files || {}).license || !q.licenseExpiry) return "ناقص"; return q.licenseExpiry >= today() ? "ساري" : "منتهي"; };
  function fileBox(kind, multi) {
    const f = P.request.files[kind], list = multi ? f || [] : f ? [f] : [];
    const rows = list.map((x) => `<div class="rq-file"><button class="link-btn" type="button" data-rqget="${esc(x.id)}">${ic.doc}${esc(x.name || x.file || "مرفق")}</button><button class="icon-btn" type="button" data-rqrm="${esc(x.id)}" data-kind="${kind}" aria-label="حذف المرفق">${ic.trash}</button></div>`).join("");
    const up = P.id ? `<label class="btn btn-line btn-sm btn-icon">${ic.up || ic.plus}${list.length && !multi ? "استبدال" : "رفع ملف"}<input type="file" data-rqup="${kind}" accept="image/*,application/pdf" hidden></label>` : '<p class="hint" style="margin:0">احفظ المشروع مسودة أولا، ثم ارفع المرفقات.</p>';
    return `<div class="rq-files">${rows}${up}</div>`;
  }
  function licenseHtml() {
    const st = licState();
    return `<div class="grid grid-2">${rqF("تاريخ انتهاء تصريح النشاط (ترخيص البرنامج) من المركز الوطني", rqI("licenseExpiry", 'type="date"'))}<div class="field"><span class="field-label">صورة الترخيص</span>${fileBox("license")}</div></div>
      ${st === "ساري" ? '<p class="hint" style="color:var(--green);margin:0">✓ الترخيص ساري</p>' : `<div class="split-alert"><strong>${st === "منتهي" ? "الترخيص منتهي" : "لم يُرفع الترخيص وتاريخ انتهائه"}</strong><span>لا يُرفض طلب التنفيذ بسببه، لكن لا تستطيع الإدارة تعميد المشروع حتى يُرفع ترخيص ساري.</span></div>`}
      <div class="field" style="margin-top:12px"><span class="field-label">الموافقات الأخرى (الداخلية والخارجية)</span>${fileBox("approvals", true)}</div>`;
  }
  function rqBasicHtml() {
    const R = RQ(), q = P.request, A = audDef(), cat = A[q.beneficiary], large = rqSize() === "كبير";
    const tl = large ? [{ k: "task", label: "المهمة" }, { k: "owner", label: "المسؤول" }, { k: "from", label: "من", type: "date" }, { k: "to", label: "إلى", type: "date" }]
      : [{ k: "task", label: "المهمة" }, { k: "from", label: "من", type: "date" }, { k: "to", label: "إلى", type: "date" }];
    return `<div class="card"><h2 class="card-title">طلب التنفيذ: البيانات الأساسية</h2><p class="hint" style="margin:-10px 0 14px">من منهجية المبادرات. ما لا ينطبق على مشروعك علّمه «لا ينطبق» ولا تتركه فارغا.</p><div class="rq-list">
      ${rqSec("strategic", R.strategicGoals.length ? rqSel("strategic", R.strategicGoals) : '<p class="hint" style="margin:0">لم تُضف أهداف الخطة الاستراتيجية بعد في الإعدادات.</p>')}
      ${rqSec("valueField", R.valuesMatrix.length ? rqSel("valueField", R.valuesMatrix) : '<p class="hint" style="margin:0">لم تُضف مصفوفة القيم بعد في الإعدادات.</p>')}
      ${rqSec("beneficiary", rqSeg("beneficiary", Object.keys(A).map((k) => [k, A[k].name])), "اختيار واحد")}
      ${rqSec("segment", `<div class="grid grid-2">${rqF("العمر", rqI("segAge", 'placeholder="مثل: من ٧ إلى ١٢ سنة"'))}${cat && cat.genders.length ? rqF("الجنس", rqSel("segGender", cat.genders)) : ""}</div>${q.beneficiary === "children" ? `<div class="field"><span class="field-label">المرحلة</span>${rqMulti("segStages", R.stages)}</div>` : ""}`, q.beneficiary ? "" : "اختر المستفيد الرئيسي أولا")}
      ${rqSec("target", `<div class="grid grid-2">${rqF("العدد المستهدف", rqI("targetCount", 'inputmode="numeric" dir="ltr" placeholder="مثل: ٦٠"'))}</div>${rqF("شروط القبول", rqT("admission", "مثل: أطفال الحي من ٧ إلى ١٢ سنة، بموافقة ولي الأمر"))}`)}
      ${rqSec("indicators", rqTable("indicators", [{ k: "name", label: "المؤشر", ph: "مثل: نسبة حضور الأطفال" }, { k: "target", label: "المستهدف", ph: "مثل: ٨٠٪" }], { addText: "إضافة مؤشر" }))}
      ${rqSec("scope", rqF("ما يدخل في المشروع", rqT("scopeIn", "ما يدخل في المشروع")) + rqF("ما لا يدخل فيه", rqT("scopeOut", "ما لا يدخل فيه")) + rqF("المخرجات الملتزم بها", rqT("outputs", "المخرجات الملتزم بها")))}
      ${rqSec("team", rqTable("team", [{ k: "name", label: "الاسم" }, { k: "role", label: "دوره في المشروع" }], { addText: "إضافة عضو" }), "اذكر من لهم عقد مع الجمعية فقط (موظف دوام كامل أو جزئي)، لا المتطوعين. المتطوعون في قسم «الأدوار».")}
      ${rqSec("timeline", rqTable("timeline", tl, { addText: "إضافة مهمة" }) + (large ? `<div id="rqGantt" style="margin-top:12px">${ganttHtml()}</div>` : ""), large ? "المشروع كبير: لكل مهمة مسؤولها وتاريخاها، ويُرسم مخطط جانت بأسابيعها." : "المهام وتواريخها.")}
      ${rqSec("risks", rqTable("risks", [{ k: "risk", label: "الخطر" }, { k: "likelihood", label: "الاحتمال", type: "n10" }, { k: "impact", label: "الأثر", type: "n10" }, { k: "treatment", label: "المعالجة" }],
        { max: 5, addText: "إضافة خطر", extraHead: "<th>الخطورة</th>", extraCell: (r, i) => `<td data-label="الخطورة" data-sev="${i}">${sevHtml(r)}</td>` }), "من ٣ إلى ٥ مخاطر. الاحتمال والأثر من ١ إلى ١٠، والخطورة = الاحتمال × الأثر تُحسب تلقائيا.")}
      ${rqSec("safety", `<div class="grid grid-2">${rqF("نسبة الإشراف", rqI("safetyRatio", 'placeholder="مثل: مشرف لكل ١٠ أطفال"'))}${rqF("سلامة المكان", rqT("safetyPlace", "ملاءمة المكان: المساحة والتهوية ومخارج الطوارئ (لا العنوان)"))}${rqF("النقل", rqT("safetyTransport", "كيف يصل الأطفال ويعودون، ومن يرافقهم"))}${rqF("التصوير", rqT("safetyPhoto", "متى يُصوّر، ومن يوافق، وأين تُحفظ الصور"))}</div>`)}
      ${rqSec("license", licenseHtml(), "أهمها تصريح النشاط (ترخيص البرنامج) من المركز الوطني: تاريخ انتهائه ثم صورته.", true)}
      ${rqSec("budget", rqTable("budget", [{ k: "item", label: "البند" }, { k: "cost", label: "التكلفة (ريال)", type: "num" }], { addText: "إضافة بند", foot: `<p class="hint" id="rqBudgetSum" style="margin:8px 0 0">${budgetSum()}</p>` }), "تكتبها أنت، واعتماد المالية عن طريق الإدارة.")}
    </div></div>`;
  }
  function rqSizeHtml() {
    const sz = rqSize();
    return `<div class="card"><h2 class="card-title">حجم المشروع</h2><p class="hint" style="margin:-10px 0 14px">أي إجابة «نعم» أو «لا أعرف» تجعل المشروع كبيرا، فتظهر حقوله الإضافية.</p><div class="grid">
      ${RQ().sizeQs.map((x) => { const v = (P.request.sizeQ || {})[x.key] || ""; return `<div class="field"><span class="field-label">${esc(x.text)}</span><div class="seg" role="radiogroup">${[["yes", "نعم"], ["no", "لا"], ["unsure", "لا أعرف"]].map(([k, t]) => `<label class="${v === k ? "checked" : ""}"><input type="radio" name="sq_${x.key}" value="${k}" data-sq="${x.key}" ${v === k ? "checked" : ""}>${t}</label>`).join("")}</div></div>`; }).join("")}
      <p class="size-res">${sz ? `حجم المشروع: <span class="chip ${sz === "كبير" ? "warn" : ""}">${sz}</span>` : "أجب عن الأسئلة الأربعة ليُحدد حجم المشروع."}</p></div></div>`;
  }
  function rqLargeHtml() {
    return `<div class="card"><h2 class="card-title">طلب التنفيذ: المشروع الكبير</h2><p class="hint" style="margin:-10px 0 14px">تظهر هذه الحقول لأن المشروع كبير.</p><div class="rq-list">
      ${rqSec("outreach", rqF("قناة الوصول للمستفيدين", rqT("outreach", "قناة الوصول للمستفيدين")) + `<div class="grid grid-2">${rqF("طريقة التسجيل", rqI("regMethod"))}${rqF("موعد التسجيل", rqI("regDate", 'type="date"'))}</div>`)}
      ${rqSec("logic", `<div class="grid grid-2">${rqF("الأنشطة", rqT("logicActivities", "الأنشطة"))}${rqF("المخرجات", rqT("logicOutputs", "المخرجات"))}${rqF("النواتج", rqT("logicOutcomes", "النواتج"))}${rqF("الأثر", rqT("logicImpact", "الأثر"))}</div>`)}
      ${rqSec("donor", rqT("donor", "التقارير ومواعيدها، والظهور الإعلامي"))}
      ${rqSec("raci", rqT("raci", "في الأعمال المشتركة بين الأطراف: من يُنفّذ، ومن يعتمد، ومن يُستشار، ومن يُبلَّغ") + `<div style="margin-top:8px">${fileBox("raci")}</div>`, "اكتبها أو ارفعها مرفقا.")}
      ${rqSec("volNeeds", rqT("volNeeds", "كم متطوعا أو متعاقدا تحتاج، وبأي مهارات، وكيف تستقطبهم"), "والأدوار نفسها تُفصّل في قسم «الأدوار».")}
      ${rqSec("resources", rqTable("resources", [{ k: "task", label: "المهمة الرئيسية" }, { k: "resources", label: "الموارد البشرية والمادية" }], { addText: "إضافة مهمة" }))}
      ${rqSec("milestones", rqTable("milestones", [{ k: "milestone", label: "المحطة أو نقطة المراجعة" }, { k: "date", label: "التاريخ", type: "date" }], { addText: "إضافة محطة" }) + `<div class="grid grid-2" style="margin-top:10px">${rqF("تكرار تقرير المتابعة", rqSel("reportFreq", RQ().reportFreq))}</div>`)}
      ${rqSec("partnership", fileBox("partnership", true), "ارفع الاتفاقية، وفيها التزامات كل طرف.")}
    </div></div>`;
  }
  function drawRequest() {
    const w = $("#rqWrap"); if (!w) return;
    const large = rqSize() === "كبير";
    w.innerHTML = rqBasicHtml() + rqSizeHtml() + (large ? rqLargeHtml() : "");
  }
  function readRequest() {
    if (!P.request || P.kind !== "project") return;
    const q = P.request;
    $$("#view [data-rqf]").forEach((el) => { const f = el.dataset.rqf; if (el.type === "radio") { if (el.checked) q[f] = el.value; } else q[f] = f === "targetCount" ? T.toEn(el.value).replace(/\D/g, "") : el.value.trim(); });
    const multi = {}; $$("#view [data-rqm]").forEach((el) => { const f = el.dataset.rqm; multi[f] = multi[f] || []; if (el.checked) multi[f].push(el.value); });
    Object.assign(q, multi);
    $$("#view [data-rqc]").forEach((el) => { const r = (q[el.dataset.rqk] || [])[+el.dataset.i]; if (r) r[el.dataset.rqc] = el.dataset.rqc === "cost" ? T.toEn(el.value).replace(/[^\d.]/g, "") : el.value.trim(); });
    $$("#view [data-sq]").forEach((el) => { if (el.checked) q.sizeQ[el.dataset.sq] = el.value; });
    $$("#view [data-rqna]").forEach((el) => { if (el.checked) q.na[el.dataset.rqna] = true; else delete q.na[el.dataset.rqna]; });
  }
  // ما ينقص في طلب التنفيذ (نفس شروط الخادم)
  function requestMissing() {
    const q = P.request, m = [], R = RQ(), large = rqSize() === "كبير";
    const has = (v) => !!String(v == null ? "" : v).trim();
    const all = (list, keys) => list.length > 0 && list.every((r) => keys.every((k) => has(r[k])));
    const rows = (k) => (q[k] || []).filter((r) => Object.values(r).some(has));
    const f = q.files || {}, cat = audDef()[q.beneficiary];
    const ok = {
      problemGoal: () => has(q.problem) && has(q.goal), strategic: () => has(q.strategic) || !R.strategicGoals.length, valueField: () => has(q.valueField) || !R.valuesMatrix.length,
      beneficiary: () => has(q.beneficiary), segment: () => has(q.segAge) && (!cat || !cat.genders.length || has(q.segGender)) && (q.beneficiary !== "children" || q.segStages.length > 0),
      target: () => has(q.targetCount) && has(q.admission), indicators: () => all(rows("indicators"), ["name", "target"]), scope: () => has(q.scopeIn) && has(q.scopeOut) && has(q.outputs),
      team: () => all(rows("team"), ["name", "role"]), timeline: () => all(rows("timeline"), large ? ["task", "owner", "from", "to"] : ["task", "from", "to"]),
      risks: () => rows("risks").length >= 3 && all(rows("risks"), ["risk", "likelihood", "impact", "treatment"]),
      safety: () => has(q.safetyRatio) && has(q.safetyPlace) && has(q.safetyTransport) && has(q.safetyPhoto), license: () => true, budget: () => all(rows("budget"), ["item", "cost"]),
      outreach: () => has(q.outreach) && has(q.regMethod) && has(q.regDate), logic: () => has(q.logicActivities) && has(q.logicOutputs) && has(q.logicOutcomes) && has(q.logicImpact),
      donor: () => has(q.donor), raci: () => has(q.raci) || !!f.raci, volNeeds: () => has(q.volNeeds), resources: () => all(rows("resources"), ["task", "resources"]),
      milestones: () => all(rows("milestones"), ["milestone", "date"]) && has(q.reportFreq), partnership: () => !!(f.partnership || []).length
    };
    R.sizeQs.forEach((x) => { if (!(q.sizeQ || {})[x.key]) m.push(["سؤال الحجم: " + x.text, "rqWrap"]); });
    R.items.forEach((it) => {
      if (it.group === "large" && !large) return;
      if (!it.required || q.na[it.key]) return;
      if (ok[it.key] && !ok[it.key]()) m.push([it.label, it.key === "problemGoal" ? "rq-problemGoal" : "rq-" + it.key]);
    });
    return m;
  }
  async function rqUpload(kind, file) {
    if (!P.id) { K.toast("احفظ المشروع مسودة أولا، ثم ارفع المرفقات"); return; }
    try {
      readEditor();
      const pk = await T.packFile(file);
      const body = { projectId: P.id, kind, file: pk, label: kind === "approvals" || kind === "partnership" ? file.name.replace(/\.\w+$/, "") : "" };
      if (kind === "license") body.expiry = P.request.licenseExpiry || "";
      const r = await call("projectFile", body);
      P.request.files = r.files; drawRequest(); K.toast("رُفع المرفق");
    } catch (e) { K.toast(e.message, 4200); }
  }
  async function rqFileGet(id) {
    try { const f = await call("projectFileGet", { projectId: P.id, id }); const a = document.createElement("a"); a.href = URL.createObjectURL(T.b64ToBlob(f.b64, f.mime)); a.download = f.name; a.click(); }
    catch (e) { K.toast(e.message); }
  }
  function bindRequest() {
    const w = $("#rqWrap"); if (!w) return;
    w.addEventListener("click", async (e) => {
      const add = e.target.closest("[data-rqadd]"), del = e.target.closest("[data-rqdel]"), get = e.target.closest("[data-rqget]"), rm = e.target.closest("[data-rqrm]");
      if (add) { readEditor(); P.request[add.dataset.rqadd].push(rqBlank(add.dataset.rqadd)); drawRequest(); }
      else if (del) { readEditor(); const k = del.dataset.rqdel; P.request[k].splice(+del.dataset.i, 1); if (!P.request[k].length) P.request[k].push(rqBlank(k)); drawRequest(); }
      else if (get) rqFileGet(get.dataset.rqget);
      else if (rm) {
        if (!confirm("حذف المرفق؟")) return;
        try { readEditor(); const r = await call("projectFile", { projectId: P.id, kind: rm.dataset.kind, remove: rm.dataset.rqrm }); P.request.files = r.files; drawRequest(); K.toast("حُذف المرفق"); } catch (x) { K.toast(x.message); }
      }
    });
    w.addEventListener("change", (e) => {
      const t = e.target;
      if (t.dataset.rqup) { const f = t.files[0]; if (f) rqUpload(t.dataset.rqup, f); return; }
      if (t.dataset.rqna || t.dataset.sq || t.dataset.rqf === "beneficiary") { readEditor(); drawRequest(); return; }
      readEditor();
      if (t.dataset.rqk === "risks") { const c = $(`[data-sev="${t.dataset.i}"]`, w); if (c) c.innerHTML = sevHtml(P.request.risks[+t.dataset.i] || {}); }
      if (t.dataset.rqk === "timeline") { const g = $("#rqGantt"); if (g) g.innerHTML = ganttHtml(); }
      if (t.dataset.rqf === "licenseExpiry") drawRequest();
    });
    w.addEventListener("input", (e) => {
      const t = e.target;
      if (t.dataset.rqk === "budget") { readEditor(); const s = $("#rqBudgetSum"); if (s) s.innerHTML = budgetSum(); }
      if (t.classList.contains("bad") && t.value.trim()) t.classList.remove("bad");
    });
  }
  // أسئلة المتطوع المطلوب (تنتقل إلى بيانات منصة العمل التطوعي، بلغة مدير المشروع)
  function volQsHtml() {
    const L = P.platform, O = T.PLATFORM_OPTS;
    const sel = (id, opts, v) => `<select class="select" id="${id}"><option value="">اختر</option>${opts.map((o) => `<option ${v === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
    const yn = (id, label, v, hint) => `<label class="toggle"><span class="t">${label}${hint ? `<small>${hint}</small>` : ""}</span><input type="checkbox" id="${id}" ${v ? "checked" : ""}><span class="sw" aria-hidden="true"></span></label>`;
    return `<div class="vol-qs"><h3 class="sec-title">المتطوع المطلوب</h3><p class="hint" style="margin:-4px 0 12px">إجاباتك تنتقل إلى بيانات منصة العمل التطوعي، ويكمل موظف المنصة الباقي من حسابه.</p><div class="grid">
      <div class="grid grid-2">${fld("plCoord", "منسق الفرصة (يتواصل معه المتطوع)", inp("plCoord", L.coordinator))}${fld("plCoordPh", "جوال المنسق", inp("plCoordPh", L.coordinatorPhone, 'inputmode="tel" dir="ltr" maxlength="10"'))}</div>
      <div class="grid grid-2">${fld("plLevel", "ما مستوى التطوع المطلوب؟", sel("plLevel", O.level, L.level), "عام: بلا خبرة — مهاري: مهارات محددة — احترافي: خبرات أو مؤهلات متقدمة")}${fld("plVType", "من يناسبه التطوع؟", sel("plVType", O.volunteerType, L.volunteerType))}</div>
      <div class="grid grid-2">${fld("plAgeFrom", "أصغر عمر للمتطوع", inp("plAgeFrom", L.ageFrom, 'inputmode="numeric" dir="ltr"'), "لا يقل عن ١٥ سنة")}${fld("plAgeTo", "أكبر عمر للمتطوع", inp("plAgeTo", L.ageTo, 'inputmode="numeric" dir="ltr"'))}</div>
      ${yn("plRemote", "يمكن التطوع عن بعد", L.remote, "اتركه مغلقا إذا كان التطوع حضوريا في المكان أعلاه")}
      ${yn("plUrgent", "تحتاج متطوعين بشكل عاجل", L.urgent)}
      <div class="grid grid-2">${fld("plDis", "هل التطوع مناسب لذوي الإعاقة؟", sel("plDis", O.disability, L.disability))}${fld("plDisT", "أي أنواع الإعاقة؟ (إذا كان مناسبا لبعضهم)", inp("plDisT", L.disabilityTypes))}</div>
      <div class="grid grid-2">${fld("plLang", "اللغة المطلوبة", inp("plLang", L.languages))}${fld("plInt", "هل تحتاج مقابلة شخصية؟", sel("plInt", O.interview, L.interview))}</div>
      ${fld("plReq", "متطلبات إضافية من المتطوع", `<textarea class="textarea" id="plReq">${esc(L.extraReqs)}</textarea>`)}
      <div class="grid grid-2">${fld("plWait", "كم مقعدا في قائمة الانتظار؟", inp("plWait", L.waitlist, 'inputmode="numeric" dir="ltr"'))}</div>
    </div></div>`;
  }

  function audienceHtml() {
    const A = audDef(), by = {}; (P.audience || []).forEach((x) => (by[x.cat] = x));
    return `<div class="field" data-f="pjAud"><span class="field-label">تصنيف البرنامج (الفئات المستفيدة)</span><p class="hint" style="margin:0 0 8px">اختر فئة أو أكثر، وحدد لكل فئة حجم المبادرة${Object.values(A).some((a) => a.genders.length) ? " والجنس" : ""}.</p><div class="aud-list">
      ${Object.keys(A).map((k) => { const a = A[k], x = by[k]; return `<div class="aud-row${x ? " on" : ""}" data-cat="${k}">
        <label class="toggle"><span class="t">${esc(a.name)}</span><input type="checkbox" data-aud="on" ${x ? "checked" : ""}><span class="sw" aria-hidden="true"></span></label>
        <div class="aud-opts" ${x ? "" : "hidden"}>
          <div class="seg aud-size" role="radiogroup" aria-label="حجم المبادرة">${[["صغرى", sapling], ["كبرى", tree]].map(([v, svg]) => `<label class="${x && x.size === v ? "checked" : ""}"><input type="radio" name="aud_s_${k}" value="${v}" ${x && x.size === v ? "checked" : ""}><span class="aud-ic" aria-hidden="true">${svg}</span>${v}</label>`).join("")}</div>
          ${a.genders.length ? segH("aud_g_" + k, a.genders, x ? x.gender : "") : ""}
        </div></div>`; }).join("")}
    </div></div>`;
  }
  function projectCards() {
    const G = P.geo || {}, progs = (PJ.g && PJ.g.gherasPrograms) || PJ.gherasPrograms || [];
    return {
      basics: `${fld("pjProg", "برنامج غراس", `<select class="select" id="pjProg"><option value="">اختر</option>${progs.map((x) => `<option ${P.gherasProgram === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`, "يحدد توزيع المكافآت على البرامج في المسير")}
        ${rqSec("problemGoal", rqF("المشكلة التي يعالجها المشروع", rqT("problem", "ما المشكلة أو الاحتياج؟")) + rqF("الهدف", rqT("goal", "ماذا يحقق المشروع؟")), "", true)}`,
      times: `<div class="card"><h2 class="card-title">المكان وساعات الأيام</h2><div class="grid">
        ${fld("pLoc", "المكان", inp("pLoc", P.location, 'placeholder="مثل: مدارس المجد، حي نمار، الرياض"'))}
        <div class="grid grid-2">${fld("pStart", "تاريخ البداية", inp("pStart", P.startDate, 'type="date"'))}${fld("pEnd", "تاريخ النهاية", inp("pEnd", P.endDate, 'type="date"'))}</div>
        <div class="field"><span class="field-label">أيام الدوام وساعات كل يوم</span><p class="hint" style="margin:0 0 8px">مثل: الأحد إلى الثلاثاء ٤ ساعات، والأربعاء ٨. الساعات تحتسب من الموعد لا من وقت الوصول.</p><div class="sched" id="pSched">${schedRows()}</div></div>
        <div id="pSchedSum"></div>
        <div class="field"><span class="field-label">جنس المتطوعين</span>${segH("pGender", ["الكل", "رجال", "نساء"], P.gender)}<p class="hint">من يُقبل تسجيله متطوعا في المشروع.</p></div>
      </div></div>`,
      roles: `<div class="card"><h2 class="card-title">الأدوار</h2><p class="hint" style="margin:-10px 0 14px">يرى المتطوع دوره ومهامه وساعاته وتكاليفه قبل أن يلتزم، وتنتقل كلها إلى ميثاقه المعتمد. النقل والإعاشة من سياسة الجمعية في الإعدادات.</p>
        <div class="rep" id="roleList"></div><button class="btn btn-line btn-sm btn-icon" type="button" id="roleAdd" style="margin-top:12px">${ic.plus}إضافة دور</button>
        ${volQsHtml()}</div>`,
      attend: `<div class="card"><h2 class="card-title">الحضور</h2><div class="grid">
        <p class="hint" style="margin:0">يحضّر المتطوع بنفسه من رابطه داخل هذا النطاق فقط، من ${toAr(20)} دقيقة قبل الموعد إلى ${toAr(10)} دقائق بعده.</p>
        <div class="field" data-f="geo"><label for="geoUrl">الصق الموقع من رابط Google</label><div class="rep-line"><input class="input" id="geoUrl" dir="ltr" placeholder="https://maps.app.goo.gl/…" style="flex:1"><button class="btn btn-line btn-sm" type="button" id="geoRead">قراءة الرابط</button></div>
          <p class="hint">من خرائط Google: اضغط على الموقع ثم «مشاركة» ← «نسخ الرابط»، والصقه هنا.</p></div>
        <div class="row-actions"><button class="btn btn-line btn-sm" type="button" id="geoHere">استخدم موقعي الحالي</button><a class="btn btn-ghost btn-sm" id="geoMap" target="_blank" rel="noopener" ${G.lat ? `href="https://www.google.com/maps?q=${esc(G.lat)},${esc(G.lng)}"` : "hidden"}>عرض على الخريطة</a></div>
        <p class="hint" id="geoShow" style="margin:0">${geoText()}</p>
        <div class="grid grid-2">${fld("geoLabel", "وصف الموقع", inp("geoLabel", G.label, 'placeholder="مثل: مدارس المجد، حي نمار، الرياض — البوابة الشمالية"'))}${fld("geoRad", "نصف قطر النطاق (متر)", inp("geoRad", G.radius, 'inputmode="numeric" dir="ltr" data-int="1"'))}</div>
        <label class="toggle"><span class="t">تأكيد منتصف الدوام<small>يصل المتطوع تنبيه في منتصف الدوام ليؤكد وجوده داخل النطاق</small></span><input type="checkbox" id="pjMid" ${P.midCheck ? "checked" : ""}><span class="sw" aria-hidden="true"></span></label>
      </div></div>`
    };
  }
  function geoText() { const G = P.geo || {}; return G.lat ? `<span style="color:var(--green)">✓ حُدد الموقع</span> <bdi dir="ltr">${esc(G.lat)}, ${esc(G.lng)}</bdi>` : "لم يُحدد موقع الحضور بعد."; }
  // إحداثيات من رابط خرائط Google أو نص «خط العرض، خط الطول»
  function geoParse(t) {
    t = String(t || ""); try { t = decodeURIComponent(t); } catch (e) { /* كما هو */ }
    const pats = [/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/, /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/, /[?&](?:q|ll|query|destination|center)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/, /\/search\/(-?\d{1,2}\.\d+),\s*\+?(-?\d{1,3}\.\d+)/, /^\s*(-?\d{1,2}\.\d+)\s*[,،]\s*(-?\d{1,3}\.\d+)\s*$/];
    for (const re of pats) { const m = t.match(re); if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180) return { lat: (+m[1]).toFixed(6), lng: (+m[2]).toFixed(6) }; }
    return null;
  }
  function setGeo(g, msg) { readEditor(); P.geo = Object.assign({}, P.geo || {}, { lat: String(g.lat), lng: String(g.lng) }); $("#geoShow").innerHTML = geoText(); geoLink(); const f = $('[data-f="geo"] .input'); if (f) f.classList.remove("bad"); if (msg) K.toast(msg); }
  async function geoFromUrl() {
    const el = $("#geoUrl"), t = el.value.trim(); if (!t) { K.toast("الصق رابط الموقع أولا"); el.focus(); return; }
    const g = geoParse(t); if (g) { setGeo(g, "حُدد الموقع من الرابط"); el.value = ""; return; }
    if (!/^https?:\/\//i.test(t)) { K.toast("الرابط غير صحيح، انسخه من خرائط Google"); return; }
    const b = $("#geoRead"); b.disabled = true; b.textContent = "جار القراءة…";
    try { const r = await call("geoResolve", { url: t }); setGeo(r, "حُدد الموقع من الرابط"); el.value = ""; }
    catch (e) { K.toast(e.message || "تعذر قراءة الرابط", 4200); }
    finally { b.disabled = false; b.textContent = "قراءة الرابط"; }
  }
  // ما ينقص في المشروع (نفس شروط طلب التنفيذ في الخادم)
  function projectMissing() {
    const m = [], L = P.platform || {}, A = audDef();
    const need = (ok, label, id) => { if (!ok) m.push([label, id]); };
    need(P.name, "اسم المشروع", "pName"); need(P.desc, "الوصف", "pDesc"); need(P.image, "شعار البرنامج", "pImgBox");
    need(P.gherasProgram, "برنامج غراس", "pjProg");
    need(P.location, "المكان", "pLoc"); need(P.startDate && P.endDate, "التاريخ", "pStart"); need((P.schedule || []).length, "أيام الدوام", "pSched");
    need(schedSessions().length, "أيام دوام بين التاريخين", "pSched");
    need((P.roles || []).filter((r) => r.title).length, "دور واحد على الأقل", "roleList");
    (P.roles || []).forEach((r, i) => need(r.title && wholeNum(r.count) >= 1 && String(r.tasks || "").length >= 10, "بيانات الدور " + toAr(i + 1), "roleList"));
    need(P.geo && P.geo.lat, "موقع الحضور", "geoUrl");
    (P.schedule || []).forEach((x) => { if (Number(x.hours) > T.LIMITS.day) m.push(["ساعات يوم " + T.DAYS[x.day] + " تتجاوز " + toAr(T.LIMITS.day) + " ساعات", "pSched"]); });
    [["coordinator", "منسق الفرصة", "plCoord"], ["coordinatorPhone", "جوال المنسق", "plCoordPh"], ["level", "مستوى التطوع", "plLevel"], ["volunteerType", "من يناسبه التطوع", "plVType"],
      ["ageFrom", "أصغر عمر للمتطوع", "plAgeFrom"], ["ageTo", "أكبر عمر للمتطوع", "plAgeTo"], ["disability", "مناسبة لذوي الإعاقة", "plDis"], ["languages", "اللغة المطلوبة", "plLang"],
      ["interview", "المقابلة الشخصية", "plInt"], ["extraReqs", "المتطلبات الإضافية", "plReq"]]
      .forEach(([k, label, id]) => need(String(L[k] || "").trim(), label, id));
    if (L.ageFrom && Number(L.ageFrom) < 15) m.push(["أصغر عمر للمتطوع لا يقل عن ١٥ سنة", "plAgeFrom"]);
    return m.concat(requestMissing());
  }
  async function saveProject(draftOk) {
    readEditor();
    if (!P.name) { K.toast("اكتب اسم المشروع"); $("#pName").focus(); return; }
    for (let i = 0; i < P.roles.length; i++) if (!P.roles[i]._done && (P.roles[i].title || P.roles[i].count || P.roles[i].tasks) && !checkRole(i, true)) return;
    $$("#view .bad").forEach((el) => el.classList.remove("bad"));
    const miss = projectMissing();
    if (miss.length && draftOk !== true) {
      miss.forEach(([, id]) => { if (id === "roleList") return; const el = $("#" + id) || $(`[data-f="${id}"]`); if (!el) return; const box = el.closest(".field") || el; (box.matches(".input,.select,.textarea,.seg") ? [box] : $$(".input,.select,.textarea,.seg", box)).forEach((x) => x.classList.add("bad")); });
      modal("المشروع غير مكتمل", `<p style="margin:0 0 10px">يلزم إكمال جميع بيانات المشروع قبل طلب تنفيذه. ينقص:</p><ul class="miss-list">${miss.map(([t]) => `<li>${esc(t)}</li>`).join("")}</ul><p class="hint">ميّزنا الحقول الناقصة باللون الأحمر.</p>`,
        `<button class="btn btn-primary" type="button" id="missGo">أكمل البيانات</button><span class="grow"></span><button class="btn btn-ghost" type="button" id="missDraft">احفظه مسودة</button>`);
      $("#missGo").onclick = () => { closeModal(); const el = $("#" + miss[0][1]) || $(`[data-f="${miss[0][1]}"]`); if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); if (el.focus) setTimeout(() => el.focus({ preventScroll: true }), 300); } };
      $("#missDraft").onclick = () => { closeModal(); saveProject(true); };
      return;
    }
    P.extras = P.extras.filter((x) => x.k);
    const badQ = P.questions.find((q) => !q.label || (["choice", "multi"].includes(q.type) && !(q.options || []).length));
    if (badQ) { K.toast(badQ.label ? `أضف خيارات للسؤال: ${badQ.label}` : "في سؤال بلا نص"); return; }
    const b = $("#dockSave"); b.disabled = true; b.textContent = "جار الحفظ…";
    try {
      const out = Object.assign({}, P); ["seatsLeft", "used", "inviteLink"].forEach((k) => delete out[k]);
      if (out.geo && out.geo.lat === "") out.geo = null;
      out.roles = (out.roles || []).filter((r) => r.title || r.count || r.tasks).map((r) => { const o = Object.assign({}, r); o.dates = roleDays(r).map((x) => x.date); delete o._done; delete o._all; delete o.hourRate; return o; }); // دور فارغ لا يُرسل
      out.employerSig = true;
      if (out.request) out.request = Object.assign({}, out.request, Object.fromEntries(Object.keys(RQ_ROWS).map((k) => [k, (out.request[k] || []).filter((r) => Object.values(r).some((v) => String(v || "").trim()))])));
      const r = await call("projectSave", { project: out });
      K.toast(r.limited ? "حُفظ النطاق وتأكيد المنتصف (باقي الحقول بعد التعميد عبر الإدارة)" : "حُفظ المشروع");
      $("#dock").hidden = true;
      (PJ.saved || ((id) => ADM.open.project(id)))(r.id);
    } catch (e) { K.toast(e.message, 4200); }
    finally { b.disabled = false; b.textContent = "حفظ"; }
  }
  const fld = (id, label, html, hint) => `<div class="field"><label for="${id}">${label}</label>${html}${hint ? `<p class="hint">${hint}</p>` : ""}</div>`;
  const inp = (id, v, a) => `<input class="input" id="${id}" value="${esc(v || "")}" ${a || ""}>`;
  const segH = (name, opts, val, multi) => `<div class="seg" role="${multi ? "group" : "radiogroup"}">${opts.map((o) => { const on = multi ? (val || []).includes(o) : val === o; return `<label class="${on ? "checked" : ""}"><input type="${multi ? "checkbox" : "radio"}" name="${name}" value="${esc(o)}" ${on ? "checked" : ""}>${esc(o)}</label>`; }).join("")}</div>`;
  function drawEditor() {
    const g = P.kind === "general", pj = P.kind === "project", PC = pj ? projectCards() : null;
    const states = g ? ["مفتوح", "مغلق"] : ["مفتوح", "مغلق", "مؤرشف"];
    $("#view").innerHTML = `<div class="wrap step">
      <div class="step-hero"><div><p class="eyebrow">${pj ? "المشاريع" : "البرامج"}</p><h1>${P.id ? esc(P.name) : pj ? "مشروع جديد" : "برنامج جديد"}</h1><p class="lead">${g ? "إعدادات التطوع العام وأسئلته وميثاقه" : pj ? "بيانات المشروع وأدواره وساعات أيامه، ثم اطلب تنفيذه" : "كل ما يحتاجه المتطوع عن البرنامج، وما يظهر في ميثاقه"}</p></div></div>
      <div class="band" aria-hidden="true"></div>
      ${g ? "" : `<div class="rules-box"><h3>قبل ما تنشئ ${pj ? "المشروع" : "البرنامج"}: شروط منصة العمل التطوعي</h3><ul>
        <li>لا تقبل المنصة أكثر من <b>${toAr(T.LIMITS.day)} ساعات في اليوم للبرنامج الواحد</b>، وتدخل فيها المهام الطارئة والساعات الإضافية، ولا يقبل المسير إضافة تتجاوزها. أما مجموع المتطوع في برامج غراس كلها في اليوم فقد يتجاوز ${toAr(T.LIMITS.day)}.</li>
        <li>يُشترط أن يكون كل متطوع <b>مسجلا في المنصة</b>، ويرفع إثبات ذلك عند تسجيله. ويُقبل <b>موظفو الجهات الحكومية</b> بحد ${toAr(T.LIMITS.govMonth)} ساعة في الشهر في مشاريع غراس كلها.</li>
        <li>أكمل <b>جميع بيانات ${pj ? "المشروع" : "البرنامج"}</b> في كل الأقسام${pj ? " قبل طلب التنفيذ، وما لا ينطبق على مشروعك علّمه «لا ينطبق»" : ""}.</li></ul></div>`}
      ${pj && P.returnNote ? `<div class="note-box"><strong>ملاحظة الإدارة عند الإعادة</strong>${esc(P.returnNote)}</div>` : ""}
      <div class="card"><h2 class="card-title">الأساسيات</h2><div class="grid">
        ${fld("pName", pj ? "اسم المشروع" : "اسم البرنامج", inp("pName", P.name))}
        ${fld("pDesc", "وصف مختصر", `<textarea class="textarea" id="pDesc">${esc(P.desc)}</textarea>`)}
        <div class="field" data-f="pImgBox"><span class="field-label">${g ? "الصورة" : "شعار البرنامج"}</span><div class="img-pick"><span class="prog-img" id="pImgBox">${P.image ? `<img src="${esc(P.image)}" alt="">` : g ? sapling : tree}</span><div class="row-actions"><label class="btn btn-line btn-sm">${g ? "اختر صورة" : "اختر الشعار"}<input type="file" id="pImg" accept="image/*" hidden></label>${P.image ? '<button class="btn btn-ghost btn-sm" type="button" id="pImgRm">إزالة</button>' : ""}</div></div></div>
        ${pj ? PC.basics : `<div class="field"><span class="field-label">التسجيل</span>${segH("pState", states, P.state)}<p class="hint">«مغلق» يخفيه عن المتطوعين مؤقتا، و«مؤرشف» ينقله لآخر القائمة.</p></div>`}
      </div></div>
      ${pj ? PC.times + '<div id="rqWrap"></div>' + PC.roles + PC.attend : `<div class="card"><h2 class="card-title">المكان والمواعيد</h2><div class="grid">
        ${fld("pLoc", "المكان", inp("pLoc", P.location))}
        <div class="grid grid-2">${fld("pStart", "تاريخ البداية", inp("pStart", P.startDate, 'type="date"'))}${fld("pEnd", "تاريخ النهاية", inp("pEnd", P.endDate, 'type="date"'))}</div>
        <div class="field"><span class="field-label">الأيام</span>${segH("pDays", T.DAYS, P.days, true)}</div>
        <div class="grid grid-2">${fld("pFrom", "الوقت من", inp("pFrom", P.timeFrom, 'type="time"'))}${fld("pTo", "إلى", inp("pTo", P.timeTo, 'type="time"'))}</div>
        <div class="grid grid-2">${fld("pHours", "عدد الساعات التطوعية", inp("pHours", P.hours, 'inputmode="numeric" dir="ltr"'))}${fld("pSeats", "عدد المقاعد", inp("pSeats", P.seats, 'inputmode="numeric" dir="ltr"'), "اتركه فارغا إذا ما فيه حد. يقفل التسجيل تلقائيا إذا اكتمل.")}</div>
        <div class="field"><span class="field-label">جنس المتطوعين</span>${segH("pGender", ["الكل", "رجال", "نساء"], P.gender)}</div>
        ${g ? "" : `<div id="pSplit"></div>`}
      </div></div>`}
      ${g || pj ? "" : platformCard()}
      <div class="card"><h2 class="card-title">تفاصيل إضافية</h2><p class="hint" style="margin:-10px 0 14px">أي بند تبيه يظهر للمتطوع، مثل المهام أو المتطلبات أو الزي. ويصير له مكان في الميثاق باسمه.</p>
        <div class="rep" id="exList"></div><button class="btn btn-line btn-sm btn-icon" type="button" id="exAdd" style="margin-top:12px">${ic.plus}إضافة بند</button></div>
      <div class="card"><h2 class="card-title">أسئلة التسجيل</h2><p class="hint" style="margin:-10px 0 14px">تظهر للمتطوع بعد ما يختار ${g ? "التطوع العام" : "البرنامج"}، وكل جواب له عمود في ورقة البرنامج.</p>
        <div class="rep" id="qList"></div><button class="btn btn-line btn-sm btn-icon" type="button" id="qAdd" style="margin-top:12px">${ic.plus}إضافة سؤال</button></div>
      ${pj ? "" : `<div class="card"><h2 class="card-title">الميثاق</h2><div class="grid">
        <div class="note-box" style="margin:0"><strong>توقيع صاحب العمل إلزامي لغير السعوديين</strong>يكتب المتطوع غير السعودي جوال صاحب العمل، ويصله رابط عبر الواتساب ليوقّع الميثاق إلكترونيا قبل اعتماد التسجيل.</div>
        ${fld("pCharter", "ميثاق من مكتبة المواثيق", `<select class="select" id="pCharter"><option value="">— الميثاق الافتراضي</option>${(D.charters || []).map((c) => `<option value="${esc(c.id)}" ${P.charterId === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>`, "تكتب المواثيق وتعدّلها من «الإعدادات الرئيسية ← المواثيق».")}
        <div><p class="field-label" style="margin:0 0 8px">الأماكن اللي تكتبها في القالب <small class="hint" style="display:inline">اضغط للنسخ</small></p>${phChips()}</div>
        ${P.id ? '<div><button class="btn btn-line btn-icon" type="button" id="tplPrev">' + ic.doc + "معاينة الميثاق ببيانات تجريبية</button></div>" : ""}
      </div></div>`}</div>`;
    drawExtras(); drawQs(); drawSplit();
    if (pj) {
      drawRequest(); bindRequest(); drawRoles(); drawSched();
      $("#roleAdd").onclick = () => {
        readEditor();
        const open = P.roles.findIndex((r) => !r._done);
        if (open >= 0 && !checkRole(open, true)) return; // أكمل الدور المفتوح أولا
        if (open >= 0) P.roles[open]._done = true;
        P.roles.push(ROLE_DEF()); drawRoles(); seatsSync(); tasksSync(); $$("#roleList .role-item:last-child input")[0].focus();
      };
      // الأعداد أرقام صحيحة فقط، وحساب الساعات والتكلفة مباشرة
      $("#roleList").addEventListener("input", (e) => {
        const t = e.target;
        if (t.dataset.int) t.value = T.toEn(t.value).replace(/\D/g, "").slice(0, 5);
        if (t.classList.contains("bad") && t.value.trim()) t.classList.remove("bad");
        readEditor(); roleEst(+t.dataset.i); if (t.dataset.rl === "count") seatsSync(); if (t.dataset.rl === "title" || t.dataset.rl === "tasks") tasksSync();
      });
      $("#roleList").addEventListener("change", (e) => {
        readEditor();
        if (e.target.dataset.rldate != null) { const i = +e.target.dataset.rldate, r = P.roles[i]; const n = roleDays(r).length; e.target.closest(".dp-day").classList.toggle("on", e.target.checked); const lab = $(`#rld${i} .field-label small`); if (lab) lab.textContent = `${toAr(n)} من ${dayWord(schedDates().length)}`; }
        roleEst(+(e.target.dataset.i || e.target.dataset.rldate));
      });
      $("#geoRad").addEventListener("input", (e) => (e.target.value = T.toEn(e.target.value).replace(/\D/g, "").slice(0, 5)));
      $$(".aud-row").forEach((row) => row.addEventListener("change", (e) => {
        if (e.target.dataset.aud === "on") { row.classList.toggle("on", e.target.checked); $(".aud-opts", row).hidden = !e.target.checked; }
        readEditor(); $$('[data-f="pjAud"] .bad').forEach((x) => x.classList.remove("bad"));
      }));
      $("#pSched").addEventListener("change", (e) => {
        const row = e.target.closest(".sched-row");
        if (row && e.target.dataset.sd === "on") { row.classList.toggle("on", e.target.checked); $$("input[data-sd]:not([data-sd=on])", row).forEach((i) => (i.disabled = !e.target.checked)); if (e.target.checked && !$('[data-sd="hours"]', row).value) $('[data-sd="hours"]', row).value = "4"; }
        readEditor(); drawSched(); drawRoles();
      });
      $("#pSched").addEventListener("input", () => { readEditor(); drawSched(); });
      $("#pSched").addEventListener("focusout", () => { readEditor(); drawRoles(); });
      ["pStart", "pEnd"].forEach((id) => $("#" + id).addEventListener("change", () => { readEditor(); drawSched(); drawRoles(); const gg = $("#rqGantt"); if (gg) gg.innerHTML = ganttHtml(); }));
      $("#geoHere").onclick = () => {
        if (!navigator.geolocation) { K.toast("المتصفح لا يدعم تحديد الموقع"); return; }
        navigator.geolocation.getCurrentPosition((pos) => setGeo({ lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6) }, "أُخذ موقعك الحالي (دقة " + toAr(Math.round(pos.coords.accuracy)) + " متر)"),
          () => K.toast("تعذر تحديد الموقع، اسمح للمتصفح بالوصول للموقع"), { enableHighAccuracy: true, timeout: 15000 });
      };
      $("#geoRead").onclick = geoFromUrl;
      $("#geoUrl").addEventListener("paste", () => setTimeout(geoFromUrl, 0));
      $("#geoUrl").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); geoFromUrl(); } });
    }
    ["pFrom", "pTo", "pHours", "pSeats", "pStart", "pEnd"].forEach((id) => $("#" + id) && $("#" + id).addEventListener("input", () => { readEditor(); drawSplit(); }));
    $$('input[name="pDays"]').forEach((i) => i.addEventListener("change", () => { readEditor(); drawSplit(); }));
    if ($("#plMain")) $("#plMain").onchange = () => { readEditor(); P.platform.subField = ""; $("#plSub").innerHTML = subOpts(); };
    $("#pImg").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; P.image = await T.compressImage(f, 640, 0.8, 45000); readEditor(); drawEditor(); };
    if ($("#pImgRm")) $("#pImgRm").onclick = () => { readEditor(); P.image = ""; drawEditor(); };
    $("#exAdd").onclick = () => { readEditor(); P.extras.push({ k: "", v: "" }); drawExtras(); $$("#exList .rep-item:last-child input")[0].focus(); };
    $("#qAdd").onclick = () => { readEditor(); P.questions.push({ id: "q" + Math.random().toString(36).slice(2, 7), label: "", type: "text", required: false, options: [] }); drawQs(); $$("#qList .rep-item:last-child input")[0].focus(); };
    if ($("#tplPrev")) $("#tplPrev").onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true;
      try { const f = await call("previewTemplate", { programId: P.id }); const u = URL.createObjectURL(T.b64ToBlob(f.b64, f.mime)); modal("معاينة الميثاق", `<iframe class="pdf-frame" src="${u}" title="معاينة"></iframe>`, `<span class="grow"></span><a class="btn btn-primary btn-icon" href="${u}" download="${esc(f.name)}">${ic.down}تنزيل</a>`, { wide: true }); }
      catch (x) { K.toast(x.message); } finally { b.disabled = false; }
    };
    $$("#view .ph").forEach((b) => b.onclick = () => { const t = b.textContent; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => K.toast("نُسخ " + t)).catch(() => K.toast(t)); });
    K.bindChoices($("#view"));
  }
  function geoLink() { const a = $("#geoMap"); if (!a) return; const G = P.geo || {}; a.hidden = !G.lat; if (G.lat) a.href = `https://www.google.com/maps?q=${G.lat},${G.lng}`; }
  function drawSplit() {
    const box = $("#pSplit"); if (!box) return;
    const sp = T.splitPeriods(P);
    if (!sp.daily) { box.innerHTML = `<p class="hint">حدد الوقت من وإلى، ونتحقق من حد المنصة اليومي (${toAr(sp.limit)} ساعات).</p>`; return; }
    const hrs = (n) => toAr(Math.round(n * 10) / 10);
    let h = sp.over
      ? `<div class="split-alert"><strong>الوقت اليومي ${hrs(sp.daily)} ساعات، يتجاوز حد المنصة (${toAr(sp.limit)} ساعات)</strong><span>يُقسم تلقائيا في واجهة منصة التطوع إلى ${nPeriods(sp.n)}:</span><ul>${sp.periods.map((x) => `<li>${x.name}: ${T.programTime({ timeFrom: x.from, timeTo: x.to })} (${hrs(x.daily)} ساعات يوميا)</li>`).join("")}</ul></div>`
      : `<p class="hint" style="color:var(--green)">الوقت اليومي ${hrs(sp.daily)} ساعات، ضمن حد المنصة (${toAr(sp.limit)} ساعات).</p>`;
    if (sp.monthOver) h += `<div class="split-alert"><strong>تجاوز الحد الشهري للشراكة الحكومية</strong><span>أكثر شهر فيه ${hrs(sp.monthMax)} ساعة للمتطوع، والحد ${toAr(T.LIMITS.govMonth)} ساعة. قلّل الأيام أو قسّم البرنامج.</span></div>`;
    box.innerHTML = h;
  }
  const subOpts = () => `<option value="">اختر</option>` + ((T.FIELDS[P.platform.mainField] || []).map((x) => `<option ${P.platform.subField === x ? "selected" : ""}>${esc(x)}</option>`).join(""));
  function platformCard() {
    const L = P.platform, O = T.PLATFORM_OPTS, pj = P.kind === "project";
    const sel = (id, opts, v) => `<select class="select" id="${id}"><option value="">اختر</option>${opts.map((o) => `<option ${v === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
    const ta = (id, v, ph) => `<textarea class="textarea" id="${id}" placeholder="${esc(ph || "")}">${esc(v)}</textarea>`;
    const yn = (id, label, v, hint) => `<label class="toggle"><span class="t">${label}${hint ? `<small>${hint}</small>` : ""}</span><input type="checkbox" id="${id}" ${v ? "checked" : ""}><span class="sw" aria-hidden="true"></span></label>`;
    return `<div class="card"><h2 class="card-title">بيانات منصة العمل التطوعي</h2><p class="hint" style="margin:-10px 0 14px">نفس حقول نموذج «إنشاء فرصة تطوعية» في المنصة. الاسم والوصف والمواعيد والمقاعد والفئة تؤخذ من أعلاه.</p><div class="grid">
      <h3 class="sec-title">معلومات الفرصة</h3>
      <div class="grid grid-2">${fld("plMain", "مجال التطوع الرئيسي", sel("plMain", Object.keys(T.FIELDS), L.mainField))}${fld("plSub", "مجال التطوع الفرعي", `<select class="select" id="plSub">${subOpts()}</select>`)}</div>
      <div class="grid grid-3">${pj ? fld("plValue", "القيمة التقديرية لكل ساعة (ريال)", inp("plValue", hourValueOf(L.level), 'dir="ltr" readonly tabindex="-1"'), "تلقائية حسب مستوى التطوع من الإعدادات، لقياس الأثر الاقتصادي، وليست مبلغا يُدفع للمتطوع") : fld("plValue", "القيمة التقديرية لكل ساعة (ريال)", inp("plValue", L.hourValue, 'inputmode="numeric" dir="ltr"'), "لقياس الأثر الاقتصادي، وليست مبلغا يُدفع للمتطوع")}${fld("plCoord", "المنسق", inp("plCoord", L.coordinator))}${fld("plCoordPh", "جوال المنسق", inp("plCoordPh", L.coordinatorPhone, 'inputmode="tel" dir="ltr" placeholder="05xxxxxxxx"'))}</div>
      ${fld("plOrgB", "الفوائد العائدة على الجهة", ta("plOrgB", L.orgBenefits, "مثال: تنفيذ أنشطة البرنامج للأطفال بجودة أعلى، وتوسيع عدد المستفيدين، وبناء قاعدة متطوعين مؤهلين للاستعانة بهم في البرامج القادمة، وتعزيز حضور الجمعية في الحي."))}
      <h3 class="sec-title">خصائص الفرصة</h3>
      <div class="grid grid-2">${fld("plLevel", "مستوى التطوع", sel("plLevel", O.level, L.level), "عام: بلا خبرة — مهاري: مهارات محددة — احترافي: خبرات أو مؤهلات متقدمة")}${fld("plPart", "نوع المشاركة", sel("plPart", O.participation, L.participation))}</div>
      ${yn("plUrgent", "الفرصة عاجلة", L.urgent, "تحتاج متطوعين بشكل عاجل وسريع")}
      ${yn("plRemote", "الفرصة متاحة عن بعد", L.remote, "إذا كانت تتطلب الحضور اتركه مغلقا، ويُستخدم المكان أعلاه")}
      ${yn("plPubNow", "النشر في المنصة مباشرة بعد قبولها", L.publishNow)}
      ${fld("plPubDate", "تاريخ النشر (إذا لم يكن مباشرة)", inp("plPubDate", L.publishDate, 'type="date"'))}
      <h3 class="sec-title">خصائص المتطوع المستهدف</h3>
      <div class="grid grid-3">${fld("plVType", "نوع المتطوعين", sel("plVType", O.volunteerType, L.volunteerType))}${fld("plAgeFrom", "العمر من", inp("plAgeFrom", L.ageFrom, 'inputmode="numeric" dir="ltr"'))}${fld("plAgeTo", "العمر إلى", inp("plAgeTo", L.ageTo, 'inputmode="numeric" dir="ltr"'))}</div>
      <div class="grid grid-2">${fld("plDis", "مناسبة لذوي الإعاقة", sel("plDis", O.disability, L.disability))}${fld("plDisT", "أنواع الإعاقة المسموحة (إذا لبعضهم)", inp("plDisT", L.disabilityTypes))}</div>
      <h3 class="sec-title">المؤهلات والمتطلبات</h3>
      ${pj ? `<div class="field"><label for="plTasks">مهام المتطوع</label>${ta("plTasks", L.tasks, "تُولّد تلقائيا من الأدوار ومهامها")}<div class="row-actions" style="margin-top:8px"><button class="btn btn-line btn-sm" type="button" id="plTasksGen">توليد من الأدوار</button></div><p class="hint">تُصاغ تلقائيا من الأدوار المضافة أعلاه ومهامها، ويمكنك تعديلها.</p></div>` : fld("plTasks", "مهام المتطوع", ta("plTasks", L.tasks, "الأعمال والمسؤوليات التي سيقوم بها المتطوع"))}
      <div class="grid grid-2">${fld("plLang", "اللغة المطلوبة", inp("plLang", L.languages))}${fld("plInt", "مقابلة شخصية", sel("plInt", O.interview, L.interview))}</div>
      ${fld("plReq", "متطلبات إضافية من المتطوع", ta("plReq", L.extraReqs))}
      <h3 class="sec-title">محتوى الفرصة والدعم</h3>
      ${fld("plVolB", "الفوائد العائدة على المتطوع", ta("plVolB", L.volBenefits))}
      ${fld("plSupport", "الدعم المقدم من الجهة للمتطوع", ta("plSupport", L.support))}
      <h3 class="sec-title">الفترة</h3>
      <div class="grid grid-${pj ? 3 : 2}">${fld("plSup", `مشرف الفترة${pj ? ' <small style="color:var(--muted);font-weight:400">مدير المشروع</small>' : ""}`, inp("plSup", L.supervisor))}${pj ? fld("plSeats", "عدد المقاعد", inp("plSeats", toAr(seatsOf()), 'readonly tabindex="-1" dir="ltr"'), "مجموع أعداد الأدوار أعلاه") : ""}${fld("plWait", "عدد مقاعد قائمة الانتظار", inp("plWait", L.waitlist, 'inputmode="numeric" dir="ltr"'))}</div>
      <h3 class="sec-title">المرفقات</h3>
      ${fld("plVideo", "رابط الفيديو (اختياري)", inp("plVideo", L.videoUrl, 'dir="ltr" placeholder="https://youtube.com/…"'), "يقابل خانة «رابط الفيديو» في قسم المرفقات بنموذج إنشاء الفرصة في المنصة: فيديو تعريفي قصير بالفرصة أو بالبرنامج يظهر للمتطوعين في صفحتها. اتركه فارغا إن لم يتوفر.")}
    </div></div>`;
  }
  // القيمة التقديرية للساعة حسب مستوى التطوع (من الإعدادات)
  function hourValueOf(level) { const v = (policy().hourValue || {})[level || "عام"]; return v !== "" && v != null ? toAr(v) : ""; }
  function hourValueSync() { const el = $("#plValue"); if (el && P.kind === "project") { el.value = hourValueOf(P.platform.level); el.placeholder = el.value ? "" : "تُحدد من الإعدادات"; } }
  function roleEst(i) {
    const el = $(`[data-est="${i}"]`), r = P.roles[i]; if (!el || !r) return;
    el.textContent = roleEstText(roleCost(r));
  }
  function phChips() {
    const groups = T.PLACEHOLDERS.slice();
    const ex = (P.extras || []).filter((x) => x.k).map((x) => T.phKey(x.k));
    if (ex.length) groups.splice(2, 0, ["تفاصيلك الإضافية", ex]);
    return groups.map(([g, ks]) => `<div class="ph-group"><h5>${g}</h5><div class="chips">${ks.map((k) => `<button type="button" class="ph ${T.IMAGE_KEYS.includes(k) ? "img" : ""}">{${esc(k)}}</button>`).join("")}</div></div>`).join("");
  }
  function drawExtras() {
    $("#exList").innerHTML = P.extras.map((x, i) => `<div class="rep-item"><div class="rep-line"><input class="input" data-ex="k" data-i="${i}" placeholder="اسم البند (مثل: المهام)" value="${esc(x.k)}" aria-label="اسم البند"><input class="input" data-ex="v" data-i="${i}" placeholder="القيمة" value="${esc(x.v)}" aria-label="القيمة"><button class="icon-btn" type="button" data-exrm="${i}" aria-label="حذف">${ic.trash}</button></div></div>`).join("") || '<p class="hint">لا توجد بنود</p>';
    $$("[data-exrm]").forEach((b) => b.onclick = () => { readEditor(); P.extras.splice(+b.dataset.exrm, 1); drawExtras(); });
  }
  function drawQs() {
    $("#qList").innerHTML = P.questions.map((q, i) => `<div class="rep-item"><div class="q-line">
        <input class="input" data-q="label" data-i="${i}" placeholder="نص السؤال" value="${esc(q.label)}" aria-label="نص السؤال">
        <select class="select" data-q="type" data-i="${i}" aria-label="نوع السؤال">${QTYPES.map(([v, t]) => `<option value="${v}" ${q.type === v ? "selected" : ""}>${t}</option>`).join("")}</select>
        <label class="toggle"><span class="t">إلزامي</span><input type="checkbox" data-q="required" data-i="${i}" ${q.required ? "checked" : ""}><span class="sw" aria-hidden="true"></span></label>
        <button class="icon-btn" type="button" data-qrm="${i}" aria-label="حذف السؤال">${ic.trash}</button></div>
        ${["choice", "multi"].includes(q.type) ? `<textarea class="textarea" data-q="options" data-i="${i}" placeholder="الخيارات، كل خيار في سطر" style="min-height:80px" aria-label="الخيارات">${esc((q.options || []).join("\n"))}</textarea>` : ""}</div>`).join("") || '<p class="hint">لا توجد أسئلة</p>';
    $$("[data-qrm]").forEach((b) => b.onclick = () => { readEditor(); P.questions.splice(+b.dataset.qrm, 1); drawQs(); });
    $$('#qList select[data-q="type"]').forEach((s) => s.onchange = () => { readEditor(); drawQs(); });
  }
  function readEditor() {
    const v = (id) => ($("#" + id) ? $("#" + id).value.trim() : "");
    if (P.kind === "project") {
      Object.assign(P, { name: v("pName"), desc: v("pDesc"), location: v("pLoc"), startDate: v("pStart"), endDate: v("pEnd"),
        gender: ($('input[name="pGender"]:checked') || {}).value || "الكل", employerSig: true,
        gherasProgram: v("pjProg"), midCheck: !!($("#pjMid") && $("#pjMid").checked),
        geo: { lat: (P.geo || {}).lat || "", lng: (P.geo || {}).lng || "", radius: T.toEn(v("geoRad")) || 150, label: v("geoLabel") } });
      if ($(".aud-row")) P.audience = $$(".aud-row").filter((row) => $('[data-aud="on"]', row).checked).map((row) => {
        const k = row.dataset.cat; return { cat: k, size: ($(`input[name="aud_s_${k}"]:checked`) || {}).value || "", gender: ($(`input[name="aud_g_${k}"]:checked`) || {}).value || "" };
      });
      P.schedule = $$("#pSched .sched-row").filter((r) => $('[data-sd="on"]', r).checked)
        .map((r) => ({ day: +r.dataset.day, from: $('[data-sd="from"]', r).value || "16:00", hours: T.toEn($('[data-sd="hours"]', r).value).replace(/[^\d.]/g, "") }));
      $$("[data-rl]").forEach((el) => { const r = P.roles[+el.dataset.i], k = el.dataset.rl; if (!r) return; r[k] = k === "childContact" ? el.checked : ["count", "days"].includes(k) ? T.toEn(el.value).replace(/\D/g, "") : ["transport", "meal"].includes(k) ? T.toEn(el.value).replace(/[^\d.]/g, "") : el.value.trim(); });
      const picks = {}; $$("[data-rldate]").forEach((el) => { const i = el.dataset.rldate; picks[i] = picks[i] || []; if (el.checked) picks[i].push(el.value); });
      // «كل الأيام» تبقى كذلك إذا تغيرت أيام المشروع، فالمقارنة بالأيام المعروضة لا بالجديدة
      Object.keys(picks).forEach((i) => { const r = P.roles[+i]; if (!r) return; r.dates = picks[i]; r._all = picks[i].length === $$(`[data-rldate="${i}"]`).length; });
      if ($("#plLevel")) {
        const num = (id) => T.toEn(v(id)).replace(/[^\d.]/g, ""), chk = (id) => !!($("#" + id) && $("#" + id).checked);
        Object.assign(P.platform, { coordinator: v("plCoord"), coordinatorPhone: T.toEn(v("plCoordPh")), level: v("plLevel"), volunteerType: v("plVType"), ageFrom: num("plAgeFrom"), ageTo: num("plAgeTo"),
          remote: chk("plRemote"), urgent: chk("plUrgent"), disability: v("plDis"), disabilityTypes: v("plDisT"), languages: v("plLang"), interview: v("plInt"), extraReqs: v("plReq"), waitlist: num("plWait") });
      }
      readRequest();
    } else Object.assign(P, {
      name: v("pName"), desc: v("pDesc"), location: v("pLoc"), startDate: v("pStart"), endDate: v("pEnd"),
      timeFrom: v("pFrom"), timeTo: v("pTo"), hours: T.toEn(v("pHours")).replace(/\D/g, ""), seats: T.toEn(v("pSeats")).replace(/\D/g, ""),
      state: ($('input[name="pState"]:checked') || {}).value || P.state,
      gender: ($('input[name="pGender"]:checked') || {}).value || "الكل",
      days: T.DAYS.filter((d) => $$('input[name="pDays"]:checked').some((i) => i.value === d)),
      employerSig: true
    });
    if (P.platform && $("#plMain") && P.kind !== "project") {
      const num = (id) => T.toEn(v(id)).replace(/[^\d.]/g, ""), chk = (id) => !!($("#" + id) && $("#" + id).checked);
      Object.assign(P.platform, {
        mainField: v("plMain"), subField: v("plSub"), hourValue: P.kind === "project" ? P.platform.hourValue : num("plValue"), coordinator: v("plCoord"), coordinatorPhone: T.toEn(v("plCoordPh")), orgBenefits: v("plOrgB"),
        level: v("plLevel"), participation: v("plPart"), urgent: chk("plUrgent"), remote: chk("plRemote"), publishNow: chk("plPubNow"), publishDate: v("plPubDate"),
        volunteerType: v("plVType"), ageFrom: num("plAgeFrom"), ageTo: num("plAgeTo"), disability: v("plDis"), disabilityTypes: v("plDisT"),
        tasks: v("plTasks"), languages: v("plLang"), interview: v("plInt"), extraReqs: v("plReq"), volBenefits: v("plVolB"), support: v("plSupport"),
        supervisor: v("plSup"), waitlist: num("plWait"), videoUrl: v("plVideo")
      });
    }
    $$("[data-ex]").forEach((el) => { P.extras[+el.dataset.i][el.dataset.ex] = el.value.trim(); });
    $$("[data-q]").forEach((el) => {
      const q = P.questions[+el.dataset.i], k = el.dataset.q;
      if (k === "required") q.required = el.checked;
      else if (k === "options") q.options = el.value.split("\n").map((s) => s.trim()).filter(Boolean);
      else q[k] = el.value.trim();
    });
  }
  async function saveProgram() {
    readEditor();
    if (!P.name) { K.toast("اكتب اسم البرنامج"); $("#pName").focus(); return; }
    P.extras = P.extras.filter((x) => x.k);
    const badQ = P.questions.find((q) => !q.label || (["choice", "multi"].includes(q.type) && !(q.options || []).length));
    if (badQ) { K.toast(badQ.label ? `أضف خيارات للسؤال: ${badQ.label}` : "في سؤال بلا نص"); return; }
    const b = $("#dockSave"); b.disabled = true; b.textContent = "جار الحفظ…";
    try {
      const out = Object.assign({}, P); delete out.seatsLeft; delete out.used;
      const r = await call("saveProgram", { program: out, charterId: ($("#pCharter") || {}).value || "" });
      await reload();
      const sp = T.splitPeriods(P);
      if (sp.over) K.toast(`حُفظ البرنامج. تنبيه: تجاوز الحد اليومي (${toAr(sp.limit)} ساعات)، فقُسّم في منصة التطوع إلى ${nPeriods(sp.n)}: ${sp.periods.map((x) => x.name).join("، ")}`, 6500);
      else K.toast("حُفظ البرنامج");
      editProgram(r.id);
    } catch (e) { K.toast(e.message, 4200); }
    finally { b.disabled = false; b.textContent = "حفظ"; }
  }

  // ===================== المتطوعون =====================
  let V = null, vq = "";
  const PLATFORM = (window.TG_CONFIG && TG_CONFIG.PLATFORM_COLUMNS) || [
    ["رقم الهوية", "nationalId"], ["الاسم", "name"], ["الجنس", "gender"], ["الجنسية", "nationality"], ["تاريخ الميلاد", "birthDate"],
    ["رقم الجوال", "phone"], ["البريد الإلكتروني", "email"], ["المدينة", "city"], ["المؤهل العلمي", "qualification"],
    ["اسم الفرصة", "program"], ["عدد الساعات", "hours"], ["تاريخ البداية", "startDate"], ["تاريخ النهاية", "endDate"]
  ];
  async function viewVolunteers() {
    $("#view").innerHTML = `<div class="wrap step">${hero("لوحة الإدارة", "المتطوعون", "سجل المتطوعين، ورفعه وتصديره بملف Excel")}<p class="empty">جار التحميل…</p></div>`;
    try { V = await call("adminVolunteers"); } catch (e) { K.toast(e.message); return; }
    if (tab !== "volunteers") return;
    const vols = V.volunteers || [];
    const approved = (V.regs || []).filter((r) => r.status === S_.APPROVED);
    const progs = [...new Set(approved.map((r) => r.programName))];
    $("#view").innerHTML = `<div class="wrap step">${hero("لوحة الإدارة", "المتطوعون", "سجل المتطوعين، ورفعه وتصديره بملف Excel", vols.length)}
      <div class="xl-grid">
        <div class="card xl-card"><h2 class="card-title">رفع بيانات المتطوعين</h2>
          <ol class="xl-steps"><li>نزّل النموذج وعبّه، كل متطوع في صف.</li><li>ارفعه هنا، ونوريك ملخصا قبل الحفظ.</li><li>إذا كتب المتطوع هويته في التسجيل، تطلع بياناته كاملة تلقائيا.</li></ol>
          <div class="row-actions"><button class="btn btn-line btn-icon" type="button" id="xlTpl">${ic.down}تنزيل النموذج</button><label class="btn btn-primary btn-icon">${ic.plus}رفع ملف Excel<input type="file" id="xlIn" hidden accept=".xlsx,.xls,.csv"></label></div></div>
        <div class="card xl-card"><h2 class="card-title">التصدير</h2>
          <p class="hint" style="margin:-8px 0 14px">ملف Excel لكل المتطوعين، أو ملف بقالب منصة التطوع للتسجيلات المعتمدة.</p>
          <div class="grid"><button class="btn btn-line btn-icon" type="button" id="xlAll">${ic.down}تصدير كل المتطوعين</button>
          <div class="xl-row"><select class="select" id="xlProg" aria-label="البرنامج"><option value="">كل البرامج المعتمدة (${toAr(approved.length)})</option>${progs.map((p) => `<option>${esc(p)}</option>`).join("")}</select><button class="btn btn-ok btn-icon" type="button" id="xlPlat">${ic.down}تصدير لمنصة التطوع</button></div></div></div>
      </div>
      <div class="filters" style="grid-template-columns:1fr"><input class="input" id="vq" type="search" placeholder="ابحث بالاسم أو رقم الهوية أو الجوال" value="${esc(vq)}" aria-label="بحث"></div>
      <div class="reg-list" id="volList"></div></div>`;
    drawVols(); bindSwipe($("#volList"));
    $("#vq").addEventListener("input", (e) => { vq = e.target.value; drawVols(); });
    $("#xlTpl").onclick = downloadTemplate;
    $("#xlAll").onclick = exportAll;
    $("#xlPlat").onclick = exportPlatform;
    $("#xlIn").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) importFile(f); };
  }
  function volStats(id) {
    const rs = (V.regs || []).filter((r) => r.nationalId === id);
    const ap = rs.filter((r) => r.status === S_.APPROVED);
    return { count: rs.length, programs: rs.map((r) => r.programName), hours: ap.reduce((a, r) => a + (Number(r.hours) || 0), 0) };
  }
  function drawVols() {
    const q = T.toEn(vq.trim()).toLowerCase();
    const list = (V.volunteers || []).filter((v) => !q || [v.name, v.nationalId, v.phone].some((x) => String(x || "").toLowerCase().includes(q)));
    $("#volList").innerHTML = list.length ? list.slice(0, 300).map((v) => { const st = volStats(v.nationalId); return `<div class="swipe" data-vid="${esc(v.nationalId)}"><div class="swipe-bg" aria-hidden="true">${ic.trash}<span>حذف</span></div><div class="reg-row swipe-row">
        <span><span class="nm">${esc(v.name)}</span><small><bdi dir="ltr">${esc(v.nationalId)}</bdi> — ${esc(T.nationalityText(v))}</small></span>
        <span class="pg"><bdi dir="ltr">${esc(v.phone || "—")}</bdi><small>${esc(v.email || "بلا بريد")}</small></span>
        <span class="dt"><small>${st.count ? `${toAr(st.count)} تسجيل${st.hours ? " — " + toAr(st.hours) + " ساعة معتمدة" : ""}` : "لم يسجل بعد"}</small></span>
        <span class="chip">${v.source === "ملف" ? "من الملف" : "سجّل بنفسه"}</span></div></div>`; }).join("") + (list.length > 300 ? `<p class="empty">يظهر أول ٣٠٠، استخدم البحث</p>` : "")
      : `<p class="empty">${(V.volunteers || []).length ? "لا نتائج مطابقة" : "لا يوجد متطوعون بعد. ارفع ملف Excel أو انتظر أول تسجيل"}</p>`;
  }
  // سحب صف المتطوع (يمينا أو يسارا) سحبة قوية ← رسالة تأكيد الحذف
  function bindSwipe(host) {
    let row = null, wrap = null, x0 = 0, y0 = 0, dx = 0, on = false, horiz = null;
    const reset = (r) => { r.style.transition = "transform .25s ease"; r.style.transform = ""; r.parentElement.classList.remove("armed"); };
    host.addEventListener("pointerdown", (e) => {
      const r = e.target.closest(".swipe-row"); if (!r || e.button > 0) return;
      row = r; wrap = r.parentElement; x0 = e.clientX; y0 = e.clientY; dx = 0; on = true; horiz = null;
      row.style.transition = "none";
    });
    host.addEventListener("pointermove", (e) => {
      if (!on || !row) return;
      const mx = e.clientX - x0, my = e.clientY - y0;
      if (horiz === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) { horiz = Math.abs(mx) > Math.abs(my); if (horiz) row.setPointerCapture(e.pointerId); }
      if (!horiz) return;
      e.preventDefault();
      dx = mx;
      row.style.transform = `translateX(${dx}px)`;
      wrap.classList.toggle("from-r", dx < 0);
      wrap.classList.toggle("armed", Math.abs(dx) > row.offsetWidth * 0.4);
    });
    const end = () => {
      if (!on || !row) return;
      on = false;
      const r = row, w = wrap, strong = horiz && Math.abs(dx) > r.offsetWidth * 0.4;
      reset(r);
      if (strong) confirmDelete(w.dataset.vid);
      row = wrap = null;
    };
    host.addEventListener("pointerup", end);
    host.addEventListener("pointercancel", end);
  }
  function confirmDelete(id) {
    const v = (V.volunteers || []).find((x) => x.nationalId === id); if (!v) return;
    const st = volStats(id);
    modal("حذف المتطوع", `<p style="margin:0 0 10px;font-size:17px">هل تريد حذف المتطوع <strong style="font-weight:500">${esc(v.name)}</strong>؟</p>
      <p class="hint" style="margin:0">رقم الهوية <bdi dir="ltr">${esc(v.nationalId)}</bdi>. يُحذف من سجل المتطوعين فقط${st.count ? `، وتبقى تسجيلاته (${toAr(st.count)}) وعقوده المعتمدة محفوظة` : ""}.</p>`,
      `<button class="btn btn-primary" type="button" data-close>العودة بدون حذف</button><span class="grow"></span><button class="btn btn-danger" type="button" id="delGo">حذف</button>`);
    $("#delGo").onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = "جار الحذف…";
      try { await call("deleteVolunteer", { nationalId: id }); V.volunteers = V.volunteers.filter((x) => x.nationalId !== id); closeModal(); drawVols(); K.toast("حُذف " + v.name); }
      catch (x) { K.toast(x.message); e.target.disabled = false; e.target.textContent = "حذف"; }
    };
  }
  function saveBook(XLSX, sheets, name) {
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };
    sheets.forEach(([title, aoa, widths]) => {
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws["!cols"] = (widths || aoa[0].map(() => 18)).map((w) => ({ wch: w }));
      XLSX.utils.book_append_sheet(wb, ws, title);
    });
    const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    const blob = new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const u = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 5000);
    K.toast("نزل الملف: " + name);
  }
  const today = () => new Date().toISOString().slice(0, 10);
  async function downloadTemplate() {
    const XLSX = await T.loadXlsx();
    const head = T.IMPORT_COLUMNS.map((c) => c[0]);
    const ex = ["1012345678", "مثال: محمد عبدالله سعد الغامدي", "سعودي", "ذكر", "1995-04-21", "0551234567", "name@example.com", "الرياض", "السويدي", "بكالوريوس", "تربية خاصة", "", ""];
    saveBook(XLSX, [
      ["المتطوعون", [head, ex], [16, 30, 12, 8, 14, 13, 26, 12, 12, 14, 16, 18, 16]],
      ["التعليمات", [["التعليمات"], ["امسح صف المثال، واكتب كل متطوع في صف."], ["رقم الهوية أو الإقامة والاسم إلزاميان، والباقي اختياري."], ["الجنسية: سعودي، أو اسم الجنسية مثل مصري."], ["الجنس: ذكر أو أنثى."], ["تاريخ الميلاد: 1995-04-21 أو 21/04/1995."], ["الجوال: 05xxxxxxxx."], ["البريد اختياري، وتصل عليه الوثيقة ورابط المتابعة."], ["إذا كان رقم الهوية موجودا من قبل، تتحدث بياناته بالقيم غير الفارغة."]], [70]]
    ], "نموذج بيانات المتطوعين.xlsx");
  }
  async function exportAll() {
    const XLSX = await T.loadXlsx();
    const head = T.IMPORT_COLUMNS.map((c) => c[0]).concat(["البرامج", "عدد التسجيلات", "الساعات المعتمدة", "المصدر"]);
    const rows = (V.volunteers || []).map((v) => { const st = volStats(v.nationalId); return T.IMPORT_COLUMNS.map(([, k]) => (k === "nationality" ? T.nationalityText(v) : v[k] || "")).concat([st.programs.join("، "), st.count, st.hours, v.source === "ملف" ? "ملف" : "تسجيل"]); });
    saveBook(XLSX, [["المتطوعون", [head].concat(rows)]], `متطوعو غراس ${today()}.xlsx`);
  }
  async function exportPlatform() {
    const XLSX = await T.loadXlsx();
    const prog = $("#xlProg").value;
    const vmap = {}; (V.volunteers || []).forEach((v) => (vmap[v.nationalId] = v));
    const regs = (V.regs || []).filter((r) => r.status === S_.APPROVED && (!prog || r.programName === prog));
    if (!regs.length) { K.toast("لا توجد تسجيلات معتمدة للتصدير"); return; }
    const rows = regs.map((r) => {
      const p = Object.assign({}, vmap[r.nationalId] || {}, r.person || {});
      const val = { nationalId: p.nationalId, name: p.name, gender: p.gender, nationality: T.nationalityText(p), birthDate: p.birthDate, phone: p.phone, email: p.email, city: p.city, district: p.district,
        qualification: p.qualification, major: p.major, employer: p.employer, jobTitle: p.jobTitle, program: r.programName, hours: Number(r.hours) || "", startDate: r.startDate, endDate: r.endDate, approvedAt: String(r.approvedAt || "").slice(0, 10), regId: r.regId };
      return PLATFORM.map(([, k]) => (val[k] == null ? "" : val[k]));
    });
    saveBook(XLSX, [["المتطوعون", [PLATFORM.map((c) => c[0])].concat(rows)]], `منصة التطوع - ${prog || "كل البرامج"} ${today()}.xlsx`);
  }
  async function importFile(f) {
    let XLSX; try { XLSX = await T.loadXlsx(); } catch (e) { K.toast(e.message); return; }
    let rows;
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: "array", cellDates: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" });
      const hi = aoa.findIndex((r) => r.some((c) => /هوية|إقامة|اقامة/.test(String(c))));
      if (hi < 0) { K.toast("ما لقينا عمود رقم الهوية. استخدم النموذج"); return; }
      const head = aoa[hi].map((c) => String(c).trim());
      const col = {};
      T.IMPORT_COLUMNS.forEach(([label, k]) => {
        let i = head.indexOf(label);
        if (i < 0) i = head.findIndex((h) => h && (h.includes(label.split(" ")[0]) || (k === "nationalId" && /هوية|إقامة/.test(h)) || (k === "phone" && /جوال/.test(h)) || (k === "email" && /بريد|إيميل|ايميل/.test(h)) || (k === "birthDate" && /ميلاد/.test(h)) || (k === "name" && /اسم/.test(h) && !/جنسية/.test(h))));
        if (i >= 0) col[k] = i;
      });
      rows = aoa.slice(hi + 1).map((r, n) => ({ n: hi + n + 2, raw: r })).filter((x) => x.raw.some((c) => String(c).trim()) && !/^مثال/.test(String(x.raw[col.name] || "")));
      rows = rows.map((x) => { const o = {}; Object.keys(col).forEach((k) => (o[k] = x.raw[col[k]])); return Object.assign({ n: x.n }, T.normalizeImported(o)); });
    } catch (e) { K.toast("تعذر قراءة الملف، تأكد أنه Excel"); return; }
    const exist = new Set((V.volunteers || []).map((v) => v.nationalId));
    const seen = new Set();
    rows.forEach((r) => { if (!r.errors.length && seen.has(r.person.nationalId)) r.errors.push("رقم الهوية مكرر في الملف"); seen.add(r.person.nationalId); });
    const good = rows.filter((r) => !r.errors.length), bad = rows.filter((r) => r.errors.length), warn = good.filter((r) => r.warns.length);
    const nNew = good.filter((r) => !exist.has(r.person.nationalId)).length;
    const li = (r, list) => `<li><b>صف ${toAr(r.n)}</b> — ${esc(r.person.name || r.person.nationalId || "")}: ${esc(list.join("، "))}</li>`;
    modal("مراجعة الملف قبل الحفظ", `<div class="stat-row">
        <div class="stat" style="--c:var(--st-approved);cursor:default"><b>${toAr(nNew)}</b><span>متطوع جديد</span></div>
        <div class="stat" style="--c:var(--st-pending);cursor:default"><b>${toAr(good.length - nNew)}</b><span>تحديث بيانات</span></div>
        <div class="stat" style="--c:var(--danger);cursor:default"><b>${toAr(bad.length)}</b><span>صف مرفوض</span></div></div>
      ${bad.length ? `<h3 class="sec-title">صفوف لن تُرفع</h3><ul class="xl-errs">${bad.slice(0, 30).map((r) => li(r, r.errors)).join("")}</ul>` : ""}
      ${warn.length ? `<h3 class="sec-title">تُرفع مع ملاحظة</h3><ul class="xl-errs warn">${warn.slice(0, 30).map((r) => li(r, r.warns)).join("")}</ul>` : ""}
      ${!good.length ? '<p class="empty">ما فيه صفوف صالحة للرفع</p>' : ""}`,
      `<button class="btn btn-ghost" type="button" data-close>إلغاء</button><span class="grow"></span><button class="btn btn-primary" type="button" id="xlGo" ${good.length ? "" : "disabled"}>احفظ ${toAr(good.length)} متطوع</button>`);
    $("#xlGo").onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = "جار الحفظ…";
      try {
        const res = await call("importVolunteers", { rows: good.map((r) => r.person) });
        closeModal(); K.toast(`أُضيف ${toAr(res.added)} وتحدّث ${toAr(res.updated)}`, 4000); viewVolunteers();
      } catch (x) { K.toast(x.message); e.target.disabled = false; e.target.textContent = "حاول مرة أخرى"; }
    };
  }

  // ===================== منصة التطوع (واجهة موظف الرفع) =====================
  let PL = null;
  const yesNo = (b) => (b ? "نعم" : "لا");
  async function viewPlatform() {
    const lead = "بيانات كل فرصة مرتبة بنفس نموذج منصة العمل التطوعي، وبجنب كل حقل زر نسخ";
    $("#view").innerHTML = `<div class="wrap step">${hero(ROLE === "uploader" ? "منصة التطوع" : "لوحة الإدارة", "منصة التطوع", lead)}<p class="empty">جار التحميل…</p></div>`;
    try { PL = await call("platformLoad"); } catch (e) { K.toast(e.message); if (/رمز/.test(e.message)) logout(); return; }
    if (tab !== "platform") return;
    const list = (PL.programs || []).filter((p) => p.state !== "مؤرشف").sort((a, b) => (a.order || 0) - (b.order || 0));
    const cnt = (id) => (PL.regs || []).filter((r) => r.programId === id).length;
    const allRegs = PL.regs || [], stc = (st) => allRegs.filter((r) => (r.platformStatus || "") === st).length;
    $("#view").innerHTML = `<div class="wrap step">${hero(ROLE === "uploader" ? "منصة التطوع" : "لوحة الإدارة", "منصة التطوع", lead, list.length)}
      ${allRegs.length ? `<div class="card"><h2 class="card-title">المتطوعون والمنصة الوطنية</h2><div class="chips">${PL_ST.map(([v, t]) => `<span class="chip">${t}: ${toAr(stc(v))}</span>`).join("")}</div>
        <div class="pj-actions" style="margin:14px 0 0;align-items:center"><select class="select" id="plAllSt" style="max-width:240px" aria-label="الحالة"><option value="*">كل المعتمدين</option>${PL_ST.map(([v, t]) => `<option value="${esc(v)}" ${v === "" ? "selected" : ""}>${t}</option>`).join("")}</select>
        <button class="btn btn-ok btn-icon" type="button" id="plAllXl">${ic.down}تنزيل Excel من كل البرامج</button></div></div>` : ""}
      <div class="prog-admin">${list.map((p) => `<button class="pa-card" type="button" data-pl="${esc(p.id)}"><span class="prog-img" aria-hidden="true">${p.image ? `<img src="${esc(p.image)}" alt="">` : tree}</span><span><h4>${esc(p.name)}</h4><span class="chips"><span class="chip">${esc(p.state)}</span><span class="chip">${toAr(cnt(p.id))} متطوع معتمد</span>${(p.platform || {}).mainField ? "" : '<span class="chip warn">بيانات المنصة ناقصة</span>'}${overChip(p)}</span></span></button>`).join("") || '<p class="empty">لا توجد برامج</p>'}</div>
      ${ROLE === "uploader" ? '<div class="row-actions" style="margin-top:22px"><span style="flex:1"></span><button class="btn btn-ghost" type="button" id="plOut">تسجيل الخروج</button></div>' : ""}</div>`;
    $("#view").onclick = (e) => { const b = e.target.closest("[data-pl]"); if (b) platformDetail(b.dataset.pl); };
    if ($("#plOut")) $("#plOut").onclick = logout;
    if ($("#plAllXl")) $("#plAllXl").onclick = async () => {
      const f = $("#plAllSt").value, XLSX = await T.loadXlsx();
      const pick = allRegs.filter((r) => f === "*" || (r.platformStatus || "") === f);
      if (!pick.length) { K.toast("لا يوجد متطوعون بهذه الحالة"); return; }
      const head = PLATFORM.map((c) => c[0]).concat(["حالة المنصة", "تاريخ الحالة", "رقم التسجيل"]);
      const rows = pick.map((r) => { const p = PL.programs.find((x) => x.id === r.programId) || {}; return platformRow(r, p, {}).concat([plStText(r.platformStatus), String(r.platformUpdated || "").slice(0, 10), r.regId]); });
      saveBook(XLSX, [["المتطوعون", [head].concat(rows)]], `منصة التطوع - ${f === "*" ? "كل المعتمدين" : plStText(f)} ${today()}.xlsx`);
    };
  }
  // حقول يكملها موظف المنصة (لا تظهر لمدير المشروع)
  function officerForm(p) {
    const L = Object.assign({}, PL_DEF, p.platform || {}), O = T.PLATFORM_OPTS;
    const sel = (id, opts, v) => `<select class="select" id="${id}"><option value="">اختر</option>${opts.map((o) => `<option ${v === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
    const ta = (id, v) => `<textarea class="textarea" id="${id}">${esc(v || "")}</textarea>`;
    const sub = (m, v) => `<option value="">اختر</option>` + ((T.FIELDS[m] || []).map((x) => `<option ${v === x ? "selected" : ""}>${esc(x)}</option>`).join(""));
    return `<div class="card" id="ofCard"><h2 class="card-title">يكملها موظف المنصة</h2><p class="hint" style="margin:-10px 0 14px">باقي البيانات من مدير المشروع والإعدادات تلقائيا (القيمة التقديرية للساعة، ومهام المتطوع، ومشرف الفترة، وعدد المقاعد، والمنسق وجواله).</p><div class="grid">
      <div class="grid grid-2">${fld("ofMain", "مجال التطوع الرئيسي", sel("ofMain", Object.keys(T.FIELDS), L.mainField))}${fld("ofSub", "مجال التطوع الفرعي", `<select class="select" id="ofSub">${sub(L.mainField, L.subField)}</select>`)}</div>
      <div class="grid grid-2">${fld("ofPart", "نوع المشاركة", sel("ofPart", O.participation, L.participation))}${fld("ofPubDate", "تاريخ النشر (إذا لم يكن مباشرة)", inp("ofPubDate", L.publishDate, 'type="date"'))}</div>
      <label class="toggle"><span class="t">النشر في المنصة مباشرة بعد قبولها</span><input type="checkbox" id="ofPubNow" ${L.publishNow ? "checked" : ""}><span class="sw" aria-hidden="true"></span></label>
      ${fld("ofOrgB", "الفوائد العائدة على الجهة", ta("ofOrgB", L.orgBenefits))}
      ${fld("ofVolB", "الفوائد العائدة على المتطوع", ta("ofVolB", L.volBenefits))}
      ${fld("ofSupport", "الدعم المقدم من الجهة للمتطوع", ta("ofSupport", L.support))}
      ${fld("ofVideo", "رابط الفيديو (اختياري)", inp("ofVideo", L.videoUrl, 'dir="ltr" placeholder="https://youtube.com/…"'))}
      <div class="row-actions"><button class="btn btn-primary" type="button" id="ofSave">حفظ بيانات المنصة</button></div>
    </div></div>`;
  }
  function platformDetail(id) {
    $("#view").onclick = null;
    const p = PL.programs.find((x) => x.id === id); if (!p) return;
    const L = Object.assign({}, PL_DEF, p.platform || {}), sp = T.splitPeriods(p);
    const regs = (PL.regs || []).filter((r) => r.programId === id).sort((a, b) => String(a.approvedAt).localeCompare(String(b.approvedAt)));
    const genderTxt = { "الكل": "الجنسين", "رجال": "ذكور", "نساء": "إناث" }[p.gender] || p.gender;
    const period = (x) => `من ${T.fmtDate(p.startDate) || "—"} إلى ${T.fmtDate(p.endDate) || "—"}${(p.days || []).length ? "، " + p.days.join("، ") : ""}، ${T.programTime({ timeFrom: x.from || p.timeFrom, timeTo: x.to || p.timeTo })}`;
    const sec = (title, rows) => `<div class="card"><h2 class="card-title">${title}</h2><div class="cp-list">${rows.map(([k, v]) => { const t = String(v == null ? "" : v).trim(); return `<div class="cp-row"><span class="cp-k">${k}</span><span class="cp-v ${t ? "" : "cp-none"}">${t ? esc(t) : "لم يُعبأ"}</span>${t ? `<button class="icon-btn cp-btn" type="button" data-copy="${esc(t)}" aria-label="نسخ ${esc(k)}">${ic.copy}</button>` : "<span></span>"}</div>`; }).join("")}</div></div>`;
    const periods = (sp.periods.length ? sp.periods : [{ name: "", from: p.timeFrom, to: p.timeTo, hours: Number(p.hours) || 0, seats: Number(p.seats) || 0 }]);
    const assign = (i) => periods[periods.length > 1 ? i % periods.length : 0];
    $("#view").innerHTML = `<div class="wrap step">
      <div class="step-hero"><div><p class="eyebrow">منصة التطوع</p><h1>${esc(p.name)}</h1><p class="lead">انسخ كل حقل وضعه في نموذج «إنشاء فرصة تطوعية» بنفس الترتيب</p></div></div>
      <div class="band" aria-hidden="true"></div>
      ${officerForm(p)}
      ${sp.over ? `<div class="split-alert"><strong>تجاوز الحد اليومي: ${toAr(Math.round(sp.daily * 10) / 10)} ساعات، والحد ${toAr(sp.limit)} ساعات${sp.gov ? " (شراكة حكومية)" : ""}</strong><span>قُسّم البرنامج إلى ${nPeriods(sp.n)} بنفس التواريخ. أضف كل فترة في المنصة كفترة مستقلة، ووزّع المتطوعين عليها كما في الجدول أدناه.</span></div>` : ""}
      ${sp.monthOver ? `<div class="split-alert"><strong>تجاوز الحد الشهري للشراكة الحكومية</strong><span>أكثر شهر فيه ${toAr(sp.monthMax)} ساعة للمتطوع، والحد ${toAr(T.LIMITS.govMonth)} ساعة.</span></div>` : ""}
      ${sec("معلومات الفرصة", [["مسمى الفرصة", p.name], ["وصف الفرصة", p.desc], ["مجال التطوع الرئيسي", L.mainField], ["مجال التطوع الفرعي", L.subField], ["القيمة التقديرية لكل ساعة", L.hourValue], ["منسق", [L.coordinator, L.coordinatorPhone].filter(Boolean).join(" — ")], ["الفوائد العائدة على الجهة", L.orgBenefits]])}
      ${sec("خصائص الفرصة", [["مستوى التطوع", L.level], ["نوع المشاركة", L.participation], ["هل تعتبر الفرصة عاجلة", yesNo(L.urgent)], ["النشر على المنصة مباشرة بعد قبولها", L.publishNow ? "نعم، أرغب في النشر مباشرة" : "لا، أرغب في النشر في وقت آخر" + (L.publishDate ? " — " + T.fmtDate(L.publishDate) : "")], ["هل الفرصة متاحة عن بعد", L.remote ? "نعم، الفرصة عن بعد" : "لا، الفرصة تتطلب الحضور"], ["موقع التنفيذ", L.remote ? "" : p.location]])}
      ${sec("خصائص المتطوع المستهدف", [["نوع المتطوعين", L.volunteerType], ["الفئة العمرية", L.ageFrom || L.ageTo ? `من ${L.ageFrom || "—"} إلى ${L.ageTo || "—"} سنة` : ""], ["الجنس", genderTxt], ["هل الفرصة مناسبة لذوي الإعاقة", L.disability + (L.disability === "مناسبة لبعض ذوي الإعاقة" && L.disabilityTypes ? ": " + L.disabilityTypes : "")]])}
      ${sec("المؤهلات والمتطلبات", [["مهام المتطوع", L.tasks], ["اللغة المطلوبة", L.languages], ["هل تتطلب مقابلة شخصية", L.interview === "لا" || !L.interview ? "لا" : "نعم، " + L.interview], ["متطلبات إضافية من المتطوع", L.extraReqs]])}
      ${sec("محتوى الفرصة والدعم", [["الفوائد العائدة على المتطوع", L.volBenefits], ["الدعم المقدم من الجهة للمتطوع", L.support]])}
      ${periods.map((x, i) => sec(periods.length > 1 ? `الفترة ${toAr(i + 1)}: ${x.name}` : "الفترة", [["موعد الفترة", period(x)], ["عدد المتطوعين للفترة", x.seats || ""], ["مشرف الفترة", L.supervisor], ["عدد مقاعد قائمة الانتظار", L.waitlist], ["ساعات المتطوع في الفترة", x.hours || ""]])).join("")}
      ${sec("المرفقات والمواد الداعمة", [["رابط الفيديو", L.videoUrl]])}
      <div class="card"><h2 class="card-title">المتطوعون المعتمدون (${toAr(regs.length)})</h2>
        ${regs.length ? `<div class="reg-list">${regs.map((r, i) => { const x = assign(i), v = r.person || {}; return `<div class="reg-row" style="cursor:default"><span><span class="nm">${esc(v.name)}</span><small><bdi dir="ltr">${esc(v.nationalId)}</bdi> — ${esc(T.nationalityText(v))}</small></span><span class="pg"><bdi dir="ltr">${esc(v.phone || "—")}</bdi></span><span class="dt"><small>${x.name ? esc(x.name) + " — " : ""}${toAr(x.hours || 0)} ساعة</small></span><select class="select pl-st" data-plst="${esc(r.regId)}" aria-label="حالة المنصة: ${esc(v.name)}">${PL_ST.map(([sv, st]) => `<option value="${esc(sv)}" ${(r.platformStatus || "") === sv ? "selected" : ""}>${st}</option>`).join("")}</select><button class="icon-btn cp-btn" type="button" data-copy="${esc(v.nationalId)}" aria-label="نسخ رقم الهوية">${ic.copy}</button></div>`; }).join("")}</div>
          <div class="pj-actions" style="margin:14px 0 0;align-items:center"><span class="hint" style="margin:0">حالة الكل:</span><select class="select" id="plBulk" style="max-width:200px" aria-label="حالة الكل">${PL_ST.map(([sv, st]) => `<option value="${esc(sv)}">${st}</option>`).join("")}</select><button class="btn btn-line btn-sm" type="button" id="plBulkGo">تطبيق على الكل</button></div>
          <div class="row-actions" style="margin-top:16px"><button class="btn btn-ok btn-icon" type="button" id="plXl">${ic.down}تنزيل ملف Excel للمتطوعين</button></div>` : '<p class="empty">لا يوجد متطوعون معتمدون في هذا البرنامج بعد</p>'}</div>
      <div class="row-actions"><button class="btn btn-ghost" type="button" id="plBack">رجوع للبرامج</button></div></div>`;
    window.scrollTo(0, 0);
    $("#view").onclick = (e) => { const b = e.target.closest("[data-copy]"); if (b) copyText(b.dataset.copy, "نُسخ"); };
    $("#ofMain").onchange = () => { $("#ofSub").innerHTML = `<option value="">اختر</option>` + (T.FIELDS[$("#ofMain").value] || []).map((x) => `<option>${esc(x)}</option>`).join(""); };
    $("#ofSave").onclick = async (e) => {
      const v = (k) => $("#" + k).value.trim();
      const platform = { mainField: v("ofMain"), subField: v("ofSub"), participation: v("ofPart"), publishNow: $("#ofPubNow").checked, publishDate: v("ofPubDate"),
        orgBenefits: v("ofOrgB"), volBenefits: v("ofVolB"), support: v("ofSupport"), videoUrl: v("ofVideo") };
      if (!platform.publishNow && !platform.publishDate) { K.toast("حدد تاريخ النشر أو اختر النشر مباشرة"); return; }
      e.target.disabled = true;
      try { const r = await call("platformSave", { id: p.id, platform }); p.platform = r.platform; K.toast("حُفظت بيانات المنصة"); const y = window.scrollY; platformDetail(id); window.scrollTo(0, y); }
      catch (x) { K.toast(x.message, 4500); e.target.disabled = false; }
    };
    const setSt = async (ids, st, el) => {
      el.disabled = true;
      try { const r = await call("platformStatus", { regIds: ids, status: st }); PL.regs.forEach((x) => { if (ids.includes(x.regId)) { x.platformStatus = st; x.platformUpdated = r.at; } }); K.toast(`حُدّثت حالة ${toAr(r.updated)}: ${plStText(st)}`); }
      catch (x) { K.toast(x.message, 4500); }
      el.disabled = false;
    };
    $("#view").onchange = (e) => { const s = e.target.closest("[data-plst]"); if (s) setSt([s.dataset.plst], s.value, s); };
    if ($("#plBulkGo")) $("#plBulkGo").onclick = async (e) => { const st = $("#plBulk").value; await setSt(regs.map((r) => r.regId), st, e.target); platformDetail(id); };
    $("#plBack").onclick = () => { $("#view").onchange = null; viewPlatform(); };
    if ($("#plXl")) $("#plXl").onclick = async () => {
      const XLSX = await T.loadXlsx();
      const head = PLATFORM.map((c) => c[0]).concat(periods.length > 1 ? ["الفترة"] : [], ["حالة المنصة"]);
      const rows = regs.map((r, i) => platformRow(r, p, assign(i)).concat(periods.length > 1 ? [assign(i).name] : [], [plStText(r.platformStatus)]));
      saveBook(XLSX, [["المتطوعون", [head].concat(rows)]], `منصة التطوع - ${p.name} ${today()}.xlsx`);
    };
  }

  // ——— المنصة الوطنية: الحالة اليدوية لكل متطوع (الجزء الخامس) ———
  const PL_ST = [["", "لم يُدعَ"], ["دُعي", "دُعي"], ["قبل الدعوة", "قبل الدعوة"], ["أُضيف", "أُضيف"]];
  const plStText = (v) => (PL_ST.find((x) => x[0] === (v || "")) || PL_ST[0])[1];
  function platformRow(r, p, x) {
    const v = r.person || {};
    const val = { nationalId: v.nationalId, name: v.name, gender: v.gender, nationality: T.nationalityText(v), birthDate: v.birthDate, phone: v.phone, email: v.email, city: v.city, district: v.district,
      qualification: v.qualification, major: v.major, employer: v.employer, jobTitle: v.jobTitle, program: p.name, hours: (x && x.hours) || p.hours || "", startDate: p.startDate, endDate: p.endDate, approvedAt: String(r.approvedAt || "").slice(0, 10), regId: r.regId };
    return PLATFORM.map(([, k]) => (val[k] == null ? "" : val[k]));
  }

  // ===================== المشرفون =====================
  function viewSupervisors(editId) {
    const s = D.supervisors.find((x) => x.id === editId) || null;
    $("#view").innerHTML = `<div class="wrap step">${hero("لوحة الإدارة", "المشرفون", "لكل مشرف رمز اعتماد خاص وصورة توقيعه، وتُكتب تحت توقيعه في الوثيقة", D.supervisors.length)}
      <div class="sup-list">${D.supervisors.map((x) => `<div class="sup-row"><div><h4>${esc(x.name)}</h4><small>${esc(x.title)}</small></div><span class="sig-thumb">${x.hasSignature ? '<em>التوقيع مرفوع ✓</em>' : "<em>بلا توقيع</em>"}</span><button class="btn btn-line btn-sm" type="button" data-sup="${esc(x.id)}">تعديل</button></div>`).join("") || '<p class="empty">لا يوجد مشرفون بعد</p>'}</div>
      <div class="card" style="margin-top:22px" id="supForm"><h2 class="card-title">${s ? "تعديل: " + esc(s.name) : "إضافة مشرف"}</h2><div class="grid">
        <div class="grid grid-2">${fld("sName", "الاسم", inp("sName", s && s.name))}${fld("sTitle", "الصفة", inp("sTitle", s && s.title, 'placeholder="مثال: مشرف البرامج"'))}</div>
        ${fld("sCode", "رمز الاعتماد", inp("sCode", "", 'type="password" autocomplete="new-password" dir="ltr"'), s ? "اتركه فارغا لإبقاء الرمز الحالي" : "رمز سري يكتبه المشرف عند كل اعتماد")}
        <div class="field"><span class="field-label">صورة التوقيع</span><div class="img-pick"><span class="sig-thumb" id="sSigBox"><em>${s && s.hasSignature ? "مرفوع، ارفع صورة جديدة لاستبداله" : "لم يُرفع"}</em></span><label class="btn btn-line btn-sm">ارفع صورة<input type="file" id="sSig" accept="image/*" hidden></label></div><p class="hint">وقّع على ورقة بيضاء وصوّرها. نشيل البياض تلقائيا.</p></div>
        <div class="row-actions"><button class="btn btn-primary" type="button" id="sSave">${s ? "حفظ التعديل" : "إضافة المشرف"}</button>${s ? '<button class="btn btn-ghost" type="button" id="sCancel">إلغاء</button><span style="flex:1"></span><button class="btn btn-danger" type="button" id="sDel">حذف المشرف</button>' : ""}</div>
      </div></div></div>`;
    let sig = "";
    $("#view").onclick = (e) => { const b = e.target.closest("[data-sup]"); if (b) { viewSupervisors(b.dataset.sup); $("#supForm").scrollIntoView({ behavior: "smooth" }); } };
    $("#sSig").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; sig = await T.transparentPng(f); $("#sSigBox").innerHTML = `<img src="${sig}" alt="التوقيع">`; };
    if ($("#sCancel")) $("#sCancel").onclick = () => viewSupervisors();
    if ($("#sDel")) $("#sDel").onclick = async (ev) => { const db = ev.currentTarget; if (!db.dataset.sure) { db.dataset.sure = "1"; db.textContent = "اضغط مرة ثانية للتأكيد"; return; } try { await call("removeSupervisor", { id: s.id }); await reload(); viewSupervisors(); K.toast("حُذف المشرف"); } catch (x) { K.toast(x.message); } };
    $("#sSave").onclick = async (e) => {
      const name = $("#sName").value.trim(), title = $("#sTitle").value.trim(), code = $("#sCode").value.trim();
      if (!name || !title) { K.toast("اكتب الاسم والصفة"); return; }
      if (!s && !code) { K.toast("اكتب رمز الاعتماد"); return; }
      if (code && code.length < 4) { K.toast("الرمز ٤ خانات على الأقل"); return; }
      if (!s && !sig) { K.toast("ارفع صورة التوقيع"); return; }
      e.target.disabled = true;
      try { await call("saveSupervisor", { supervisor: { id: s ? s.id : "", name, title, code, signature: sig } }); await reload(); viewSupervisors(); K.toast("حُفظ المشرف"); }
      catch (x) { K.toast(x.message); e.target.disabled = false; }
    };
  }

  // ===================== الإعدادات =====================
  // إعدادات المرحلة الثانية (الحضور والسقف والمسير ومراكز التكلفة ونماذج الواتساب)
  const P2_NUM = [
    ["الساعات والدورة", [["monthlyCap", "سقف الساعات في الدورة لغراس كلها", 1, 744, "ساعة"], ["cycleStartDay", "يوم بداية الدورة", 1, 28, "من الشهر"]]],
    ["الحضور", [["checkInBefore", "يفتح التحضير قبل الموعد بـ", 0, 120, "دقيقة"], ["checkInAfter", "ويغلق بعد الموعد بـ", 0, 120, "دقيقة"],
      ["checkoutGrace", "مهلة تسجيل الخروج بعد نهاية الدوام", 0, 120, "دقيقة"], ["midWindow", "مهلة تأكيد منتصف الدوام", 5, 120, "دقيقة"],
      ["geoTolerance", "سماحية دقة الموقع", 0, 500, "متر"]]],
    ["المسير", [["payrollOpenHour", "ساعة تنبيه فتح المسير يوم بداية الدورة", 0, 23, "من ٠ إلى ٢٣"], ["lateAlertDay", "يوم تنبيه المتأخر في التعميد", 1, 28, "من الشهر"]]],
    ["عام", [["minorAge", "يلزم توقيع ولي الأمر لمن عمره أقل من", 10, 21, "سنة"], ["weeklyHour", "ساعة التقرير الأسبوعي", 0, 23, "من ٠ إلى ٢٣"]]]
  ];
  function p2Card(st) {
    const s = st.phase2 || {}, tpls = st.templates || [], ok = s.waApproved || [];
    const days = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
    const num = ([k, label, lo, hi, unit]) => fld("p2_" + k, label, `<div class="unit-in">${inp("p2_" + k, s[k] == null ? "" : String(s[k]), `inputmode="numeric" dir="ltr"`)}<span>${unit}</span></div>`);
    const extra = (title) => title === "الساعات والدورة"
      ? fld("p2_capPeriod", "فترة السقف", `<select class="select" id="p2_capPeriod"><option value="cycle" ${s.capPeriod !== "month" ? "selected" : ""}>دورة المسير</option><option value="month" ${s.capPeriod === "month" ? "selected" : ""}>الشهر الميلادي</option></select>`)
      : title === "عام" ? fld("p2_weeklyDay", "يوم التقرير الأسبوعي", `<select class="select" id="p2_weeklyDay">${days.map((d, i) => `<option value="${i}" ${Number(s.weeklyDay) === i ? "selected" : ""}>${d}</option>`).join("")}</select>`) : "";
    const rp = s.rolePolicy || {}, hv = s.hourValue || {};
    const money = (id, label, v, hint) => fld(id, label, `<div class="unit-in">${inp(id, v == null ? "" : String(v), 'inputmode="decimal" dir="ltr" placeholder="لم تُحدد"')}<span>ريال</span></div>`, hint);
    return `<div class="card"><h2 class="card-title">تشغيل المشاريع والمسير</h2><p class="hint" style="margin:-10px 0 14px">تسري على كل المشاريع من لحظة الحفظ.</p>
      ${P2_NUM.map(([title, list]) => `<h3 class="p2-h">${title}</h3><div class="grid grid-2">${list.map(num).join("")}${extra(title)}</div>`).join("")}
      <p class="hint" style="margin:-4px 0 0">موعد الصرف المتوقع: آخر يوم من الشهر الذي تنتهي فيه الدورة، ويُنبَّه المتطوعون قبله بيوم.</p>
      <h3 class="p2-h">سياسة المكافآت للأدوار</h3><p class="hint" style="margin:-4px 0 10px">تُطبق تلقائيا على أدوار كل المشاريع، فلا يكتبها مدير المشروع. اترك الخانة فارغة ليكتبها مدير المشروع بنفسه.</p>
      <div class="grid grid-2">${money("p2_rpRate", "أجر الساعة", rp.hourRate)}${money("p2_rpTr", "بدل النقل", rp.transport)}${money("p2_rpMeal", "بدل الإعاشة", rp.meal)}
        ${fld("p2_rpBasis", "أساس النقل والإعاشة", `<select class="select" id="p2_rpBasis">${COST_BASIS.map(([v, t]) => `<option value="${v}" ${(rp.costBasis || "day") === v ? "selected" : ""}>${t}</option>`).join("")}</select>`)}</div>
      <h3 class="p2-h">القيمة التقديرية لساعة التطوع</h3><p class="hint" style="margin:-4px 0 10px">تظهر تلقائيا في بيانات منصة العمل التطوعي حسب مستوى التطوع، لقياس الأثر الاقتصادي.</p>
      <div class="grid grid-3">${["عام", "مهاري", "احترافي"].map((k, i) => money("p2_hv" + i, k, hv[k])).join("")}</div>
      <h3 class="p2-h">مراكز التكلفة (برامج غراس)</h3>${fld("p2_programs", "برنامج في كل سطر، بترتيب أعمدة «توزيع مراكز التكلفة» في كشف المكافآت", `<textarea class="input" id="p2_programs" rows="5">${esc((s.gherasPrograms || []).join("\n"))}</textarea>`)}
      <h3 class="p2-h">نماذج الواتساب المعتمدة</h3><p class="hint" style="margin:-4px 0 10px">نموذجان فقط: «تأكيد العقد» يرسل دائما، و«باقي التفاصيل» تمر منه كل التنبيهات الأخرى. فعّله بعد أن تعتمده Meta، وما لم يُفعّل يصل نصه بالبريد. لا يوجد رمز تحقق على الجوال.</p>
      <div class="p2-tpls">${tpls.map((t) => `<label class="p2-check"><input type="checkbox" data-p2wa="${esc(t.key)}" ${ok.indexOf(t.key) >= 0 ? "checked" : ""}><span><b dir="ltr">${esc(t.key)}</b><small>${esc(t.text)}…</small></span></label>`).join("")}</div>
      ${st.env === "test" ? `<h3 class="p2-h">بيئة الاختبار</h3><label class="p2-check"><input type="checkbox" id="p2_real" ${s.testRealSend ? "checked" : ""}><span>إرسال الرسائل فعليا <small>الافتراضي: تُحاكى في سجل الرسائل ولا تُرسل</small></span></label>` : ""}</div>`;
  }
  function p2Read() {
    const o = {};
    for (const [, list] of P2_NUM) for (const [k, label, lo, hi] of list) {
      const el = document.getElementById("p2_" + k), v = Number(T.toEn(el.value).trim());
      if (!Number.isInteger(v) || v < lo || v > hi) { K.toast(`${label}: رقم صحيح من ${toAr(lo)} إلى ${toAr(hi)}`); el.focus(); return null; }
      o[k] = v;
    }
    o.capPeriod = document.getElementById("p2_capPeriod").value; o.weeklyDay = Number(document.getElementById("p2_weeklyDay").value);
    o.gherasPrograms = document.getElementById("p2_programs").value.split("\n").map((x) => x.trim()).filter(Boolean);
    if (!o.gherasPrograms.length) { K.toast("أضف برنامجا واحدا على الأقل في مراكز التكلفة"); return null; }
    o.waApproved = Array.from(document.querySelectorAll("[data-p2wa]")).filter((x) => x.checked).map((x) => x.dataset.p2wa);
    const mv = (id) => { const el = document.getElementById(id), t = T.toEn(el.value).trim(); if (t === "") return ""; const n = Number(t); if (!(n >= 0)) { K.toast("اكتب مبلغا صحيحا"); el.focus(); throw new Error("bad"); } return Math.round(n * 100) / 100; };
    try {
      o.rolePolicy = { hourRate: mv("p2_rpRate"), transport: mv("p2_rpTr"), meal: mv("p2_rpMeal"), costBasis: document.getElementById("p2_rpBasis").value };
      o.hourValue = { "عام": mv("p2_hv0"), "مهاري": mv("p2_hv1"), "احترافي": mv("p2_hv2") };
    } catch (e) { return null; }
    const real = document.getElementById("p2_real"); if (real) o.testRealSend = real.checked;
    const lines = (id) => { const el = document.getElementById(id); return el ? el.value.split("\n").map((x) => x.trim()).filter(Boolean) : undefined; };
    if (document.getElementById("rq_goals")) {
      o.strategicGoals = lines("rq_goals"); o.valuesMatrix = lines("rq_values"); o.stages = lines("rq_stages");
      o.requestOptional = Array.from(document.querySelectorAll("[data-rqreq]")).filter((x) => !x.checked).map((x) => x.dataset.rqreq);
    }
    return o;
  }
  let setSec = "managers";
  const SET_SECS = [["managers", "المدراء والمدير المالي"], ["charters", "المواثيق"], ["letterhead", "الكليشة"], ["seals", "الأختام والتواقيع"], ["org", "بيانات الجمعية والتنبيهات"], ["ops", "التشغيل والمسير"], ["request", "طلب التنفيذ"], ["channels", "الواتساب والرموز"]];
  // طلب التنفيذ: القوائم والحقول الإلزامية
  function reqSetCard(st) {
    const s = st.phase2 || {}, items = st.requestItems || [], opt = s.requestOptional || [];
    const list = (id, label, v, hint) => fld(id, label, `<textarea class="input" id="${id}" rows="5">${esc((v || []).join("\n"))}</textarea>`, hint);
    const grp = (g, title) => `<h3 class="p2-h">${title}</h3><div class="p2-tpls">${items.filter((x) => x.group === g).map((x) => `<label class="p2-check"><input type="checkbox" data-rqreq="${esc(x.key)}" ${opt.indexOf(x.key) < 0 ? "checked" : ""}><span><b>${esc(x.label)}</b><small>${opt.indexOf(x.key) < 0 ? "إلزامي" : "اختياري"}</small></span></label>`).join("")}</div>`;
    return `<div class="card"><h2 class="card-title">طلب التنفيذ</h2><p class="hint" style="margin:-10px 0 14px">قوائم يختار منها مدير المشروع، والحقول الإلزامية في طلب التنفيذ. الحقل الذي لا ينطبق على مشروع يعلّمه مديره «لا ينطبق».</p>
      ${list("rq_goals", "أهداف الخطة الاستراتيجية", s.strategicGoals, "هدف في كل سطر")}
      ${list("rq_values", "مصفوفة القيم (المجالات والقيم والمهارات)", s.valuesMatrix, "بند في كل سطر")}
      ${list("rq_stages", "المراحل (لشريحة المستفيدين من الأطفال)", s.stages, "مرحلة في كل سطر")}
      <p class="hint" style="margin:6px 0 0">علّم الحقل ليكون إلزاميا، واتركه بلا علامة ليكون اختياريا. ترخيص المركز الوطني لا يمنع طلب التنفيذ، ويمنع التعميد حتى يُرفع ترخيص ساري.</p>
      ${grp("basic", "الحقول الأساسية (لكل المشاريع)")}${grp("large", "حقول المشروع الكبير")}</div>`;
  }
  function viewSettings() {
    const st = D.settings || {}, wa = st.wa || {};
    $("#view").innerHTML = `<div class="wrap step">${hero("لوحة الإدارة", "الإعدادات الرئيسية", "المدراء والمدير المالي، ومكتبة المواثيق، والأختام والتواقيع، وبيانات الجمعية، وتشغيل المشاريع")}
      <nav class="set-nav" id="setNav" role="tablist" aria-label="أقسام الإعدادات">${SET_SECS.map(([k, t]) => `<button type="button" role="tab" data-sec="${k}" aria-selected="${k === setSec}">${t}</button>`).join("")}</nav>
      <div id="setSecBody"></div>
      <div data-static="org" hidden><div class="card"><h2 class="card-title">بريد التنبيهات</h2>${fld("alertEmail", "يوصله تنبيه عند كل تسجيل جديد، ورفع وثيقة صاحب العمل، وإعادة الإرسال بعد التعديل", inp("alertEmail", st.alertEmail, 'type="email" dir="ltr"'))}</div></div>
      <div data-static="ops" hidden>${p2Card(st)}</div>
      <div data-static="request" hidden>${reqSetCard(st)}</div>
      <div data-static="channels" hidden>
      <div class="card"><h2 class="card-title">رمز موظف منصة التطوع</h2><p class="hint" style="margin:-10px 0 14px">رمز مستقل يفتح تبويب «منصة التطوع» فقط، بدون العقود والاعتماد والإعدادات. ${st.hasUploader ? "الرمز مضبوط." : "لم يُضبط بعد."}</p>${fld("upCode", "الرمز الجديد", inp("upCode", "", 'type="password" autocomplete="new-password" dir="ltr"'), "٦ خانات على الأقل. اتركه فارغا لإبقاء الحالي.")}</div>
      <div class="card"><h2 class="card-title">الواتساب (Kapso)</h2><p class="hint" style="margin:-10px 0 14px">يرسل رابط توقيع الميثاق لصاحب العمل وولي الأمر تلقائيا من رقم الجمعية. ${wa.ready ? '<b style="color:var(--green);font-weight:500">مفعّل</b>' : '<b style="color:var(--danger);font-weight:500">غير مفعّل</b>'}</p><div class="grid">
        <div class="grid grid-2">${fld("waPhoneId", "معرف رقم الواتساب (Phone Number ID)", inp("waPhoneId", wa.phoneNumberId, 'dir="ltr"'))}${fld("waKey", "مفتاح Kapso (API Key)", inp("waKey", "", 'type="password" autocomplete="new-password" dir="ltr" placeholder="' + (wa.hasKey ? "محفوظ، اكتب مفتاحا جديدا لاستبداله" : "") + '"'))}</div>
        <div class="grid grid-2">${fld("waTpl", "اسم قالب «تأكيد العقد» المعتمد", inp("waTpl", wa.template || "employer_signature", 'dir="ltr"'))}${fld("waLang", "لغة القالب", inp("waLang", wa.lang || "ar", 'dir="ltr"'))}</div>
        ${fld("waUrl", "عنوان الإرسال", inp("waUrl", wa.url || "", 'dir="ltr" placeholder="https://api.kapso.ai/meta/whatsapp/v24.0/{phone_number_id}/messages"'), "اتركه فارغا لاستخدام العنوان الافتراضي")}
        <p class="hint">نص القالب: السلام عليكم، طلب منك {{1}} التوقيع على ميثاق التطوع في {{2}} لدى جمعية غراس لتنمية الطفل. للاطلاع والتوقيع: {{3}}</p>
        ${wa.ready ? '<div class="row-actions"><input class="input" id="waTestTo" dir="ltr" inputmode="tel" maxlength="10" placeholder="05xxxxxxxx" style="max-width:200px"><button class="btn btn-line btn-sm" type="button" id="waTest">رسالة تجربة</button></div>' : ""}
      </div></div>
      <div class="card"><h2 class="card-title">رمز دخول اللوحة</h2><div class="grid grid-2">${fld("nc1", "الرمز الجديد", inp("nc1", "", 'type="password" autocomplete="new-password" dir="ltr"'))}${fld("nc2", "أعد كتابته", inp("nc2", "", 'type="password" autocomplete="new-password" dir="ltr"'))}</div><p class="hint" style="margin-top:8px">اتركه فارغا إذا ما تبي تغيّره.</p></div></div>
      <div class="row-actions" id="setBar" style="margin-top:18px" hidden><button class="btn btn-primary" type="button" id="setSave">حفظ الإعدادات</button><span style="flex:1"></span><button class="btn btn-ghost" type="button" id="logout">تسجيل الخروج</button></div></div>`;
    const DYN = ["managers", "charters", "letterhead", "seals", "org"], STAT = ["org", "ops", "request", "channels"];
    const showSec = (k) => {
      setSec = k;
      $$("#setNav [data-sec]").forEach((b) => b.setAttribute("aria-selected", b.dataset.sec === k));
      const on = $('#setNav [data-sec="' + k + '"]'), nav = $("#setNav");
      if (on && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
      $$("[data-static]").forEach((x) => { x.hidden = x.dataset.static !== k; });
      $("#setBar").hidden = !STAT.includes(k);
      const body = $("#setSecBody"); body.onclick = null; body.hidden = !DYN.includes(k);
      if (DYN.includes(k)) ADM.settingsSections[k](body);
    };
    $("#setNav").onclick = (e) => { const b = e.target.closest("[data-sec]"); if (b) showSec(b.dataset.sec); };
    showSec(setSec);
    const stamp = "";
    $("#logout").onclick = logout;
    if ($("#waTest")) $("#waTest").onclick = async (e) => {
      const to = T.toEn($("#waTestTo").value).replace(/\D/g, "");
      if (!/^05\d{8}$/.test(to)) { K.toast("اكتب جوالا صحيحا"); return; }
      e.target.disabled = true;
      try { await call("testWhatsapp", { to }); K.toast("أُرسلت رسالة التجربة"); } catch (x) { K.toast(x.message, 6000); } finally { e.target.disabled = false; }
    };
    $("#setSave").onclick = async (e) => {
      const em = $("#alertEmail").value.trim(), a = $("#nc1").value.trim(), b = $("#nc2").value.trim(), up = $("#upCode").value.trim();
      if (up && up.length < 6) { K.toast("رمز موظف المنصة ٦ خانات على الأقل"); return; }
      if (up && up === a) { K.toast("رمز موظف المنصة لازم يختلف عن رمز الإدارة"); return; }
      const waOut = { phoneNumberId: $("#waPhoneId").value.trim(), template: $("#waTpl").value.trim(), lang: $("#waLang").value.trim(), url: $("#waUrl").value.trim() };
      if ($("#waKey").value.trim()) waOut.apiKey = $("#waKey").value.trim();
      if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) { K.toast("البريد غير صحيح"); return; }
      if (a || b) { if (a !== b) { K.toast("الرمزان غير متطابقين"); return; } if (a.length < 6) { K.toast("رمز الدخول ٦ خانات على الأقل"); return; } }
      e.target.disabled = true;
      try {
        const phase2 = p2Read(); if (!phase2) { e.target.disabled = false; return; }
        await call("saveSettings", { alertEmail: em, stamp, newAdminCode: a, uploaderCode: up, wa: waOut, phase2 });
        if (a) { CODE = a; try { sessionStorage.setItem(SK, a); } catch (x) {} }
        await reload(); viewSettings(); K.toast("حُفظت الإعدادات");
      } catch (x) { K.toast(x.message); e.target.disabled = false; }
    };
  }

  Object.assign(VIEWS, { regs: viewRegs, volunteers: viewVolunteers, programs: viewPrograms, platform: viewPlatform, supervisors: viewSupervisors, settings: viewSettings });
  document.addEventListener("click", (e) => { if (e.target.closest("[data-logout]")) logout(); });

  // واجهة مشتركة لملفات الأجزاء (portal.js وما بعده)
  const ADM = window.ADM = {
    VIEWS, open: { reg: openReg }, call, modal, closeModal, hero, fld, inp, segH, ic, copyText, fmtDT, go, reload, tree, sapling,
    me: () => ME, isAdmin, env: () => ENV, data: () => D, editProject, setOnModalClose: (f) => { onModalClose = f; },
    addTab(key, label, roles, view, opts) { VIEWS[key] = view; if (opts && opts.adminIndex != null) ADMIN_TABS.splice(opts.adminIndex, 0, [key, label]); EXTRA_TABS.push([key, label, opts && opts.adminIndex != null ? roles.filter((r) => r !== "admin") : roles]); },
    get tab() { return tab; }
  };

  // دخول تلقائي: رابط بضغطة (#k=) أو جلسة محفوظة أو رمز الإدارة في نفس الجلسة
  window.addEventListener("DOMContentLoaded", async () => {
    const k = (location.hash.match(/[#&]k=([a-f0-9]{32,})/) || [])[1];
    if (k) {
      history.replaceState(null, "", location.pathname + location.search);
      try {
        const r = await T.call("magic", { k });
        SESS = r.sess; CODE = ""; try { localStorage.setItem(SK_SESS, SESS); } catch (e) {}
        setMe(await T.call("adminLogin", { sess: SESS, siteUrl: location.href })); afterEnter = { purpose: r.purpose, ref: r.ref };
        await enter(); return;
      } catch (e) { K.toast(e.message, 5000); }
    }
    let saved = "", sess = ""; try { saved = sessionStorage.getItem(SK) || ""; sess = localStorage.getItem(SK_SESS) || ""; } catch (e) {}
    if (sess) { try { const r = await T.call("adminLogin", { sess }); SESS = sess; setMe(r); await enter(); return; } catch (e) { try { localStorage.removeItem(SK_SESS); } catch (x) {} } }
    if (saved) { try { const r = await T.call("adminLogin", { admin: saved }); CODE = saved; setMe(r); await enter(); return; } catch (e) {} }
    K.stage.start($("#screenGate"));
  });
})();
