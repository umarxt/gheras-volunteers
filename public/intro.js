/* مقدمة غراس: الشعار الملوّن على خلفية بيضاء، يمرّ عليه شعاع ضوء، وتنبثق خلفه هالة بألوانه،
   ثم ينبثق الكحلي من مركزه إلى الواجهة. مرة كل ٣ ساعات لكل جهاز.
   يُحمَّل متزامناً في أول <head> حتى لا تظهر الصفحة قبل المقدمة. للتجربة: أضف ‎?intro=1‎ للرابط لتظهر فوراً.
   خفيف على سفاري الجوال: طبقات صغيرة، والحركة تحويل وشفافية فقط. */
(function () {
  "use strict";
  var KEY = "gheras-intro", GAP = 3 * 60 * 60 * 1000, now = Date.now(), force = /[?&]intro=1\b/.test(location.search);
  try {
    var last = Number(localStorage.getItem(KEY)) || 0;
    if (!force && now - last < GAP && now >= last) return;
    var busy = Number(localStorage.getItem(KEY + "-busy")) || 0;
    if (!force && busy && now - busy < 120000) { localStorage.setItem(KEY, String(now)); localStorage.removeItem(KEY + "-busy"); return; } /* تعطّل المتصفح أثناء المقدمة آخر مرة: لا نكررها */
    localStorage.setItem(KEY, String(now)); localStorage.setItem(KEY + "-busy", String(now));
  } catch (e) { return; }

  var L = "/assets/logo.png";
  var W = "min(66vw,340px)", H = "calc(min(66vw,340px) * 155 / 355)";
  var OUT = "cubic-bezier(.22,1,.36,1)";
  var css = document.createElement("style");
  css.textContent =
    "html.gi-lock{overflow:hidden!important}" +
    ".gi{position:fixed;inset:0;z-index:2147483000;overflow:hidden;background:#fff;animation:giOut .5s ease-in-out 2.75s forwards;-webkit-tap-highlight-color:transparent}" +
    ".gi *{position:absolute;pointer-events:none}" +
    /* هالة بألوان الشعار تنبثق من خلفه */
    ".gi-glow{top:50%;left:50%;width:min(96vw,520px);height:min(96vw,520px);margin:calc(min(96vw,520px)/-2) 0 0 calc(min(96vw,520px)/-2);border-radius:50%;background:radial-gradient(circle,rgba(39,181,193,.34) 0%,rgba(108,189,83,.2) 34%,rgba(169,207,69,.08) 54%,rgba(169,207,69,0) 70%);opacity:0;transform:scale(.55);animation:giGlow 1.6s " + OUT + " .45s forwards;will-change:transform,opacity}" +
    /* الشعار */
    ".gi-lg{top:50%;left:50%;width:" + W + ";height:" + H + ";margin:calc(" + H + "/-2) 0 0 calc(" + W + "/-2);opacity:0;transform:scale(.94);animation:giIn .9s " + OUT + " .1s forwards;will-change:transform,opacity}" +
    ".gi-lg>*{inset:0;width:100%;height:100%}" +
    ".gi-logo{background:url(" + L + ") center/100% 100% no-repeat}" +
    /* شعاع ضوء يعبر الشعار نفسه (مقصوص بشكله) */
    ".gi-shine{-webkit-mask-image:url(" + L + ");mask-image:url(" + L + ");-webkit-mask-size:100% 100%;mask-size:100% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;overflow:hidden}" +
    ".gi-shine i{top:-30%;left:0;width:55%;height:160%;background:linear-gradient(100deg,rgba(255,255,255,0) 0%,rgba(255,255,255,.25) 30%,rgba(255,255,255,.95) 50%,rgba(255,255,255,.25) 70%,rgba(255,255,255,0) 100%);transform:translateX(-120%) skewX(-18deg);animation:giShine 1.05s cubic-bezier(.45,.05,.3,1) .75s forwards;will-change:transform}" +
    /* الكحلي ينبثق من مركز الشعار ويأخذنا للواجهة */
    ".gi-navy{inset:0;background:radial-gradient(circle at 50% 50%,#1C437D 0%,#10284f 50%,#0B1B3A 100%);clip-path:circle(0% at 50% 50%);-webkit-clip-path:circle(0% at 50% 50%);animation:giNavy .95s cubic-bezier(.65,0,.25,1) 1.85s forwards}" +
    "@keyframes giIn{to{opacity:1;transform:scale(1)}}" +
    "@keyframes giGlow{0%{opacity:0;transform:scale(.55)}55%{opacity:1}100%{opacity:.85;transform:scale(1.12)}}" +
    "@keyframes giShine{to{transform:translateX(330%) skewX(-18deg)}}" +
    "@keyframes giNavy{to{clip-path:circle(80% at 50% 50%);-webkit-clip-path:circle(80% at 50% 50%)}}" +
    "@keyframes giOut{to{opacity:0;visibility:hidden}}" +
    "@media (prefers-reduced-motion:reduce){.gi{animation:giOut .5s ease 1.1s forwards}.gi-lg{animation:none;opacity:1;transform:none}.gi-glow,.gi-shine,.gi-navy{display:none}}";
  document.head.appendChild(css);
  document.documentElement.classList.add("gi-lock");

  var el = document.createElement("div");
  el.className = "gi"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = '<i class="gi-glow"></i><div class="gi-lg"><i class="gi-logo"></i><div class="gi-shine"><i></i></div></div><i class="gi-navy"></i>';
  document.documentElement.appendChild(el);

  var done = false;
  function end() { if (done) return; done = true; try { localStorage.removeItem(KEY + "-busy"); } catch (x) {} if (el.parentNode) el.parentNode.removeChild(el); document.documentElement.classList.remove("gi-lock"); css.remove(); }
  el.addEventListener("animationend", function (e) { if (e.target === el) end(); });
  el.addEventListener("pointerdown", function () { el.style.transition = "opacity .25s"; el.style.opacity = "0"; setTimeout(end, 260); });
  setTimeout(end, 4200);
})();
