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
  let side, bot, sheet;

  function build() {
    document.body.classList.add("shell");
    side = document.createElement("aside"); side.className = "side"; side.id = "side"; side.setAttribute("aria-label", "أقسام اللوحة");
    bot = document.createElement("nav"); bot.className = "botnav"; bot.id = "botnav"; bot.setAttribute("aria-label", "التنقل");
    sheet = document.createElement("div"); sheet.className = "navsheet"; sheet.id = "navsheet"; sheet.hidden = true;
    document.body.append(side, bot, sheet);
    document.addEventListener("click", (e) => {
      if (e.target.closest("[data-more]")) { sheet.hidden = !sheet.hidden; document.body.classList.toggle("sheet-open", !sheet.hidden); return; }
      if (!sheet.hidden && (e.target.closest("[data-tab]") || e.target === sheet || e.target.closest("[data-close-sheet]"))) { sheet.hidden = true; document.body.classList.remove("sheet-open"); }
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) { sheet.hidden = true; document.body.classList.remove("sheet-open"); } });
  }

  function sync(tabs, cur, me) {
    if (!side) build();
    const label = {}; tabs.forEach((t) => (label[t[0]] = t[1]));
    const btn = (k, cls) => '<button type="button" class="' + cls + '" data-tab="' + k + '"' + (k === cur ? ' aria-current="page"' : "") + ">" + ic(k) + "<span>" + label[k] + "</span></button>";
    // الجانبية: مجموعات بعناوين
    const used = new Set(); let h = '<div class="side-me"><b>' + esc((me && me.name) || "مرحبا") + '</b><small>لوحة إدارة التطوع</small></div>';
    GROUPS.forEach((g) => {
      const ks = g[1].filter((k) => label[k]); if (!ks.length) return;
      ks.forEach((k) => used.add(k));
      h += '<div class="side-group"><p>' + g[0] + "</p>" + ks.map((k) => btn(k, "side-item")).join("") + "</div>";
    });
    const rest = tabs.map((t) => t[0]).filter((k) => !used.has(k));
    if (rest.length) h += '<div class="side-group"><p>أخرى</p>' + rest.map((k) => btn(k, "side-item")).join("") + "</div>";
    side.innerHTML = h;
    // السفلي: أهم ٤ + المزيد (أو الكل إن كانت ٥ أو أقل)
    const keys = tabs.map((t) => t[0]);
    let main = keys.length <= 5 ? keys : PRIMARY.filter((k) => keys.includes(k)).slice(0, 4);
    const more = keys.filter((k) => !main.includes(k));
    bot.innerHTML = main.map((k) => btn(k, "bot-item")).join("") + (more.length ? '<button type="button" class="bot-item' + (more.includes(cur) ? " is-on" : "") + '" data-more aria-haspopup="dialog">' + ic("more") + "<span>المزيد</span></button>" : "");
    let s = '<div class="navsheet-box" role="dialog" aria-label="كل الأقسام"><i class="grab" aria-hidden="true"></i>';
    GROUPS.forEach((g) => {
      const ks = g[1].filter((k) => more.includes(k)); if (!ks.length) return;
      s += '<p class="navsheet-h">' + g[0] + '</p><div class="navsheet-grid">' + ks.map((k) => btn(k, "sheet-item")).join("") + "</div>";
    });
    const r2 = more.filter((k) => !used.has(k));
    if (r2.length) s += '<p class="navsheet-h">أخرى</p><div class="navsheet-grid">' + r2.map((k) => btn(k, "sheet-item")).join("") + "</div>";
    sheet.innerHTML = s + "</div>";
    // وصول الصفحة الحالية للقارئ: أعد تعيين المحتوى
    document.body.dataset.tab = cur;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  document.addEventListener("gheras:nav", (e) => sync(e.detail.tabs, e.detail.tab, e.detail.me));
})();
