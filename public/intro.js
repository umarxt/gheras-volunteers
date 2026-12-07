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
  var E = "cubic-bezier(.22,.8,.24,1)", W = "min(56vw,290px)";
  function cone(c, deg, w) { return "conic-gradient(from 0deg at 50% 50%,transparent 0deg,rgba(" + c + ",0) .01deg,rgba(" + c + ",.9) " + (w / 2) + "deg,rgba(" + c + ",0) " + w + "deg,transparent " + w + "deg 360deg)"; }
  css.textContent =
    "html.gi-lock{overflow:hidden!important}" +
    ".gi{position:fixed;inset:0;z-index:2147483000;overflow:hidden;background:#fff;contain:strict;animation:giOut .6s ease-in-out 3.05s forwards;-webkit-tap-highlight-color:transparent}" +
    ".gi *{position:absolute;pointer-events:none;will-change:transform,opacity;backface-visibility:hidden}" +
    ".gi-cam{inset:0;transform-origin:50% 50%;animation:giCam 3s cubic-bezier(.16,.8,.25,1) forwards}" +
    ".gi-ray{top:50%;left:50%;width:150vmax;height:150vmax;margin:-75vmax 0 0 -75vmax;opacity:0;-webkit-mask-image:radial-gradient(circle,transparent 5%,#000 14%,#000 30%,transparent 50%);mask-image:radial-gradient(circle,transparent 5%,#000 14%,#000 30%,transparent 50%)}" +
    ".gi-ray.r1{background:" + cone("39,181,193", 0, 9) + ";animation:giR1 2.1s " + E + " .15s forwards}" +
    ".gi-ray.r2{background:" + cone("108,189,83", 0, 7) + ";animation:giR2 2.1s " + E + " .3s forwards}" +
    ".gi-ray.r3{background:" + cone("169,207,69", 0, 8) + ";animation:giR3 2.1s " + E + " .45s forwards}" +
    ".gi-ray.r4{background:" + cone("39,181,193", 0, 5) + ";animation:giR4 2.1s " + E + " .6s forwards}" +
    ".gi-glow{top:50%;left:50%;width:min(110vw,700px);height:min(110vw,700px);margin:calc(min(110vw,700px)/-2) 0 0 calc(min(110vw,700px)/-2);border-radius:50%;background:radial-gradient(circle,rgba(39,181,193,.55) 0%,rgba(108,189,83,.34) 32%,rgba(169,207,69,.14) 52%,rgba(169,207,69,0) 70%);opacity:0;transform:scale(.5);animation:giGlow 1.8s " + E + " 1.05s forwards}" +
    ".gi-lg{top:50%;left:50%;width:" + W + ";transform:translate(-50%,-50%)}" +
    ".gi-lg img{position:absolute;left:0;top:0;width:100%;height:auto;display:block}" +
    ".gi-lg .sp{position:relative;visibility:hidden}" +
    ".gi-lg .rim{filter:blur(9px) saturate(1.8) brightness(1.15);transform:scale(1.05);opacity:0;animation:giRim 2s ease-out .35s forwards}" +
    ".gi-lg .base{opacity:.1;filter:grayscale(1) contrast(1.2)}" +
    ".gi-lg .lit{opacity:0;-webkit-mask-image:linear-gradient(115deg,#000 38%,transparent 62%);mask-image:linear-gradient(115deg,#000 38%,transparent 62%);-webkit-mask-size:320% 100%;mask-size:320% 100%;-webkit-mask-position:100% 0;mask-position:100% 0;animation:giLit 1.25s cubic-bezier(.4,.1,.2,1) .7s forwards}" +
    ".gi-lg .refl{top:100%;transform:scaleY(-1) translateY(-6%);transform-origin:50% 0;opacity:0;-webkit-mask-image:linear-gradient(0deg,rgba(0,0,0,.55),transparent 45%);mask-image:linear-gradient(0deg,rgba(0,0,0,.55),transparent 45%);animation:giRefl 1.2s ease-out 1.3s forwards}" +
    ".gi-navy{top:50%;left:50%;width:300vmax;height:300vmax;margin:-150vmax 0 0 -150vmax;border-radius:50%;background:radial-gradient(circle,#1C437D 0%,#10284f 45%,#0B1B3A 100%);transform:scale(0);animation:giNavy 1.1s cubic-bezier(.6,0,.2,1) 2.0s forwards}" +
    "@keyframes giCam{from{transform:scale(1.45)}to{transform:scale(1)}}" +
    "@keyframes giR1{0%{opacity:0;transform:rotate(-95deg)}25%{opacity:1}100%{opacity:.35;transform:rotate(-12deg)}}" +
    "@keyframes giR2{0%{opacity:0;transform:rotate(165deg)}25%{opacity:1}100%{opacity:.3;transform:rotate(95deg)}}" +
    "@keyframes giR3{0%{opacity:0;transform:rotate(60deg)}25%{opacity:1}100%{opacity:.3;transform:rotate(128deg)}}" +
    "@keyframes giR4{0%{opacity:0;transform:rotate(250deg)}25%{opacity:1}100%{opacity:.3;transform:rotate(200deg)}}" +
    "@keyframes giRim{0%{opacity:0}30%{opacity:.95}100%{opacity:.45}}" +
    "@keyframes giLit{0%{opacity:1;-webkit-mask-position:100% 0;mask-position:100% 0}100%{opacity:1;-webkit-mask-position:0% 0;mask-position:0% 0}}" +
    "@keyframes giRefl{to{opacity:.5}}" +
    "@keyframes giGlow{0%{opacity:0;transform:scale(.5)}45%{opacity:1}100%{opacity:.7;transform:scale(1.2)}}" +
    "@keyframes giNavy{to{transform:scale(.85)}}" +
    "@keyframes giOut{to{opacity:0;visibility:hidden}}" +
    "@media (prefers-reduced-motion:reduce){.gi{animation:giOut .5s ease 1.3s forwards}.gi-ray,.gi-glow,.gi-navy,.gi-lg .rim,.gi-lg .refl,.gi-lg .base{display:none}.gi-cam{animation:none}.gi-lg .lit{opacity:1;-webkit-mask-image:none;mask-image:none;animation:none}}";
  document.head.appendChild(css);
  document.documentElement.classList.add("gi-lock");
  var el = document.createElement("div"), L = "/assets/logo.png";
  el.className = "gi"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = '<div class="gi-cam"><i class="gi-glow"></i><i class="gi-ray r1"></i><i class="gi-ray r2"></i><i class="gi-ray r3"></i><i class="gi-ray r4"></i>' +
    '<div class="gi-lg"><img class="sp" src="' + L + '" alt=""><img class="rim" src="' + L + '" alt=""><img class="base" src="' + L + '" alt=""><img class="lit" src="' + L + '" alt=""><img class="refl" src="' + L + '" alt=""></div></div><i class="gi-navy"></i>';
  document.documentElement.appendChild(el);
  var done = false;
  function end() { if (done) return; done = true; if (el.parentNode) el.parentNode.removeChild(el); document.documentElement.classList.remove("gi-lock"); css.remove(); }
  el.addEventListener("animationend", function (e) { if (e.target === el) end(); });
  el.addEventListener("pointerdown", function () { el.style.transition = "opacity .25s"; el.style.opacity = "0"; setTimeout(end, 260); });
  setTimeout(end, 4600);
})();
