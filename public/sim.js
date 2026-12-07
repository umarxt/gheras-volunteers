/* تطوع غراس — لوحة المحاكاة (بيئة الاختبار فقط): الوقت والموقع والمهام المجدولة وسجل الرسائل.
   تظهر فقط إذا رد الخادم على simGet (يرفضه في الإنتاج). */
(function () {
  "use strict";
  const T = window.TG; if (!T || !T.LIVE) return;
  const esc = T.esc;
  let S = null, open = false;
  const call = (a, d) => T.call(a, d || {});
  async function load() { try { S = await call("simGet"); } catch (e) { S = null; } return S; }
  function fab() {
    const b = document.createElement("button");
    b.className = "sim-fab"; b.type = "button"; b.id = "simFab";
    b.textContent = "بيئة الاختبار";
    b.onclick = () => { open = !open; open ? draw() : close(); };
    document.body.appendChild(b);
  }
  function close() { const p = document.getElementById("simPanel"); if (p) p.remove(); }
  async function draw() {
    await load(); if (!S) return;
    close();
    const p = document.createElement("div"); p.className = "sim-panel"; p.id = "simPanel";
    const sim = S.sim || {}, d = S.now.slice(0, 10), t = S.now.slice(11, 16);
    const geoTxt = sim.lat != null ? `${sim.lat.toFixed(5)}, ${sim.lng.toFixed(5)}` : "موقع الجهاز الحقيقي";
    p.innerHTML = `<h3>محاكاة بيئة الاختبار</h3><p class="now">الآن: <b dir="ltr">${esc(S.now)}</b> ${sim.base ? (sim.frozen ? "(مجمّد)" : "(محاكى)") : "(حقيقي)"}</p>
      <h4>الوقت (توقيت الرياض)</h4>
      <div class="row"><input type="date" id="smD" value="${esc(d)}"><input type="time" id="smT" value="${esc(t)}"><label><input type="checkbox" id="smF" ${sim.frozen ? "checked" : ""}> تجميد</label><button class="go" type="button" id="smSet">اضبط</button></div>
      <div class="row" style="margin-top:6px"><button type="button" data-add="10">+١٠ د</button><button type="button" data-add="60">+ساعة</button><button type="button" data-add="1440">+يوم</button><button type="button" id="smReal">الوقت الحقيقي</button></div>
      <h4>الموقع: <span>${esc(geoTxt)}</span></h4>
      <div class="row">${(S.geos || []).map((g, i) => `<button type="button" data-gin="${i}">داخل ${esc(g.label || g.name)}</button><button type="button" data-gout="${i}">خارجه</button>`).join("") || "<small>لا توجد مشاريع بنطاق</small>"}</div>
      <div class="row" style="margin-top:6px"><input id="smLat" placeholder="lat" dir="ltr" style="width:100px"><input id="smLng" placeholder="lng" dir="ltr" style="width:100px"><button type="button" id="smGeo">اضبط</button><button type="button" id="smGeoX">موقع الجهاز</button></div>
      <h4>المهام المجدولة</h4>
      <div class="row">${S.jobs.map((j) => `<button type="button" data-job="${esc(j.name)}">${esc(j.label)}</button>`).join("")}<button class="go" type="button" data-job="">كل المستحق</button></div>
      <h4>آخر الرسائل (محاكاة)</h4><ul class="ob" id="smOb"><li>…</li></ul>`;
    document.body.appendChild(p);
    const done = async (fn, msg) => { try { const r = await fn(); if (msg) (window.GherasKit ? GherasKit.toast(typeof msg === "function" ? msg(r) : msg, 4000) : alert(msg)); } catch (e) { alert(e.message); } draw(); };
    p.querySelector("#smSet").onclick = () => done(() => call("simSet", { date: p.querySelector("#smD").value, time: p.querySelector("#smT").value, frozen: p.querySelector("#smF").checked }), "ضُبط الوقت. حدّث الصفحة لترى أثره");
    p.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => done(() => call("simSet", { addMinutes: +b.dataset.add, frozen: !!sim.frozen }))));
    p.querySelector("#smReal").onclick = () => done(() => call("simSet", { realTime: true }), "رجع الوقت الحقيقي");
    p.querySelectorAll("[data-gin]").forEach((b) => (b.onclick = () => { const g = S.geos[+b.dataset.gin]; done(() => call("simSet", { lat: g.lat + 0.0002, lng: g.lng + 0.0002 }), "الموقع داخل النطاق"); }));
    p.querySelectorAll("[data-gout]").forEach((b) => (b.onclick = () => { const g = S.geos[+b.dataset.gout]; done(() => call("simSet", { lat: g.lat + 0.02, lng: g.lng + 0.02 }), "الموقع خارج النطاق (~٣ كم)"); }));
    p.querySelector("#smGeo").onclick = () => done(() => call("simSet", { lat: p.querySelector("#smLat").value, lng: p.querySelector("#smLng").value }));
    p.querySelector("#smGeoX").onclick = () => done(() => call("simSet", { clearGeo: true }), "يُستخدم موقع الجهاز");
    p.querySelectorAll("[data-job]").forEach((b) => (b.onclick = () => done(() => call("simRun", { job: b.dataset.job }), (r) => (r.ran.length ? r.ran.map((x) => x.job + ": " + (x.error || x.result || "تم")).join("، ") : "لا مهام مستحقة الآن"))));
    try {
      const ob = await call("simOutbox", { limit: 15 });
      p.querySelector("#smOb").innerHTML = ob.messages.map((m) => `<li><b>${esc(m.channel === "whatsapp" ? "واتساب" : "بريد")}</b> → <bdi dir="ltr">${esc(m.to)}</bdi> <small>${esc(m.at)}</small><br>${esc(String(m.text).slice(0, 220))}</li>`).join("") || "<li>لا رسائل</li>";
    } catch (e) {}
  }
  load().then((s) => { if (s) fab(); });
})();
