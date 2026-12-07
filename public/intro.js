/* مقدمة غراس (على نمط كشف شعار أبل): مصدر ضوء بألوان الهوية يدور خلف الشعار، فتلمع حوافه وتخرج أشعة من خلفه،
   ثم يُضاء الشعار بألوانه، ثم ينبثق الكحلي من مركزه إلى الواجهة. مرة كل ٣ ساعات لكل جهاز.
   يُحمَّل متزامناً في أول <head> حتى لا تظهر الصفحة قبل المقدمة. للتجربة: أضف ‎?intro=1‎ للرابط لتظهر فوراً.
   خفيف على سفاري الجوال: كل الطبقات صغيرة، والحركة تحويل وشفافية فقط. */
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

  var L = "/assets/logo.png", LW = "/assets/logo-white.png";
  var W = "min(62vw,320px)", H = "calc(min(62vw,320px) * 155 / 355)";
  var SRC = "cubic-bezier(.45,.05,.35,1)";         // دوران مصدر الضوء: يبدأ هادئاً ويتسارع ثم يهدأ
  var BEAM = function (c) { return "linear-gradient(0deg,rgba(" + c + ",0) 0%,rgba(" + c + ",.6) 10%,rgba(" + c + ",.22) 55%,rgba(" + c + ",0) 100%)"; };
  var MASK = "-webkit-mask-image:url(" + L + ");mask-image:url(" + L + ");-webkit-mask-size:100% 100%;mask-size:100% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;";
  var css = document.createElement("style");
  css.textContent =
    "html.gi-lock{overflow:hidden!important}" +
    ".gi{position:fixed;inset:0;z-index:2147483000;overflow:hidden;background:#fff;animation:giOut .55s ease-in-out 3.35s forwards;-webkit-tap-highlight-color:transparent}" +
    ".gi *{position:absolute;pointer-events:none}" +
    /* الكاميرا: زوم أوت خفيف طوال المقدمة */
    ".gi-cam{inset:0;animation:giCam 3.2s cubic-bezier(.2,.7,.25,1) forwards;will-change:transform}" +
    ".gi-c{top:50%;left:50%;width:0;height:0}" +
    /* مصدر الضوء خلف الشعار: أشعة رفيعة تدور معه */
    ".gi-src{top:0;left:0;width:0;height:0;animation:giSrc 2.3s " + SRC + " .05s both;will-change:transform}" +
    ".gi-b{bottom:0;left:0;height:38vmax;transform-origin:50% 100%;clip-path:polygon(42% 100%,58% 100%,100% 0,0 0);opacity:0;animation:giBeam 2.6s ease-out .1s forwards}" +
    ".gi-b.b1{width:13vmax;margin-left:-6.5vmax;background:" + BEAM("39,181,193") + "}" +
    ".gi-b.b2{width:8vmax;margin-left:-4vmax;background:" + BEAM("108,189,83") + ";transform:rotate(22deg)}" +
    ".gi-b.b3{width:10vmax;margin-left:-5vmax;background:" + BEAM("169,207,69") + ";transform:rotate(168deg)}" +
    ".gi-b.b4{width:6vmax;margin-left:-3vmax;background:" + BEAM("39,181,193") + ";transform:rotate(196deg)}" +
    /* الشعار وطبقاته (كلها بحجمه فقط) */
    ".gi-lg{top:50%;left:50%;width:" + W + ";height:" + H + ";transform:translate(-50%,-50%)}" +
    ".gi-lg>*{inset:0;width:100%;height:100%}" +
    /* لمعة الحواف: ضوء مخروطي يدور، مقصوص بشكل الشعار ومكبّر قليلاً؛ يغطيه شعار أبيض فتبقى الحافة فقط */
    ".gi-rim{" + MASK + "transform:scale(1.06);overflow:hidden;opacity:0;animation:giRim 2.5s ease-out .1s forwards}" +
    ".gi-rim i{top:50%;left:50%;width:240%;aspect-ratio:1;margin:-120% 0 0 -120%;border-radius:50%;background:conic-gradient(from -20deg,rgba(39,181,193,1) 0deg,rgba(108,189,83,.9) 22deg,rgba(169,207,69,0) 60deg,rgba(0,0,0,0) 150deg,rgba(169,207,69,.95) 175deg,rgba(39,181,193,.7) 200deg,rgba(0,0,0,0) 235deg 360deg);animation:giSrc 2.3s " + SRC + " .05s both}" +
    ".gi-sil{background:url(" + LW + ") center/100% 100% no-repeat}" +
    ".gi-ghost{background:url(" + L + ") center/100% 100% no-repeat;opacity:.1;filter:grayscale(1)}" +
    /* الإضاءة تملأ الشعار بألوانه من أعلى اليسار إلى أسفل اليمين */
    ".gi-lit{background:url(" + L + ") center/100% 100% no-repeat;-webkit-mask-image:linear-gradient(135deg,#000 42%,transparent 58%);mask-image:linear-gradient(135deg,#000 42%,transparent 58%);-webkit-mask-size:300% 300%;mask-size:300% 300%;-webkit-mask-position:100% 100%;mask-position:100% 100%;animation:giLit 1.05s cubic-bezier(.45,.1,.25,1) 1.35s forwards}" +
    ".gi-glow{top:50%;left:50%;width:min(100vw,560px);height:min(100vw,560px);margin:calc(min(100vw,560px)/-2) 0 0 calc(min(100vw,560px)/-2);border-radius:50%;background:radial-gradient(circle,rgba(39,181,193,.42) 0%,rgba(108,189,83,.26) 30%,rgba(169,207,69,.1) 50%,rgba(169,207,69,0) 68%);opacity:0;transform:scale(.6);animation:giGlow 1.6s cubic-bezier(.2,.8,.2,1) 1.55s forwards;will-change:transform,opacity}" +
    /* الكحلي ينبثق من مركز الشعار ويأخذنا للواجهة */
    ".gi-navy{inset:0;background:radial-gradient(circle at 50% 50%,#1C437D 0%,#10284f 50%,#0B1B3A 100%);clip-path:circle(0% at 50% 50%);-webkit-clip-path:circle(0% at 50% 50%);animation:giNavy 1s cubic-bezier(.65,0,.25,1) 2.45s forwards}" +
    "@keyframes giCam{from{transform:scale(1.28)}to{transform:scale(1)}}" +
    "@keyframes giSrc{from{transform:rotate(-70deg)}to{transform:rotate(250deg)}}" +
    "@keyframes giBeam{0%{opacity:0}18%{opacity:1}62%{opacity:.9}100%{opacity:.18}}" +
    "@keyframes giRim{0%{opacity:0}16%{opacity:1}60%{opacity:1}100%{opacity:.25}}" +
    "@keyframes giLit{to{-webkit-mask-position:0% 0%;mask-position:0% 0%}}" +
    "@keyframes giGlow{0%{opacity:0;transform:scale(.6)}50%{opacity:1}100%{opacity:.75;transform:scale(1.15)}}" +
    "@keyframes giNavy{to{clip-path:circle(80% at 50% 50%);-webkit-clip-path:circle(80% at 50% 50%)}}" +
    "@keyframes giOut{to{opacity:0;visibility:hidden}}" +
    "@media (prefers-reduced-motion:reduce){.gi{animation:giOut .5s ease 1.2s forwards}.gi-cam,.gi-src{animation:none}.gi-b,.gi-rim,.gi-glow,.gi-navy,.gi-ghost{display:none}.gi-lit{-webkit-mask-image:none;mask-image:none;animation:none}}";
  document.head.appendChild(css);
  document.documentElement.classList.add("gi-lock");

  var el = document.createElement("div");
  el.className = "gi"; el.setAttribute("aria-hidden", "true");
  el.innerHTML =
    '<div class="gi-cam">' +
      '<i class="gi-glow"></i>' +
      '<div class="gi-c"><div class="gi-src"><i class="gi-b b1"></i><i class="gi-b b2"></i><i class="gi-b b3"></i><i class="gi-b b4"></i></div></div>' +
      '<div class="gi-lg"><div class="gi-rim"><i></i></div><i class="gi-sil"></i><i class="gi-ghost"></i><i class="gi-lit"></i></div>' +
    '</div><i class="gi-navy"></i>';
  document.documentElement.appendChild(el);

  var done = false;
  function end() { if (done) return; done = true; try { localStorage.removeItem(KEY + "-busy"); } catch (x) {} if (el.parentNode) el.parentNode.removeChild(el); document.documentElement.classList.remove("gi-lock"); css.remove(); }
  el.addEventListener("animationend", function (e) { if (e.target === el) end(); });
  el.addEventListener("pointerdown", function () { el.style.transition = "opacity .25s"; el.style.opacity = "0"; setTimeout(end, 260); });
  setTimeout(end, 4800);
})();
