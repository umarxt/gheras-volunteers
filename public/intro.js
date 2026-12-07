/* مقدمة غراس: شعار يخرج من إضاءة بألوان الهوية، مرة كل ٣ ساعات لكل جهاز.
   يُحمَّل متزامناً في أول <head> حتى لا تظهر الصفحة قبل المقدمة. للتجربة: أضف ‎?intro=1‎ للرابط لتظهر فوراً. */
(function () {
  "use strict";
  var KEY = "gheras-intro", GAP = 3 * 60 * 60 * 1000, now = Date.now(), force = /[?&]intro=1\b/.test(location.search);
  try {
    var last = Number(localStorage.getItem(KEY)) || 0;
    if (!force && now - last < GAP && now >= last) return;
    localStorage.setItem(KEY, String(now));
  } catch (e) { return; }
  var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var css = document.createElement("style");
  var E = "cubic-bezier(.22,.8,.24,1)";
  css.textContent =
    "html.gi-lock{overflow:hidden!important}" +
    ".gi{position:fixed;inset:0;z-index:2147483000;overflow:hidden;background:#fff;contain:strict;animation:giOut .65s ease-in-out 2.85s forwards;-webkit-tap-highlight-color:transparent}" +
    ".gi *{position:absolute;pointer-events:none;will-change:transform,opacity;backface-visibility:hidden}" +
    ".gi-glow{top:50%;left:50%;width:min(120vw,760px);height:min(120vw,760px);margin:calc(min(120vw,760px)/-2) 0 0 calc(min(120vw,760px)/-2);border-radius:50%;background:radial-gradient(circle,rgba(39,181,193,.62) 0%,rgba(108,189,83,.42) 30%,rgba(169,207,69,.2) 52%,rgba(169,207,69,0) 70%);opacity:0;transform:scale(.4);animation:giGlow 1.9s " + E + " .35s forwards}" +
    ".gi-cone{top:50%;left:50%;width:260vmax;height:260vmax;margin:-130vmax 0 0 -130vmax;opacity:0}" +
    ".gi-cone.c1{background:conic-gradient(from 0deg at 50% 50%,transparent 0deg,rgba(39,181,193,.5) 14deg,transparent 30deg 360deg);animation:giCone1 1.9s " + E + " .3s forwards}" +
    ".gi-cone.c2{background:conic-gradient(from 0deg at 50% 50%,transparent 0deg,rgba(169,207,69,.5) 12deg,transparent 26deg 360deg);animation:giCone2 1.9s " + E + " .45s forwards}" +
    ".gi-logo{top:50%;left:50%;width:min(56vw,290px);margin:0;transform:translate(-50%,-50%) scale(.92);opacity:0;animation:giLogo 1.1s " + E + " .05s forwards}" +
    ".gi-logo img{display:block;width:100%;height:auto}" +
    ".gi-navy{top:50%;left:50%;width:300vmax;height:300vmax;margin:-150vmax 0 0 -150vmax;border-radius:50%;background:radial-gradient(circle,#1C437D 0%,#10284f 45%,#0B1B3A 100%);transform:scale(0);animation:giNavy 1.15s cubic-bezier(.6,0,.2,1) 1.7s forwards}" +
    "@keyframes giLogo{to{opacity:1;transform:translate(-50%,-50%) scale(1)}}" +
    "@keyframes giGlow{0%{opacity:0;transform:scale(.4)}40%{opacity:1}100%{opacity:.75;transform:scale(1.25)}}" +
    "@keyframes giCone1{0%{opacity:0;transform:rotate(-70deg)}30%{opacity:1}100%{opacity:.25;transform:rotate(25deg)}}" +
    "@keyframes giCone2{0%{opacity:0;transform:rotate(150deg)}30%{opacity:1}100%{opacity:.25;transform:rotate(60deg)}}" +
    "@keyframes giNavy{to{transform:scale(.85)}}" +
    "@keyframes giOut{to{opacity:0;visibility:hidden}}" +
    "@media (prefers-reduced-motion:reduce){.gi{animation:giOut .5s ease 1.3s forwards}.gi-glow,.gi-cone,.gi-navy{display:none}.gi-logo{animation:giLogo .4s ease forwards}}";
  document.head.appendChild(css);
  document.documentElement.classList.add("gi-lock");
  var el = document.createElement("div");
  el.className = "gi"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = '<i class="gi-glow"></i><i class="gi-cone c1"></i><i class="gi-cone c2"></i><div class="gi-logo"><img src="/assets/logo.png" alt="" decoding="async"></div><i class="gi-navy"></i>';
  document.documentElement.appendChild(el);
  var done = false;
  function end() { if (done) return; done = true; if (el.parentNode) el.parentNode.removeChild(el); document.documentElement.classList.remove("gi-lock"); css.remove(); }
  el.addEventListener("animationend", function (e) { if (e.target === el) end(); });
  el.addEventListener("pointerdown", function () { el.style.transition = "opacity .25s"; el.style.opacity = "0"; setTimeout(end, 260); });
  setTimeout(end, 4200);
})();
