/* تطوع غراس — الاتصال بالخادم (/api في نفس الـ Worker) وأدوات مشتركة بين واجهة المتطوع ولوحة الإدارة. */
(function () {
  "use strict";
  const C = window.TG_CONFIG || {};
  const API = "/api";

  // ——— ثوابت مشتركة (يطابقها worker/worker.js) ———
  const STATUS = {
    EMPLOYER: "بانتظار توقيع صاحب العمل",
    GUARDIAN: "بانتظار توقيع ولي الأمر",
    PM: "بانتظار مدير المشروع",
    ASSIGNED: "مسكّن بانتظار الإرسال",
    PENDING: "بانتظار الاعتماد",
    CHANGES: "مطلوب تعديل",
    APPROVED: "معتمد",
    REJECTED: "مرفوض",
    ENDED: "منتهي"
  };
  const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  const PERSON_FIELDS = [
    { k: "name", label: "الاسم الرباعي", ph: "الاسم" },
    { k: "nationalId", label: "رقم الهوية أو الإقامة", ph: "رقم_الهوية" },
    { k: "nationality", label: "الجنسية", ph: "الجنسية" },
    { k: "gender", label: "الجنس", ph: "الجنس" },
    { k: "birthDate", label: "تاريخ الميلاد", ph: "تاريخ_الميلاد" },
    { k: "phone", label: "الجوال", ph: "الجوال" },
    { k: "email", label: "البريد الإلكتروني", ph: "البريد" },
    { k: "city", label: "المدينة", ph: "المدينة" },
    { k: "district", label: "الحي", ph: "الحي" },
    { k: "qualification", label: "المؤهل الدراسي", ph: "المؤهل" },
    { k: "major", label: "التخصص", ph: "التخصص" },
    { k: "employer", label: "جهة العمل", ph: "جهة_العمل" },
    { k: "jobTitle", label: "المسمى الوظيفي", ph: "المسمى_الوظيفي" }
  ];
  const IMAGE_KEYS = ["توقيع_المتطوع", "توقيع_صاحب_العمل", "توقيع_ولي_الأمر", "الختم", "توقيع_المشرف"];
  const PLACEHOLDERS = [
    ["بيانات المتطوع", PERSON_FIELDS.map((f) => f.ph)],
    ["بيانات البرنامج", ["البرنامج", "المكان", "تاريخ_البداية", "تاريخ_النهاية", "الأيام", "الوقت", "الساعات"]],
    ["التسجيل", ["رقم_التسجيل", "تاريخ_التسجيل", "التاريخ"]],
    ["الاعتماد", ["اسم_المشرف", "صفة_المشرف", "تاريخ_الاعتماد"]],
    ["المشروع والدور", ["الدور", "مهام_الدور", "ساعات_الدور", "ساعات_الأيام", "تكلفة_النقل", "تكلفة_الإعاشة", "التعامل_مع_الأطفال", "أجر_الساعة", "كود_المتطوع", "ولي_الأمر"]],
    ["نموذج الميثاق المعتمد", ["مدير_المشروع", "نوع_الفرصة", "فترة_العمل", "ساعات_الأسبوع", "تكاليف_النقل_والإعاشة", "تاريخ_البداية_هجري", "تاريخ_التسجيل_هجري", "تاريخ_الاعتماد_هجري", "التاريخ_هجري", "اسم_صاحب_العمل", "هوية_صاحب_العمل", "جوال_صاحب_العمل", "تاريخ_توقيع_صاحب_العمل", "جوال_ولي_الأمر", "تاريخ_توقيع_ولي_الأمر"]],
    ["التواقيع (صور)", IMAGE_KEYS]
  ];

  // ——— الجنسيات (أولها سعودي) ———
  const NATIONALITIES = ["سعودي", "مصري", "يمني", "سوداني", "سوري", "أردني", "فلسطيني", "لبناني", "عراقي", "كويتي", "إماراتي", "قطري", "بحريني", "عماني",
    "ليبي", "تونسي", "جزائري", "مغربي", "موريتاني", "صومالي", "جيبوتي", "جزر القمر", "إريتري", "إثيوبي", "كيني", "نيجيري", "تشادي", "مالي", "سنغالي", "غاني", "تنزاني", "أوغندي",
    "باكستاني", "هندي", "بنغلاديشي", "سريلانكي", "نيبالي", "أفغاني", "إيراني", "تركي", "أذربيجاني", "أوزبكي", "كازاخستاني", "طاجيكي", "قرغيزي", "تركماني",
    "إندونيسي", "ماليزي", "فلبيني", "تايلندي", "فيتنامي", "صيني", "ياباني", "كوري", "ميانماري", "بروناي", "سنغافوري",
    "بريطاني", "أمريكي", "كندي", "أسترالي", "نيوزيلندي", "فرنسي", "ألماني", "إيطالي", "إسباني", "برتغالي", "هولندي", "بلجيكي", "سويسري", "سويدي", "نرويجي", "دنماركي", "فنلندي", "أيرلندي", "نمساوي", "يوناني", "بولندي", "روسي", "أوكراني", "روماني", "بوسني", "ألباني", "كوسوفي",
    "برازيلي", "مكسيكي", "أرجنتيني", "جنوب أفريقي", "أخرى"];

  // ——— منصة العمل التطوعي (دليل إنشاء الفرصة التطوعية — المركز الوطني لتنمية القطاع غير الربحي) ———
  const FIELDS = {
    "صحي": ["الصحة النفسية", "الصحة العامة", "التغذية", "التوعية الصحية", "دعم المرضى", "حملات التطعيم", "الإسعافات الأولية", "تأهيلي"],
    "بيئي": ["ترشيد الاستهلاك الطاقة والمياه", "حفظ النعمة (تقليل هدر الطعام)", "تنسيق الحدائق", "التشجير والزراعة", "النظافة العامة", "تنظيف المتنزهات (البرية)", "تنظيف الشواطئ", "إدارة النفايات وإعادة التدوير", "حماية ورعاية الحيوانات والحياة الفطرية", "حماية الحياة البحرية", "التوعية البيئية"],
    "قانوني": ["الاستشارات القانونية", "التوعية القانونية"],
    "تعليمي": ["تربوي", "التدريب والتطوير", "التدريس والتعليم", "الأنشطة اللاصفية", "الإرشاد المهني"],
    "ديني": ["تنظيم المصلين", "العناية بالمساجد والجوامع", "برامج رمضانية", "تحفيظ القرآن", "الدعوة والإرشاد", "تعليم العلوم الشرعية", "إكرام الموتى"],
    "اجتماعي وإنساني": ["رعاية الأيتام", "رعاية المسنين", "رعاية المرضى", "التكافل والتنمية الاجتماعية", "رعاية ذوي الإعاقة", "سقيا الماء والضيافة"],
    "ثقافي": ["الفنون والأدب", "التراث", "الشعر والأدب", "المتاحف والمعارض", "الفعاليات والاحتفالات الثقافية", "التوعية الثقافية", "المكتبات الثقافية", "المسرح"],
    "فني وإبداعي": ["تصميم الهوية البصرية", "تصميم الشعارات", "تصميم الإعلانات", "تصميم المطبوعات", "تصميم التعبئة والتغليف", "تصميم الرسوم التوضيحية", "رسومات متحركة", "تصميم الوسائط والمنشورات", "تصميم العروض التقديمية", "التصميم الجرافيكي", "الرسم والتلوين", "الخط العربي", "الحرف اليدوية"],
    "إعلامي": ["التواصل المؤسسي", "العلاقات العامة", "الإعلام", "إدارة وسائل التواصل الاجتماعي", "التصوير", "الإنتاج الفني", "إعداد المحتوى", "كتابة المحتوى", "المونتاج والإخراج", "التسويق الإعلامي", "التغطية الإعلامية"],
    "رياضي": ["تنظيم الفعاليات الرياضية", "تدريب الناشئين", "تحكيم البطولات", "نشر ثقافة النشاط البدني", "مدرب"],
    "سياحي": ["الإرشاد السياحي", "تنظيم الفعاليات السياحية", "الترجمة السياحية", "التوعية بالمواقع الأثرية"],
    "ترفيهي": ["الأنشطة الترفيهية", "تنظيم الفعاليات والترفيهية"],
    "تقنية المعلومات": ["بناء موقع إلكتروني", "بناء تطبيق", "تحليل بيانات", "إدارة البيانات", "الذكاء الاصطناعي", "البرمجة", "الأمن السيبراني", "تصميم واجهات المستخدم", "إدارة الأنظمة التقنية"],
    "إداري": ["المالية", "المحاسبة", "التسويق", "الموارد البشرية", "التخطيط والاستراتيجية", "الشراكات", "تطوير الاعمال", "إدارة المشاريع", "الحوكمة", "إدارة التبرعات", "التواصل والتنسيق", "تنظيم الملفات", "إدخال البيانات", "إعداد التقارير", "اللوجستيات", "إدارة المخاطر", "المساعدة في الاعمال المكتبية"],
    "الأمن والسلامة": ["السلامة المهنية", "السلامة العامة", "السلامة المرورية", "السلامة البيئية"],
    "هندسي": ["هندسة مدنية", "هندسة معمارية", "هندسة كهربائية", "هندسة صناعية", "هندسة كيميائية"],
    "التطوير العمراني": ["الترميم والصيانة", "تجهيز الوحدات السكنية", "تجميل وتخطيط المناطق الحضرية"],
    "البحث العلمي والابتكار": ["البحث العلمي", "الدراسات الميدانية", "جمع البيانات البحثية", "الابتكار والتطوير", "التوثيق البحثي", "نشر الأبحاث"]
  };
  const PLATFORM_OPTS = {
    level: ["عام", "مهاري", "احترافي"],
    participation: ["فردي", "جماعي"],
    volunteerType: ["الكل", "أفراد", "فرق تطوعية", "متطوعي الجهة", "متطوعي المدينة", "متطوعي المنطقة"],
    disability: ["مناسبة للجميع", "غير مناسبة لذوي الإعاقة", "مناسبة لبعض ذوي الإعاقة"],
    interview: ["لا", "حضورية", "عن بعد"]
  };
  // حدود المنصة: ٨ ساعات يوميا، و٥ ساعات يوميا و١٠٠ شهريا للفرص بالشراكة مع جهة حكومية
  const LIMITS = { day: 8, govDay: 5, govMonth: 100 };
  const toMin = (t) => { const m = String(t || "").match(/^(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
  const fromMin = (n) => String(Math.floor(n / 60) % 24).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
  // تقسيم البرنامج إلى فترات بالوقت إذا تجاوز وقته اليومي الحد
  function splitPeriods(p) {
    p = p || {};
    const pl = p.platform || {}, gov = !!pl.govPartner, limit = gov ? LIMITS.govDay : LIMITS.day;
    const a = toMin(p.timeFrom), b = toMin(p.timeTo);
    const out = { limit, gov, daily: 0, over: false, n: 1, periods: [], monthOver: false, monthMax: 0 };
    if (p.kind === "project") return out; // المشروع لا يُقسم: لا يُقبل فيه يوم أكثر من ٨ ساعات
    if (a == null || b == null || b <= a) return out;
    const mins = b - a;
    out.daily = mins / 60;
    out.n = Math.max(1, Math.ceil(mins / (limit * 60) - 1e-9));
    out.over = out.n > 1;
    const names = out.n === 2 ? ["صباحي", "مسائي"] : out.n === 3 ? ["صباحي", "ظهري", "مسائي"] : null;
    const step = Math.round(mins / out.n / 15) * 15 || Math.round(mins / out.n);
    const total = Number(p.hours) || 0, seats = Number(p.seats) || 0;
    for (let i = 0; i < out.n; i++) {
      const s = a + i * step, e = i === out.n - 1 ? b : a + (i + 1) * step;
      out.periods.push({ name: out.n === 1 ? "" : names ? names[i] : "الفترة " + toAr(i + 1), from: fromMin(s), to: fromMin(e), daily: (e - s) / 60,
        hours: total ? Math.round((total * (e - s)) / mins * 10) / 10 : 0, seats: seats ? Math.ceil(seats / out.n) : 0 });
    }
    // الحد الشهري للشراكة الحكومية: أكبر عدد أيام للبرنامج في شهر واحد × ساعات الفترة
    if (gov && p.startDate && p.endDate && (p.days || []).length) {
      const per = {}, d = new Date(p.startDate + "T00:00:00"), end = new Date(p.endDate + "T00:00:00");
      for (let g = 0; d <= end && g < 800; g++, d.setDate(d.getDate() + 1)) if (p.days.includes(DAYS[d.getDay()])) { const k = d.getFullYear() + "-" + d.getMonth(); per[k] = (per[k] || 0) + 1; }
      const maxDays = Math.max(0, ...Object.values(per));
      out.monthMax = Math.round(maxDays * Math.max(...out.periods.map((x) => x.daily)) * 10) / 10;
      out.monthOver = out.monthMax > LIMITS.govMonth;
    }
    return out;
  }

  // ——— أدوات ———
  const toAr = (v) => String(v == null ? "" : v).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);
  const toEn = (v) => String(v == null ? "" : v).replace(/[٠-٩]/g, (d) => "0123456789"["٠١٢٣٤٥٦٧٨٩".indexOf(d)]).replace(/[۰-۹]/g, (d) => "0123456789"["۰۱۲۳۴۵۶۷۸۹".indexOf(d)]);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = (n) => String(n).padStart(2, "0");
  function fmtDate(v) { // 2026-11-18 → ١٨/١١/٢٠٢٦
    if (!v) return "";
    const d = v instanceof Date ? v : new Date(String(v).length <= 10 ? v + "T00:00:00" : String(v).replace(" ", "T"));
    if (isNaN(d)) return String(v);
    return toAr(`${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`);
  }
  function fmtHijri(v) { // التاريخ الهجري (أم القرى) — نفس fmtHijri في worker/worker.js
    if (!v) return "";
    const d = v instanceof Date ? v : new Date(String(v).length <= 10 ? v + "T12:00:00" : String(v).replace(" ", "T"));
    if (isNaN(d)) return String(v);
    try {
      const g = {}; new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d).forEach((x) => { g[x.type] = x.value; });
      return g.year ? toAr(`${pad(+g.day)}/${pad(+g.month)}/${parseInt(g.year, 10)}`) + " هـ" : fmtDate(v);
    } catch (e) { return fmtDate(v); }
  }
  // شروط الميثاق [if=مفتاح]…[/if] — نفس applyIf في worker/pdf.js
  function applyIf(text, map) {
    const on = (k) => { const v = map[String(k).trim().replace(/\s+/g, "_")]; return v != null && String(v).trim() !== "" && String(v).trim() !== "لا"; };
    for (let i = 0; i < 6; i++) {
      const t = text.replace(/\[if(!?)=([^\]\n]+)\]((?:(?!\[if!?=)[\s\S])*?)\[\/if\]/g, (a, neg, k, body) => (on(k) !== !!neg ? body : ""));
      if (t === text) break;
      text = t;
    }
    return text.replace(/\n{3,}/g, "\n\n");
  }
  function fmtTime(v) { // 16:30 → ٤:٣٠ م
    if (!v) return "";
    const [h, m] = String(v).split(":").map(Number);
    if (isNaN(h)) return String(v);
    return toAr(`${((h + 11) % 12) + 1}:${pad(m || 0)}`) + (h < 12 ? " ص" : " م");
  }
  const nationalityText = (p) => (p.nationality === "سعودي" ? "سعودي" : (p.nationalityName || "غير سعودي"));
  const isSaudi = (p) => p.nationality === "سعودي";
  const programTime = (pr) => (pr.timeFrom && pr.timeTo ? `من ${fmtTime(pr.timeFrom)} إلى ${fmtTime(pr.timeTo)}` : "");
  const phKey = (k) => String(k || "").trim().replace(/\s+/g, "_");

  // جدول القيم التي توضع في الميثاق — نفس منطق worker/worker.js
  function placeholderMap(person, program, reg, appr) {
    person = person || {}; program = program || {}; reg = reg || {};
    const m = {};
    PERSON_FIELDS.forEach((f) => { m[f.ph] = f.k === "nationality" ? nationalityText(person) : f.k === "birthDate" ? fmtDate(person.birthDate) : (person[f.k] || ""); });
    Object.assign(m, {
      "البرنامج": program.name || "",
      "المكان": program.location || "",
      "تاريخ_البداية": fmtDate(program.startDate),
      "تاريخ_النهاية": fmtDate(program.endDate),
      "الأيام": (program.days || []).join("، "),
      "الوقت": programTime(program),
      "الساعات": program.hours ? toAr(program.hours) : "",
      "رقم_التسجيل": reg.regId || "",
      "تاريخ_التسجيل": fmtDate(reg.created || new Date()),
      "التاريخ": fmtDate(new Date()),
      "اسم_المشرف": appr ? appr.name : "",
      "صفة_المشرف": appr ? appr.title : "",
      "تاريخ_الاعتماد": appr ? fmtDate(appr.date || new Date()) : ""
    });
    m["ولي_الأمر"] = reg.guardianName || "";
    m["كود_المتطوع"] = reg.code || "";
    const role = reg.role;
    if (role) {
      const money = (v) => (Number(v) ? toAr(Math.round(Number(v) * 100) / 100) + " ريال" : "—");
      const basis = COST_BASIS_TEXT[role.costBasis] || "";
      m["الدور"] = role.title || "";
      m["مهام_الدور"] = role.tasks || "";
      m["ساعات_الدور"] = role.hours ? toAr(role.hours) + " ساعة" : "";
      m["تكلفة_النقل"] = money(role.transport) + (Number(role.transport) ? basis : "");
      m["تكلفة_الإعاشة"] = money(role.meal) + (Number(role.meal) ? basis : "");
      m["التعامل_مع_الأطفال"] = role.childContact ? "نعم" : "لا";
      m["أجر_الساعة"] = money(role.hourRate);
      m["ساعات_الأيام"] = reg.scheduleText || "";
      const cost = [];
      if (Number(role.transport)) cost.push("نقل " + money(role.transport) + basis);
      if (Number(role.meal)) cost.push("إعاشة " + money(role.meal) + basis);
      m["تكاليف_النقل_والإعاشة"] = cost.join("، ") || "بلا تكاليف";
    }
    // نموذج الميثاق المعتمد — نفس placeholderMap في worker/worker.js
    const kind = role && role.kind === "إداري" ? "إداري" : "ميداني";
    m["نوع_الفرصة"] = kind;
    m["إداري"] = kind === "إداري" ? "نعم" : "";
    m["ميداني"] = kind === "ميداني" ? "نعم" : "";
    m["غير_سعودي"] = person.nationality && person.nationality !== "سعودي" ? "نعم" : "";
    m["صاحب_العمل_مطلوب"] = reg.employerRequired ? "نعم" : "";
    m["مدير_المشروع"] = program.managerName || "";
    m["فترة_العمل"] = program.workPeriod || "";
    const wk = role ? role.weekHours : program.kind !== "project" ? program.weekHours : 0;
    m["ساعات_الأسبوع"] = wk ? toAr(Math.round(wk * 100) / 100) : "";
    m["تاريخ_البداية_هجري"] = fmtHijri(program.startDate);
    m["تاريخ_التسجيل_هجري"] = fmtHijri(reg.created || new Date());
    m["تاريخ_الاعتماد_هجري"] = appr ? fmtHijri(appr.date || new Date()) : "";
    m["التاريخ_هجري"] = fmtHijri(new Date());
    m["اسم_صاحب_العمل"] = reg.employerName || "";
    m["هوية_صاحب_العمل"] = reg.employerIdNo || "";
    m["جوال_صاحب_العمل"] = reg.employerPhone || "";
    m["تاريخ_توقيع_صاحب_العمل"] = "";
    m["جوال_ولي_الأمر"] = reg.guardianPhone || "";
    m["تاريخ_توقيع_ولي_الأمر"] = "";
    (program.extras || []).forEach((x) => { if (x && x.k) m[phKey(x.k)] = x.v || ""; });
    return m;
  }
  const COST_BASIS_TEXT = { day: " عن كل يوم حضور", hour: " عن كل ساعة", month: " شهريا", program: " للبرنامج كاملا" };
  function fillText(text, map) {
    return String(text || "").replace(/\{([^{}\n]{1,40})\}/g, (all, k) => {
      k = phKey(k);
      if (IMAGE_KEYS.includes(k)) return "";
      return Object.prototype.hasOwnProperty.call(map, k) ? String(map[k]) : "";
    });
  }

  // الملفات
  const readAsDataURL = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
  const loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const dataToB64 = (d) => String(d).split(",")[1] || "";
  function b64ToBlob(b64, mime) {
    const bin = atob(b64), a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return new Blob([a], { type: mime || "application/octet-stream" });
  }
  // صورة → JPEG مضغوطة (تعالج صور الجوال الكبيرة وصيغة HEIC في سفاري)
  async function compressImage(file, maxSide = 2000, quality = 0.85, maxChars = 0) {
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      let side = maxSide, q = quality, out = "";
      for (let i = 0; i < 8; i++) {
        const s = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        out = c.toDataURL("image/jpeg", q);
        if (!maxChars || out.length <= maxChars) break;
        q = Math.max(0.45, q - 0.1); side = Math.round(side * 0.82);
      }
      return out;
    } finally { URL.revokeObjectURL(url); }
  }
  // صورة توقيع أو ختم → PNG بخلفية شفافة (يزيل البياض)
  async function transparentPng(file, maxSide = 900) {
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      const x = c.getContext("2d"); x.drawImage(img, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
      for (let i = 0; i < p.length; i += 4) {
        const l = (p[i] + p[i + 1] + p[i + 2]) / 3;
        if (l > 235) p[i + 3] = 0; else if (l > 200) p[i + 3] = Math.min(p[i + 3], Math.round((235 - l) / 35 * 255));
      }
      x.putImageData(d, 0, 0);
      return c.toDataURL("image/png");
    } finally { URL.revokeObjectURL(url); }
  }
  // ملف مرفوع (صورة أو PDF) → {name, mime, b64}
  async function packFile(file) {
    const maxMb = C.MAX_FILE_MB || 10;
    if (/^image\//.test(file.type) || /\.(heic|heif)$/i.test(file.name)) {
      const d = await compressImage(file);
      return { name: file.name.replace(/\.\w+$/, "") + ".jpg", mime: "image/jpeg", b64: dataToB64(d) };
    }
    if (file.size > maxMb * 1048576) throw new Error(`حجم الملف أكبر من ${toAr(maxMb)} م.ب`);
    return { name: file.name, mime: file.type || "application/octet-stream", b64: dataToB64(await readAsDataURL(file)) };
  }
  let pdfLibP = null;
  function loadPdfLib() {
    if (window.PDFLib) return Promise.resolve(window.PDFLib);
    if (!pdfLibP) pdfLibP = new Promise((res, rej) => { const s = document.createElement("script"); s.src = "vendor/pdf-lib.min.js"; s.onload = () => res(window.PDFLib); s.onerror = () => rej(new Error("تعذر تحميل أداة PDF")); document.head.appendChild(s); });
    return pdfLibP;
  }
  // دمج الميثاق مع وثيقة صاحب العمل في ملف واحد
  async function mergePdf(charterB64, extra) {
    const { PDFDocument } = await loadPdfLib();
    const out = await PDFDocument.load(await b64ToBlob(charterB64, "application/pdf").arrayBuffer());
    if (extra && extra.b64) {
      const bytes = await b64ToBlob(extra.b64).arrayBuffer();
      if (/pdf/i.test(extra.mime)) {
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach((p) => out.addPage(p));
      } else {
        const img = /png/i.test(extra.mime) ? await out.embedPng(bytes) : await out.embedJpg(bytes);
        const W = 595.28, H = 841.89, m = 28, s = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height);
        const page = out.addPage([W, H]);
        page.drawImage(img, { x: (W - img.width * s) / 2, y: (H - img.height * s) / 2, width: img.width * s, height: img.height * s });
      }
    }
    return dataToB64(await out.saveAsBase64({ dataUri: true }));
  }

  // ——— العمر ———
  function ageParts(iso) {
    const b = new Date(String(iso || "") + "T00:00:00"), n = new Date();
    if (isNaN(b) || b > n) return null;
    let y = n.getFullYear() - b.getFullYear(), m = n.getMonth() - b.getMonth(), d = n.getDate() - b.getDate();
    if (d < 0) { m--; d += new Date(n.getFullYear(), n.getMonth(), 0).getDate(); }
    if (m < 0) { y--; m += 12; }
    return { y, m, d };
  }
  // العدد مع المعدود بالعربية: ١ سنة، سنتان، ٣ سنوات، ١١ سنة
  function arCount(n, w) {
    if (n === 1) return w[0];
    if (n === 2) return w[1];
    if (n >= 3 && n <= 10) return toAr(n) + " " + w[2];
    return toAr(n) + " " + w[3];
  }
  const W_YEAR = ["سنة", "سنتان", "سنوات", "سنة"], W_MONTH = ["شهر", "شهران", "أشهر", "شهرًا"], W_DAY = ["يوم", "يومان", "أيام", "يومًا"], W_AM = ["عام", "عامان", "أعوام", "عامًا"], W_HOUR = ["ساعة", "ساعتان", "ساعات", "ساعة"];
  function ageSentence(a) {
    const parts = [];
    if (a.y) parts.push(arCount(a.y, W_YEAR));
    if (a.m) parts.push(arCount(a.m, W_MONTH));
    if (a.d) parts.push(arCount(a.d, W_DAY));
    return parts.join(" و") || "يوم واحد";
  }
  const maskEmail = (e) => { const [u, dm] = String(e).split("@"); if (!dm) return ""; const [d1, ...rest] = dm.split("."); return u.slice(0, 2) + "•••@" + d1.slice(0, 1) + "•••." + rest.join("."); };
  const maskPhone = (p) => { p = String(p || ""); return p ? p.slice(0, 3) + "•••" + p.slice(-4) : ""; };

  // ——— Excel ———
  let xlsxP = null;
  function loadXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!xlsxP) xlsxP = new Promise((res, rej) => { const s = document.createElement("script"); s.src = "vendor/xlsx.mini.min.js"; s.onload = () => res(window.XLSX); s.onerror = () => rej(new Error("تعذر تحميل أداة Excel")); document.head.appendChild(s); });
    return xlsxP;
  }
  // أعمدة نموذج رفع المتطوعين (يطابقها الاستيراد)
  const IMPORT_COLUMNS = [
    ["رقم الهوية أو الإقامة", "nationalId"], ["الاسم الرباعي", "name"], ["الجنسية", "nationality"], ["الجنس", "gender"],
    ["تاريخ الميلاد", "birthDate"], ["الجوال", "phone"], ["البريد الإلكتروني", "email"], ["المدينة", "city"], ["الحي", "district"],
    ["المؤهل الدراسي", "qualification"], ["التخصص", "major"], ["جهة العمل", "employer"], ["المسمى الوظيفي", "jobTitle"]
  ];
  function isoDate(v) {
    if (v == null || v === "") return "";
    if (v instanceof Date) { const d = new Date(v.getTime() + 12 * 3600e3); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
    if (typeof v === "number" && v > 1000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
    const t = toEn(v).trim();
    let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (m) return m[1] + "-" + pad(m[2]) + "-" + pad(m[3]);
    m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
    if (m) return m[3] + "-" + pad(m[2]) + "-" + pad(m[1]);
    return "";
  }
  // صف من ملف Excel → بيانات متطوع، مع الأخطاء والتنبيهات
  function normalizeImported(row) {
    const g = (k) => String(row[k] == null ? "" : row[k]).trim();
    const p = {}, errors = [], warns = [];
    p.nationalId = toEn(g("nationalId")).replace(/\D/g, "");
    if (!/^[12]\d{9}$/.test(p.nationalId)) errors.push("رقم الهوية غير صحيح");
    p.name = g("name").replace(/\s+/g, " ");
    if (!p.name) errors.push("الاسم فارغ");
    const nat = g("nationality");
    if (/سعود/.test(nat) || (!nat && p.nationalId[0] === "1")) { p.nationality = "سعودي"; p.nationalityName = ""; }
    else { p.nationality = "غير سعودي"; p.nationalityName = nat && !/غير/.test(nat) ? nat : ""; }
    const gd = g("gender");
    p.gender = /ذكر|^m(ale)?$/i.test(gd) ? "ذكر" : /أنث|انث|^f(emale)?$/i.test(gd) ? "أنثى" : "";
    p.birthDate = isoDate(row.birthDate);
    if (g("birthDate") && !p.birthDate) warns.push("تاريخ الميلاد غير مفهوم");
    let ph = toEn(g("phone")).replace(/\D/g, "");
    if (/^9665\d{8}$/.test(ph)) ph = "0" + ph.slice(3);
    if (/^5\d{8}$/.test(ph)) ph = "0" + ph;
    if (ph && !/^05\d{8}$/.test(ph)) { warns.push("الجوال غير صحيح"); ph = ""; }
    p.phone = ph;
    const em = g("email").toLowerCase();
    p.email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em) ? em : "";
    if (em && !p.email) warns.push("البريد غير صحيح");
    ["city", "district", "qualification", "major", "employer", "jobTitle"].forEach((k) => { p[k] = g(k); });
    return { person: p, errors, warns };
  }

  // ——— الاتصال ———
  async function call(action, data) {
    data = data || {};
    let res;
    try {
      res = await fetch(API, { method: "POST", body: JSON.stringify(Object.assign({ action }, data)) });
    } catch (e) { throw new Error("تعذر الاتصال، تأكد من الإنترنت وحاول مرة أخرى"); }
    let j;
    try { j = await res.json(); } catch (e) { throw new Error("رد غير متوقع من الخادم"); }
    if (!j || !j.ok) { const err = new Error((j && j.error) || "حدث خطأ، حاول مرة أخرى"); if (j && j.code) err.code = j.code; throw err; }
    return j;
  }


  window.TG = { API, NATIONALITIES, FIELDS, PLATFORM_OPTS, LIMITS, splitPeriods, ageParts, arCount, ageSentence, W_AM, W_HOUR, maskEmail, maskPhone, loadXlsx, IMPORT_COLUMNS, normalizeImported, isoDate, STATUS, DAYS, PERSON_FIELDS, IMAGE_KEYS, PLACEHOLDERS, call, toAr, toEn, esc, fmtDate, fmtHijri, applyIf, fmtTime, programTime, nationalityText, isSaudi, placeholderMap, COST_BASIS_TEXT, fillText, phKey, readAsDataURL, compressImage, transparentPng, packFile, b64ToBlob, dataToB64, loadPdfLib, mergePdf };
})();
