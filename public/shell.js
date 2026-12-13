// الهيكل الجديد للوحة الإدارة: قائمة جانبية على الكمبيوتر، وشريط سفلي مع «المزيد» على الجوال.
// يستمع لحدث gheras:nav من admin.js ولا يغيّر منطق التبويبات.
(function () {
  "use strict";
  const IC = {
    dashboard: '<path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 8h6V4h-6z"/>',
    regs: '<path d="M7 3h8l4 4v14H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/>',
    projects: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    volunteers: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.4 2.7-6 6-6s6 2.6 6 6M16 5.4a3 3 0 0 1 0 5.4M18 14.4c1.9.8 3 2.6 3 5.6"/>',
    programs: '<path d="M12 21V11M12 11c0-4 3-6 7-6 0 4-3 6-7 6zM12 15c0-3-2.4-5-6-5 0 3.2 2.4 5 6 5z"/>',
    platform: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 4 5.6 4 9s-1.4 6.4-4 9c-2.6-2.6-4-5.6-4-9s1.4-6.4 4-9z"/>',
    supervisors: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
    payroll: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5v5M17.5 9.5v5"/>',
    staff: '<circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7"/>',
    protection: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    datasheet: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M4 15h16M10 4v16"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    other: '<circle cx="12" cy="12" r="8"/>'
  };
  const ic = (k) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + (IC[k] || IC.other) + "</svg>";
  const GROUPS = [
    ["اليوم", ["dashboard"]],
    ["العمل اليومي", ["regs", "projects", "volunteers", "programs", "platform", "supervisors"]],
    ["المال", ["payroll"]],
    ["الإدارة", ["staff", "protection", "datasheet", "settings"]]
  ];
  const PRIMARY = ["regs", "projects", "dashboard", "volunteers", "payroll", "platform"];
  const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  let lastSig = "", lastMore = null, profileHtml = "", side, bot, sheet, list, searchQ = "", openKids = {};

  const ROLE_AR = { admin: "مدير النظام", pm: "مدير مشروع", deputy: "نائب مدير مشروع", platform: "موظف المنصة", programs: "مدير البرامج", exec: "المدير التنفيذي", finance: "المدير المالي" };
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  function build() {
    document.body.classList.add("shell");
    try { if (localStorage.getItem("gheras-side-mini") === "1") document.body.classList.add("side-mini"); } catch (e) {}
    side = document.createElement("aside"); side.className = "side"; side.id = "side"; side.setAttribute("aria-label", "أقسام اللوحة");
    side.innerHTML = '<div class="side-head"><span class="side-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 21V11M12 11c0-4 3-6 7-6 0 4-3 6-7 6zM12 15c0-3-2.4-5-6-5 0 3.2 2.4 5 6 5z"/></svg></span><span class="side-title"><b>غراس</b><small>إدارة التطوع</small></span><button class="side-toggle" type="button" id="sideToggle" aria-label="طي القائمة" aria-expanded="true"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M9.5 4.5v15"/></svg></button></div>' +
      '<label class="side-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg><input id="sideQ" type="search" placeholder="ابحث عن قسم…" autocomplete="off" aria-label="بحث في الأقسام"><kbd aria-hidden="true">/</kbd></label>' +
      '<nav class="side-list" id="sideList"></nav>' +
      '<div class="side-me" id="sideMe"></div>';
    bot = document.createElement("nav"); bot.className = "botnav"; bot.id = "botnav"; bot.setAttribute("aria-label", "التنقل");
    sheet = document.createElement("div"); sheet.className = "navsheet"; sheet.id = "navsheet"; sheet.hidden = true;
    document.body.append(side, bot, sheet);
    list = side.querySelector("#sideList");
    side.querySelector("#sideToggle").onclick = function () { const m = document.body.classList.toggle("side-mini"); this.setAttribute("aria-expanded", String(!m)); this.setAttribute("aria-label", m ? "توسيع القائمة" : "طي القائمة"); try { localStorage.setItem("gheras-side-mini", m ? "1" : "0"); } catch (e) {} };
    const q = side.querySelector("#sideQ");
    q.addEventListener("input", () => { searchQ = q.value.trim(); filter(); });
    q.addEventListener("keydown", (e) => { if (e.key === "Enter") { const f = list.querySelector(".side-item:not([hidden])"); if (f) f.click(); } if (e.key === "Escape") { q.value = ""; searchQ = ""; filter(); q.blur(); } });
    document.addEventListener("keydown", (e) => { if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName) && document.body.dataset.tab) { e.preventDefault(); if (document.body.classList.contains("side-mini")) side.querySelector("#sideToggle").click(); q.focus(); } });
    document.addEventListener("click", (e) => {
      const kid = e.target.closest("[data-kid]");
      if (kid) { goKid(kid.dataset.kid); return; }
      if (e.target.closest("[data-more]")) { sheet.hidden = !sheet.hidden; document.body.classList.toggle("sheet-open", !sheet.hidden); return; }
      if (!sheet.hidden && (e.target.closest("button[data-tab]") || e.target === sheet || e.target.closest("[data-close-sheet]"))) { sheet.hidden = true; document.body.classList.remove("sheet-open"); }
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) { sheet.hidden = true; document.body.classList.remove("sheet-open"); } });
  }
  function goKid(k) {
    const go = () => { const b = document.querySelector('#setNav [data-sec="' + k + '"]'); if (b) b.click(); setTimeout(markKids, 50); };
    if (document.body.dataset.tab !== "settings") { const t = side.querySelector('[data-tab="settings"]'); if (t) t.click(); setTimeout(go, 120); } else go();
  }
  function markKids() { const on = document.querySelector('#setNav [aria-selected="true"]'); list && list.querySelectorAll("[data-kid]").forEach((b) => b.toggleAttribute("aria-current", !!on && b.dataset.kid === on.dataset.sec)); }
  function filter() {
    const q = searchQ.toLowerCase();
    list.querySelectorAll(".side-item").forEach((b) => { b.hidden = !!q && b.textContent.toLowerCase().indexOf(q) < 0; });
    list.querySelectorAll(".side-group").forEach((g) => { g.hidden = !g.querySelector(".side-item:not([hidden])"); });
    list.querySelectorAll(".side-kids").forEach((k) => { k.hidden = !!q; });
    let none = list.querySelector(".side-none");
    if (q && !list.querySelector(".side-item:not([hidden])")) { if (!none) { none = document.createElement("p"); none.className = "side-none"; none.textContent = "ما لقينا قسم بهذا الاسم"; list.appendChild(none); } } else if (none) none.remove();
  }

  function sync(tabs, cur, me, badges, kids) {
    if (!side) build();
    badges = badges || {}; kids = kids || {};
    // نفس الأقسام والشارات والحساب؟ نحدّث القسم الحالي فقط بدل إعادة بناء القائمة كلها (يمنع الوميض)
    const sig = JSON.stringify([tabs, badges, kids, me && [me.name, me.roles && me.roles[0], me.photo ? me.photo.length : 0]]);
    if (sig === lastSig && lastMore) {
      document.querySelectorAll("#side [data-tab], #botnav [data-tab], #navsheet [data-tab]").forEach((b) => { if (b.dataset.tab === cur) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
      const mb = bot.querySelector("[data-more]"); if (mb) mb.classList.toggle("is-on", lastMore.includes(cur));
      list.querySelectorAll(".side-kids").forEach((k) => { const p = k.previousElementSibling; k.hidden = !!searchQ || !(p && p.dataset.tab === cur); });
      document.body.dataset.tab = cur; setTimeout(markKids, 60);
      return;
    }
    lastSig = sig;
    const label = {}; tabs.forEach((t) => (label[t[0]] = t[1]));
    const btn = (k, cls) => '<button type="button" class="' + cls + '" data-tab="' + k + '"' + (k === cur ? ' aria-current="page"' : "") + '><span class="si-ic">' + ic(k) + '</span><span class="si-t">' + label[k] + "</span>" + (badges[k] ? '<span class="si-b">' + esc(badges[k]) + "</span>" : "") + (cls === "side-item" && kids[k] ? CHEV : "") + "</button>";
    const used = new Set(); let h = "";
    const grp = (title, ks) => { ks.forEach((k) => used.add(k)); return '<div class="side-group"><p>' + title + "</p>" + ks.map((k) => btn(k, "side-item") + (kids[k] ? '<div class="side-kids"' + (k === cur ? "" : " hidden") + ">" + kids[k].map((c) => '<button type="button" class="side-kid" data-kid="' + c[0] + '"><i aria-hidden="true"></i><span>' + esc(c[1]) + "</span></button>").join("") + "</div>" : "")).join("") + "</div>"; };
    GROUPS.forEach((g) => { const ks = g[1].filter((k) => label[k]); if (ks.length) h += grp(g[0], ks); });
    const rest = tabs.map((t) => t[0]).filter((k) => !used.has(k));
    if (rest.length) h += grp("أخرى", rest);
    list.innerHTML = h; filter(); setTimeout(markKids, 80);
    const nm = (me && me.name) || "الإدارة";
    const av = (me && me.photo) ? '<img src="' + me.photo + '" alt="">' : esc(nm.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join(""));
    const role = me && me.roles && me.roles[0] ? esc(ROLE_AR[me.roles[0]] || me.roles[0]) : "حساب الإدارة";
    const avBtn = '<button type="button" class="me-av' + (me && me.photo ? " has" : "") + '" data-photo aria-label="تغيير صورتي" title="تغيير صورتي">' + av + '<i class="me-cam" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 8h3l1.5-2h7L17 8h3v11H4zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z"/></svg></i></button>';
    side.querySelector("#sideMe").innerHTML = avBtn + '<span class="me-tx"><b>' + esc(nm) + '</b><small>' + role + '</small></span><button type="button" class="me-out" data-logout aria-label="تسجيل الخروج" title="تسجيل الخروج"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/></svg></button>';
    profileHtml = '<div class="sheet-me">' + avBtn + '<span class="me-tx"><b>' + esc(nm) + '</b><small>' + role + '</small></span><button type="button" class="me-out" data-logout aria-label="تسجيل الخروج"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/></svg></button></div>';
    const keys = tabs.map((t) => t[0]);
    let main = keys.length <= 5 ? keys : PRIMARY.filter((k) => keys.includes(k)).slice(0, 4);
    const more = keys.filter((k) => !main.includes(k));
    lastMore = more;
    bot.innerHTML = main.map((k) => btn(k, "bot-item")).join("") + (more.length ? '<button type="button" class="bot-item' + (more.includes(cur) ? " is-on" : "") + '" data-more aria-haspopup="dialog"><span class="si-ic">' + ic("more") + "</span><span class=\"si-t\">المزيد</span></button>" : "");
    let s = '<div class="navsheet-box" role="dialog" aria-label="كل الأقسام"><i class="grab" aria-hidden="true"></i>' + profileHtml;
    GROUPS.forEach((g) => {
      const ks = g[1].filter((k) => more.includes(k)); if (!ks.length) return;
      s += '<p class="navsheet-h">' + g[0] + '</p><div class="navsheet-grid">' + ks.map((k) => btn(k, "sheet-item")).join("") + "</div>";
    });
    const r2 = more.filter((k) => !used.has(k));
    if (r2.length) s += '<p class="navsheet-h">أخرى</p><div class="navsheet-grid">' + r2.map((k) => btn(k, "sheet-item")).join("") + "</div>";
    sheet.innerHTML = s + "</div>";
    document.body.dataset.tab = cur;
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-logout]")) { const o = document.getElementById("outBtn"); if (o) o.click(); } });
  document.addEventListener("gheras:nav", (e) => sync(e.detail.tabs, e.detail.tab, e.detail.me, e.detail.badges, e.detail.kids));
})();
