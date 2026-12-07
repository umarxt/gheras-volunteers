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
  css.textContent =
    "html.gi-lock{overflow:hidden!important}" +
    ".gi{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;overflow:hidden;background:radial-gradient(120% 90% at 50% 45%,#10284f 0%,#091a36 55%,#050d1d 100%);animation:giOut .7s cubic-bezier(.4,0,.2,1) 2.6s forwards;-webkit-tap-highlight-color:transparent}" +
    ".gi-cam{position:absolute;inset:0;display:grid;place-items:center;animation:giZoom 3.2s cubic-bezier(.16,.84,.3,1) both}" +
    ".gi-glow{position:absolute;width:min(78vw,560px);aspect-ratio:1;border-radius:50%;background:conic-gradient(from 210deg,#27B5C1,#6CBD53,#A9CF45,#27B5C1 70%,#1C437D,#27B5C1);filter:blur(64px);opacity:0;animation:giGlow 2.6s cubic-bezier(.3,.7,.3,1) .15s forwards}" +
    ".gi-beam{position:absolute;inset-block-start:50%;inset-inline-start:50%;width:170vmax;height:22vmax;margin-top:-11vmax;margin-inline-start:-85vmax;transform-origin:50% 50%;opacity:0;filter:blur(18px);mix-blend-mode:screen}" +
    ".gi-beam.b1{background:linear-gradient(90deg,transparent 18%,rgba(39,181,193,.55) 50%,transparent 82%);animation:giBeam1 2.2s cubic-bezier(.25,.6,.3,1) .1s forwards}" +
    ".gi-beam.b2{background:linear-gradient(90deg,transparent 22%,rgba(169,207,69,.5) 50%,transparent 78%);animation:giBeam2 2.2s cubic-bezier(.25,.6,.3,1) .3s forwards}" +
    ".gi-logo{position:relative;width:min(58vw,300px);opacity:0;filter:blur(16px) brightness(.35);transform:scale(1.1);animation:giLogo 1.5s cubic-bezier(.2,.8,.2,1) .55s forwards}" +
    ".gi-logo img{display:block;width:100%;height:auto;filter:drop-shadow(0 0 22px rgba(39,181,193,.55)) drop-shadow(0 0 54px rgba(108,189,83,.35));animation:giLit 2.6s ease-out .55s both}" +
    "@keyframes giZoom{from{transform:scale(1.22)}to{transform:scale(1)}}" +
    "@keyframes giGlow{0%{opacity:0;transform:scale(.55) rotate(0)}45%{opacity:.8}100%{opacity:.5;transform:scale(1.08) rotate(40deg)}}" +
    "@keyframes giBeam1{0%{opacity:0;transform:rotate(-38deg) translateX(-30%)}35%{opacity:.9}100%{opacity:0;transform:rotate(-8deg) translateX(18%)}}" +
    "@keyframes giBeam2{0%{opacity:0;transform:rotate(34deg) translateX(30%)}35%{opacity:.8}100%{opacity:0;transform:rotate(6deg) translateX(-18%)}}" +
    "@keyframes giLogo{0%{opacity:0;filter:blur(16px) brightness(.35);transform:scale(1.1)}55%{opacity:1;filter:blur(2px) brightness(1.5)}100%{opacity:1;filter:blur(0) brightness(1);transform:scale(1)}}" +
    "@keyframes giLit{0%{filter:drop-shadow(0 0 40px rgba(39,181,193,.95)) drop-shadow(0 0 90px rgba(169,207,69,.7))}100%{filter:drop-shadow(0 0 14px rgba(39,181,193,.35)) drop-shadow(0 0 34px rgba(108,189,83,.2))}}" +
    "@keyframes giOut{to{opacity:0;transform:scale(1.06);visibility:hidden}}" +
    "@media (prefers-reduced-motion:reduce){.gi{animation:giOutCalm .5s ease 1.4s forwards}.gi-cam,.gi-glow,.gi-beam,.gi-logo,.gi-logo img{animation:none!important}.gi-logo{opacity:1;filter:none;transform:none}.gi-glow{opacity:.4}.gi-beam{display:none}@keyframes giOutCalm{to{opacity:0;visibility:hidden}}}";
  document.head.appendChild(css);
  document.documentElement.classList.add("gi-lock");
  var el = document.createElement("div");
  el.className = "gi"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = '<div class="gi-cam"><i class="gi-glow"></i><i class="gi-beam b1"></i><i class="gi-beam b2"></i><div class="gi-logo"><img src="/assets/logo-white.png" alt="" decoding="async"></div></div>';
  document.documentElement.appendChild(el);
  var done = false;
  function end() { if (done) return; done = true; if (el.parentNode) el.parentNode.removeChild(el); document.documentElement.classList.remove("gi-lock"); css.remove(); }
  el.addEventListener("animationend", function (e) { if (e.target === el) end(); });
  el.addEventListener("pointerdown", function () { el.style.transition = "opacity .25s"; el.style.opacity = "0"; setTimeout(end, 260); });
  setTimeout(end, 3800);
})();
