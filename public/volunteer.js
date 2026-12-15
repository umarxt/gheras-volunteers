/* تطوع غراس — واجهة المتطوع */
(function () {
  "use strict";
  const K = GherasKit, $ = K.$, $$ = K.$$, T = TG, esc = T.esc, toAr = T.toAr, S_ = T.STATUS;
  const DRAFT = "tg-draft-live", REGS = "tg-regs-live", ME = "tg-me-live";
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const QUALS = ["ثانوي", "دبلوم", "بكالوريوس", "ماجستير", "دكتوراه", "أخرى"];
  const MIN_AGE = 15; // لا يُقبل التسجيل لمن هم دون ١٥ سنة
  const ic = {
    cal: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0C18.5 15.4 12 21 12 21Z"/><circle cx="12" cy="10" r="2.3"/></svg>',
    seat: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3.5 19c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.8 14.2c2.4-.3 4.3 1.1 4.8 4.3"/></svg>',
    hour: '<svg viewBox="0 0 24 24"><path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9"/></svg>',
    tick: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M4 17v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20l1.2-4.6L15.8 4.8a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8Z"/></svg>'
  };
  const sapling = '<svg class="ss ss-small" viewBox="0 0 80 60"><path class="ground" d="M22 52h36"/><g class="sway" style="transform-origin:40px 52px"><path class="trunk" d="M40 52V33"/><path class="leaf leaf-l" d="M40 38c-3-8-10-11-17-10 1 7 7 12 17 10Z"/><path class="leaf leaf-r" d="M40 33c2-9 9-13 17-12-1 8-7 13-17 12Z"/></g></svg>';
  const tree = '<svg class="ss ss-large" viewBox="0 0 80 60"><path class="ground" d="M14 54h52"/><path class="trunk" d="M40 54V30M40 41l-7-6M40 37l6-5"/><g class="sway" style="transform-origin:40px 40px"><circle class="c-lime" cx="27" cy="26" r="11"/><circle class="c-teal" cx="53" cy="25" r="11"/><circle class="c-green" cx="40" cy="17" r="14"/></g></svg>';

  // ——— الحالة ———
  let programs = [];
  let S = blank();
  let pad = null;
  function blank() { return { vtoken: "", step: 0, mode: "new", token: null, person: {}, kind: "", programId: "", answers: {}, files: {}, agreed: false, employerPhone: "", note: "",
    inviteCode: "", join: null, roleId: "", role: null, schedText: "", guardianName: "", guardianPhone: "", govEmployee: "", pp: null, hasProof: false, proofFor: "", govMsg: "" }; }
  const program = () => (S.join && S.join.program.id === S.programId ? S.join.program : programs.find((p) => p.id === S.programId) || null);
  // المشاريع (من رابط الدعوة): الدور المختار، ومن عمره أقل من سن الرشد يوقّع ولي أمره
  const curRole = () => (S.join ? (S.join.roles || []).find((r) => r.id === S.roleId) || null : S.role);
  const isProject = () => { const p = program(); return !!(p && p.kind === "project"); };
  const minorAge = () => (S.join && S.join.minorAge) || 18;
  const isMinor = () => { if (!isProject()) return false; const a = T.ageParts(S.person.birthDate); return !!(a && a.y < minorAge()); };
  const general = () => programs.find((p) => p.kind === "general") || null;
  const needsEmployer = () => { const p = program(); return !!(p && p.employerSig && S.person.nationality && !T.isSaudi(S.person) && !isMinor()); };
  const steps = () => (S.mode === "edit" ? ["person", "details", "charter"] : S.inviteCode ? ["role", "person", "details", "charter"] : ["person", "path", "details", "charter"]);

  // ——— الشاشات ———
  const clearToasts = () => { if (window.UX && UX.clear) UX.clear(); };
  function show(id) {
    clearToasts();
    ["screenHome", "screenSteps", "screenStatus", "screenDone"].forEach((s) => ($("#" + s).hidden = s !== id));
    const inApp = id === "screenSteps" || id === "screenStatus";
    $("#topbar").hidden = !inApp;
    $("#dock").hidden = id !== "screenSteps";
    document.body.classList.toggle("stage-mode", !inApp);
    window.scrollTo(0, 0);
    inApp ? K.stage.stop() : K.stage.start($("#" + id));
  }

  // ——— حفظ المسودة ———
  let saveT;
  function saveDraft() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const ok = store.set(DRAFT, Object.assign({}, S, { agreed: false, savedAt: Date.now() }));
      if (!ok) store.set(DRAFT, Object.assign({}, S, { files: {}, pp: null, agreed: false, savedAt: Date.now() }));
      const st = $("#saveState"); st.textContent = "حُفظ في جهازك"; st.style.opacity = 1;
      clearTimeout(st._h); st._h = setTimeout(() => (st.style.opacity = 0), 1600);
    }, 400);
  }
  const localRegs = () => store.get(REGS, []);
  // بيانات المتطوع تُحفظ في جهازه بعد أول إرسال، فتُعبّأ تلقائيا في التسجيلات التالية (ومنها رقم الهوية)
  const rememberMe = (p) => store.set(ME, Object.assign({}, p));
  const savedMe = () => store.get(ME, null);
  function rememberReg(r) {
    const list = localRegs().filter((x) => x.token !== r.token);
    list.unshift(Object.assign({ at: Date.now() }, r));
    store.set(REGS, list.slice(0, 20));
  }

  // ——— الحقول ———
  const field = (id, label, html, req, hint) => `<div class="field" data-f="${id}"><label for="${id}">${label}${req ? '<span class="req">*</span>' : ""}</label>${html}${hint ? `<p class="hint">${hint}</p>` : ""}<p class="hint err" hidden></p></div>`;
  const input = (id, val, attrs) => `<input class="input" id="${id}" name="${id}" value="${esc(val || "")}" ${attrs || ""}>`;
  const seg = (name, opts, val, multi) => `<div class="seg" role="${multi ? "group" : "radiogroup"}" id="${name}">${opts.map((o) => `<label class="${(multi ? (val || []).includes(o) : val === o) ? "checked" : ""}"><input type="${multi ? "checkbox" : "radio"}" name="${name}" value="${esc(o)}" ${(multi ? (val || []).includes(o) : val === o) ? "checked" : ""}>${esc(o)}</label>`).join("")}</div>`;
  const segField = (name, label, opts, val, req, multi) => `<div class="field" data-f="${name}"><span class="field-label">${label}${req ? '<span class="req">*</span>' : ""}${multi ? ' <small class="hint" style="display:inline">يمكنك اختيار أكثر من خيار</small>' : ""}</span>${seg(name, opts, val, multi)}<p class="hint err" hidden></p></div>`;

  function hero(n, total, eyebrow, title, lead) {
    return `<div class="step-hero"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p class="lead">${lead}</p></div><div class="axis-num" aria-hidden="true">${toAr(n)}</div></div><div class="band" aria-hidden="true"></div>`;
  }
  const editNote = () => (S.mode === "edit" && S.note ? `<div class="note-box"><strong>ملاحظة الجمعية</strong>${esc(S.note)}</div>` : "");

  // ===================== الخطوات =====================
  function renderStep() {
    const list = steps(), key = list[S.step], n = S.step + 1, total = list.length;
    const host = $("#stepHost");
    let h = "";
    const eb = `${S.mode === "edit" ? "تعديل التسجيل — " : ""}الخطوة ${toAr(n)} من ${toAr(total)}`;
    if (key === "person") h = stepPerson(eb, n, total);
    if (key === "path") h = stepPath(eb, n, total);
    if (key === "role") h = stepRole(eb, n, total);
    if (key === "details") h = stepDetails(eb, n, total);
    if (key === "charter") h = stepCharter(eb, n, total);
    host.innerHTML = `<div class="wrap step">${h}</div>`;
    $("#progressFill").style.width = (n / total) * 100 + "%";
    $("#dockCount").textContent = `${toAr(n)} / ${toAr(total)}`;
    $("#prevBtn").textContent = S.step === 0 ? "الرئيسية" : "السابق";
    $("#nextBtn").textContent = key === "charter" ? (S.mode === "edit" ? "أعد الإرسال" : "أوافق وأرسل") : "التالي";
    $("#topbarTitle").textContent = { person: "بياناتك", path: "نوع التطوع", role: "الدور", details: "التفاصيل", charter: "ميثاق التطوع" }[key];
    if (key === "charter") mountCharter();
    window.scrollTo(0, 0);
  }

  // ١) البيانات الشخصية
  function stepPerson(eb, n, t) {
    const p = S.person;
    return hero(n, t, eb, "بياناتك الشخصية", "تُعبّأ مرة واحدة، وتُحفظ في جهازك حتى الإرسال") + editNote() +
      `<div class="card"><h2 class="card-title">الهوية والتواصل</h2><div class="grid grid-2">
        ${field("nationalId", "رقم الهوية أو الإقامة", input("nationalId", p.nationalId, 'inputmode="numeric" dir="ltr" maxlength="10" autocomplete="on"'), true, S.vtoken ? "بياناتك معبأة من سجلنا" : "١٠ أرقام. إن سبق لك التسجيل لدينا، نسترجع بياناتك تلقائيا")}
        ${field("phone", "رقم الجوال", input("phone", p.phone, 'inputmode="tel" dir="ltr" maxlength="10" placeholder="05xxxxxxxx" autocomplete="tel"'), true)}
        ${field("email", "البريد الإلكتروني", input("email", p.email, 'type="email" dir="ltr" autocomplete="email" placeholder="name@example.com"'), true, "تصلك عليه الوثيقة ورابط المتابعة")}
      </div></div>
      <div class="card"><h2 class="card-title">البيانات الأساسية</h2><div class="grid">
        ${field("name", "الاسم الرباعي", input("name", p.name, 'autocomplete="name"'), true)}
        <div class="grid grid-2">
          ${field("nationality", "الجنسية", input("nationality", p.nationality === "سعودي" ? "سعودي" : p.nationalityName || "", 'list="natList" autocomplete="off" placeholder="اختر أو ابحث"') + `<datalist id="natList">${T.NATIONALITIES.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>`, true)}
          ${segField("gender", "الجنس", ["ذكر", "أنثى"], p.gender, true)}
        </div>
        <div class="grid grid-3">
          ${field("birthDate", "تاريخ الميلاد", input("birthDate", p.birthDate, 'type="date" max="' + new Date().toISOString().slice(0, 10) + '"'), true, '<span class="age-hint" id="ageHint">' + ageHint(p.birthDate) + "</span>")}
          ${field("city", "المدينة", input("city", p.city || "الرياض"), true)}
          ${field("district", "الحي", input("district", p.district))}
        </div>
      </div></div>
      <div class="card"><h2 class="card-title">التعليم والعمل</h2><div class="grid">
        ${segField("qualification", "المؤهل الدراسي", QUALS, p.qualification, true)}
        <div class="grid grid-3">
          ${field("major", "التخصص", input("major", p.major))}
          ${field("employer", "جهة العمل", input("employer", p.employer))}
          ${field("jobTitle", "المسمى الوظيفي", input("jobTitle", p.jobTitle))}
        </div>
      </div></div>` + platformCard();
  }
  // ——— منصة العمل التطوعي: إثبات التسجيل فيها، والموظف الحكومي بحد ساعات شهري ———
  const GOV_HOURS = () => (S.join && S.join.govMonthHours) || 100;
  const proofOk = () => !!S.pp || (S.hasProof && S.proofFor === S.person.nationalId);
  function platformCard() {
    const gov = S.govEmployee, f = S.pp, had = proofOk() && !f;
    return `<div class="card" id="platformCard"><h2 class="card-title">المنصة الوطنية للعمل التطوعي</h2>
      <p style="margin:-6px 0 14px;color:var(--ink-2)">تُوثَّق ساعاتك في المنصة الوطنية للعمل التطوعي، لذا يلزم أن تكون مسجلا فيها.</p>
      <div class="grid">
        ${segField("govEmployee", "هل تعمل موظفا في جهة حكومية؟", ["نعم", "لا"], gov, true)}
        ${gov === "نعم" ? `<div class="note-box" id="govNote"><strong>يُقبل تسجيلك</strong>على ألا تتجاوز ساعاتك في غراس ${toAr(GOV_HOURS())} ساعة في الشهر، في كل مشاريعك مجتمعة. تشارك في التطوع العام، وفي الأدوار التي لا تتجاوز هذا الحد.</div>` : ""}
        <div class="field" data-f="platformProof"><span class="field-label">إثبات التسجيل في المنصة${had ? "" : '<span class="req">*</span>'}</span>
          <p class="hint" style="margin:0 0 8px">${had ? "لدينا إثبات تسجيلك من تسجيل سابق، ويمكنك رفع إثبات أحدث إن شئت." : "صورة من صفحتك الشخصية في منصة العمل التطوعي (volunteer.sa) يظهر فيها اسمك."}</p>
          <label class="drop">${ic.up.replace("<svg", '<svg width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"')}<span>اضغط لاختيار ملف (صورة أو PDF)</span><input type="file" hidden data-pp="1" accept="image/*,application/pdf"></label>
          <ul class="files">${f ? `<li><span class="fname">${esc(f.name)}</span><button type="button" data-rmpp="1" aria-label="حذف">×</button></li>` : ""}</ul><p class="hint err" hidden></p></div>
      </div></div>`;
  }
  // ——— التعرف على المتطوع المسجل: برقم الهوية فقط، وتتعبى بياناته مباشرة ———
  let lookedUp = "";
  async function startLookup(force) {
    const id = $("#nationalId").value;
    if (S.mode === "edit" || !/^[12]\d{9}$/.test(id) || (!force && lookedUp === id) || (S.vtoken && S.person.nationalId === id)) return;
    lookedUp = id;
    try {
      const r = await T.call("lookupStart", { nationalId: id });
      if (!r.found || $("#nationalId").value !== id) return;
      const keep = { email: S.person.email };
      S.person = Object.assign({}, r.person, { nationalId: id });
      if (!S.person.email && keep.email) S.person.email = keep.email;
      S.vtoken = r.vtoken || "";
      S.hasProof = !!r.hasPlatformProof; S.proofFor = r.hasPlatformProof ? id : "";
      if (r.govEmployee) S.govEmployee = r.govEmployee;
      saveDraft(); renderStep();
      topToast(`أهلا ${esc(String(r.person.name || "").split(" ")[0])}، استرجعنا بياناتك`, "عدّل ما تغيّر منها، وسنحدّثه في سجلك", 0, "user");
    } catch (e) { if (e && e.message) K.toast(e.message); }
  }

  // ——— العمر ———
  function ageHint(v) {
    const a = T.ageParts(v);
    if (a && a.y >= 1 && a.y < MIN_AGE) return `عمرك ${T.arCount(a.y, T.W_AM)}، ولا يُقبل التسجيل لمن هم دون ${toAr(MIN_AGE)} سنة`;
    return a && a.y >= 1 ? `عمرك ${T.arCount(a.y, T.W_AM)}` : "";
  }
  let ageT, ageShown = "";
  function updateAge(announce) {
    const v = ($("#birthDate") || {}).value || "";
    const h = $("#ageHint"); if (h) h.textContent = ageHint(v);
    clearTimeout(ageT);
    if (!announce) return;
    ageT = setTimeout(() => {
      const a = T.ageParts(v);
      if (!a || a.y < MIN_AGE || a.y > 100 || ageShown === v) return;
      ageShown = v;
      topToast(`عمرك اليوم ${T.ageSentence(a)}`, "وكل يوم منها فرصة لتزرع أثرا", 0, "rings");
    }, 650);
  }

  // ——— إشعار علوي لطيف ———
  const TT_ICONS = {
    work: '<svg class="spin" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5.6"/><circle cx="12" cy="12" r="2.2"/><path d="M12 2.6v3.8M12 17.6v3.8M2.6 12h3.8M17.6 12h3.8M5.4 5.4l2.7 2.7M15.9 15.9l2.7 2.7M18.6 5.4l-2.7 2.7M8.1 15.9l-2.7 2.7"/></svg>',
    rings: '<svg class="rings" viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="7.8"/><circle cx="12" cy="12" r="10"/><path d="M12 12l6.6 5.4"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8Z"/></svg>',
    cake: '<svg viewBox="0 0 24 24"><path d="M4 20h16M5 20v-6.5a1.5 1.5 0 0 1 1.5-1.5h11a1.5 1.5 0 0 1 1.5 1.5V20M5 15.5c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0M12 12V8.5M12 4.5c.9 1 .9 2 0 3-.9-1-.9-2 0-3Z"/></svg>',
    hour: '<svg viewBox="0 0 24 24"><path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="10" cy="8" r="3.6"/><path d="M3.5 20c.7-3.8 3.3-5.8 6.5-5.8 1.4 0 2.6.4 3.6 1M15 18.5l2 2 4-4.5"/></svg>'
  };
  function topToast(title, sub, ms, kind) {
    const t = $("#toastTop"); if (!t) return;
    t.dataset.kind = kind || "star";
    t.innerHTML = `<span class="tt-ic" aria-hidden="true">${TT_ICONS[kind] || TT_ICONS.star}</span><span class="tt-tx"><strong>${title}</strong>${sub ? `<span>${sub}</span>` : ""}</span>`;
    t.classList.remove("show"); void t.offsetWidth; t.classList.add("show");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), ms || 5200);
  }
  const natOf = (v) => (!v ? "" : v === "سعودي" ? "سعودي" : "غير سعودي");
  function readPerson() {
    const g = (id) => { const el = $("#" + id); return el ? el.value.trim() : ""; };
    const r = (n) => ($(`input[name="${n}"]:checked`) || {}).value || "";
    Object.assign(S.person, {
      nationalId: T.toEn(g("nationalId")), phone: T.toEn(g("phone")), email: g("email"), name: g("name").replace(/\s+/g, " "),
      nationality: natOf(g("nationality")), nationalityName: natOf(g("nationality")) === "غير سعودي" ? g("nationality") : "",
      gender: r("gender"), birthDate: g("birthDate"), city: g("city"), district: g("district"),
      qualification: r("qualification"), major: g("major"), employer: g("employer"), jobTitle: g("jobTitle")
    });
    if ($('input[name="govEmployee"]')) S.govEmployee = r("govEmployee");
  }
  function err(f, msg) {
    const box = $(`[data-f="${f}"]`); if (!box) return;
    const e = $(".err", box); e.hidden = !msg; e.textContent = msg || ""; e.style.color = "var(--danger)";
    const i = $(".input", box); if (i) i.classList.toggle("bad", !!msg);
    const sg = $(".seg", box); if (sg) sg.classList.toggle("bad", !!msg);
  }
  function validatePerson() {
    readPerson();
    const p = S.person, bad = [];
    const chk = (f, cond, msg) => { err(f, cond ? "" : msg); if (!cond) bad.push(f); };
    chk("nationalId", /^[12]\d{9}$/.test(p.nationalId), "رقم الهوية أو الإقامة ١٠ أرقام ويبدأ بـ ١ أو ٢");
    if (p.nationality && /^[12]\d{9}$/.test(p.nationalId)) {
      if (p.nationality === "سعودي" && p.nationalId[0] !== "1") { err("nationalId", "رقم الهوية الوطنية يبدأ بـ ١"); bad.push("nationalId"); }
      if (p.nationality === "غير سعودي" && p.nationalId[0] !== "2") { err("nationalId", "رقم الإقامة يبدأ بـ ٢"); bad.push("nationalId"); }
    }
    chk("phone", /^05\d{8}$/.test(p.phone), "رقم الجوال ١٠ أرقام ويبدأ بـ ٠٥");
    chk("email", /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(p.email), "اكتب بريدا صحيحا");
    chk("name", p.name.split(" ").filter(Boolean).length >= 3, "اكتب الاسم كاملا (ثلاثي على الأقل)");
    chk("nationality", p.nationality === "سعودي" || T.NATIONALITIES.includes(p.nationalityName), "اختر الجنسية من القائمة");
    chk("gender", !!p.gender, "اختر الجنس");
    chk("birthDate", !!p.birthDate, "اختر تاريخ الميلاد");
    if (p.birthDate) { const a = T.ageParts(p.birthDate); if (!a || a.y < MIN_AGE) { err("birthDate", `نعتذر، لا يُقبل التسجيل لمن هم دون ${toAr(MIN_AGE)} سنة`); bad.push("birthDate"); } }
    chk("city", !!p.city, "اكتب المدينة");
    chk("qualification", !!p.qualification, "اختر المؤهل");
    chk("govEmployee", S.govEmployee === "لا" || S.govEmployee === "نعم", "حدد هل تعمل موظفا في جهة حكومية");
    chk("platformProof", proofOk(), "أرفق إثبات تسجيلك في منصة العمل التطوعي");
    return bad;
  }

  // ٢) نوع التطوع
  function progArt(p) { return p.image ? `<img src="${esc(p.image)}" alt="">` : (p.kind === "general" ? sapling : tree); }
  function progChips(p) {
    const c = [];
    if (p.days && p.days.length) c.push(`<span class="chip">${ic.cal}${esc(p.days.join("، "))}</span>`);
    if (p.timeFrom) c.push(`<span class="chip">${ic.clock}${esc(T.programTime(p))}</span>`);
    if (p.hours) c.push(`<span class="chip">${ic.hour}${toAr(p.hours)} ساعة</span>`);
    if (p.seatsLeft != null) c.push(`<span class="chip ${p.seatsLeft ? "" : "warn"}">${ic.seat}${p.seatsLeft ? `متبقي ${toAr(p.seatsLeft)} مقعد` : "اكتملت المقاعد"}</span>`);
    if (p.gender && p.gender !== "الكل") c.push(`<span class="chip">${p.gender === "رجال" ? "للرجال" : "للنساء"}</span>`);
    return `<div class="chips">${c.join("")}</div>`;
  }
  function blocked(p) {
    if (p.seatsLeft === 0) return "اكتملت المقاعد";
    if (p.gender === "رجال" && S.person.gender === "أنثى") return "هذا البرنامج للرجال";
    if (p.gender === "نساء" && S.person.gender === "ذكر") return "هذا البرنامج للنساء";
    return "";
  }
  function stepPath(eb, n, t) {
    const gen = general(), progs = programs.filter((p) => p.kind !== "general");
    const kind = S.kind || (gen ? "" : "program");
    let h = hero(n, t, eb, "أتطوع في", "اختر التطوع العام، أو أحد برامجنا المفتوحة للتسجيل");
    h += `<div class="card"><div class="size-cards" role="radiogroup" aria-label="نوع التطوع">
      ${gen ? `<label class="size-card ${kind === "general" ? "checked" : ""}"><input type="radio" name="kind" value="general" ${kind === "general" ? "checked" : ""}><span class="size-scene" aria-hidden="true">${sapling}</span><h4>تطوع عام</h4><p>${esc(gen.desc || "انضم إلى فريق متطوعي غراس، وسنرشحك للفرص المناسبة لك.")}</p></label>` : ""}
      <label class="size-card ${kind === "program" ? "checked" : ""}"><input type="radio" name="kind" value="program" ${kind === "program" ? "checked" : ""}><span class="size-scene" aria-hidden="true">${tree}</span><h4>برنامج محدد</h4><p>${progs.length ? `اختر من ${toAr(progs.length)} ${progs.length > 2 && progs.length < 11 ? "برامج" : "برنامج"} مفتوحة للتسجيل، بأيامها وساعاتها.` : "لا توجد برامج مفتوحة حاليا."}</p></label>
    </div>
    <div class="extra ${kind === "program" ? "open" : ""}" data-show-when="kind=program"><div><div class="extra-in" style="padding-top:8px">
      <p class="field-label" style="margin:10px 0 0">اختر البرنامج<span class="req">*</span></p>
      <div class="prog-list" role="radiogroup" aria-label="البرامج">
        ${progs.length ? progs.map((p) => { const b = blocked(p), on = S.programId === p.id; return `<label class="prog-card ${on ? "checked" : ""} ${b ? "off" : ""}"><input type="radio" name="programId" value="${esc(p.id)}" ${on ? "checked" : ""} ${b ? "disabled" : ""}><span class="prog-img" aria-hidden="true">${progArt(p)}</span><span><h4>${esc(p.name)}</h4><p>${esc(p.desc || "")}</p>${progChips(p)}${b ? `<p class="hint" style="color:var(--danger);margin-top:8px">${b}</p>` : ""}</span><span class="prog-tick" aria-hidden="true">${ic.tick}</span></label>`; }).join("") : '<p class="empty">لا توجد برامج مفتوحة حاليا</p>'}
      </div>
    </div></div></div></div>`;
    return h;
  }

  // ٢-ب) الدور في المشروع (رابط الدعوة): المهام والساعات والتكاليف قبل الالتزام
  function roleCostLine(r) {
    const b = T.COST_BASIS_TEXT[r.costBasis] || "", m = (v) => toAr(Math.round(Number(v) * 100) / 100) + " ريال";
    const parts = [];
    if (Number(r.transport)) parts.push("نقل " + m(r.transport) + b);
    if (Number(r.meal)) parts.push("إعاشة " + m(r.meal) + b);
    return parts.join("، ");
  }
  function roleFacts(r) {
    const c = [];
    if (r.hours) c.push(`<span class="chip">${ic.hour}${T.arCount(Number(r.hours), T.W_HOUR)}</span>`);
    if (Number(r.hourRate)) c.push(`<span class="chip">أجر الساعة ${toAr(r.hourRate)} ريال</span>`);
    const cost = roleCostLine(r); if (cost) c.push(`<span class="chip">${esc(cost)}</span>`);
    if (r.childContact) c.push('<span class="chip warn">تعامل مباشر مع الأطفال</span>');
    if (r.left != null) c.push(`<span class="chip ${r.left ? "" : "warn"}">${ic.seat}${r.left ? `متبقي ${toAr(r.left)}` : "اكتمل العدد"}</span>`);
    if (govOver(r)) c.push(`<span class="chip warn">يتجاوز ${toAr(GOV_HOURS())} ساعة في الشهر</span>`);
    return `<div class="chips">${c.join("")}</div>`;
  }
  const govOver = (r) => S.govEmployee === "نعم" && Number(r.monthMax) > GOV_HOURS();
  function joinBlocked() {
    const p = program();
    if (!S.join.open) return "التسجيل في هذا المشروع مغلق حاليا";
    return p ? blocked(p) : "";
  }
  function stepRole(eb, n, t) {
    const j = S.join, p = j.program, jb = joinBlocked();
    let h = hero(n, t, eb, esc(p.name), "اختر دورك، واطّلع على مهامه وساعاته وتكاليفه قبل الالتزام، وتنتقل جميعها إلى ميثاقك");
    h += `<div class="card"><dl class="detail-grid" style="margin:0">
      ${p.location ? `<div class="detail"><dt>المكان</dt><dd>${esc(p.location)}</dd></div>` : ""}
      ${p.startDate ? `<div class="detail"><dt>المدة</dt><dd>من ${esc(T.fmtDate(p.startDate))}${p.endDate ? " إلى " + esc(T.fmtDate(p.endDate)) : ""}</dd></div>` : ""}
      ${j.scheduleText ? `<div class="detail wide"><dt>ساعات الأيام</dt><dd>${esc(j.scheduleText)}</dd></div>` : ""}
      ${j.totals && j.totals.hours ? `<div class="detail"><dt>إجمالي الساعات</dt><dd>${T.arCount(j.totals.hours, T.W_HOUR)} في ${toAr(j.totals.sessions)} ${j.totals.sessions > 2 && j.totals.sessions < 11 ? "أيام" : "يوما"}</dd></div>` : ""}
    </dl>${p.desc ? `<p style="margin:14px 0 0;color:var(--ink-2)">${esc(p.desc)}</p>` : ""}</div>`;
    if (jb) return h + `<div class="note-box bad"><strong>نعتذر</strong>${esc(jb)}</div>`;
    if (S.govMsg) h += `<div class="note-box bad" id="govRoleNote"><strong>اختر دورا آخر</strong>${esc(S.govMsg)}</div>`;
    else if (S.govEmployee === "نعم" && (j.roles || []).length && (j.roles || []).every(govOver)) h += `<div class="note-box bad"><strong>لا يناسب هذا المشروع الموظف الحكومي</strong>كل أدواره تتجاوز ${toAr(GOV_HOURS())} ساعة في الشهر. يمكنك التسجيل في التطوع العام.</div>`;
    h += `<div class="card"><h2 class="card-title">الأدوار</h2><div class="prog-list" role="radiogroup" aria-label="الأدوار">
      ${(j.roles || []).map((r) => { const off = !r.left || govOver(r), on = S.roleId === r.id && !off; return `<label class="prog-card role-card ${on ? "checked" : ""} ${off ? "off" : ""}"><input type="radio" name="roleId" value="${esc(r.id)}" ${on ? "checked" : ""} ${off ? "disabled" : ""}><span><h4>${esc(r.title)}</h4>${r.tasks ? `<p>${esc(r.tasks)}</p>` : ""}${roleFacts(r)}</span><span class="prog-tick" aria-hidden="true">${ic.tick}</span></label>`; }).join("") || '<p class="empty">لا توجد أدوار</p>'}
    </div>
    ${(j.roles || []).some((r) => r.childContact) ? '<p class="hint" style="margin-top:12px">الأدوار التي فيها تعامل مباشر مع الأطفال تحتاج استيفاء متطلبات الحماية قبل التسكين، وتستوفيها من صفحة المتابعة بعد الإرسال.</p>' : ""}</div>`;
    return h;
  }
  function roleSummary() {
    const r = curRole(); if (!r) return "";
    return `<div class="card"><h2 class="card-title">دورك: ${esc(r.title)}</h2>${r.tasks ? `<p style="margin:-6px 0 12px;color:var(--ink-2)">${esc(r.tasks)}</p>` : ""}${roleFacts(Object.assign({}, r, { left: null }))}
      ${S.schedText || (S.join && S.join.scheduleText) ? `<p class="hint" style="margin-top:12px">${esc(S.schedText || S.join.scheduleText)}</p>` : ""}</div>`;
  }
  function guardianCard() {
    if (!isMinor()) return "";
    return `<div class="card"><h2 class="card-title">ولي الأمر</h2>
      <p style="margin:-6px 0 14px;color:var(--ink-2)">عمرك أقل من ${toAr(minorAge())} سنة، لذا يوقّع ولي أمرك الميثاق معك. بعد الإرسال يصله رابط عبر الواتساب ليقرأ الميثاق ويوقّع من جواله.</p>
      <div class="grid grid-2">${field("guardianName", "اسم ولي الأمر", input("guardianName", S.guardianName, 'autocomplete="off"'), true)}
      ${field("guardianPhone", "جوال ولي الأمر", input("guardianPhone", S.guardianPhone, 'inputmode="tel" dir="ltr" maxlength="10" placeholder="05xxxxxxxx" autocomplete="off"'), true)}</div></div>`;
  }

  // ٣) التفاصيل والأسئلة
  function qField(q) {
    const id = "q_" + q.id, v = S.answers[q.id], req = !!q.required;
    switch (q.type) {
      case "long": return field(id, esc(q.label), `<textarea class="textarea" id="${id}" name="${id}">${esc(v || "")}</textarea>`, req);
      case "number":
        if (q.id === "q_hours") return field(id, esc(q.label), input(id, v, 'inputmode="numeric" dir="ltr" maxlength="1" placeholder="من ١ إلى ٨"'), req, `<span id="weeklyHint">${weeklyText()}</span>`);
        return field(id, esc(q.label), input(id, v, 'inputmode="numeric" dir="ltr"'), req);
      case "date": return field(id, esc(q.label), input(id, v, 'type="date"'), req);
      case "choice": return segField(id, esc(q.label), q.options || [], v, req);
      case "multi": return segField(id, esc(q.label), q.options || [], v || [], req, true);
      case "yesno": return segField(id, esc(q.label), ["نعم", "لا"], v, req);
      case "file": {
        const f = S.files[q.id];
        return `<div class="field" data-f="${id}"><span class="field-label">${esc(q.label)}${req ? '<span class="req">*</span>' : ""}</span>
          <label class="drop">${ic.up.replace("<svg", '<svg width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"')}<span>اضغط لاختيار ملف (صورة أو PDF)</span><input type="file" hidden data-q="${esc(q.id)}" accept="image/*,application/pdf"></label>
          <ul class="files">${f ? `<li><span class="fname">${esc(f.name)}</span><button type="button" data-rmq="${esc(q.id)}" aria-label="حذف">×</button></li>` : ""}</ul><p class="hint err" hidden></p></div>`;
      }
      default: return field(id, esc(q.label), input(id, v), req);
    }
  }
  // الساعات اليومية × عدد الأيام المتاحة = الساعات الأسبوعية (تظهر فقط، ويُحفظ اليومي)
  function weeklyText() {
    const h = Number(T.toEn(S.answers.q_hours || "")), n = (S.answers.q_days || []).length;
    if (!h || h > 8) return "الحد ٨ ساعات في اليوم";
    if (!n) return "اختر الأيام المتاحة لنحسب ساعاتك في الأسبوع";
    return `أي ${T.arCount(h * n, T.W_HOUR)} أسبوعيا`;
  }
  function detailsCard(p) {
    const d = [];
    const add = (k, v, wide) => { if (v) d.push(`<div class="detail ${wide ? "wide" : ""}"><dt>${k}</dt><dd>${esc(v)}</dd></div>`); };
    add("المكان", p.location);
    if (p.startDate) add("المدة", `من ${T.fmtDate(p.startDate)}${p.endDate ? " إلى " + T.fmtDate(p.endDate) : ""}`);
    add("الأيام", (p.days || []).join("، "));
    add("الوقت", T.programTime(p));
    if (p.hours) add("الساعات التطوعية", toAr(p.hours) + " ساعة");
    if (p.seatsLeft != null) add("المقاعد المتبقية", toAr(p.seatsLeft));
    (p.extras || []).forEach((x) => add(x.k, x.v, (x.v || "").length > 40));
    return `<div class="card">${p.image ? `<img class="prog-hero-img" src="${esc(p.image)}" alt="">` : ""}<h2 class="card-title">${esc(p.name)}</h2>${p.desc ? `<p style="margin:-8px 0 18px;color:var(--ink-2)">${esc(p.desc)}</p>` : ""}${d.length ? `<dl class="detail-grid" style="margin:0">${d.join("")}</dl>` : ""}</div>`;
  }
  function hoursBanner(p) {
    const n = Number(p.hours);
    return `<div class="hours-banner"><svg class="hg" viewBox="0 0 40 56" aria-hidden="true"><path class="hg-frame" d="M6 3h28M6 53h28M9 3c0 13 9 16 9 25S9 40 9 53M31 3c0 13-9 16-9 25s9 12 9 25"/><path class="hg-top" d="M12 12h16c-1 6-6 9-8 12-2-3-7-6-8-12Z"/><path class="hg-bot" d="M11 50c1-6 5-9 9-11 4 2 8 5 9 11Z"/><path class="hg-sand" d="M20 25v16"/></svg>
      <div><p class="hb-k">بنهاية هذه الفرصة تحصل على</p><p class="hb-n"><b>${toAr(n)}</b> ${n === 1 ? "ساعة" : n === 2 ? "ساعتين" : n <= 10 ? "ساعات" : "ساعة"} تطوعية</p><p class="hb-s">${p.days && p.days.length ? esc(p.days.join("، ")) + (p.timeFrom ? " — " + esc(T.programTime(p)) : "") : "تُضاف إلى رصيدك بعد إتمام البرنامج"}</p></div></div>`;
  }
  function stepDetails(eb, n, t) {
    const p = program();
    if (!p) return '<p class="empty">البرنامج غير متاح</p>';
    const qs = p.questions || [];
    if (p.kind === "project") return hero(n, t, eb, "دورك والتفاصيل", qs.length ? "راجع دورك، وأجب عن أسئلة المشروع" : "راجع دورك قبل الميثاق") + editNote() +
      roleSummary() + guardianCard() +
      (qs.length ? `<div class="card"><h2 class="card-title">أسئلة المشروع</h2><div class="grid">${qs.map(qField).join("")}</div></div>` : "");
    return hero(n, t, eb, p.kind === "general" ? "التطوع العام" : "تفاصيل البرنامج", p.kind === "general" ? "عرّفنا باهتماماتك ووقتك" : "اطّلع على تفاصيل البرنامج، وأجب عن أسئلته") + editNote() +
      (p.kind !== "general" && Number(p.hours) ? hoursBanner(p) : "") +
      (p.kind === "general" ? "" : detailsCard(p)) +
      (qs.length ? `<div class="card"><h2 class="card-title">${p.kind === "general" ? "اهتماماتك ووقتك" : "أسئلة البرنامج"}</h2><div class="grid">${qs.map(qField).join("")}</div></div>` : "");
  }
  function readGuardian() {
    const n = $("#guardianName"), ph = $("#guardianPhone");
    if (n) S.guardianName = n.value.replace(/\s+/g, " ").trim();
    if (ph) S.guardianPhone = T.toEn(ph.value).replace(/\D/g, "").slice(0, 10);
  }
  function readAnswers() {
    readGuardian();
    const p = program(); if (!p) return;
    (p.questions || []).forEach((q) => {
      const id = "q_" + q.id;
      if (q.type === "file") return;
      if (q.type === "multi") S.answers[q.id] = $$(`input[name="${id}"]:checked`).map((i) => i.value);
      else if (["choice", "yesno"].includes(q.type)) S.answers[q.id] = ($(`input[name="${id}"]:checked`) || {}).value || "";
      else { const el = $("#" + id); if (el) S.answers[q.id] = el.value.trim(); }
    });
  }
  function validateDetails() {
    readAnswers();
    const p = program(), bad = [];
    (p.questions || []).forEach((q) => {
      const v = S.answers[q.id], id = "q_" + q.id;
      const empty = q.type === "file" ? !S.files[q.id] : Array.isArray(v) ? !v.length : !v;
      let ok = !q.required || !empty, msg = q.type === "file" ? "أرفق الملف" : "هذا الحقل مطلوب";
      if (ok && q.id === "q_hours" && v) { const n = Number(T.toEn(v)); if (!(n >= 1 && n <= 8)) { ok = false; msg = "اكتب رقما من ١ إلى ٨ ساعات"; } }
      err(id, ok ? "" : msg);
      if (!ok) bad.push(id);
    });
    if (isMinor() && $("#guardianName")) {
      const chk = (f, c, m) => { err(f, c ? "" : m); if (!c) bad.unshift(f); };
      chk("guardianPhone", /^05\d{8}$/.test(S.guardianPhone) && S.guardianPhone !== S.person.phone, S.guardianPhone === S.person.phone ? "هذا جوالك أنت، اكتب جوال ولي أمرك" : "جوال ولي الأمر ١٠ أرقام ويبدأ بـ ٠٥");
      chk("guardianName", S.guardianName.split(" ").filter(Boolean).length >= 2, "اكتب اسم ولي الأمر");
    }
    return bad;
  }

  // ٤) الميثاق
  function charterHtml(p) { return charterFor(S.person, p, S.mode === "edit" ? S.regId : "يصدر بعد الإرسال", { role: curRole(), scheduleText: S.schedText || (S.join && S.join.scheduleText) || "", guardianName: isMinor() ? S.guardianName : "", guardianPhone: isMinor() ? S.guardianPhone : "", employerRequired: needsEmployer(), employerPhone: S.employerPhone || "" }); }
  function charterFor(person, p, regId, extra) {
    const map = T.placeholderMap(person, p, Object.assign({ regId }, extra || {}), null);
    const raw = p.charterText || "";
    if (!raw.trim()) return `<h3>ميثاق التطوع — ${esc(p.name)}</h3><p>يلتزم المتطوع بأنظمة جمعية غراس لتنمية الطفل وقيمها، والمحافظة على سلامة الأطفال وخصوصيتهم، والحضور في المواعيد المحددة.</p>`;
    const strip = (s) => s.replace(/\[\/?(b|u|center|left|right|justify)\]|\[(size|color)=[^\]]*\]|\[\/(size|color)\]/g, "");
    const fillH = (s) => esc(strip(s)).replace(/\{([^{}\n]{1,40})\}/g, (a, k) => {
      k = T.phKey(k);
      if (T.IMAGE_KEYS.includes(k)) return `<span class="sig-slot">${k === "الختم" ? "" : "يظهر التوقيع هنا"}</span>`;
      const v = map[k];
      return v ? `<mark>${esc(v)}</mark>` : "";
    }).replace(/\[br\]/g, "<br>");
    // [table] … [/table] — نفس صيغة worker/pdf.js: الخلايا بينها «|»، [head] صف عنوان، [side=…] عنوان عمودي
    const SPAN = { 1: [4], 2: [1, 3], 3: [1, 1, 2], 4: [1, 1, 1, 1] };
    const tableHtml = (src) => {
      const groups = []; let g = null;
      src.split("\n").forEach((ln) => {
        ln = ln.trim(); if (!ln) return;
        const m = /^\[side=([^\]]*)\]$/.exec(ln);
        if (m) { g = { label: m[1], rows: [] }; groups.push(g); return; }
        if (ln === "[/side]") { g = null; return; }
        ln = ln.replace(/^\[w=[\d.,\s]+\]/, "").trim();
        const head = /^\[head\]/.test(ln), row = { head, cells: ln.replace(/^\[head\]/, "").split("|").map((c) => c.trim()) };
        if (g) g.rows.push(row); else groups.push({ label: null, rows: [row] });
      });
      // على الجوال: الصف ذو الخانات الأربع يصير صفين (عنوان وقيمة لكل منهما)
      if (window.innerWidth < 600) groups.forEach((gr) => { gr.rows = gr.rows.flatMap((row) => row.cells.length === 4 ? [{ head: row.head, cells: row.cells.slice(0, 2) }, { head: row.head, cells: row.cells.slice(2) }] : [row]); });
      const side = groups.some((x) => x.label != null);
      const rows = groups.map((gr) => gr.rows.map((row, ri) => {
        const n = row.cells.length, sp = SPAN[n] || row.cells.map(() => 1);
        const lead = side && ri === 0 ? (gr.label != null ? `<th class="side" rowspan="${gr.rows.length}" scope="rowgroup"><span>${esc(gr.label)}</span></th>` : `<td rowspan="${gr.rows.length}" style="border:0"></td>`) : "";
        return `<tr>${lead}${row.cells.map((c, i) => `<td colspan="${sp[i] || 1}" class="${row.head ? "head" : n > 1 && i % 2 === 0 ? "lbl" : ""}${/\[br\]/.test(c) || c.length > 90 ? " long" : ""}">${fillH(c)}</td>`).join("")}</tr>`;
      }).join("")).join("");
      return `<table class="ch-table">${side ? '<col style="width:34px">' : ""}<col><col><col><col><tbody>${rows}</tbody></table>`;
    };
    const out = []; let first = true;
    T.applyIf(raw.replace(/\r\n?/g, "\n"), map).split(/\[table\]([\s\S]*?)\[\/table\]/).forEach((seg, i) => {
      if (i % 2) { out.push(tableHtml(seg)); first = false; return; }
      seg.split("\n").forEach((line) => {
        if (!line.trim()) return;
        out.push(first ? `<h3>${fillH(line)}</h3>` : `<p>${fillH(line)}</p>`); first = false;
      });
    });
    return out.join("");
  }
  function stepCharter(eb, n, t) {
    const p = program(), emp = needsEmployer();
    return hero(n, t, eb, "ميثاق التطوع", "اقرأ الميثاق بعد تعبئته ببياناتك، ثم وقّع") + editNote() +
      (isMinor() ? `<div class="safety-note"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5 4 5.5v6c0 5 3.4 9 8 10.5 4.6-1.5 8-5.5 8-10.5v-6l-8-3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg><span>بعد توقيعك يصل رابط التوقيع إلى ولي أمرك <strong style="font-weight:500">${esc(S.guardianName)}</strong> عبر الواتساب، وحين يوقّع يصل طلبك إلى مدير المشروع.</span></div>` : "") +
      (emp ? `<div class="safety-note"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5 4 5.5v6c0 5 3.4 9 8 10.5 4.6-1.5 8-5.5 8-10.5v-6l-8-3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg><span>يتطلب هذا البرنامج توقيع <strong style="font-weight:500">صاحب العمل</strong>. بعد الإرسال يصله رابط عبر الواتساب ليقرأ الميثاق ويوقّع من جواله، ونبلغك فور توقيعه.</span></div>` : "") +
      `<div class="card"><h2 class="card-title">نص الميثاق</h2>
        <div class="paper" id="paper" tabindex="0" aria-label="نص الميثاق"><img class="paper-logo" src="assets/logo.png" alt="">${charterHtml(p)}</div>
        <p class="read-more">الأجزاء المظللة مأخوذة من بياناتك، ويُضاف ختم الجمعية وتوقيعها عند الاعتماد.</p>
      </div>
      <div class="card"><h2 class="card-title">توقيعك</h2><div class="grid">
        <label class="agree ${S.agreed ? "checked" : ""}" id="agreeBox"><input type="checkbox" id="agree" ${S.agreed ? "checked" : ""}><span class="box" aria-hidden="true">${ic.tick}</span><span>قرأت ميثاق التطوع، وأوافق على كل ما فيه، وأقرّ بصحة بياناتي.</span></label>
        <div class="sigpad" id="sigpad"></div>
        <p class="hint">التوقيع يُحفظ مع الميثاق، ويظهر في الوثيقة المعتمدة.</p>
      </div></div>` +
      (emp ? `<div class="card"><h2 class="card-title">صاحب العمل</h2><div class="grid">${field("employerPhone", "جوال صاحب العمل", input("employerPhone", S.employerPhone, 'inputmode="tel" dir="ltr" maxlength="10" placeholder="05xxxxxxxx" autocomplete="off"'), true, "يصله رابط عبر الواتساب ليوقّع الميثاق إلكترونيا.")}</div></div>` : "");
  }
  function mountCharter() {
    pad = SignPad($("#sigpad"));
    $("#agree").addEventListener("change", (e) => { S.agreed = e.target.checked; $("#agreeBox").classList.toggle("checked", S.agreed); $("#agreeBox").classList.remove("bad"); });
    const ep = $("#employerPhone");
    if (ep) ep.addEventListener("input", () => { ep.value = T.toEn(ep.value).replace(/\D/g, "").slice(0, 10); S.employerPhone = ep.value; err("employerPhone", ""); saveDraft(); });
  }

  // ——— التنقل ———
  // اختيار التطوع العام أو برنامج ينقل للخطوة التالية تلقائيا بعد لحظة
  let autoT;
  function autoNext(ms) {
    clearTimeout(autoT);
    const at = S.step;
    autoT = setTimeout(() => { if (S.step === at && steps()[S.step] === "path") next(); }, ms || 450);
  }
  async function next() {
    const key = steps()[S.step];
    if (key === "person") {
      const bad = validatePerson();
      if (bad.length) return focusBad(bad);
      if (S.inviteCode && joinBlocked()) { K.toast(joinBlocked()); return; }
      if (!(await contactOk())) return;
      if (S.govEmployee === "نعم" && S.inviteCode && !(await govOk({ code: S.inviteCode, roleId: S.roleId }))) return;
    }
    if (key === "path") {
      const kind = ($('input[name="kind"]:checked') || {}).value;
      if (!kind) { K.toast("اختر نوع التطوع"); return; }
      S.kind = kind;
      if (kind === "general") S.programId = general().id;
      else {
        const pid = ($('input[name="programId"]:checked') || {}).value;
        if (!pid) { K.toast("اختر البرنامج"); $(".prog-list").scrollIntoView({ behavior: "smooth", block: "center" }); return; }
        S.programId = pid;
      }
      if (blocked(program())) { K.toast(blocked(program())); return; }
      if (S.govEmployee === "نعم" && program().kind === "program" && !(await govOk({ programId: S.programId }))) return;
    }
    if (key === "role") {
      if (joinBlocked()) { K.toast(joinBlocked()); return; }
      const rid = ($('input[name="roleId"]:checked') || {}).value;
      if (!rid) { K.toast("اختر الدور"); return; }
      S.roleId = rid; S.govMsg = "";
    }
    if (key === "details") { const bad = validateDetails(); if (bad.length) return focusBad(bad); }
    if (key === "charter") return submit();
    S.step++; saveDraft(); clearToasts(); renderStep();
  }
  // ينقل إلى خطوة ويظلل حقلا فيها برسالة (أخطاء الخادم وحقول الخطوات السابقة)
  function backTo(key, f, msg) {
    const i = steps().indexOf(key); if (i < 0) { K.toast(msg, 5000); return; }
    S.step = i; saveDraft(); clearToasts(); renderStep();
    if (f) { err(f, msg); focusBad([f]); } else K.toast(msg, 5000);
  }
  // الجوال والبريد لهوية واحدة: نتحقق مبكرا، والخادم يتحقق عند الإرسال
  async function contactOk() {
    let r;
    try { r = await T.call("contactCheck", { nationalId: S.person.nationalId, phone: S.person.phone, email: S.person.email }); } catch (e) { return true; }
    const bad = [];
    if (r.phone) { err("phone", r.phone); bad.push("phone"); }
    if (r.email) { err("email", r.email); bad.push("email"); }
    if (bad.length) { focusBad(bad); return false; }
    return true;
  }
  // الموظف الحكومي: هل يناسبه الدور أو البرنامج مع تسجيلاته الأخرى؟
  async function govOk(where) {
    let r;
    try { r = await T.call("govCheck", Object.assign({ nationalId: S.person.nationalId }, where)); } catch (e) { return true; }
    if (r.fits !== false) { S.govMsg = ""; return true; }
    if (where.code) { S.govMsg = r.msg; S.roleId = ""; backTo("role", "", r.msg); }
    else { err("govEmployee", r.msg); focusBad(["govEmployee"]); }
    return false;
  }
  function focusBad(bad) {
    const el = $(`[data-f="${bad[0]}"]`);
    if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); const i = $("input,textarea", el); if (i && i.type !== "radio" && i.type !== "checkbox" && i.type !== "file") setTimeout(() => i.focus({ preventScroll: true }), 300); }
    const n = $$("#screenSteps .input.bad, #screenSteps .seg.bad, #screenSteps .sigpad.bad, #screenSteps .agree.bad").length || bad.length;
    const old = $("#screenSteps .ux-sum"); if (old) old.remove();
    const first = $("#screenSteps .card");
    if (first) { const sm = document.createElement("div"); sm.className = "ux-sum"; sm.setAttribute("role", "alert"); sm.textContent = n === 1 ? "يوجد حقل يحتاج إلى مراجعة، وقد ميّزناه باللون الأحمر" : `توجد ${toAr(n)} حقول تحتاج إلى مراجعة، وقد ميّزناها باللون الأحمر`; first.parentNode.insertBefore(sm, first); }
    K.toast("راجع الحقول المظللة");
  }
  function prev() {
    if (S.step === 0) { if (S.mode === "edit") { openStatus(S.token); } else goHome(); return; }
    if (steps()[S.step] === "details") readAnswers();
    S.step--; saveDraft(); clearToasts(); renderStep();
  }

  async function submit() {
    if (!S.agreed) { $("#agreeBox").classList.add("bad"); $("#agreeBox").scrollIntoView({ behavior: "smooth", block: "center" }); K.toast("أكّد موافقتك على الميثاق"); return; }
    if (needsEmployer() && !/^05\d{8}$/.test(S.employerPhone || "")) { err("employerPhone", "اكتب جوال صاحب العمل، ١٠ أرقام ويبدأ بـ ٠٥"); $('[data-f="employerPhone"]').scrollIntoView({ behavior: "smooth", block: "center" }); K.toast("اكتب جوال صاحب العمل"); return; }
    if (!proofOk()) { const sigOk = !pad.isEmpty(); backTo("person", "platformProof", "أرفق إثبات تسجيلك في منصة العمل التطوعي"); if (sigOk) K.toast("أرفق الإثبات، ثم ارجع للميثاق ووقّع", 5000); return; }
    if (pad.isEmpty()) { $("#sigpad").classList.add("bad"); $("#sigpad").scrollIntoView({ behavior: "smooth", block: "center" }); K.toast("وقّع في الخانة"); return; }
    const sig = pad.toDataURL();
    $("#nextBtn").disabled = true;
    K.courier.start(S.mode === "edit" ? "جار إعادة الإرسال…" : "جار إرسال تسجيلك…");
    K.courier.creep(5, 88);
    try {
      let r;
      const base = { person: S.person, answers: S.answers, files: S.files, signature: sig, vtoken: S.vtoken || "", siteUrl: location.origin + location.pathname, employerPhone: needsEmployer() ? S.employerPhone : "",
        guardianName: isMinor() ? S.guardianName : "", guardianPhone: isMinor() ? S.guardianPhone : "",
        govEmployee: S.govEmployee, platformProof: S.pp ? { b64: S.pp.b64 || S.pp.data, mime: S.pp.mime, name: S.pp.name } : null };
      if (S.mode === "edit") {
        r = await T.call("resubmit", Object.assign(base, { token: S.token }));
        r.token = S.token; r.regId = S.regId;
      } else {
        r = await T.call("submit", Object.assign(base, { programId: S.programId, inviteCode: S.inviteCode || "", roleId: S.roleId || "" }));
      }
      await K.courier.finish(S.mode === "edit" ? "وصل التعديل" : "وصل تسجيلك");
      const prog = program();
      rememberReg({ token: r.token, regId: r.regId, programName: prog.name, status: r.status });
      rememberMe(S.person);
      const wasEdit = S.mode === "edit";
      store.del(DRAFT); S = blank();
      showDone(r, prog, wasEdit);
      K.courier.hide();
    } catch (e) {
      await K.courier.hide();
      if (e.code === "proof") { S.hasProof = false; S.proofFor = ""; backTo("person", "platformProof", e.message); }
      else if (e.code === "phone" || e.code === "email") backTo("person", e.code, e.message);
      else if (e.code === "gov") { if (S.inviteCode) { S.govMsg = e.message; S.roleId = ""; backTo("role", "", e.message); } else backTo("person", "govEmployee", e.message); }
      else K.toast(e.message || "تعذر الإرسال، حاول مرة أخرى", 4200);
    } finally { $("#nextBtn").disabled = false; }
  }
  function showDone(r, prog, wasEdit) {
    const emp = r.status === S_.EMPLOYER;
    $("#doneKicker").textContent = wasEdit ? "وصل التعديل" : "وصل تسجيلك";
    $("#doneSub").textContent = r.status === S_.GUARDIAN
      ? (r.waSent === false ? "بقي توقيع ولي أمرك. تعذّر إرسال الرابط إليه الآن، فافتح صفحة المتابعة وأعد الإرسال." : "بقي توقيع ولي أمرك: أرسلنا إليه رابط التوقيع عبر الواتساب، وحين يوقّع يصل طلبك إلى مدير المشروع.")
      : r.status === S_.PM ? "وصل طلبك إلى مدير المشروع ليراجعه ويسكّنك في الدور، ثم يرفعه للاعتماد. وأرسلنا إليك رابط المتابعة."
      : emp
      ? (r.waSent === false
        ? "بقيت خطوة واحدة: توقيع صاحب العمل. تعذّر إرسال الرابط إليه الآن، فافتح صفحة المتابعة وأعد الإرسال."
        : "بقيت خطوة واحدة: أرسلنا رابط التوقيع إلى صاحب العمل عبر الواتساب، وحين يوقّع يصل طلبك إلى المشرف للاعتماد.")
      : "سيراجع فريق الجمعية تسجيلك، وتصلك الوثيقة المعتمدة على بريدك. وأرسلنا إليك رابط المتابعة.";
    $("#doneRef").innerHTML = `${esc(prog ? prog.name : "")} — رقم التسجيل: <bdi dir="ltr">${esc(r.regId)}</bdi>`;
    $("#doneNext").textContent = "متابعة التسجيل";
    $("#doneNext").onclick = () => openStatus(r.token);
    show("screenDone");
  }

  // ===================== صفحة المتابعة =====================
  async function openStatus(token, quiet) {
    const host = $("#statusHost");
    const keepY = quiet ? window.scrollY : 0;
    if (!quiet) {
    show("screenStatus");
    $("#topbarTitle").textContent = "متابعة التسجيل";
    $("#progressFill").style.width = "0";
    host.innerHTML = `<div class="wrap step"><div class="step-hero"><div><p class="eyebrow">متابعة التسجيل</p><h1>لحظة…</h1><p class="lead">نجلب حالة تسجيلك</p></div></div></div>`;
    }
    let d;
    try { d = await T.call("status", { token }); }
    catch (e) {
      host.innerHTML = `<div class="wrap step"><div class="step-hero"><div><p class="eyebrow">متابعة التسجيل</p><h1>تعذّر فتح التسجيل</h1><p class="lead">${esc(e.message)}</p></div></div><button class="btn btn-primary" id="stHome">الرئيسية</button></div>`;
      $("#stHome").onclick = goHome; return;
    }
    const r = d.reg, st = r.status;
    rememberReg({ token, regId: r.regId, programName: r.programName, status: st });
    const pct = { [S_.GUARDIAN]: 35, [S_.EMPLOYER]: 45, [S_.CHANGES]: 45, [S_.PM]: 55, [S_.ASSIGNED]: 62, [S_.PENDING]: 75, [S_.APPROVED]: 100, [S_.ENDED]: 100, [S_.REJECTED]: 100 }[st] || 30;
    const proj = !!r.roleId, signer = st === S_.GUARDIAN ? "guardian" : st === S_.EMPLOYER ? "employer" : "";
    $("#progressFill").style.width = pct + "%";
    const tl = [];
    tl.push(["done", "أرسلت التسجيل ووقّعت الميثاق", T.fmtDate(r.created)]);
    if (r.guardianRequired) tl.push([st === S_.GUARDIAN ? "now" : (st === S_.CHANGES ? "" : "done"), "توقيع ولي الأمر", st === S_.GUARDIAN ? "بانتظار التوقيع" : r.guardianSignedAt ? "تم التوقيع" : ""]);
    if (r.employerRequired) tl.push([st === S_.EMPLOYER ? "now" : (st === S_.CHANGES ? "" : "done"), "توقيع صاحب العمل", st === S_.EMPLOYER ? "بانتظار التوقيع" : r.hasEmployer ? "تم التوقيع" : ""]);
    if (proj && st !== S_.CHANGES) tl.push([[S_.PM, S_.ASSIGNED].includes(st) ? "now" : [S_.PENDING, S_.APPROVED, S_.ENDED].includes(st) ? "done" : "", "موافقة مدير المشروع وتسكينك", st === S_.PM ? "لدى مدير المشروع الآن" : st === S_.ASSIGNED ? "سُكّنت، ويرفع طلبك للاعتماد" : ""]);
    if (st === S_.CHANGES) tl.push(["now", "مطلوب تعديل", "عدّل تسجيلك وأعد إرساله"]);
    const fin = st === S_.APPROVED || st === S_.ENDED;
    tl.push([fin ? "done" : st === S_.PENDING ? "now" : st === S_.REJECTED ? "bad" : "", st === S_.REJECTED ? "لم يُعتمد التسجيل" : "اعتماد الجمعية", st === S_.PENDING ? "لدى فريق الجمعية الآن" : fin ? T.fmtDate(r.approvedAt) : ""]);
    tl.push([fin ? "done" : "", "الوثيقة المعتمدة", st === S_.APPROVED ? "وصلت إلى بريدك" : "تصلك على بريدك"]);
    const dot = (c, i) => (c === "done" ? ic.tick : c === "bad" ? "×" : toAr(i + 1));
    let action = "";
    const SL = signer === "guardian" ? "ولي الأمر" : "صاحب العمل", sPhone = signer === "guardian" ? r.guardianPhone : r.employerPhone;
    if (signer) action = `<div class="card"><h2 class="card-title">توقيع ${SL}</h2>
        <p style="margin:0 0 14px;color:var(--ink-2)">${sPhone ? `أرسلنا رابط التوقيع عبر الواتساب إلى <bdi dir="ltr">${esc(sPhone)}</bdi>، ليفتحه ${SL} ويقرأ الميثاق ويوقّع من جواله، وحين يوقّع يصل طلبك ${proj ? "إلى مدير المشروع" : "إلى المشرف"}.` : `اكتب جوال ${SL} لنرسل إليه رابط التوقيع عبر الواتساب.`}</p>
        <div class="row-actions">${sPhone ? '<button class="btn btn-primary" type="button" id="empResend">إعادة إرسال الرابط</button>' : ""}<button class="btn btn-line" type="button" id="empChange">${sPhone ? "تغيير رقم " + SL : "إضافة جوال " + SL}</button></div>
        <div class="field" id="empNewBox" hidden style="margin-top:14px"><label for="empNew">جوال ${SL} الجديد</label><div class="verify-row"><input class="input" id="empNew" inputmode="tel" dir="ltr" maxlength="10" placeholder="05xxxxxxxx"><button class="btn btn-primary btn-sm" type="button" id="empNewGo">أرسل الرابط</button></div><p class="hint err" hidden id="empNewErr"></p></div></div>`;
    if (st === S_.PM || st === S_.ASSIGNED) action = `<div class="card"><h2 class="card-title">طلبك عند مدير المشروع</h2><p style="margin:0;color:var(--ink-2)">${st === S_.PM ? "يراجع مدير المشروع طلبك ويسكّنك في الدور، ثم يرفعه إلى الجمعية للاعتماد." : "سكّنك مدير المشروع في الدور، وبقي أن يرفع طلبك إلى الجمعية للاعتماد."}${d.protectionRequired && d.protection && !d.protection.ok ? " ولأن دورك يتضمن تعاملا مباشرا مع الأطفال، استوفِ متطلبات الحماية أدناه ليتمكن من تسكينك." : ""}</p></div>`;
    if (st === S_.PENDING) action = `<div class="card"><h2 class="card-title">تسجيلك عند فريق الجمعية</h2><p style="margin:0;color:var(--ink-2)">بعد الاعتماد يُضاف ختم الجمعية وتوقيعها، وتصلك الوثيقة النهائية على <bdi dir="ltr">${esc(r.person.email)}</bdi>.</p></div>`;
    if (st === S_.CHANGES) action = `<div class="note-box"><strong>ملاحظة الجمعية</strong>${esc(r.note || "راجع بياناتك وأعد الإرسال")}</div><div class="card"><h2 class="card-title">عدّل تسجيلك</h2><p style="margin:0 0 16px;color:var(--ink-2)">نعيدك إلى بياناتك كما أرسلتها، فتعدّل ما يلزم وتوقّع من جديد.</p><button class="btn btn-primary btn-icon" id="editBtn" type="button">${ic.edit}ابدأ التعديل</button></div>`;
    if (st === S_.APPROVED || st === S_.ENDED) action = `<div class="card"><h2 class="card-title">مبروك، اعتُمد تسجيلك</h2><p style="margin:0 0 16px;color:var(--ink-2)">الوثيقة موقّعة من جميع الأطراف، ووصلت إلى بريدك، ويمكنك تنزيلها من هنا أيضا.</p><button class="btn btn-ok btn-icon" id="dlFinal" type="button">${ic.down}نزّل الوثيقة المعتمدة</button></div>`;
    if (st === S_.REJECTED) action = `<div class="note-box bad"><strong>نعتذر إليك</strong>${esc(r.reason || "لم يُعتمد التسجيل")}</div>`;
    host.innerHTML = `<div class="wrap step">
      <div class="step-hero"><div><p class="eyebrow">متابعة التسجيل — <bdi dir="ltr">${esc(r.regId)}</bdi></p><h1>${esc(r.programName)}</h1><p class="lead"><span class="st" data-s="${esc(st)}">${esc(st)}</span></p></div></div>
      <div class="band" aria-hidden="true"></div>
      ${proj ? todayHtml(d) : ""}
      <div class="card"><ol class="timeline">${tl.map((x, i) => `<li class="${x[0]}"><span class="dot">${dot(x[0], i)}</span><span class="t">${esc(x[1])}<small>${esc(x[2] || "")}</small></span></li>`).join("")}</ol></div>
      ${action}
      ${proj ? portalHtml(d) : ""}
      <div class="row-actions" style="margin-top:8px"><button class="btn btn-line" id="stNew" type="button">سجّل في برنامج آخر</button><button class="btn btn-ghost" id="stHome" type="button">الرئيسية</button></div>
    </div>`;
    $("#stHome").onclick = goHome;
    $("#stNew").onclick = () => startNew(r.person);
    const dl = async (which, b) => {
      b.disabled = true; const t = b.innerHTML; b.textContent = "جار التجهيز…";
      try { const f = await T.call("doc", { token, which }); download(T.b64ToBlob(f.b64, f.mime), f.name); }
      catch (e) { K.toast(e.message); } finally { b.disabled = false; b.innerHTML = t; }
    };
    if ($("#dlFinal")) $("#dlFinal").onclick = (e) => dl("final", e.currentTarget);
    if (proj) bindPortal(token, d);
    if (quiet) window.scrollTo(0, keepY);
    if ($("#editBtn")) $("#editBtn").onclick = () => startEdit(token, d);
    const resend = async (phone, b) => {
      const t = b.textContent; b.disabled = true; b.textContent = "جار الإرسال…";
      try {
        const res = await T.call("resendEmployer", { token, phone: phone || "" });
        if (res.waSent === false) K.toast("تعذّر إرسال الرسالة الآن، حاول بعد قليل", 4200);
        else K.toast("أرسلنا رابط التوقيع إلى " + SL + " عبر الواتساب", 3600);
        if (res.demoLink) console.info("وضع التجربة: افتح هذا الرابط لتجربة توقيع صاحب العمل", location.pathname + res.demoLink);
        if (phone) openStatus(token);
      } catch (x) { K.toast(x.message, 4200); }
      finally { b.disabled = false; b.textContent = t; }
    };
    if ($("#empResend")) $("#empResend").onclick = (e) => resend("", e.currentTarget);
    if ($("#empChange")) $("#empChange").onclick = () => { $("#empNewBox").hidden = false; $("#empNew").focus(); };
    if ($("#empNew")) {
      $("#empNew").oninput = (e) => { e.target.value = T.toEn(e.target.value).replace(/\D/g, "").slice(0, 10); $("#empNewErr").hidden = true; };
      $("#empNewGo").onclick = (e) => {
        const v = $("#empNew").value, er = $("#empNewErr");
        if (!/^05\d{8}$/.test(v)) { er.hidden = false; er.style.color = "var(--danger)"; er.textContent = "رقم الجوال ١٠ أرقام ويبدأ بـ ٠٥"; return; }
        if (signer === "guardian" && v === (r.person || {}).phone) { er.hidden = false; er.style.color = "var(--danger)"; er.textContent = "هذا جوالك أنت، اكتب جوال " + SL; return; }
        resend(v, e.currentTarget);
      };
    }
  }

  // ===================== بوابة المتطوع (للمشاريع) =====================
  const PROT_CLS = { "مستوفى": "ok", "بانتظار التحقق": "wait", "مرفوض": "bad", "منتهي": "bad", "غير مستوفى": "" };
  const dayName = (iso) => T.DAYS[new Date(iso + "T12:00:00").getDay()];
  // ——— الحضور اليوم ———
  const hm = (ms) => { const x = new Date(ms + 3 * 3600e3); return T.fmtTime(String(x.getUTCHours()).padStart(2, "0") + ":" + String(x.getUTCMinutes()).padStart(2, "0")); };
  function todayHtml(d) {
    const list = d.today || [];
    if (!list.length) return "";
    const t = d.nowMs || Date.now();
    const rows = list.map((x) => {
      const r = x.row, name = x.kind === "task" ? `مهمة: ${esc(x.title)}` : "دوام اليوم";
      let state = "", btn = "";
      if (x.can === "in") { state = `التحضير مفتوح حتى ${hm(x.closesAt)}`; btn = `<button class="btn btn-ok btn-lg att-btn" type="button" data-att="in">سجّل حضوري</button>`; }
      else if (x.can === "mid") { state = `أكّد وجودك قبل ${hm(x.midTo)}`; btn = `<button class="btn btn-primary btn-lg att-btn" type="button" data-att="mid">أنا موجود</button>`; }
      else if (x.can === "out") { state = t >= x.endAt ? `انتهى الدوام. سجّل خروجك قبل ${hm(x.graceUntil)}` : `حاضر منذ ${esc(T.fmtTime(String(r.inAt).slice(11, 16)))}. ينتهي الدوام ${hm(x.endAt)}${x.midCheck && !r.midAt ? `، وتأكيد المنتصف ${hm(x.midFrom)}` : ""}`; btn = `<button class="btn ${t >= x.endAt ? "btn-primary" : "btn-line"} btn-lg att-btn" type="button" data-att="out" data-early="${t < x.endAt ? 1 : ""}">سجّل خروجي</button>`; }
      else if (!r && t < x.opensAt) state = `يفتح التحضير ${hm(x.opensAt)}`;
      else if (!r) state = "انتهت مهلة التحضير، تواصل مع مدير المشروع";
      else state = `${esc(r.status)}${r.hours ? ` — ${T.arCount(r.hours, T.W_HOUR)}` : ""}${r.note ? ` — ${esc(r.note)}` : ""}`;
      return `<div class="att-row"><div><strong>${name}</strong><small>من ${esc(T.fmtTime(x.from))} إلى ${esc(T.fmtTime(x.to))}</small><p class="att-state">${state}</p></div>${btn}</div>`;
    }).join("");
    return `<div class="card att-card" id="attCard"><h2 class="card-title">الحضور اليوم</h2>${rows}
      <p class="hint" style="margin-top:10px">التحضير من داخل الموقع فقط${d.geo && d.geo.label ? ` (${esc(d.geo.label)})` : ""}، من ٢٠ دقيقة قبل الموعد إلى ١٠ دقائق بعده. وتُحتسب الساعات من الموعد المجدول.${d.simGeo ? " <b>بيئة الاختبار: الموقع محاكى.</b>" : ""}</p></div>`;
  }
  function getPos() {
    return new Promise((res, rej) => {
      if (!navigator.geolocation) { rej(new Error("جهازك لا يدعم تحديد الموقع")); return; }
      navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
        (e) => rej(new Error(e.code === 1 ? "اسمح للمتصفح باستخدام موقعك، فالتحضير من داخل الموقع فقط" : "تعذّر تحديد موقعك، حاول مرة أخرى")), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    });
  }
  async function attAction(token, kind, b, d) {
    if (kind === "out" && b.dataset.early && !confirm("لم ينتهِ الدوام بعد، وتسجيل الخروج الآن يُنقص ساعاتك المحتسبة. هل أنت متأكد؟")) return;
    const t0 = b.textContent; b.disabled = true; b.textContent = "نحدد موقعك…";
    try {
      let pos = {};
      if (!d.simGeo) pos = await getPos();
      b.textContent = "جار التسجيل…";
      const r = await T.call(kind === "in" ? "attIn" : kind === "out" ? "attOut" : "attMid", Object.assign({ token }, pos));
      K.toast(kind === "in" ? "سُجّل حضورك، بارك الله في جهدك" : kind === "mid" ? "أكّدنا وجودك" : r.status === "مكتمل" ? `سُجّل خروجك: ${T.arCount(r.hours, T.W_HOUR)}` : "سُجّل خروجك، ويراجعه مدير المشروع", 4000);
      openStatus(token);
    } catch (x) { K.toast(x.message, 6000); b.disabled = false; b.textContent = t0; }
  }
  function portalHtml(d) {
    const r = d.role, out = [];
    if (r) out.push(`<div class="card"><h2 class="card-title">دورك: ${esc(r.title)}</h2>${r.tasks ? `<p style="margin:-6px 0 12px;color:var(--ink-2)">${esc(r.tasks)}</p>` : ""}${roleFacts(Object.assign({}, r, { left: null }))}
      ${d.scheduleText ? `<p class="hint" style="margin-top:12px">${esc(d.scheduleText)}</p>` : ""}${d.geo && d.geo.label ? `<p class="hint">${ic.pin.replace("<svg", '<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"')} ${esc(d.geo.label)}</p>` : ""}</div>`);
    if (d.hours) {
      const h = d.hours;
      out.push(`<div class="card"><h2 class="card-title">ساعاتك المعتمدة</h2>
        <div class="kpis"><div class="kpi"><b>${toAr(h.credited)}</b><span>ساعة معتمدة</span></div><div class="kpi"><b>${toAr(h.days)}</b><span>${h.days > 2 && h.days < 11 ? "أيام حضور" : "يوم حضور"}</span></div><div class="kpi"><b>${toAr(h.planned)}</b><span>ساعة مخططة</span></div></div>
        <p class="hint" style="margin-top:10px">تُحتسب الساعات من الموعد المجدول لكل يوم حضرته، بعد إثبات الحضور.</p>
        ${d.certificate ? `<div class="row-actions" style="margin-top:12px"><button class="btn btn-ok btn-icon" type="button" id="certBtn">${ic.down}شهادة الخبرة</button></div>` : ""}</div>`);
    }
    if (d.upcoming && d.upcoming.length) out.push(`<div class="card"><h2 class="card-title">مواعيدك القادمة</h2><ul class="sess-list">${d.upcoming.map((x) => `<li><span class="sess-d"><b>${esc(dayName(x.date))}</b><small>${esc(T.fmtDate(x.date))}</small></span><span class="sess-t">من ${esc(T.fmtTime(x.from))} إلى ${esc(T.fmtTime(x.to))}</span><span class="sess-h">${T.arCount(x.hours, T.W_HOUR)}${x.kind === "task" ? ` <span class="chip warn">مهمة: ${esc(x.title || "")}</span>` : ""}</span></li>`).join("")}</ul></div>`);
    if (d.history && d.history.length) out.push(`<div class="card"><h2 class="card-title">سجل حضورك</h2><ul class="sess-list">${d.history.map((x) => `<li><span class="sess-d"><b>${esc(dayName(x.date))}</b><small>${esc(T.fmtDate(x.date))}</small></span><span class="sess-t">${esc(x.status || "")}</span><span class="sess-h">${T.arCount(x.hours, T.W_HOUR)}</span></li>`).join("")}</ul></div>`);
    if (d.protection) {
      const items = d.protection.items || [];
      out.push(`<div class="card" id="protCard"><h2 class="card-title">متطلبات حماية الطفل</h2>
        <p style="margin:-6px 0 14px;color:var(--ink-2)">${d.protectionRequired ? "يتضمن دورك تعاملا مباشرا مع الأطفال، فلا يُسكّن قبل استيفاء هذه المتطلبات." : "تستوفيها مرة واحدة، وتنفعك في أي دور يتضمن تعاملا مع الأطفال."}</p>
        <ul class="prot-list">${items.map((x) => {
          const can = ["غير مستوفى", "مرفوض", "منتهي"].includes(x.status);
          return `<li data-req="${esc(x.reqId)}"><div class="prot-h"><strong>${esc(x.title)}</strong><span class="st-chip ${PROT_CLS[x.status] || ""}">${esc(x.status)}</span></div>
            ${x.status === "مستوفى" && x.expiresAt ? `<p class="hint">سارٍ حتى ${esc(T.fmtDate(x.expiresAt))}</p>` : ""}
            ${x.status === "مرفوض" && x.note ? `<p class="hint" style="color:var(--danger)">${esc(x.note)}</p>` : ""}
            ${can ? (x.needsFile
              ? `<p class="hint">${esc(x.desc || "")}</p><label class="btn btn-line btn-sm prot-up">${ic.up.replace("<svg", '<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"')} ارفع الملف (صورة أو PDF)<input type="file" hidden accept="image/*,application/pdf" data-prot="${esc(x.reqId)}"></label>`
              : `<p class="prot-ack">${esc(x.desc || "")}</p><label class="agree" data-ackbox="${esc(x.reqId)}"><input type="checkbox" data-ack="${esc(x.reqId)}"><span class="box" aria-hidden="true">${ic.tick}</span><span>أقرّ وألتزم بما سبق</span></label><button class="btn btn-primary btn-sm" type="button" data-acksend="${esc(x.reqId)}" style="margin-top:10px">أرسل الإقرار</button>`) : ""}
          </li>`; }).join("")}</ul></div>`);
    }
    if (d.tasks && d.tasks.length) out.push(`<div class="card"><h2 class="card-title">مهام إضافية معتمدة لك</h2><ul class="sess-list">${d.tasks.map((t) => `<li><span class="sess-d"><b>${esc(t.title)}</b><small>${esc(T.fmtDate(t.date))}</small></span><span class="sess-t">من ${esc(T.fmtTime(t.timeFrom))} إلى ${esc(T.fmtTime(t.timeTo))}</span><span class="sess-h">${T.arCount(t.hours, T.W_HOUR)}</span></li>`).join("")}</ul></div>`);
    return out.join("");
  }
  let attTimer = null;
  function bindPortal(token, d) {
    const host = $("#statusHost");
    clearTimeout(attTimer);
    if ((d.today || []).some((x) => !x.row || x.row.status === "حاضر الآن")) attTimer = setTimeout(() => { if (!$("#screenStatus").hidden && $("#attCard") && !document.hidden) openStatus(token, true); }, 60000);
    host.onchange = async (e) => {
      const f = e.target;
      if (f.dataset.ack) { const b = $(`[data-ackbox="${f.dataset.ack}"]`); if (b) b.classList.toggle("checked", f.checked); return; }
      if (!f.dataset.prot) return;
      const file = f.files[0]; if (!file) return;
      try {
        K.courier.start("جار رفع الملف…"); K.courier.creep(5, 90);
        const pk = await T.packFile(file);
        await T.call("protSubmit", { token, reqId: f.dataset.prot, file: { b64: pk.b64 || pk.data, mime: pk.mime, name: pk.name } });
        await K.courier.finish("وصل الملف"); await K.courier.hide();
        K.toast("وصل ملفك، ونبلغك بعد التحقق منه", 3600); openStatus(token);
      } catch (x) { await K.courier.hide(); K.toast(x.message || "تعذر رفع الملف", 4200); }
    };
    host.onclick = async (e) => {
      const b = e.target.closest("[data-acksend]");
      if (b) {
        const id = b.dataset.acksend, c = $(`[data-ack="${id}"]`);
        if (!c || !c.checked) { const box = $(`[data-ackbox="${id}"]`); if (box) box.classList.add("bad"); K.toast("أكّد الإقرار أولا"); return; }
        b.disabled = true;
        try { await T.call("protSubmit", { token, reqId: id, ack: true }); K.toast("وصل إقرارك، شكرا لك", 3000); openStatus(token); }
        catch (x) { K.toast(x.message, 4200); b.disabled = false; }
        return;
      }
      const ab = e.target.closest("[data-att]");
      if (ab) { attAction(token, ab.dataset.att, ab, d); return; }
      if (e.target.closest("#certBtn")) location.href = "certificate.html#t=" + encodeURIComponent(token);
    };
  }

  // ===================== صفحة توقيع صاحب العمل (يفتحها من رابط الواتساب) =====================
  async function openEmployer(etoken) {
    show("screenStatus");
    $("#topbarTitle").textContent = "توقيع الميثاق";
    $("#progressFill").style.width = "0";
    const host = $("#statusHost");
    host.innerHTML = `<div class="wrap step"><div class="step-hero"><div><p class="eyebrow">توقيع الميثاق</p><h1>لحظة…</h1><p class="lead">نجهّز الميثاق</p></div></div></div>`;
    let d;
    try { d = await T.call("employerView", { etoken }); }
    catch (e) {
      host.innerHTML = `<div class="wrap step"><div class="step-hero"><div><p class="eyebrow">توقيع الميثاق</p><h1>تعذّر فتح الرابط</h1><p class="lead">${esc(e.message)}</p></div></div></div>`;
      return;
    }
    const p = d.program || {}, L = d.signerLabel || "صاحب العمل", G = d.signer === "guardian";
    if (d.signed) {
      host.innerHTML = `<div class="wrap step"><div class="step-hero"><div><p class="eyebrow">توقيع ${esc(L)}</p><h1>شكرا لك</h1><p class="lead">سبق توقيعك على ميثاق ${esc(d.volunteer)} في ${esc(p.name || "")}، ولا يلزمك أي إجراء آخر.</p></div></div></div>`;
      $("#progressFill").style.width = "100%"; return;
    }
    host.innerHTML = `<div class="wrap step">
      <div class="step-hero"><div><p class="eyebrow">توقيع ${esc(L)}</p><h1>ميثاق التطوع</h1><p class="lead">السلام عليكم، طلب منك <strong style="font-weight:500">${esc(d.volunteer)}</strong> التوقيع على ميثاق التطوع في <strong style="font-weight:500">${esc(p.name || "")}</strong> لدى جمعية غراس لتنمية الطفل.</p></div></div>
      <div class="band" aria-hidden="true"></div>
      <div class="card"><h2 class="card-title">نص الميثاق</h2>
        <div class="paper" tabindex="0" aria-label="نص الميثاق"><img class="paper-logo" src="assets/logo.png" alt="">${charterFor(d.person || {}, p, d.regId, { role: d.role, scheduleText: d.scheduleText || "", guardianName: d.guardianName || "", created: d.created, employerRequired: d.employerRequired, employerPhone: G ? "" : d.signerPhone, guardianPhone: G ? d.signerPhone : "" })}</div>
        <p class="read-more">الأجزاء المظللة بيانات المتطوع كما أدخلها.</p></div>
      <div class="card"><h2 class="card-title">توقيعك</h2><div class="grid">
        ${G ? "" : `${field("eName", "اسم صاحب العمل أو المنشأة", input("eName", "", 'autocomplete="organization" maxlength="120"'), true)}
        ${field("eIdNo", "رقم الهوية أو السجل التجاري", input("eIdNo", "", 'inputmode="numeric" dir="ltr" maxlength="10" placeholder="10 أرقام" autocomplete="off"'), true, "يظهر في قسم صاحب العمل في الميثاق.")}`}
        <label class="agree" id="eAgreeBox"><input type="checkbox" id="eAgree"><span class="box" aria-hidden="true">${ic.tick}</span><span>${G ? `بصفتي ولي أمر ${esc(d.volunteer)}، اطلعت على الميثاق وأوافق على تطوعه في هذا المشروع.` : `اطلعت على الميثاق، وأوافق على تطوع ${esc(d.volunteer)} في هذا البرنامج.`}</span></label>
        <div class="sigpad" id="eSig"></div>
        <button class="btn btn-ok" type="button" id="eGo">أوقّع وأوافق</button>
      </div></div></div>`;
    const epad = SignPad($("#eSig"));
    $("#eAgree").onchange = (e) => { $("#eAgreeBox").classList.toggle("checked", e.target.checked); $("#eAgreeBox").classList.remove("bad"); };
    $("#eGo").onclick = async (e) => {
      let signerName = "", signerIdNo = "";
      if (!G) {
        signerName = $("#eName").value.trim(); signerIdNo = T.toEn($("#eIdNo").value).replace(/\D/g, "");
        err("eName", signerName.length >= 2 ? "" : "اكتب اسم صاحب العمل أو المنشأة");
        err("eIdNo", /^\d{10}$/.test(signerIdNo) ? "" : "رقم الهوية أو السجل ١٠ أرقام");
        if (signerName.length < 2 || !/^\d{10}$/.test(signerIdNo)) { const f = $(signerName.length < 2 ? "#eName" : "#eIdNo"); f.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => f.focus({ preventScroll: true }), 300); return; }
      }
      if (!$("#eAgree").checked) { $("#eAgreeBox").classList.add("bad"); K.toast("أكّد موافقتك"); return; }
      if (epad.isEmpty()) { $("#eSig").classList.add("bad"); K.toast("وقّع في الخانة"); return; }
      e.currentTarget.disabled = true;
      K.courier.start("جار إرسال توقيعك…"); K.courier.creep(5, 90);
      try {
        await T.call("employerSign", { etoken, signature: epad.toDataURL(), signerName, signerIdNo });
        await K.courier.finish("وصل توقيعك"); await K.courier.hide();
        host.innerHTML = `<div class="wrap step"><div class="step-hero"><div><p class="eyebrow">توقيع ${esc(L)}</p><h1>شكرا لك</h1><p class="lead">وصل توقيعك، وانتقل طلب ${esc(d.volunteer)} ${d.role ? "إلى مدير المشروع" : "إلى المشرف للاعتماد"}، ولا يلزمك أي إجراء آخر.</p></div></div></div>`;
        $("#progressFill").style.width = "100%"; window.scrollTo(0, 0);
      } catch (x) { await K.courier.hide(); K.toast(x.message, 4200); $("#eGo").disabled = false; }
    };
  }
  function download(blob, name) {
    const u = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }

  // ===================== البداية =====================
  // البرامج تُطلب مرة واحدة عند فتح الصفحة (في الخلفية)، فلا ينتظر المتطوع عند الضغط على «سجّل»
  let configP = null, configAt = 0;
  function fetchConfig(force) {
    if (!configP || force || Date.now() - configAt > 120000) {
      configAt = Date.now();
      configP = T.call("config").catch((e) => { configP = null; throw e; });
    }
    return configP;
  }
  async function loadPrograms() {
    const r = await fetchConfig();
    programs = r.programs || [];
  }
  async function startNew(person) {
    try { await loadPrograms(); } catch (e) { K.toast(e.message); return; }
    if (!programs.length) { K.toast("التسجيل مغلق حاليا"); return; }
    S = blank();
    const me = person || savedMe();
    if (me) S.person = Object.assign({}, me);
    show("screenSteps"); renderStep();
    if (S.person.nationalId) startLookup(true);
  }
  async function startEdit(token, d) {
    try { await loadPrograms(); } catch (e) { K.toast(e.message); return; }
    S = blank();
    Object.assign(S, { mode: "edit", token, regId: d.reg.regId, employerPhone: d.reg.employerPhoneFull || "", person: Object.assign({}, d.reg.person), programId: d.reg.programId, answers: Object.assign({}, d.reg.answers || {}), note: d.reg.note,
      roleId: d.reg.roleId || "", role: d.role || null, schedText: d.scheduleText || "", guardianName: d.reg.guardianName || "", guardianPhone: d.reg.guardianPhoneFull || "",
      govEmployee: d.reg.govEmployee || "", hasProof: !!d.reg.hasPlatformProof, proofFor: d.reg.hasPlatformProof ? (d.reg.person || {}).nationalId || "" : "" });
    if (!program()) programs.push(d.program);
    S.kind = program().kind === "general" ? "general" : "program";
    show("screenSteps"); renderStep();
  }
  // رابط الدعوة: index.html#j=<رمز المشروع>
  async function startJoin(code) {
    show("screenStatus");
    $("#topbarTitle").textContent = "الانضمام لمشروع";
    const host = $("#statusHost");
    host.innerHTML = `<div class="wrap step"><div class="step-hero"><div><p class="eyebrow">دعوة للتطوع</p><h1>لحظة…</h1><p class="lead">نجلب تفاصيل المشروع</p></div></div></div>`;
    let j;
    try { j = await T.call("joinInfo", { code }); }
    catch (e) {
      host.innerHTML = `<div class="wrap step"><div class="step-hero"><div><p class="eyebrow">دعوة للتطوع</p><h1>تعذّر فتح الدعوة</h1><p class="lead">${esc(e.message)}</p></div></div><button class="btn btn-primary" id="stHome">الرئيسية</button></div>`;
      $("#stHome").onclick = goHome; return;
    }
    const dft = store.get(DRAFT, null);
    S = dft && dft.inviteCode === code ? Object.assign(blank(), dft) : blank();
    Object.assign(S, { inviteCode: code, join: j, programId: j.program.id, kind: "program", mode: "new" });
    if (S.roleId && !(j.roles || []).some((r) => r.id === S.roleId)) S.roleId = "";
    S.step = Math.min(S.step, steps().length - 1);
    show("screenSteps"); renderStep();
  }
  function resumeDraft() {
    const dft = store.get(DRAFT, null); if (!dft) return false;
    if (dft.inviteCode) { startJoin(dft.inviteCode); return true; }
    loadPrograms().then(() => {
      S = Object.assign(blank(), dft);
      if (S.mode === "edit" && !program()) { store.del(DRAFT); goHome(); return; }
      if (S.step > 0 && !program() && steps()[S.step] !== "path") S.step = Math.min(S.step, 1);
      S.step = Math.min(S.step, steps().length - 1);
      show("screenSteps"); renderStep(); K.toast("أعدناك إلى حيث توقفت");
    }).catch((e) => { K.toast(e.message); goHome(); });
    return true;
  }
  function goHome() {
    show("screenHome");
    const me = savedMe();
    if (me) { if (!$("#recId").value) $("#recId").value = me.nationalId || ""; if (!$("#recPhone").value) $("#recPhone").value = me.phone || ""; }
    $("#resumeBtn").hidden = !store.get(DRAFT, null);
    const list = localRegs();
    const box = $("#myRegs");
    box.hidden = !list.length;
    box.innerHTML = list.length ? `<h2>تسجيلاتك في هذا الجهاز</h2>` + list.slice(0, 5).map((r) => `<button class="my-reg" type="button" data-t="${esc(r.token)}"><strong>${esc(r.programName)}</strong><small><bdi dir="ltr">${esc(r.regId)}</bdi></small><span class="st" data-s="${esc(r.status)}">${esc(r.status)}</span></button>`).join("") : "";
  }

  // الربط (مرة واحدة على حاوية الخطوات)
  K.theme.init();
  const stepHost = $("#stepHost");
  K.bindChoices(stepHost);
  stepHost.addEventListener("input", (e) => {
    const key = steps()[S.step], t = e.target;
    if (key === "person") {
      if (t.id === "nationalId" || t.id === "phone") t.value = T.toEn(t.value).replace(/\D/g, "").slice(0, 10);
      if (t.id === "nationalId") {
        if (S.vtoken && t.value !== S.person.nationalId) S.vtoken = "";
        if (S.hasProof && t.value !== S.proofFor) { S.hasProof = false; S.proofFor = ""; readPerson(); const c = $("#platformCard"); if (c) c.outerHTML = platformCard(); }
        if (t.value.length === 10) startLookup();
      }
      if (t.id === "birthDate") updateAge(false);
      readPerson(); saveDraft();
    } else if (key === "details") {
      if (t.id === "guardianPhone") t.value = T.toEn(t.value).replace(/\D/g, "").slice(0, 10);
      if (t.id === "q_q_hours") t.value = T.toEn(t.value).replace(/\D/g, "").slice(0, 1);
      readAnswers(); saveDraft(); const wh = $("#weeklyHint"); if (wh) wh.textContent = weeklyText();
    }
  });
  stepHost.addEventListener("change", async (e) => {
    const key = steps()[S.step], f = e.target;
    if (key === "person") {
      if (f.dataset.pp) {
        const file = f.files[0]; if (!file) return;
        try { readPerson(); S.pp = await T.packFile(file); renderStep(); saveDraft(); const c = $("#platformCard"); if (c) c.scrollIntoView({ block: "center" }); }
        catch (x) { K.toast(x.message || "تعذر قراءة الملف"); }
        return;
      }
      if (f.id === "birthDate") updateAge(true);
      readPerson(); saveDraft();
      if (f.name === "govEmployee") { S.govMsg = ""; if (!!$("#govNote") !== (S.govEmployee === "نعم")) { const c = $("#platformCard"); if (c) c.outerHTML = platformCard(); } }
      return;
    }
    if (key === "path" && f.name === "kind" && f.value === "general") { autoNext(); return; }
    if (key === "path" && f.name === "programId") {
      const pr = programs.find((x) => x.id === f.value);
      autoNext(900);
      if (pr && pr.hours) topToast(`${T.arCount(Number(pr.hours), T.W_HOUR)} تطوعية في رصيدك`, `بنهاية «${esc(pr.name)}» تحصل عليها، شكرا لعطائك`, 4200, "hour");
      return;
    }
    if (key !== "details") return;
    if (f.type === "file" && f.dataset.q) {
      const file = f.files[0]; if (!file) return;
      try { S.files[f.dataset.q] = await T.packFile(file); S.answers[f.dataset.q] = S.files[f.dataset.q].name; readAnswers(); renderStep(); saveDraft(); }
      catch (x) { K.toast(x.message || "تعذر قراءة الملف"); }
      return;
    }
    readAnswers(); saveDraft();
    const wh = $("#weeklyHint"); if (wh) wh.textContent = weeklyText();
  });
  stepHost.addEventListener("click", (e) => {
    if (e.target.closest("[data-rmpp]")) { readPerson(); S.pp = null; renderStep(); saveDraft(); return; }
    const b = e.target.closest("[data-rmq]");
    if (b) { readAnswers(); delete S.files[b.dataset.rmq]; delete S.answers[b.dataset.rmq]; renderStep(); saveDraft(); }
  });
  $("#startBtn").onclick = (e) => {
    const b = e.currentTarget;
    if (store.get(DRAFT, null) && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "ابدأ من جديد (يحذف غير المكتمل)"; K.toast("لديك تسجيل لم يكتمل. اضغط «أكمل تسجيلك» أو ابدأ من جديد"); return; }
    delete b.dataset.sure; b.textContent = "سجّل متطوعا"; store.del(DRAFT); startNew();
  };
  $("#resumeBtn").onclick = () => resumeDraft();
  $("#teamsBtn").onclick = () => topToast("بوابة الفرق قيد البناء", "العمل جارٍ عليها، وستفتح أبوابها قريبا", 4200, "work");
  $("#myRegs").addEventListener("click", (e) => { const b = e.target.closest("[data-t]"); if (b) openStatus(b.dataset.t); });
  $("#nextBtn").onclick = next;
  $("#prevBtn").onclick = prev;
  $("#doneHome").onclick = goHome;
  $("#homeLink").onclick = (e) => { e.preventDefault(); goHome(); };
  $("#recoverBtn").onclick = () => { const f = $("#recoverForm"); f.hidden = !f.hidden; if (!f.hidden) $("#recId").focus(); };
  ["recId", "recPhone"].forEach((id) => $("#" + id).addEventListener("input", (e) => (e.target.value = T.toEn(e.target.value).replace(/\D/g, "").slice(0, 10))));
  $("#recoverForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = $("#recId").value, ph = $("#recPhone").value, m = $("#recMsg");
    if (id.length !== 10 || ph.length !== 10) { m.textContent = "اكتب رقم الهوية والجوال كاملين"; return; }
    m.style.color = "rgba(255,255,255,.75)"; m.textContent = "جار الإرسال…";
    try { await T.call("resendLinks", { nationalId: id, phone: ph, siteUrl: location.origin + location.pathname }); m.textContent = "إن كانت البيانات مطابقة، تصلك الروابط على بريدك خلال دقائق."; }
    catch (x) { m.style.color = ""; m.textContent = x.message; }
  });

  // أول فتح: الروابط المرسلة (المتابعة، توقيع صاحب العمل) تفتح صفحتها، وغيرها يفتح الرئيسية دائما.
  // المسودة لا تُفتح إلا بزر «أكمل تسجيلك»، والتسجيلات السابقة من «تسجيلاتك في هذا الجهاز».
  fetchConfig().catch(() => {});
  const hashT = (location.hash.match(/[#&]t=([A-Za-z0-9]+)/) || [])[1];
  const hashE = (location.hash.match(/[#&]e=([A-Za-z0-9]+)/) || [])[1];
  const hashJ = (location.hash.match(/[#&]j=([a-f0-9]+)/) || [])[1];
  if (hashJ) { history.replaceState(null, "", location.pathname); startJoin(hashJ); }
  else if (hashE) { history.replaceState(null, "", location.pathname); $("#homeLink").style.pointerEvents = "none"; openEmployer(hashE); }
  else if (hashT) { history.replaceState(null, "", location.pathname); openStatus(hashT); }
  else goHome();
  // رابط متابعة أو توقيع أو دعوة فُتح والصفحة مفتوحة أصلا: نعيد التحميل ليفتح صفحته
  window.addEventListener("hashchange", () => { if (/[#&][tej]=/.test(location.hash)) location.reload(); });
})();
