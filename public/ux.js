/* التفاعلات الدقيقة — غراس. طبقة واحدة تعمل بالمراقبة والتفويض فلا تُكسر الشاشات الموجودة.
   واجهة عامة: UX.toast(type, msg, action) · UX.run(btn, fn) · UX.confirm(...) · UX.retry(el, fn) · UX.progress(label) · UX.celebrate() */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduced = function () { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; };
  var toEn = function (v) { return String(v == null ? "" : v).replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); }).replace(/[۰-۹]/g, function (d) { return "۰۱۲۳۴۵۶۷۸۹".indexOf(d); }); };
  var toAr = function (v) { return String(v).replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; }); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };

  /* ——————— الرسائل المنبثقة ——————— */
  var TI = { success: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', error: '<path d="M6 6l12 12M18 6L6 18"/>', warn: '<path d="M12 6.5v7M12 17.5v.4"/>', info: '<path d="M12 10.5v7M12 6.6v.4"/>' };
  var tbox, lastError = 0;
  function showToast(type, msg, action, opts) {
    opts = opts || {};
    if (!TI[type]) type = "info";
    if (!tbox) { tbox = document.createElement("div"); tbox.className = "ux-toasts"; document.body.appendChild(tbox); }
    var el = document.createElement("div");
    el.className = "ux-toast"; el.dataset.t = type;
    el.setAttribute("role", type === "error" ? "alert" : "status"); el.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
    el.innerHTML = '<span class="ti"><svg viewBox="0 0 24 24" aria-hidden="true">' + TI[type] + '</svg></span><span class="tm"></span>' + (action ? '<button class="ta" type="button"></button>' : "") + '<button class="tx" type="button" aria-label="إغلاق">×</button>';
    $(".tm", el).textContent = msg;
    var kids = $$(".ux-toast:not(.out)", tbox);
    while (kids.length >= 3) dismiss(kids.shift());
    tbox.appendChild(el);
    if (type === "error") lastError = Date.now();
    var left = opts.ms || 4000, t0, timer;
    function start() { t0 = Date.now(); timer = setTimeout(function () { dismiss(el); }, left); }
    function pause() { clearTimeout(timer); left -= Date.now() - t0; if (left < 1200) left = 1200; }
    if (type !== "error") { start(); el.addEventListener("mouseenter", pause); el.addEventListener("mouseleave", start); el.addEventListener("focusin", pause); el.addEventListener("focusout", start); }
    $(".tx", el).onclick = function (e) { e.stopPropagation(); dismiss(el); };
    // تفاعل: اضغط للإغلاق، أو اسحب للأعلى
    var sy = null, dy = 0;
    el.addEventListener("pointerdown", function (e) { if (e.target.closest("button")) return; sy = e.clientY; dy = 0; el.classList.add("drag"); try { el.setPointerCapture(e.pointerId); } catch (x) {} pause(); });
    el.addEventListener("pointermove", function (e) { if (sy == null) return; dy = Math.min(0, e.clientY - sy); el.style.transform = "translateY(" + dy + "px)"; el.style.opacity = String(1 + dy / 120); });
    el.addEventListener("pointerup", function () { if (sy == null) return; var moved = dy; sy = null; el.classList.remove("drag"); if (moved < -24 || moved === 0) { dismiss(el); } else { el.style.transform = ""; el.style.opacity = ""; if (type !== "error") start(); } });
    el.addEventListener("pointercancel", function () { sy = null; el.classList.remove("drag"); el.style.transform = ""; el.style.opacity = ""; });
    if (action) { var ab = $(".ta", el); ab.textContent = action.label; ab.onclick = function () { dismiss(el); if (action.onClick) action.onClick(); }; }
    return el;
  }
  // يغلق كل الرسائل الظاهرة (عند الانتقال إلى صفحة أو خطوة أخرى، فلا يبقى تنبيه من صفحة سابقة)
  function clearToasts() { if (tbox) $$(".ux-toast:not(.out)", tbox).forEach(dismiss); }
  function dismiss(el) { if (!el || el.classList.contains("out")) return; el.classList.add("out"); setTimeout(function () { el.remove(); }, reduced() ? 120 : 150); }
  var OKRE = /وصل|سُجّل|تم |تمّ|حُفظ|حفظ|نُسخ|أرسلنا|أُرسل|أرسل|يعطيك|حدّثنا|أكّدنا|رجّعناك|شكرا|تحدّث|اعتُمد|عُمّد|عُيّن|اختير|أُضيف|أضفنا|رُفع|تحديث|أُعيد|أُزيل|حُذف|سُكّن|فُتح|صُدّر|جاهز|حُدد|وُلّدت|أُخذ/;
  var WARNRE = /^(اختر|اكتب|أكّد|أكد|وقّع|راجع|أدخل|حدد|حدّد)|مطلوب|لازم|يجب|عندك تسجيل|لديك تسجيل|^نعتذر/;
  var ERRRE = /تعذر|فشل|خطأ|غير صحيح|غير صالح|ما قدرنا|لا يمكن|انتهت|ما وصل|غير مسموح|غير متاح|مرفوض|ممنوع|غير موجود|نعتذر|لا يُقبل/;
  function infer(msg, ms) {
    msg = String(msg || "");
    if (ERRRE.test(msg)) return "error";
    if (WARNRE.test(msg)) return "warn";
    if (OKRE.test(msg)) return "success";
    return "info"; // غير المعروف إشعار عادي يختفي وحده (كان يُعامل خطأ ثابتا بعلامة ×)
  }
  window.showToast = showToast;

  /* ——————— الأزرار: جارٍ التنفيذ ← ✓ / فشل ——————— */
  var CHECK = '<svg class="ux-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var lastClicked = null, lastClickAt = 0;
  document.addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { lastClicked = b; lastClickAt = Date.now(); } }, true);
  function busyOn(b) {
    if (b._ux) return;
    var danger = b.classList.contains("btn-danger");
    var st = b._ux = { w: b.offsetWidth, mw: b.style.minWidth, danger: danger, t: danger ? 0 : setTimeout(function () { if (!b._ux) return; var s = document.createElement("span"); s.className = "ux-spin"; s.setAttribute("aria-hidden", "true"); b.insertBefore(s, b.firstChild); st.spin = s; st.shown = Date.now(); }, 300) };
    if (danger && st.w) {
      st.h = b.offsetHeight; st.w0 = b.style.width; b.style.minWidth = "0"; b.style.width = st.w + "px"; void b.offsetWidth;
      var ring = document.createElementNS("http://www.w3.org/2000/svg", "svg"); ring.setAttribute("class", "ux-ring"); ring.setAttribute("viewBox", "0 0 24 24"); ring.innerHTML = '<circle cx="12" cy="12" r="9" pathLength="100"/><path d="M7.5 12.5l3 3 6-6.5"/>';
      b.appendChild(ring); st.ring = ring; b.classList.add("morph"); b.style.width = st.h + "px"; st.shown = Date.now();
    } else if (st.w) b.style.minWidth = st.w + "px";
    b.classList.add("is-busy"); b.setAttribute("aria-busy", "true");
  }
  function busyOff(b, ok) {
    var st = b._ux; if (!st) return; b._ux = null; clearTimeout(st.t);
    var wait = st.shown ? Math.max(0, 400 - (Date.now() - st.shown)) : 0;
    if (st.danger) {
      if (st.ring && ok) st.ring.classList.add("done");
      setTimeout(function () {
        b.classList.remove("morph", "is-busy"); b.removeAttribute("aria-busy"); b.style.width = st.w0 || ""; b.style.minWidth = st.mw || "";
        if (st.ring) setTimeout(function () { if (st.ring.parentNode) st.ring.parentNode.removeChild(st.ring); }, 460);
        if (!ok) { b.classList.add("is-fail"); setTimeout(function () { b.classList.remove("is-fail"); }, 400); }
      }, Math.max(wait, ok ? (reduced() ? 300 : 900) : 0));
      return;
    }
    setTimeout(function () {
      b.classList.remove("is-busy"); b.removeAttribute("aria-busy"); b.style.minWidth = st.mw || "";
      if (st.spin && st.spin.parentNode) st.spin.remove();
      if (!document.body.contains(b)) return;
      if (ok && st.shown && !reduced()) { var tmp = document.createElement("span"); tmp.innerHTML = CHECK; var c = tmp.firstChild; b.insertBefore(c, b.firstChild); setTimeout(function () { if (c.parentNode) c.remove(); }, 1000); }
      else if (ok && st.shown) { /* بدون حركة: لا شيء */ }
      if (!ok) { b.classList.add("is-fail"); setTimeout(function () { b.classList.remove("is-fail"); }, 400); }
    }, wait);
  }
  // مسار صريح للأكواد الجديدة
  function run(btn, fn) {
    busyOn(btn); btn.disabled = true;
    return Promise.resolve().then(fn).then(function (r) { btn.disabled = false; busyOff(btn, true); return r; }, function (e) { btn.disabled = false; busyOff(btn, false); showToast("error", (e && e.message) || "تعذر تنفيذ الطلب، حاول مرة أخرى"); throw e; });
  }
  function onDisabledChange(b) {
    if (b.tagName !== "BUTTON") return;
    if (b.disabled) {
      var jar = /^\s*جار/.test(b.textContent || "");
      var recent = b === lastClicked && Date.now() - lastClickAt < 4000 && (b.classList.contains("btn") || b.closest("#dock,#modal"));
      if (jar || recent) busyOn(b);
    } else if (b._ux) {
      busyOff(b, Date.now() - lastError > 1500 ? true : false);
    }
  }

  /* ——————— التحميل: هيكل رمادي ——————— */
  function skeleton(inModal) {
    var s = document.createElement("div"); s.className = "ux-skel"; s.setAttribute("aria-hidden", "true");
    s.innerHTML = inModal ? '<div class="ux-sk sk-p"></div><div class="ux-sk sk-card"></div><div class="ux-sk sk-card"></div>' : '<div class="ux-sk sk-row" style="background:none;animation:none"><div class="ux-sk sk-tile"></div><div class="ux-sk sk-tile"></div><div class="ux-sk sk-tile"></div><div class="ux-sk sk-tile"></div></div><div class="ux-sk sk-card"></div><div class="ux-sk sk-card"></div>';
    return s;
  }
  function fixLoading(root) {
    $$("p.empty", root).forEach(function (p) {
      if (p._ux || !/^\s*جار التحميل/.test(p.textContent)) return;
      p._ux = 1; var sk = skeleton(!!p.closest("#modal"));
      p.replaceWith(sk);
    });
  }

  /* ——————— عدّاد الأرقام (أول ظهور فقط) ——————— */
  var seen = {};
  function countUp(el) {
    if (el._cu || reduced()) return; el._cu = 1;
    var txt = el.textContent.trim(), m = /^([٠-٩0-9][٠-٩0-9,٬]*)(.*)$/.exec(txt); if (!m) return;
    var key = (el.closest(".stat,.dash-tile") || el.parentElement || {}).textContent; key = String(key || "").slice(0, 60);
    if (seen[key]) return; seen[key] = 1;
    var n = Number(toEn(m[1]).replace(/[,٬]/g, "")); if (!n || n < 2) return;
    var comma = /[,٬]/.test(m[1]), tail = m[2], t0 = performance.now(), D = 700;
    (function step(t) {
      var k = Math.min(1, (t - t0) / D), v = Math.round(n * (1 - Math.pow(1 - k, 3)));
      el.textContent = toAr(comma ? v.toLocaleString("en-US") : v) + tail;
      if (k < 1 && document.body.contains(el)) requestAnimationFrame(step); else el.textContent = txt;
    })(t0);
  }

  /* ——————— الحقول ——————— */
  var IMPORTANT = /nationalid|phone|email/i;
  function fieldOf(el) { return el.closest(".field"); }
  function errEl(f, create) {
    var e = f.querySelector(".err");
    if (!e && create) { e = document.createElement("p"); e.className = "hint err"; e.hidden = true; f.appendChild(e); }
    return e;
  }
  function rule(el) {
    var id = (el.id || el.name || ""), v = toEn(el.value).trim(), req = !!(fieldOf(el) && fieldOf(el).querySelector("label .req"));
    if (el.id === "accessCode" || el.type === "file" || el.type === "checkbox" || el.type === "radio" || el.type === "hidden" || el.readOnly || el.disabled) return null;
    if (!v) return req ? "هذا الحقل مطلوب، اكتب فيه قبل ما تكمل" : "";
    if (/nationalid/i.test(id)) return /^[12]\d{9}$/.test(v) ? "" : "رقم الهوية أو الإقامة لازم يكون ١٠ أرقام ويبدأ بـ ١ أو ٢";
    if (el.inputMode === "tel" || /phone/i.test(id)) return /^05\d{8}$/.test(v) ? "" : "رقم الجوال لازم يبدأ بـ ٠٥ ويتكون من ١٠ أرقام";
    if (el.type === "email" || /email/i.test(id)) return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? "" : "اكتب بريدا صحيحا مثل name@example.com";
    return "";
  }
  function validate(el, live) {
    var f = fieldOf(el); if (!f) return;
    var msg = rule(el); if (msg === null) return;
    var e = errEl(f, !!msg);
    if (msg) {
      if (e) { e.hidden = false; e.textContent = msg; e.id = e.id || (el.id || "f") + "_err"; el.setAttribute("aria-describedby", e.id); }
      el.classList.add("bad"); el.setAttribute("aria-invalid", "true"); f.classList.remove("ux-ok"); f._touched = true;
    } else {
      if (e && !e.hidden) { e.hidden = true; e.textContent = ""; }
      el.classList.remove("bad"); el.removeAttribute("aria-invalid");
      if (IMPORTANT.test(el.id || el.name || "") || el.type === "email") { if (el.value.trim()) f.classList.add("ux-ok"); }
    }
  }
  document.addEventListener("focusout", function (e) { var el = e.target; if (el.matches && el.matches(".input,.textarea") && fieldOf(el) && !el.closest("[hidden]")) validate(el); });
  document.addEventListener("input", function (e) {
    var el = e.target; if (!el.matches || !el.matches(".input,.textarea")) return;
    var f = fieldOf(el); if (!f) return; f.classList.remove("ux-ok");
    if (el.classList.contains("bad") && f._touched) validate(el, true);
    dirty(el);
  });
  function enhanceInput(el) {
    if (el._ux2) return; el._ux2 = 1;
    var id = el.id || el.name || "";
    if (el.id === "accessCode") { addPwToggle(el); return; }
    if (el.type === "email" || /email/i.test(id)) { if (!el.hasAttribute("dir")) el.setAttribute("dir", "ltr"); if (!el.inputMode) el.inputMode = "email"; }
    else if (/phone/i.test(id) || el.type === "tel") { if (!el.hasAttribute("dir")) el.setAttribute("dir", "ltr"); if (!el.inputMode) el.inputMode = "tel"; }
    else if (/nationalid/i.test(id) || el.type === "number") { if (!el.hasAttribute("dir")) el.setAttribute("dir", "ltr"); if (!el.inputMode) el.inputMode = "numeric"; }
    if (el.type === "password") addPwToggle(el);
  }
  function addPwToggle(el) {
    if (el._pw) return; el._pw = 1;
    var host = el.parentElement;
    if (!host.classList.contains("code-well")) { var wr = document.createElement("div"); wr.className = "ux-pw"; host.insertBefore(wr, el); wr.appendChild(el); host = wr; }
    else host.style.position = host.style.position || "relative";
    var b = document.createElement("button"); b.type = "button"; b.className = "icon-btn ux-pw-btn"; b.setAttribute("aria-label", "إظهار الرمز"); b.setAttribute("aria-pressed", "false");
    // عين واحدة تُرمش: مغمضة والرمز مخفي، ومفتوحة والرمز ظاهر. الحركة كلها في ux.css
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<g class="pw-open"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle class="pw-pupil" cx="12" cy="12" r="3"/></g>' +
      '<g class="pw-shut"><path d="M3 11c2.5 3 5.6 4.5 9 4.5s6.5-1.5 9-4.5"/><path d="M6.3 14.2 5 16.1M12 15.5v2.3M17.7 14.2 19 16.1"/></g></svg>';
    b.addEventListener("mousedown", function (e) { e.preventDefault(); });
    b.addEventListener("animationend", function () { b.classList.remove("pw-blink"); });
    b.onclick = function () {
      var show = el.type === "password", a = el.selectionStart, z = el.selectionEnd;
      el.type = show ? "text" : "password";
      b.setAttribute("aria-pressed", String(show)); b.setAttribute("aria-label", show ? "إخفاء الرمز" : "إظهار الرمز");
      b.classList.remove("pw-blink"); void b.offsetWidth; b.classList.add("pw-blink");
      el.focus({ preventScroll: true }); try { el.setSelectionRange(a, z); } catch (x) {}
    };
    el.insertAdjacentElement("afterend", b);
  }
  // رفع الملفات: منطقة إفلات + اسم وحجم ومعاينة + رسالة للصيغة أو الحجم الخطأ
  function fmtSize(n) { return n > 1048576 ? toAr((n / 1048576).toFixed(1)) + " ميغابايت" : toAr(Math.max(1, Math.round(n / 1024))) + " كيلوبايت"; }
  function enhanceFile(el) {
    if (el._ux3) return; el._ux3 = 1;
    ["dragenter", "dragover"].forEach(function (n) { el.addEventListener(n, function () { el.classList.add("ux-over"); }); });
    ["dragleave", "drop", "change"].forEach(function (n) { el.addEventListener(n, function () { el.classList.remove("ux-over"); }); });
    el.addEventListener("change", function () {
      var old = el.parentElement.querySelector(".ux-fileinfo"); if (old) old.remove();
      var f = el.files && el.files[0]; if (!f) return;
      var max = Number(el.dataset.max || 10 * 1048576), acc = (el.accept || "").split(",").map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean);
      var okType = !acc.length || acc.some(function (a) { return a[0] === "." ? f.name.toLowerCase().endsWith(a) : a.endsWith("/*") ? f.type.indexOf(a.slice(0, -1)) === 0 : f.type === a; });
      var box = document.createElement("div"); box.className = "ux-fileinfo";
      if (!okType || f.size > max) {
        box.classList.add("bad"); box.setAttribute("role", "alert");
        box.innerHTML = '<span>' + (!okType ? "هذا النوع من الملفات غير مقبول. المقبول: " + esc(acc.join("، ")) : "الملف كبير (" + fmtSize(f.size) + "). الحد الأقصى " + fmtSize(max)) + "</span>";
        el.value = "";
      } else {
        var img = /^image\//.test(f.type) ? '<img alt="" src="' + URL.createObjectURL(f) + '">' : "";
        box.innerHTML = img + '<span>' + esc(f.name) + '<small>' + fmtSize(f.size) + "</small></span>";
      }
      el.insertAdjacentElement("afterend", box);
    });
  }
  // (اختياري) في نموذج التسجيل
  function optionalTags(root) {
    if (!$("#screenSteps")) return;
    $$(".field[data-f]", root).forEach(function (f) {
      if (f._opt) return; f._opt = 1;
      var l = f.querySelector(":scope > label, :scope > .field-label"); if (!l || l.querySelector(".req") || l.querySelector(".opt-tag")) return;
      if (!f.querySelector("input:not([type=hidden]), select, textarea")) return;
      var s = document.createElement("span"); s.className = "opt-tag"; s.textContent = "(اختياري)"; l.appendChild(s);
    });
  }
  // ملخص الأخطاء + تمرير لأول حقل خاطئ (يُستدعى من النماذج بعد فشل التحقق)
  function focusFirstError(scope) {
    scope = scope || document;
    var bad = $(".input.bad, .textarea.bad, .seg.bad, .sigpad.bad, .agree.bad", scope); if (!bad) return 0;
    var n = $$(".input.bad, .textarea.bad, .seg.bad, .sigpad.bad, .agree.bad", scope).length;
    bad.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "center" });
    var inp = bad.matches("input,textarea") ? bad : bad.querySelector("input,textarea"); if (inp) setTimeout(function () { inp.focus({ preventScroll: true }); }, 250);
    return n;
  }

  /* ——————— تغييرات غير محفوظة وإغلاق النوافذ ——————— */
  var viewDirty = false, modalDirty = false, bypass = false;
  function dirty(el) { if (!el.closest) return; if (el.closest("#modal")) modalDirty = !el.closest(".filters"); else if ($("#dock") && !$("#dock").hidden && el.closest("#view")) viewDirty = true; }
  window.addEventListener("beforeunload", function (e) { if (viewDirty && $("#dock") && !$("#dock").hidden) { e.preventDefault(); e.returnValue = ""; } });
  function confirmDlg(title, msg, ok, cancel, danger) {
    return new Promise(function (res) {
      var prev = document.activeElement, d = document.createElement("div"); d.className = "ux-dialog"; d.setAttribute("role", "alertdialog"); d.setAttribute("aria-modal", "true");
      d.innerHTML = '<div><h3>' + esc(title) + "</h3><p>" + esc(msg) + '</p><div class="row"><button class="btn ' + (danger ? "btn-danger" : "btn-primary") + '" type="button" data-y>' + esc(ok || "تأكيد") + '</button><button class="btn btn-line" type="button" data-n>' + esc(cancel || "رجوع") + "</button></div></div>";
      document.body.appendChild(d);
      var done = function (v) { d.remove(); document.removeEventListener("keydown", key, true); if (prev && prev.focus) prev.focus(); res(v); };
      var key = function (e) { if (e.key === "Escape") { e.stopPropagation(); done(false); } else if (e.key === "Tab") { var f = $$("button", d); var i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } };
      document.addEventListener("keydown", key, true);
      $("[data-y]", d).onclick = function () { done(true); }; $("[data-n]", d).onclick = function () { done(false); };
      d.addEventListener("click", function (e) { if (e.target === d) done(false); });
      $("[data-n]", d).focus();
    });
  }
  function guardClose(e) {
    if (bypass || !modalDirty) return;
    var m = $("#modal"); if (!m || m.hidden) return;
    if (e.type === "keydown" ? e.key !== "Escape" : !e.target.closest("[data-close]")) return;
    // «إغلاق» من داخل زر حفظ/حذف لا يُعترض: فقط ×، الخلفية، وإلغاء
    e.stopImmediatePropagation(); e.preventDefault();
    var t = e.target;
    confirmDlg("إغلاق بدون حفظ؟", "التعديلات اللي كتبتها ما انحفظت وراح تضيع.", "أغلق بدون حفظ", "ارجع للتعديل", true).then(function (y) {
      if (!y) return; modalDirty = false; bypass = true;
      if (e.type === "keydown") document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); else t.click();
      bypass = false;
    });
  }
  document.addEventListener("click", guardClose, true);
  document.addEventListener("keydown", guardClose, true);
  document.addEventListener("click", function (e) {
    var t = e.target.closest("button[data-tab], a[data-tab]"); if (!t || bypass) return;
    if (viewDirty && $("#dock") && !$("#dock").hidden) {
      e.stopImmediatePropagation(); e.preventDefault();
      confirmDlg("مغادرة بدون حفظ؟", "فيه تعديلات ما انحفظت في هذه الصفحة.", "غادر بدون حفظ", "ابقَ هنا", true).then(function (y) { if (y) { viewDirty = false; bypass = true; t.click(); bypass = false; } });
    }
  }, true);

  /* ——————— النوافذ: تركيز وحبس وإرجاع ——————— */
  var modalOpener = null;
  function modalState() {
    var m = $("#modal"); if (!m) return;
    if (!m.hidden) {
      modalDirty = false; if (document.activeElement && !m.contains(document.activeElement)) modalOpener = document.activeElement;
      requestAnimationFrame(function () { var t = $(".modal-body .input:not([disabled]), .modal-body textarea", m) || $(".action-bar .btn-primary, .action-bar .btn", m) || $(".x-btn", m); if (t) t.focus({ preventScroll: true }); });
    } else { modalDirty = false; if (modalOpener && document.body.contains(modalOpener)) modalOpener.focus({ preventScroll: true }); modalOpener = null; }
  }
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Tab") return; var m = $("#modal"); if (!m || m.hidden || $(".ux-dialog")) return;
    var f = $$('button:not([disabled]), [href], input:not([disabled]):not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"])', $("#modalBox")).filter(function (x) { return x.offsetParent !== null; });
    if (!f.length) return; var i = f.indexOf(document.activeElement);
    if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  });

  /* ——————— الأخطاء والاتصال ——————— */
  function retry(el, fn, msg) {
    var box = document.createElement("div"); box.className = "ux-retry"; box.setAttribute("role", "alert");
    box.innerHTML = "<p>" + esc(msg || "تعذر تحميل هذا الجزء. الباقي يشتغل عادي.") + '</p><button class="btn btn-line" type="button">إعادة المحاولة</button>';
    box.querySelector("button").onclick = function () { fn(); };
    if (el.classList.contains("ux-skel") || el.classList.contains("empty")) el.replaceWith(box); else el.replaceChildren(box);
  }
  var offBar;
  function net() {
    if (!offBar) { offBar = document.createElement("div"); offBar.className = "ux-offline"; offBar.setAttribute("role", "status"); document.body.appendChild(offBar); }
    if (!navigator.onLine) { offBar.className = "ux-offline show"; offBar.textContent = "لا يوجد اتصال بالإنترنت"; }
    else if (offBar.classList.contains("show")) { offBar.classList.add("back"); offBar.textContent = "رجع الاتصال"; setTimeout(function () { offBar.className = "ux-offline"; }, 1800); }
  }
  window.addEventListener("offline", net); window.addEventListener("online", net);
  var EMPTY_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 13h5l1 3h6l1-3h5"/></svg>';
  function emptyIcon(p) {
    if (p._ic || /^\s*جار/.test(p.textContent)) return; p._ic = 1;
    var s = document.createElement("span"); s.className = "ux-eic"; s.innerHTML = EMPTY_IC; p.insertBefore(s, p.firstChild);
  }

  /* ——————— التنقل ——————— */
  var topBtn, lastIndTop = null, lastIndX = null;
  function scrollUI() {
    var y = window.scrollY; var on = document.body.classList.contains("scrolled"); if (!on && y > 90) document.body.classList.add("scrolled"); else if (on && y < 30) document.body.classList.remove("scrolled");
    if (topBtn) topBtn.classList.toggle("show", y > window.innerHeight * 2);
  }
  function mkInd() { var i = document.createElement("i"); i.className = "ux-ind"; i.setAttribute("aria-hidden", "true"); return i; }
  var lastSideKey = null, lastBotKey = null;
  function placeInd() {
    var list = $("#sideList"), bar = $("#botnav");
    if (list) {
      var cur = $(".side-item[aria-current='page']", list), oldI = $(":scope > .ux-ind", list), oldL = $(":scope > .ux-lens", list);
      if (cur) {
        var key = cur.dataset.tab, top = Math.round(cur.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop);
        if (oldI && key === lastSideKey) { oldI.style.height = cur.offsetHeight + "px"; oldI.style.setProperty("--y", top + "px"); }
        else {
          if (oldI) oldI.remove(); if (oldL) oldL.remove();
          var lens = document.createElement("i"); lens.className = "ux-lens"; lens.setAttribute("aria-hidden", "true");
          var ind = mkInd(); list.insertBefore(ind, list.firstChild); list.insertBefore(lens, ind);
          ind.style.height = cur.offsetHeight + "px"; ind.style.setProperty("--y", top + "px"); lastSideKey = key;
        }
      }
    }
    if (bar && getComputedStyle(bar).display !== "none") {
      var c2 = $(".bot-item[aria-current='page'], .bot-item.is-on", bar), oldB = $(":scope > .ux-ind", bar);
      if (c2) {
        var k2 = c2.dataset.tab || "more", dx = Math.round(c2.getBoundingClientRect().right - bar.getBoundingClientRect().right);
        if (oldB && k2 === lastBotKey) { oldB.style.width = c2.offsetWidth + "px"; oldB.style.setProperty("--x", dx + "px"); }
        else { if (oldB) oldB.remove(); var i2 = mkInd(); bar.insertBefore(i2, bar.firstChild); i2.style.width = c2.offsetWidth + "px"; i2.style.setProperty("--x", dx + "px"); lastBotKey = k2; }
      }
    }
  }
  document.addEventListener("gheras:nav", function () { requestAnimationFrame(function () { requestAnimationFrame(placeInd); }); });
  window.addEventListener("resize", function () { requestAnimationFrame(placeInd); });
  // عدسة بيضاء تتبع المؤشر بين عناصر القائمة
  document.addEventListener("pointermove", function (e) {
    if (e.pointerType !== "mouse") return;
    var list = $("#sideList"); if (!list) return;
    var lens = $(".ux-lens", list); if (!lens) return;
    var it = e.target.closest && e.target.closest("#sideList .side-item, #sideList .side-kid");
    if (!it || it.getAttribute("aria-current") === "page") { lens.classList.remove("on"); return; }
    var top = Math.round(it.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop);
    lens.style.height = it.offsetHeight + "px"; lens.style.transform = "translateY(" + top + "px)"; lens.classList.add("on");
  });
  document.addEventListener("pointerleave", function (e) { var l = $("#sideList .ux-lens"); if (l && e.target === document.documentElement) l.classList.remove("on"); }, true);
  function sheetState() { var s = $("#navsheet"); if (s && s.hidden) { var m = $("[data-more]"); if (m && s.contains(document.activeElement)) m.focus(); } }

  /* ——————— بهجة خفيفة ——————— */
  function celebrate() {
    if (reduced()) return;
    var c = document.createElement("canvas"); c.className = "ux-confetti"; document.body.appendChild(c);
    var W = c.width = innerWidth, H = c.height = innerHeight, x = c.getContext("2d");
    var cols = ["#1C437D", "#27B5C1", "#6CBD53", "#A9CF45"], P = [];
    for (var i = 0; i < 70; i++) P.push({ x: W / 2 + (Math.random() - .5) * 120, y: H * .45, vx: (Math.random() - .5) * 9, vy: -Math.random() * 9 - 3, r: 4 + Math.random() * 4, c: cols[i % 4], a: Math.random() * 6 });
    var t0 = performance.now();
    (function f(t) {
      var k = (t - t0) / 1400; x.clearRect(0, 0, W, H);
      P.forEach(function (p) { p.vy += .3; p.x += p.vx; p.y += p.vy; p.a += .2; x.globalAlpha = Math.max(0, 1 - k); x.fillStyle = p.c; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); x.restore(); });
      if (k < 1) requestAnimationFrame(f); else c.remove();
    })(t0);
  }
  function doneState() {
    var s = $("#screenDone"); if (!s || s.hidden) return;
    var key = "gheras-first-reg", k = ($("#doneKicker") || {}).textContent || "";
    try { if (/تسجيل/.test(k) && !localStorage.getItem(key)) { localStorage.setItem(key, "1"); setTimeout(celebrate, 350); } } catch (e) {}
  }

  /* ——————— مؤشر تقدم للعمليات الطويلة ——————— */
  function progress(label) {
    var el = document.createElement("div"); el.className = "ux-toast"; el.dataset.t = "info"; el.setAttribute("role", "status");
    el.innerHTML = '<span class="tm"><span class="pl"></span><div class="ux-bar" style="margin-top:8px"><i></i></div></span>';
    if (!tbox) { tbox = document.createElement("div"); tbox.className = "ux-toasts"; document.body.appendChild(tbox); }
    tbox.appendChild(el);
    var pl = $(".pl", el), bar = $(".ux-bar i", el); pl.textContent = label || "جارٍ التنفيذ…";
    return { set: function (p, l) { bar.style.transform = "scaleX(" + Math.max(0, Math.min(1, p)) + ")"; if (l) pl.textContent = l; }, done: function (l) { bar.style.transform = "scaleX(1)"; if (l) pl.textContent = l; setTimeout(function () { dismiss(el); }, 900); } };
  }

  /* ——————— المراقبة العامة ——————— */
  function enhance(n) {
    if (n.nodeType !== 1) return;
    var all = [n].concat($$("*", n));
    fixLoading(n);
    $$("input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio])", n).concat(n.matches && n.matches("input") ? [n] : []).forEach(enhanceInput);
    $$("input[type=file]", n).concat(n.matches && n.matches("input[type=file]") ? [n] : []).forEach(enhanceFile);
    $$(".empty", n).concat(n.matches && n.matches(".empty") ? [n] : []).forEach(emptyIcon);
    $$(".stat b, .dash-tile b", n).forEach(countUp);
    $$(".btn-danger", n).concat(n.matches && n.matches(".btn-danger") ? [n] : []).forEach(function (b) { if (b._bin || !/^\s*حذف/.test(b.textContent)) return; b._bin = 1; var t = document.createElement("span"); t.innerHTML = '<svg class="ux-bin" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5"/></svg>'; b.insertBefore(t.firstChild, b.firstChild); });
    optionalTags(n);
  }
  var mo = new MutationObserver(function (recs) {
    recs.forEach(function (r) {
      if (r.type === "attributes") {
        if (r.attributeName === "disabled") onDisabledChange(r.target);
        else if (r.attributeName === "hidden") { if (r.target.id === "modal") modalState(); else if (r.target.id === "navsheet") sheetState(); else if (r.target.id === "screenDone") doneState(); else if (r.target.id === "dock" && r.target.hidden) viewDirty = false; }
        return;
      }
      if (r.addedNodes.length === 1 && !r.removedNodes.length && r.previousSibling && r.addedNodes[0].nodeType === 1 && r.addedNodes[0].matches && r.addedNodes[0].matches(".reg-row,.sup-row,.rep-item,.swipe,.pa-row,.role-row")) { r.addedNodes[0].classList.add("ux-new"); }
      r.addedNodes.forEach(enhance);
    });
  });
  function init() {
    var sk = document.createElement("a"); sk.className = "skip-link"; sk.href = "#app"; sk.textContent = "تخطَّ للمحتوى";
    sk.addEventListener("click", function (e) { var m = $("#app"); if (m) { e.preventDefault(); m.setAttribute("tabindex", "-1"); m.focus({ preventScroll: false }); } });
    document.body.insertBefore(sk, document.body.firstChild);
    topBtn = document.createElement("button"); topBtn.className = "ux-top"; topBtn.type = "button"; topBtn.setAttribute("aria-label", "للأعلى");
    topBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
    topBtn.onclick = function () { window.scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" }); };
    document.body.appendChild(topBtn);
    window.addEventListener("scroll", scrollUI, { passive: true }); scrollUI();
    enhance(document.body); net(); if (navigator.onLine) { /* لا شريط */ } else net();
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "hidden"] });
    // نصوص التوست القديمة تمر من الدالة الجديدة
    if (window.GherasKit) window.GherasKit.toast = function (msg, ms) { var t = infer(msg, ms || 0); showToast(t, msg, null, { ms: ms && ms > 2600 && t !== "error" ? ms : 4000 }); };
  }
  window.UX = { toast: showToast, clear: clearToasts, run: run, confirm: confirmDlg, retry: retry, progress: progress, celebrate: celebrate, focusFirstError: focusFirstError, validate: validate, skeleton: skeleton };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();

/* إعادة رسم نفس الصفحة (تحميل بيانات، فتح مشروع…) لا تعيد حركة الدخول: يمنع الوميض */
(function () {
  var seen = "";
  function watch() {
    var v = document.getElementById("view"); if (!v) return setTimeout(watch, 300);
    new MutationObserver(function () {
      var w = v.querySelector(".step"); if (!w) return;
      var k = document.body.dataset.view || "";
      if (w._ux_seen) return; w._ux_seen = 1;
      if (k === seen) w.classList.add("ux-still"); else seen = k;
    }).observe(v, { childList: true });
  }
  watch();
})();
