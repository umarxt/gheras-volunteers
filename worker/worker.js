import { renderCharter } from './pdf.js';
// ———— core/00-runtime.js ————
/* تطوع غراس — منطق الخادم (Cloudflare Worker + D1).
 *
 * الوصول إلى قاعدة البيانات والملفات والبريد والواتساب والذاكرة المؤقتة وتوليد الميثاق يتم عبر «تأثيرات» (effects):
 * الدالة المولِّدة تكتب  const r = yield DB.get('regs', id)  ومحوّل Cloudflare في آخر الملف (cfExec) ينفّذها على D1.
 */

// ===================== مشغّل التأثيرات =====================
function fx(op) { return { fx: op, a: Array.prototype.slice.call(arguments, 1) }; }
function isGen(v) { return v && typeof v.next === 'function' && typeof v.throw === 'function'; }

async function runAsync(it, exec) {
  let input, err, threw = false;
  for (;;) {
    const step = threw ? it.throw(err) : it.next(input);
    threw = false;
    if (step.done) return step.value;
    try { input = await exec(step.value); } catch (e) { err = e; threw = true; }
  }
}

// ===================== التأثيرات =====================
const DB = {
  all: function (t) { return fx('db.all', t); },
  get: function (t, id) { return fx('db.get', t, String(id == null ? '' : id)); },
  // مطابقة تامة لكل الحقول المعطاة: DB.find('regs', { programId: 'p1' })
  find: function (t, where) { return fx('db.find', t, where || {}); },
  one: function (t, where) { return fx('db.one', t, where || {}); },
  insert: function (t, row) { return fx('db.insert', t, row); },
  update: function (t, row) { return fx('db.update', t, row); },
  // حفظ عدة صفوف دفعة واحدة: الموجود يُحدَّث والجديد يُضاف
  save: function (t, rows) { return fx('db.save', t, rows || []); },
  remove: function (t, id) { return fx('db.remove', t, String(id)); },
  count: function (t) { return fx('db.count', t); }
};
// الملفات: المعرف الذي يرجع يُحفظ في الصفوف. المحتوى دائما base64
const Files = {
  put: function (folder, name, mime, b64, sub) { return fx('file.put', folder, name, mime, b64, sub || ''); },
  get: function (id) { return fx('file.get', id); },          // { b64, mime, name } أو null
  del: function (id) { return fx('file.del', id); }
};
// إعدادات وقيم صغيرة (خصائص السكربت الآن، وجدول kv في D1)
const KV = {
  get: function (k) { return fx('kv.get', k); },
  set: function (k, v) { return fx('kv.set', k, v == null ? '' : String(v)); },
  all: function () { return fx('kv.all'); }
};
const Cache = {
  get: function (k) { return fx('cache.get', k); },
  put: function (k, v, ttl) { return fx('cache.put', k, String(v), ttl || 600); },
  del: function (k) { return fx('cache.del', k); }
};
const Lock = {
  on: function () { return fx('lock.on'); },
  off: function () { return fx('lock.off'); }
};
const Net = {
  // { status, text }
  fetch: function (url, opt) { return fx('net.fetch', url, opt || {}); }
};
const Mail = {
  // { to, subject, html, name, attachments: [{ b64, mime, name }] }
  send: function (m) { return fx('mail.send', m); },
  ready: function () { return fx('mail.ready'); } // هل البريد مربوط في هذه النسخة؟
};
// الميثاق: توليد PDF (worker/pdf.js)، والنص المدمج الافتراضي
const Docs = {
  render: function (job) { return fx('docs.render', job); },        // → { b64, mime }
  builtinText: function () { return fx('docs.builtin'); }
};
const Sys = {
  log: function (m) { return fx('sys.log', m); },
  env: function () { return fx('sys.env'); },               // 'prod' | 'test' | 'dev'
  realNow: function () { return fx('sys.now'); },           // الوقت الفعلي (ms)
  backup: function (label) { return fx('sys.backup', label); },
  uuid: function () { return fx('sys.uuid'); },
  sha256: function (s) { return fx('sys.sha256', s); }       // base64
};

// ===================== أخطاء ونتائج =====================
function fail(msg, code) { const e = new Error(msg); e.user = true; if (code) e.code = code; throw e; }

// ===================== أدوات عامة (بلا تأثيرات) =====================
const YES = 'نعم', NO = 'لا';
const TZ = 'Asia/Riyadh';
function J(s, d) { if (s && typeof s === 'object') return s; try { const v = JSON.parse(s); return v == null ? d : v; } catch (e) { return d; } }
function str(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, n || 500); }
function digits(v) {
  return String(v == null ? '' : v).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })
    .replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); }).replace(/\D/g, '');
}
function num(v, d) { const n = Number(String(v == null ? '' : v).replace(/[٠-٩]/g, function (x) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(x); }).replace(/[^\d.\-]/g, '')); return isFinite(n) && String(v).trim() !== '' ? n : (d == null ? 0 : d); }
function h(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function toAr(v) { return String(v == null ? '' : v).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); }
function pad2(n) { return ('0' + n).slice(-2); }
function firstName(n) { return String(n || '').split(/\s+/)[0] || ''; }
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function round2(n) { return Math.round(Number(n || 0) * 100) / 100; }
function okPhone(p) { return /^05\d{8}$/.test(p); }
// يوحّد صيغ الجوال السعودي: 9665xxxxxxxx و 5xxxxxxxx و 05xxxxxxxx ← 05xxxxxxxx
function normPhone(v) { let d = digits(v); if (/^009665\d{8}$/.test(d)) d = d.slice(2); if (/^9665\d{8}$/.test(d)) return '0' + d.slice(3); if (/^5\d{8}$/.test(d)) return '0' + d; return d; }
function okEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e); }
function okId(id) { return /^[12]\d{9}$/.test(id); }
function maskEmail(e) { const a = String(e).split('@'); if (a.length < 2) return ''; const d = a[1].split('.'); return a[0].slice(0, 2) + '•••@' + d[0].slice(0, 1) + '•••.' + d.slice(1).join('.'); }
function maskPhone(p) { p = String(p || ''); return p ? p.slice(0, 3) + '•••' + p.slice(-4) : ''; }
function maskIban(v) { v = String(v || '').replace(/\s/g, ''); return v ? v.slice(0, 4) + '••••' + v.slice(-4) : ''; }

// معرفات عشوائية: من uuid يولده المحوّل
function* newToken() { return ((yield Sys.uuid()) + (yield Sys.uuid())).replace(/-/g, ''); }
function* newId(prefix) { return (prefix || '') + (yield Sys.uuid()).replace(/-/g, '').slice(0, 10); }
function* hash(s) { const salt = (yield KV.get('SALT')) || ''; return yield Sys.sha256(salt + '|' + s); }

// تسجيل العمليات والمهام المجدولة من ملفات الأجزاء (يقرؤها الموجّه 90-router.js)
const EXTRA_ROUTES = [];
function route(name, fn, auth) { EXTRA_ROUTES.push([name, fn, auth]); }
// كل مهمة: { name, label, due(ctx) → مفتاح التشغيل أو '' , run(ctx) }
const JOBS = [];
function job(def) { JOBS.push(def); }

// ———— core/01-clock.js ————
/* الوقت بتوقيت الرياض (UTC+3 دائما، بلا توقيت صيفي)، مع محاكاة الوقت في بيئة الاختبار فقط.
 * يُضبط NOW_MS في بداية كل طلب أو مهمة مجدولة (beginRequest)، والدوال المتزامنة تقرأ منه. */
let NOW_MS = Date.now();
let ENV = 'prod';
let SIM = null; // { base, setAt, frozen, lat, lng } في بيئة الاختبار فقط
const RIYADH_OFFSET = 3 * 3600000;

function* beginRequest() {
  ENV = (yield Sys.env()) || 'prod';
  const real = yield Sys.realNow();
  SIM = ENV === 'prod' ? null : J(yield KV.get('SIM'), null);
  NOW_MS = simNow(real);
  return NOW_MS;
}
function simNow(real) {
  if (!SIM || !SIM.base) return real;
  return SIM.frozen ? SIM.base : SIM.base + (real - (SIM.setAt || real));
}
function nowMs() { return NOW_MS; }
function isTest() { return ENV !== 'prod'; }

// أجزاء التاريخ بتوقيت الرياض
function rParts(ms) {
  const d = new Date((ms == null ? NOW_MS : ms) + RIYADH_OFFSET);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), H: d.getUTCHours(), M: d.getUTCMinutes(), wd: d.getUTCDay() };
}
function now(ms) { const p = rParts(ms); return p.y + '-' + pad2(p.m) + '-' + pad2(p.d) + ' ' + pad2(p.H) + ':' + pad2(p.M); }
function today(ms) { return now(ms).slice(0, 10); }
// 'yyyy-MM-dd' + 'HH:mm' بتوقيت الرياض → ms
function toMs(date, time) {
  const a = String(date).match(/^(\d{4})-(\d{2})-(\d{2})/); if (!a) return NaN;
  const t = String(time || '00:00').match(/^(\d{1,2}):(\d{2})/) || [0, 0, 0];
  return Date.UTC(+a[1], +a[2] - 1, +a[3], +t[1], +t[2]) - RIYADH_OFFSET;
}
// 'yyyy-MM-dd HH:mm' → ms
function stampMs(s) { const m = String(s || '').match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/); return m ? toMs(m[1], m[2]) : NaN; }
function addDays(date, n) { const ms = toMs(date, '12:00') + n * 86400000; return today(ms); }
function weekday(date) { return rParts(toMs(date, '12:00')).wd; }
function daysBetween(a, b) { return Math.round((toMs(b, '12:00') - toMs(a, '12:00')) / 86400000); }
function minToTime(n) { n = ((n % 1440) + 1440) % 1440; return pad2(Math.floor(n / 60)) + ':' + pad2(n % 60); }
function timeToMin(t) { const m = String(t || '').match(/^(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; }
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function fmtDate(v) {
  if (!v) return '';
  if (typeof v === 'number') v = today(v);
  if (v instanceof Date) v = today(v.getTime());
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? toAr(m[3] + '/' + m[2] + '/' + m[1]) : String(v);
}
// التاريخ الهجري (أم القرى): ١١/٠١/١٤٤٧ هـ
function fmtHijri(v) {
  if (!v) return '';
  if (typeof v === 'number') v = today(v);
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(v);
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)));
    const g = {}; parts.forEach(function (x) { g[x.type] = x.value; });
    if (!g.year) return fmtDate(v);
    return toAr(pad2(+g.day) + '/' + pad2(+g.month) + '/' + parseInt(g.year, 10)) + ' هـ';
  } catch (e) { return fmtDate(v); }
}
function fmtTime(v) {
  if (!v) return '';
  const p = String(v).split(':'), hh = Number(p[0]), mm = Number(p[1] || 0);
  if (isNaN(hh)) return String(v);
  return toAr(((hh + 11) % 12 + 1) + ':' + pad2(mm)) + (hh < 12 ? ' ص' : ' م');
}
function ageOn(birth, date) {
  const b = String(birth || '').match(/^(\d{4})-(\d{2})-(\d{2})/), d = String(date || today()).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!b || !d) return null;
  let a = +d[1] - +b[1];
  if (+d[2] < +b[2] || (+d[2] === +b[2] && +d[3] < +b[3])) a--;
  return a;
}

// ———— core/02-schema.js ————
/* مخطط البيانات: مصدر واحد للجداول.
 * - في D1: جدول باسم key وأعمدة نصية بأسماء المفاتيح (cfSchema في آخر الملف تنشئ الناقص منها تلقائيا).
 * - name وlabel أسماء عربية للتوثيق والتصدير.
 * كل القيم نصوص (كما في المرحلة الأولى)، والنواة تحوّلها عند القراءة.
 * لا تغيّر ترتيب الأعمدة القائمة ولا تحذف منها: أضف الجديد في آخر القائمة فقط. */

const STATUS = {
  EMPLOYER: 'بانتظار توقيع صاحب العمل',
  GUARDIAN: 'بانتظار توقيع ولي الأمر',
  PM: 'بانتظار مدير المشروع',
  ASSIGNED: 'مسكّن بانتظار الإرسال',
  PENDING: 'بانتظار الاعتماد',
  CHANGES: 'مطلوب تعديل',
  APPROVED: 'معتمد',
  REJECTED: 'مرفوض',
  ENDED: 'منتهي'
};
const OLD_EMPLOYER = 'بانتظار وثيقة صاحب العمل';
const PROJECT = { DRAFT: 'مسودة', SUBMITTED: 'بانتظار التعميد', RETURNED: 'معاد للتعديل', APPROVED: 'معمّد', CLOSED: 'منتهي' };
const ROLES = {
  admin: 'الإدارة', pm: 'مدير مشروع', deputy: 'نائب مدير مشروع', platform: 'مسؤول المنصة الوطنية',
  programs: 'مدير إدارة البرامج والأثر التنموي', exec: 'المدير التنفيذي', finance: 'المالية'
};

const PERSON_FIELDS = [
  ['name', 'الاسم الرباعي', 'الاسم'],
  ['nationalId', 'رقم الهوية أو الإقامة', 'رقم_الهوية'],
  ['nationality', 'الجنسية', 'الجنسية'],
  ['gender', 'الجنس', 'الجنس'],
  ['birthDate', 'تاريخ الميلاد', 'تاريخ_الميلاد'],
  ['phone', 'الجوال', 'الجوال'],
  ['email', 'البريد الإلكتروني', 'البريد'],
  ['city', 'المدينة', 'المدينة'],
  ['district', 'الحي', 'الحي'],
  ['qualification', 'المؤهل الدراسي', 'المؤهل'],
  ['major', 'التخصص', 'التخصص'],
  ['employer', 'جهة العمل', 'جهة_العمل'],
  ['jobTitle', 'المسمى الوظيفي', 'المسمى_الوظيفي']
];

const TABLES = {
  // ——— المرحلة الأولى (الأوراق القائمة) ———
  regs: { name: 'التسجيلات', pk: 'regId', cols: [
    ['regId', 'رقم التسجيل'], ['created', 'تاريخ التسجيل'], ['status', 'الحالة'], ['programName', 'البرنامج'],
    ['name', 'الاسم'], ['nationalId', 'رقم الهوية'], ['phone', 'الجوال'], ['email', 'البريد'], ['nationality', 'الجنسية'],
    ['employerRequired', 'يحتاج صاحب العمل'], ['answersText', 'الإجابات'], ['finalUrl', 'رابط الوثيقة المعتمدة'],
    ['approvedBy', 'المعتمد'], ['approvedAt', 'تاريخ الاعتماد'], ['note', 'ملاحظة التعديل'], ['reason', 'سبب الرفض'],
    ['updated', 'آخر تحديث'], ['programId', 'معرف البرنامج'], ['token', 'رمز المتابعة'],
    ['person', 'بيانات المتطوع (لا تعدل)'], ['answers', 'الإجابات (لا تعدل)'], ['files', 'المرفقات (لا تعدل)'],
    ['signatureId', 'ملف توقيع المتطوع'], ['draftId', 'ملف الميثاق'], ['employerId', 'ملف صاحب العمل'],
    ['employerMime', 'نوع ملف صاحب العمل'], ['finalId', 'ملف الوثيقة المعتمدة'],
    ['employerPhone', 'جوال صاحب العمل'], ['employerToken', 'رمز توقيع صاحب العمل'], ['employerSigId', 'ملف توقيع صاحب العمل'],
    ['employerSignedAt', 'تاريخ توقيع صاحب العمل'], ['waStatus', 'حالة رسالة الواتساب'],
    // المرحلة الثانية
    ['roleId', 'معرف الدور'], ['roleTitle', 'الدور'], ['guardianRequired', 'يحتاج ولي الأمر'], ['guardianName', 'اسم ولي الأمر'],
    ['guardianPhone', 'جوال ولي الأمر'], ['guardianToken', 'رمز توقيع ولي الأمر'], ['guardianSigId', 'ملف توقيع ولي الأمر'],
    ['guardianSignedAt', 'تاريخ توقيع ولي الأمر'], ['guardianWaStatus', 'حالة واتساب ولي الأمر'],
    ['pmBy', 'وافق مدير المشروع'], ['pmAt', 'تاريخ موافقة مدير المشروع'], ['sentAt', 'تاريخ الإرسال للإدارة'],
    ['platformStatus', 'حالة المنصة الوطنية'], ['platformUpdated', 'تحديث حالة المنصة'], ['endedAt', 'تاريخ الانتهاء'],
    ['teamId', 'الفريق التطوعي (لاحقا)'], ['code', 'كود المتطوع'],
    ['employerName', 'اسم صاحب العمل'], ['employerIdNo', 'هوية أو سجل صاحب العمل']
  ] },
  programs: { name: 'البرامج', pk: 'id', cols: [
    ['id', 'المعرف'], ['order', 'الترتيب'], ['state', 'الحالة'], ['kind', 'النوع'], ['name', 'الاسم'], ['desc', 'الوصف'],
    ['location', 'المكان'], ['startDate', 'تاريخ البداية'], ['endDate', 'تاريخ النهاية'], ['days', 'الأيام'],
    ['timeFrom', 'الوقت من'], ['timeTo', 'الوقت إلى'], ['hours', 'الساعات'], ['seats', 'المقاعد'], ['gender', 'الفئة'],
    ['employerSig', 'توقيع صاحب العمل لغير السعوديين'], ['extras', 'تفاصيل إضافية (لا تعدل)'], ['questions', 'الأسئلة (لا تعدل)'],
    ['templateId', 'معرف القالب'], ['templateName', 'اسم القالب'], ['charterText', 'نص القالب'], ['image', 'الصورة'], ['updated', 'آخر تحديث'],
    ['platform', 'بيانات منصة التطوع (لا تعدل)'],
    // المرحلة الثانية: المشروع
    ['managerId', 'مدير المشروع'], ['deputyId', 'نائب مدير المشروع'], ['projStatus', 'حالة المشروع'], ['gherasProgram', 'برنامج غراس'],
    ['size', 'حجم المبادرة'], ['schedule', 'ساعات الأيام (لا تعدل)'], ['geo', 'النطاق الجغرافي (لا تعدل)'], ['midCheck', 'تأكيد منتصف الدوام'],
    ['inviteCode', 'رمز الدعوة'], ['submittedAt', 'تاريخ طلب التنفيذ'], ['projApprovedAt', 'تاريخ التعميد'], ['projApprovedBy', 'عمّده'],
    ['returnNote', 'ملاحظة الإعادة'], ['clonedFrom', 'منسوخ من'], ['createdBy', 'أنشأه'], ['created', 'تاريخ الإنشاء'],
    ['charterId', 'ميثاق من المكتبة'], ['audience', 'تصنيف البرنامج (لا تعدل)'], ['request', 'طلب التنفيذ (لا تعدل)']
  ] },
  volunteers: { name: 'المتطوعون', pk: 'nationalId', cols: PERSON_FIELDS.map(function (f) { return [f[0], f[1]]; })
    .concat([['nationalityName', 'اسم الجنسية'], ['created', 'أول تسجيل'], ['updated', 'آخر تحديث'], ['source', 'المصدر'],
      ['code', 'كود المتطوع'], ['teamId', 'الفريق التطوعي (لاحقا)'], ['govEmployee', 'موظف حكومي'], ['platformProof', 'إثبات التسجيل في منصة العمل التطوعي']]) },
  supervisors: { name: 'المشرفون', pk: 'id', cols: [
    ['id', 'المعرف'], ['name', 'الاسم'], ['title', 'الصفة'], ['codeHash', 'رمز الاعتماد (مشفر)'],
    ['signatureId', 'ملف التوقيع'], ['active', 'نشط'], ['updated', 'آخر تحديث']
  ] },

  // ——— المرحلة الثانية ———
  staff: { name: 'الحسابات', pk: 'id', cols: [
    ['id', 'المعرف'], ['name', 'الاسم'], ['phone', 'الجوال'], ['email', 'البريد'], ['nationalId', 'رقم الهوية'],
    ['roles', 'الصلاحيات'], ['title', 'الصفة'], ['active', 'نشط'], ['created', 'تاريخ الإنشاء'], ['updated', 'آخر تحديث'], ['lastLogin', 'آخر دخول'],
    ['signatureId', 'ملف التوقيع'], ['stampId', 'ملف الختم الشخصي'], ['photoId', 'صورة الحساب'], ['passHash', 'كلمة المرور (مشفرة)']
  ] },
  sessions: { name: 'الجلسات', pk: 'token', cols: [
    ['token', 'الرمز'], ['who', 'الحساب'], ['kind', 'النوع'], ['created', 'الإنشاء'], ['expires', 'الانتهاء']
  ] },
  links: { name: 'روابط الدخول', pk: 'token', cols: [
    ['token', 'الرمز'], ['who', 'الحساب'], ['purpose', 'الغرض'], ['ref', 'المرجع'], ['created', 'الإنشاء'], ['expires', 'الانتهاء'], ['usedAt', 'الاستخدام']
  ] },
  roles: { name: 'الأدوار', pk: 'id', cols: [
    ['id', 'المعرف'], ['projectId', 'المشروع'], ['order', 'الترتيب'], ['title', 'الدور'], ['count', 'العدد'], ['hours', 'الساعات خلال البرنامج'],
    ['tasks', 'المهام'], ['transport', 'تكلفة النقل'], ['meal', 'تكلفة الإعاشة'], ['costBasis', 'أساس التكلفة'], ['childContact', 'تعامل مباشر مع الأطفال'],
    ['updated', 'آخر تحديث'], ['hourRate', 'أجر الساعة'], ['dailyHours', 'ساعات الدور في اليوم'], ['days', 'عدد أيام الدور'], ['kind', 'نوع الفرصة'], ['dates', 'أيام الدور (لا تعدل)']
  ] },
  tasks: { name: 'المهام الطارئة', pk: 'id', cols: [
    ['id', 'المعرف'], ['projectId', 'المشروع'], ['title', 'المهمة'], ['date', 'التاريخ'], ['timeFrom', 'من'], ['timeTo', 'إلى'], ['hours', 'الساعات'],
    ['reason', 'المبرر'], ['regs', 'المتطوعون (لا تعدل)'], ['status', 'الحالة'], ['requestedBy', 'طلبها'], ['requestedAt', 'تاريخ الطلب'],
    ['decidedBy', 'قرار'], ['decidedAt', 'تاريخ القرار'], ['note', 'ملاحظة']
  ] },
  attendance: { name: 'الحضور', pk: 'id', cols: [
    ['id', 'المعرف'], ['regId', 'رقم التسجيل'], ['nationalId', 'رقم الهوية'], ['projectId', 'المشروع'], ['date', 'التاريخ'],
    ['kind', 'النوع'], ['taskId', 'المهمة'], ['schedFrom', 'الموعد من'], ['schedTo', 'الموعد إلى'], ['schedHours', 'ساعات الموعد'],
    ['inAt', 'وقت الحضور'], ['inGeo', 'موقع الحضور'], ['outAt', 'وقت الخروج'], ['outGeo', 'موقع الخروج'], ['midAt', 'تأكيد المنتصف'], ['midGeo', 'موقع تأكيد المنتصف'],
    ['method', 'الطريقة'], ['status', 'الحالة'], ['hours', 'الساعات المحتسبة'], ['note', 'ملاحظة'], ['by', 'بواسطة'], ['updated', 'آخر تحديث'],
    ['alerts', 'التنبيهات (لا تعدل)']
  ] },
  protReqs: { name: 'متطلبات الحماية', pk: 'id', cols: [
    ['id', 'المعرف'], ['order', 'الترتيب'], ['title', 'المتطلب'], ['desc', 'الوصف'], ['needsFile', 'يحتاج مرفقا'], ['validMonths', 'مدة الصلاحية بالأشهر'],
    ['active', 'نشط'], ['updated', 'آخر تحديث']
  ] },
  protection: { name: 'استيفاء الحماية', pk: 'id', cols: [
    ['id', 'المعرف'], ['nationalId', 'رقم الهوية'], ['reqId', 'المتطلب'], ['status', 'الحالة'], ['fileId', 'المرفق'], ['note', 'ملاحظة'],
    ['submittedAt', 'تاريخ الرفع'], ['verifiedBy', 'تحقق منه'], ['verifiedAt', 'تاريخ التحقق'], ['expiresAt', 'تاريخ الانتهاء']
  ] },
  payees: { name: 'بيانات الصرف', pk: 'nationalId', cols: [
    ['nationalId', 'رقم الهوية'], ['code', 'كود المتطوع'], ['name', 'الاسم في البنك'], ['bankName', 'البنك'], ['iban', 'الآيبان'],
    ['extra', 'أعمدة أخرى من ورقة Data (لا تعدل)'], ['source', 'المصدر'], ['updated', 'آخر تحديث']
  ] },
  adjustments: { name: 'الإضافات', pk: 'id', cols: [
    ['id', 'المعرف'], ['projectId', 'المشروع'], ['scope', 'النطاق'], ['regId', 'رقم التسجيل'], ['type', 'النوع'], ['value', 'القيمة'],
    ['reason', 'المبرر'], ['cycleId', 'الدورة'], ['status', 'الحالة'], ['requestedBy', 'طلبها'], ['requestedAt', 'تاريخ الطلب'],
    ['decidedBy', 'قرار'], ['decidedAt', 'تاريخ القرار'], ['notify', 'إعلام المتطوع'], ['notifiedAt', 'تاريخ الإعلام'], ['note', 'ملاحظة'],
    ['date', 'يوم الساعات الإضافية']
  ] },
  cycles: { name: 'دورات المسير', pk: 'id', cols: [
    ['id', 'الدورة'], ['start', 'من'], ['end', 'إلى'], ['status', 'الحالة'], ['stage', 'المرحلة'], ['created', 'الإنشاء'],
    ['payoutDate', 'موعد الصرف'], ['log', 'سجل الاعتمادات (لا تعدل)'], ['updated', 'آخر تحديث']
  ] },
  lines: { name: 'بنود المسير', pk: 'id', cols: [
    ['id', 'المعرف'], ['cycleId', 'الدورة'], ['projectId', 'المشروع'], ['regId', 'رقم التسجيل'], ['nationalId', 'رقم الهوية'], ['code', 'الكود'],
    ['name', 'الاسم'], ['roleTitle', 'الدور'], ['gherasProgram', 'البرنامج'], ['plannedHours', 'الساعات المخططة'], ['hours', 'الساعات المثبتة'],
    ['credited', 'الساعات المحتسبة'], ['transport', 'النقل'], ['meal', 'الإعاشة'], ['extras', 'الإضافات'], ['total', 'الإجمالي'],
    ['detail', 'التفاصيل (لا تعدل)'], ['frozenAt', 'تاريخ التجميد']
  ] },
  approvals: { name: 'اعتمادات المسير', pk: 'id', cols: [
    ['id', 'المعرف'], ['cycleId', 'الدورة'], ['stage', 'المرحلة'], ['projectId', 'المشروع'], ['by', 'المعتمد'], ['at', 'التاريخ'], ['note', 'ملاحظة']
  ] },
  outbox: { name: 'الرسائل', pk: 'id', cols: [
    ['id', 'المعرف'], ['at', 'الوقت'], ['channel', 'القناة'], ['to', 'إلى'], ['template', 'النموذج'], ['text', 'النص'], ['status', 'الحالة'], ['ref', 'المرجع']
  ] },
  audit: { name: 'السجل', pk: 'id', cols: [
    ['id', 'المعرف'], ['at', 'الوقت'], ['who', 'من'], ['action', 'العملية'], ['ref', 'المرجع'], ['detail', 'التفاصيل']
  ] },

  // ——— لاحقا (مخطط فقط، بلا واجهة الآن) ———
  // بوابة الفرق التطوعية
  teams: { name: 'الفرق التطوعية', pk: 'id', cols: [
    ['id', 'المعرف'], ['name', 'الاسم'], ['leaderId', 'رقم هوية القائد'], ['city', 'المدينة'], ['status', 'الحالة'], ['created', 'الإنشاء'], ['meta', 'بيانات (لا تعدل)']
  ] },
  // جدارات العاملين مع الطفولة
  competencies: { name: 'الجدارات', pk: 'id', cols: [
    ['id', 'المعرف'], ['nationalId', 'رقم الهوية'], ['competency', 'الجدارة'], ['level', 'المستوى'], ['fileId', 'الشاهد'],
    ['verifiedBy', 'تحقق منه'], ['verifiedAt', 'تاريخ التحقق'], ['expiresAt', 'الانتهاء']
  ] },
  // مكتبة المواثيق (الإعدادات الرئيسية)
  charters: { name: 'المواثيق', pk: 'id', cols: [
    ['id', 'المعرف'], ['name', 'الاسم'], ['text', 'النص'], ['active', 'نشط'], ['created', 'تاريخ الإنشاء'], ['updated', 'آخر تحديث'], ['createdBy', 'أنشأه'], ['vars', 'قيم المتغيرات (لا تعدل)']
  ] },
  // سياسة المكافآت: سقف للمبادرات الكبرى وسقف للصغرى
  policies: { name: 'سياسة المكافآت', pk: 'id', cols: [
    ['id', 'المعرف'], ['size', 'حجم المبادرة'], ['capAmount', 'سقف المبلغ'], ['capHours', 'سقف الساعات'], ['rules', 'قواعد (لا تعدل)'],
    ['activeFrom', 'يسري من'], ['activeTo', 'إلى'], ['updated', 'آخر تحديث']
  ] }
};
// الأوراق التي تنشأ عند التركيب (الجداول المستقبلية تنشأ عند أول استخدام)
const FUTURE_TABLES = ['teams', 'competencies', 'policies'];

const FOLDERS = {
  templates: 'القوالب',
  signatures: 'التواقيع والختم',
  drafts: 'الميثاق بتوقيع المتطوع',
  employer: 'وثائق صاحب العمل',
  attachments: 'مرفقات المتطوعين',
  approved: 'الوثائق المعتمدة',
  protection: 'مستندات الحماية',
  projects: 'مرفقات المشاريع',
  tmp: 'مؤقت'
};

function blankRow(t) { const o = {}; TABLES[t].cols.forEach(function (c) { o[c[0]] = ''; }); return o; }

// ———— core/03-settings.js ————
/* الإعدادات القابلة للتعديل من لوحة الإدارة + الإعدادات الثابتة */
const CONFIG = {
  ADMIN_CODE: 'gheras-2026',          // رمز دخول اللوحة عند أول تركيب (يتغير من الإعدادات)
  ALERT_EMAIL: 'prog@gheras.sa',
  ROOT_FOLDER: 'تطوع غراس',
  ORG_NAME: 'جمعية غراس لتنمية الطفل',
  SENDER_NAME: 'تطوع غراس',
  MAX_FILE_MB: 10,
  WA_URL: 'https://api.kapso.ai/meta/whatsapp/v24.0/{phone_number_id}/messages',
  WA_KEY_HEADER: 'X-API-Key',
  WA_TEMPLATE: 'employer_signature',
  WA_LANG: 'ar',
  LOOKUP_LIMIT: 120
};

// القيم الافتراضية لإعدادات المرحلة الثانية (تُحفظ في KV باسم SETTINGS، وتعدل من «الإعدادات»)
const DEFAULT_SETTINGS = {
  monthlyCap: 224,            // سقف الساعات الشهري في غراس كلها
  capPeriod: 'cycle',         // cycle: من ٢١ إلى ٢٠ | month: الشهر الميلادي
  cycleStartDay: 21,          // بداية دورة المسير
  payrollOpenHour: 9,         // ساعة تنبيه يوم ٢١
  lateAlertDay: 23,           // يوم تنبيه المتأخر
  payoutDay: 27,              // لم يعد يُستخدم: موعد الصرف المتوقع نهاية الشهر تلقائيا
  checkInBefore: 20,          // التحضير يفتح قبل الموعد بـ (دقيقة)
  checkInAfter: 10,           // ويغلق بعده بـ (دقيقة)
  checkoutGrace: 10,          // مهلة تسجيل الخروج بعد نهاية الدوام (دقيقة)
  midWindow: 15,              // مهلة تأكيد منتصف الدوام (دقيقة)
  geoTolerance: 50,           // سماحية دقة الموقع (متر)
  weeklyDay: 4,               // يوم التقرير الأسبوعي (٠ الأحد … ٤ الخميس)
  weeklyHour: 20,
  minorAge: 18,
  // سياسة تكاليف الأدوار: تُملأ تلقائيا في كل دور (الفارغ يكتبه مدير المشروع إلى أن تُحدد)
  rolePolicy: { hourRate: '', transport: '', meal: '', costBasis: 'day' },
  // القيمة التقديرية لساعة التطوع في منصة العمل التطوعي حسب مستوى التطوع (لقياس الأثر)
  hourValue: { 'عام': '', 'مهاري': '', 'احترافي': '' },
  // مراكز التكلفة في كشف المكافآت (أعمدة «توزيع مراكز التكلفة» بالترتيب)
  gherasPrograms: ['نادي غراس', 'مراجل', 'لبنات', 'الرحال الصغير', 'قرة', 'مسار', 'غرس', 'أخرى'],
  // طلب التنفيذ: قوائم تديرها الإدارة، والحقول الاختيارية (غيرها إلزامي)
  strategicGoals: [],         // أهداف الخطة الاستراتيجية
  valuesMatrix: [],           // المجالات والقيم والمهارات (مصفوفة القيم)
  stages: ['ما قبل المدرسة', 'الصفوف الأولية', 'الصفوف العليا', 'المتوسطة', 'الثانوية'],
  requestOptional: [],        // مفاتيح حقول طلب التنفيذ الاختيارية
  waApproved: [],             // مفاتيح نماذج الواتساب التي اعتمدتها Meta (غيرها يرسل بالبريد)
  testRealSend: false         // في بيئة الاختبار: إرسال فعلي؟ (الافتراضي: محاكاة في سجل الرسائل)
};

function* settings() {
  const s = J(yield KV.get('SETTINGS'), {});
  const o = clone(DEFAULT_SETTINGS);
  Object.keys(s).forEach(function (k) { if (k in o) o[k] = s[k]; });
  return o;
}
function cleanSettings(x, cur) {
  const o = clone(cur);
  const ints = { monthlyCap: [1, 744], cycleStartDay: [1, 28], payrollOpenHour: [0, 23], lateAlertDay: [1, 28], payoutDay: [1, 28],
    checkInBefore: [0, 120], checkInAfter: [0, 120], checkoutGrace: [0, 120], midWindow: [5, 120], geoTolerance: [0, 500],
    weeklyDay: [0, 6], weeklyHour: [0, 23], minorAge: [10, 21] };
  Object.keys(ints).forEach(function (k) {
    if (x[k] == null || x[k] === '') return;
    const n = Math.round(num(x[k], NaN));
    if (!(n >= ints[k][0] && n <= ints[k][1])) fail('قيمة غير صحيحة: ' + k);
    o[k] = n;
  });
  if (x.capPeriod) o.capPeriod = x.capPeriod === 'month' ? 'month' : 'cycle';
  if (Array.isArray(x.gherasPrograms)) o.gherasPrograms = x.gherasPrograms.map(function (s) { return str(s, 60); }).filter(Boolean).slice(0, 40);
  ['strategicGoals', 'valuesMatrix', 'stages'].forEach(function (k) {
    if (Array.isArray(x[k])) o[k] = x[k].map(function (v) { return str(v, 200); }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).slice(0, 80);
  });
  if (Array.isArray(x.requestOptional)) o.requestOptional = x.requestOptional.filter(function (k) { return REQ_KEYS.indexOf(k) >= 0; });
  if (Array.isArray(x.waApproved)) o.waApproved = x.waApproved.map(function (s) { return str(s, 60); }).filter(function (k) { return MSG[k]; });
  if (x.testRealSend != null) o.testRealSend = !!x.testRealSend;
  const money = function (v, max) { const t = String(v == null ? '' : v).replace(/[^\d.]/g, ''); if (t === '') return ''; const n = round2(num(t)); if (!(n >= 0 && n <= max)) fail('قيمة غير صحيحة في السياسة'); return String(n); };
  if (x.rolePolicy && typeof x.rolePolicy === 'object') {
    const rp = x.rolePolicy;
    o.rolePolicy = { hourRate: money(rp.hourRate, 1000), transport: money(rp.transport, 100000), meal: money(rp.meal, 100000),
      costBasis: COST_BASIS.indexOf(rp.costBasis) >= 0 ? rp.costBasis : 'day' };
  }
  if (x.hourValue && typeof x.hourValue === 'object') {
    o.hourValue = {}; ['عام', 'مهاري', 'احترافي'].forEach(function (k) { o.hourValue[k] = money(x.hourValue[k], 100000); });
  }
  return o;
}
// أقل عمر يُقبل للتطوع
const MIN_AGE = 15;

function* alertEmail() { return (yield KV.get('ALERT_EMAIL')) || CONFIG.ALERT_EMAIL; }
function* siteBase() {
  const u = (yield KV.get('SITE_URL')) || '';
  return u ? u.replace(/[?#].*$/, '').replace(/[^\/]*$/, '') : '';
}
function* rememberSite(u) {
  u = String(u || '');
  if (/^https:\/\/[^\s"'<>]+$/.test(u) && !(yield KV.get('SITE_URL'))) yield KV.set('SITE_URL', u);
}
function* audit(who, action, ref, detail) {
  try {
    yield DB.insert('audit', { id: yield* newId('a'), at: now(), who: str(who, 120), action: action, ref: str(ref, 120), detail: str(typeof detail === 'string' ? detail : JSON.stringify(detail || ''), 2000) });
  } catch (e) { yield Sys.log('audit: ' + e); }
}

// ———— core/04-messages.js ————
/* الرسائل: واتساب عبر Kapso، والبريد بديلا.
 * نموذجان فقط في الواتساب (يُعتمدان من Meta، فئة UTILITY):
 *   contract_confirm — تأكيد العقد: رابط توقيع الميثاق لصاحب العمل أو ولي الأمر.
 *   details          — باقي التفاصيل: نموذج عام لكل التنبيهات الأخرى (نص + رابط).
 * لا يوجد رمز تحقق على الجوال: أصحاب الحسابات يدخلون بكلمة مرور.
 * في بيئة الاختبار لا يرسل شيء فعليا (إلا إذا فُعّل testRealSend): تُحفظ الرسالة في جدول الرسائل (outbox) بحالة محاكاة. */

const MSG = {
  contract_confirm: { cat: 'UTILITY', vars: ['اسم المتطوع', 'البرنامج', 'رابط التوقيع'],
    text: 'السلام عليكم، طلب منك {{1}} التوقيع على ميثاق التطوع في {{2}} لدى جمعية غراس لتنمية الطفل. للاطلاع والتوقيع: {{3}}',
    subject: 'طلب توقيع ميثاق التطوع', title: 'تأكيد العقد' },
  details: { cat: 'UTILITY', vars: ['الاسم', 'التفاصيل', 'الرابط'],
    text: 'أهلا {{1}}، {{2}}. للتفاصيل: {{3}}',
    subject: 'تحديث من تطوع غراس', title: 'تحديث' }
};

/* أنواع التنبيهات الأخرى: كلها تُرسل بنموذج «باقي التفاصيل».
 * say: نص التفاصيل ({{n}} من معاملات النوع)، link: رقم معامل الرابط إن وُجد (وإلا opts.link ثم رابط المنصة). */
const KINDS = {
  volunteer_update: { say: 'تحديث على تطوعك في {{2}}: {{3}}', link: 4, subject: 'تحديث على تطوعك', title: 'تحديث على تطوعك' },
  staff_alert: { say: 'لديك في منصة تطوع غراس: {{2}} — {{3}}', link: 4, subject: 'مطلوب منك في تطوع غراس', title: 'مطلوب منك' },
  payroll_approval: { say: 'مسير مكافآت المتطوعين لدورة {{2}} جاهز لاعتمادك ({{3}})', link: 4, subject: 'مسير المكافآت بانتظار اعتمادك', title: 'اعتماد المسير' },
  payroll_late: { say: 'لم يكتمل اعتماد مسير دورة {{2}}. المتأخر: {{3}}', link: 4, subject: 'تأخر اعتماد المسير', title: 'تأخر اعتماد المسير' },
  checkout_reminder: { say: 'انتهى دوامك في {{2}}. سجّل خروجك خلال {{3}} دقائق', link: 4, subject: 'سجّل خروجك', title: 'سجّل خروجك' },
  mid_check: { say: 'أكّد وجودك في {{2}} خلال {{3}} دقيقة', link: 4, subject: 'أكّد وجودك', title: 'تأكيد منتصف الدوام' },
  weekly_report: { say: 'تقريرك الأسبوعي في غراس: حضرت {{2}}، وغبت {{3}}، وساعاتك المعتمدة {{4}}', link: 5, subject: 'تقريرك الأسبوعي — تطوع غراس', title: 'تقريرك الأسبوعي' },
  adjustment_approved: { say: 'اعتمدت الإدارة إضافة {{2}} لـ {{3}} في {{4}}. لإعلام المتطوع افتح الرابط، أو أعلمه بنفسك من هنا: {{6}}', link: 5, subject: 'اعتُمدت الإضافة', title: 'اعتُمدت الإضافة' },
  adjustment_notice: { say: 'أُضيف لك {{2}} في {{3}}، والسبب: {{4}}. شكرا لعطائك', subject: 'إضافة على مكافأتك', title: 'إضافة على مكافأتك' },
  payout_hours: { say: 'ساعاتك المعتمدة في دورة {{2}}: {{3}} ساعة، وموعد الصرف {{4}}. شكرا لأثرك', subject: 'ساعاتك المعتمدة — تطوع غراس', title: 'ساعاتك المعتمدة' },
  task_assigned: { say: 'أضيفت لك مهمة في {{2}}: {{3}}، الموعد {{4}}', link: 5, subject: 'مهمة جديدة', title: 'مهمة جديدة' }
};

function fillText(t, params) {
  return String(t).replace(/\{\{(\d+)\}\}/g, function (_, i) { const v = params[+i - 1]; return v == null ? '' : String(v); });
}
function fillMsg(key, params) { return fillText(MSG[key].text, params); }

// ——— الواتساب ———
function* waConfig() {
  return { phoneNumberId: (yield KV.get('WA_PHONE_ID')) || '', apiKey: (yield KV.get('WA_KEY')) || '',
    template: (yield KV.get('WA_TEMPLATE')) || CONFIG.WA_TEMPLATE, lang: (yield KV.get('WA_LANG')) || CONFIG.WA_LANG, url: (yield KV.get('WA_URL')) || '' };
}
function* sendWhatsapp(phone, params, templateName) {
  const w = yield* waConfig();
  if (!w.phoneNumberId || !w.apiKey) throw new Error('الواتساب غير مفعّل: أضف معرف الرقم والمفتاح من الإعدادات');
  const to = '966' + digits(phone).replace(/^0/, '');
  const url = (w.url || CONFIG.WA_URL).replace('{phone_number_id}', encodeURIComponent(w.phoneNumberId));
  const headers = {}; headers[CONFIG.WA_KEY_HEADER] = w.apiKey;
  const comps = [{ type: 'body', parameters: params.map(function (t) { return { type: 'text', text: String(t == null ? '' : t).slice(0, 500) }; }) }];
  const res = yield Net.fetch(url, { method: 'post', contentType: 'application/json', headers: headers,
    payload: JSON.stringify({ messaging_product: 'whatsapp', to: to, type: 'template',
      template: { name: templateName || w.template, language: { code: w.lang }, components: comps } }) });
  if (res.status >= 300) throw new Error('رد Kapso ' + res.status + ': ' + String(res.text).slice(0, 400));
}

// ——— البريد بهوية غراس ———
function* mail(to, subject, title, html, button, attachments) {
  if (!to) return false;
  const org = yield* orgInfo();
  const base = yield* siteBase();
  const logo = base ? '<img src="' + h(base) + 'assets/logo.png" alt="غراس" width="110" style="display:block;margin:0 0 18px">' : '<div style="color:#27B5C1;margin-bottom:12px">' + h(org.orgName) + '</div>';
  const btn = button && button.url ? '<p style="margin:22px 0"><a href="' + h(button.url) + '" style="display:inline-block;background:#1C437D;color:#ffffff;text-decoration:none;padding:12px 26px;border-radius:999px;font-size:16px">' + h(button.text) + '</a></p>' : '';
  const htmlBody = '<div dir="rtl" style="background:#EEF1F6;padding:24px 12px;font-family:Tahoma,Arial,sans-serif">' +
    '<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden">' +
    '<div style="height:6px;background:#27B5C1;background:linear-gradient(90deg,#27B5C1,#6CBD53)"></div>' +
    '<div style="padding:28px 28px 10px;color:#14213A;font-size:15px;line-height:1.9;text-align:right">' + logo +
    '<h1 style="font-size:22px;font-weight:normal;color:#1C437D;margin:0 0 14px">' + h(title) + '</h1>' + html + btn + '</div>' +
    '<div style="padding:16px 28px;background:#F4F6FA;color:#6F6F6E;font-size:12px;text-align:right">' + h(org.orgName) +
    [org.address, org.phone, org.website].filter(Boolean).map(function (x) { return ' — ' + h(x); }).join('') + '</div></div></div>';
  const m = { to: to, subject: subject, html: htmlBody, name: org.senderName, attachments: attachments || [] };
  if (isTest() && !(yield* settings()).testRealSend) {
    yield* outbox('email', to, '', subject + ' — ' + html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 900) + (button && button.url ? ' [' + button.url + ']' : ''), 'محاكاة');
    return true;
  }
  try { yield Mail.send(m); yield* outbox('email', to, '', subject, 'أُرسل'); return true; }
  catch (e) { yield Sys.log('تعذر الإرسال إلى ' + to + ': ' + e); yield* outbox('email', to, '', subject, 'تعذر: ' + String(e.message || e).slice(0, 200)); return false; }
}
function* mailAdmin(subject, title, html) {
  const base = yield* siteBase();
  return yield* mail(yield* alertEmail(), subject, title, html, base ? { text: 'فتح لوحة الإدارة', url: base + 'admin.html' } : null);
}
function* notifyAdminError(subject, err) {
  yield* mail(yield* alertEmail(), 'تنبيه: ' + subject, 'تنبيه', '<pre style="white-space:pre-wrap;direction:ltr;text-align:left">' + h(String(err && err.stack ? err.stack : err)) + '</pre>');
}
function* outbox(channel, to, template, text, status, ref) {
  try {
    yield DB.insert('outbox', { id: yield* newId('m'), at: now(), channel: channel, to: str(to, 120), template: template || '', text: str(text, 1500), status: status, ref: str(ref, 80) });
  } catch (e) { yield Sys.log('outbox: ' + e); }
}

/* إرسال تنبيه لشخص: { name, phone, email }
 * key: contract_confirm، أو نوع من KINDS (يُحوَّل إلى نموذج details).
 * القناة: واتساب إذا كان النموذج معتمدا من Meta (وتأكيد العقد دائما)، وإلا البريد.
 * يرجع { ok, channel } */
function* notify(person, key, params, opts) {
  opts = opts || {};
  const kind = KINDS[key];
  let subject, title;
  if (kind) {
    const link = (kind.link && params[kind.link - 1]) || opts.link || (yield* siteBase()) || '';
    params = [params[0], fillText(kind.say, params), link];
    subject = kind.subject; title = kind.title; key = 'details';
  }
  const def = MSG[key]; if (!def) throw new Error('نموذج غير معروف: ' + key);
  subject = subject || def.subject; title = title || def.title;
  const s = yield* settings(), w = yield* waConfig();
  const text = fillMsg(key, params);
  const link = opts.link || '';
  const waReady = !!(w.apiKey && w.phoneNumberId) && okPhone(person.phone || '') &&
    (s.waApproved.indexOf(key) >= 0 || key === 'contract_confirm' || opts.forceWa);
  const simulate = isTest() && !s.testRealSend;
  if (waReady || (simulate && okPhone(person.phone || '') && !opts.emailOnly)) {
    if (simulate) { yield* outbox('whatsapp', person.phone, key, text, 'محاكاة', opts.ref); return { ok: true, channel: 'whatsapp' }; }
    try {
      const name = key === 'contract_confirm' ? w.template : key;
      yield* sendWhatsapp(person.phone, params, name);
      yield* outbox('whatsapp', person.phone, key, text, 'أُرسل', opts.ref);
      return { ok: true, channel: 'whatsapp' };
    } catch (e) {
      yield* outbox('whatsapp', person.phone, key, text, 'تعذر: ' + String(e.message || e).slice(0, 200), opts.ref);
      if (opts.noFallback) throw e;
    }
  }
  if (person.email && !opts.waOnly) {
    const body = '<p>' + h(text).replace(/https?:\/\/\S+/g, function (u) { return u === h(link) ? '' : '<a href="' + u + '" style="color:#1C437D">' + u + '</a>'; }) + '</p>';
    const ok = yield* mail(person.email, subject, title, body, link ? { text: opts.linkText || 'فتح', url: link } : null);
    return { ok: ok, channel: 'email' };
  }
  return { ok: false, channel: '' };
}

// ———— core/10-phase1.js ————
/* المرحلة الأولى منقولة إلى النواة بنفس واجهتها (نفس العمليات ونفس الردود). */

const GENERAL_QUESTIONS = [
  { id: 'q_interests', label: 'مجالات الاهتمام', type: 'multi', required: true, options: ['تعليمي', 'تربوي', 'إعلامي وتصميم', 'تقني', 'تنظيم فعاليات', 'إداري', 'ميداني'] },
  { id: 'q_skills', label: 'المهارات', type: 'long', required: false, options: [] },
  { id: 'q_prev', label: 'هل لديك خبرات تطوعية سابقة؟', type: 'yesno', required: true, options: [] },
  { id: 'q_prevd', label: 'تفاصيل الخبرات السابقة', type: 'long', required: false, options: [] },
  { id: 'q_days', label: 'الأيام المتاحة', type: 'multi', required: true, options: DAYS.slice() },
  { id: 'q_period', label: 'الفترة المتاحة', type: 'multi', required: true, options: ['صباحية', 'مسائية'] },
  { id: 'q_hours', label: 'عدد الساعات المتاحة في يوم التطوع', type: 'number', required: true, options: [] },
  { id: 'q_mode', label: 'نوع التطوع المفضل', type: 'multi', required: true, options: ['حضوري', 'عن بعد'] },
  { id: 'q_add', label: 'ماذا تستطيع أن تضيف للجمعية؟', type: 'long', required: false, options: [] }
];

// ===================== التركيب =====================
function* setupData() {
  if (!(yield KV.get('SALT'))) yield KV.set('SALT', yield Sys.uuid());
  if (!(yield KV.get('ADMIN_HASH'))) yield KV.set('ADMIN_HASH', yield* hash(CONFIG.ADMIN_CODE));
  if (isTest()) yield* testDefaults();
  if (!(yield KV.get('ALERT_EMAIL'))) yield KV.set('ALERT_EMAIL', CONFIG.ALERT_EMAIL);
  for (const k in TABLES) if (FUTURE_TABLES.indexOf(k) < 0) yield DB.count(k);
  if (!(yield DB.get('programs', 'general'))) {
    yield DB.insert('programs', { id: 'general', order: '0', state: 'مفتوح', kind: 'general', name: 'التطوع العام',
      desc: 'انضم إلى فريق متطوعي غراس، ونرشحك للفرص المناسبة لاهتماماتك ووقتك.', location: 'الرياض', gender: 'الكل',
      employerSig: YES, extras: '[]', questions: JSON.stringify(GENERAL_QUESTIONS), updated: now() });
  }
  yield* migrate();
}

// ترحيلات البيانات: كل ترحيل يعمل مرة واحدة، وتسبقه نسخة احتياطية، ويتحقق من الأعداد بعده
const MIGRATIONS = [
  ['v2-employer-whatsapp', function* () {
    const regs = (yield DB.all('regs')).filter(function (r) { return r.status === OLD_EMPLOYER; });
    regs.forEach(function (r) { r.status = STATUS.EMPLOYER; });
    if (regs.length) yield DB.save('regs', regs);
    const g = yield DB.get('programs', 'general');
    if (g) {
      const qs = J(g.questions, []), byId = {};
      GENERAL_QUESTIONS.forEach(function (q) { byId[q.id] = q; });
      ['q_period', 'q_hours', 'q_mode'].forEach(function (id) {
        const i = qs.map(function (q) { return q.id; }).indexOf(id);
        if (i >= 0) qs[i] = clone(byId[id]);
      });
      g.questions = JSON.stringify(qs); g.updated = now();
      yield DB.update('programs', g);
    }
  }],
  ['v3-phase2', function* () {
    // أعمدة المرحلة الثانية تضاف تلقائيا في آخر الأوراق. هنا القيم الابتدائية فقط.
    const progs = yield DB.all('programs');
    const dirty = progs.filter(function (p) { return !p.created; });
    dirty.forEach(function (p) { p.created = p.updated || now(); });
    if (dirty.length) yield DB.save('programs', dirty);
    if (!(yield DB.all('protReqs')).length) yield* seedProtReqs();
    yield* seedApprovers();
  }],
  ['v4-charter-form', function* () {
    // نموذج الميثاق المعتمد من الجمعية يصبح الميثاق الافتراضي (البرامج التي اختارت ميثاقا آخر تبقى عليه)
    const name = 'ميثاق التطوع المعتمد';
    let c = (yield DB.all('charters')).filter(function (x) { return x.name === name; })[0];
    if (!c) {
      c = Object.assign(blankRow('charters'), { id: yield* newId('c'), name: name, text: CF_CHARTER, vars: '{}', created: now(), createdBy: 'النظام', active: YES });
      if ('updated' in c) c.updated = now();
      yield DB.insert('charters', c);
    }
    yield KV.set('DEFAULT_CHARTER', c.id);
    yield Cache.del('default_text');
  }]
];
const COUNTED = ['regs', 'programs', 'volunteers', 'supervisors'];
function* migrate() {
  const done = String((yield KV.get('MIGRATION')) || '');
  const last = MIGRATIONS[MIGRATIONS.length - 1][0];
  if (done === last) return;
  yield Lock.on();
  try {
    const cur = String((yield KV.get('MIGRATION')) || '');
    let start = 0;
    MIGRATIONS.forEach(function (m, i) { if (m[0] === cur) start = i + 1; });
    if (start >= MIGRATIONS.length) return;
    const before = {};
    for (let i = 0; i < COUNTED.length; i++) before[COUNTED[i]] = yield DB.count(COUNTED[i]);
    const anyData = before.regs + before.volunteers > 0;
    if (anyData) yield Sys.backup('قبل الترحيل ' + MIGRATIONS[MIGRATIONS.length - 1][0]);
    for (let i = start; i < MIGRATIONS.length; i++) {
      yield* MIGRATIONS[i][1]();
      yield KV.set('MIGRATION', MIGRATIONS[i][0]);
    }
    const after = {};
    for (let i = 0; i < COUNTED.length; i++) after[COUNTED[i]] = yield DB.count(COUNTED[i]);
    const bad = COUNTED.filter(function (k) { return after[k] < before[k]; });
    yield KV.set('MIGRATION_CHECK', JSON.stringify({ at: now(), before: before, after: after, ok: !bad.length }));
    if (bad.length) yield* notifyAdminError('اختلاف الأعداد بعد الترحيل', JSON.stringify({ before: before, after: after }));
    yield Cache.del('config');
  } finally { yield Lock.off(); }
}

// ===================== واجهة المتطوع =====================
function* apiConfig() {
  const cached = J(yield Cache.get('config'), null);
  if (cached) return cached;
  const regs = yield DB.all('regs');
  const progs = (yield* allPrograms()).filter(function (p) { return p.state === 'مفتوح' && (p.kind !== 'project' || p.projStatus === PROJECT.APPROVED); })
    .sort(function (a, b) { return a.order - b.order; });
  const dt = yield* defaultText();
  const list = [];
  for (let i = 0; i < progs.length; i++) {
    const o = publicProgram(progs[i], regs); delete o.platform;
    if (o.kind === 'project') continue; // المشاريع تظهر من رابط الدعوة فقط
    if (!o.charterText) o.charterText = dt;
    list.push(o);
  }
  const out = { programs: list };
  yield Cache.put('config', JSON.stringify(out), 120);
  return out;
}

function* apiLookupStart(p) {
  const id = digits(p.nationalId);
  if (!okId(id)) return { found: false };
  const n = Number((yield Cache.get('lookup_n')) || 0);
  if (n >= CONFIG.LOOKUP_LIMIT) fail('يوجد ضغط على البحث الآن، أكمل بياناتك يدويا');
  yield Cache.put('lookup_n', String(n + 1), 600);
  const v = yield DB.get('volunteers', id);
  if (!v) return { found: false };
  const vt = yield* newToken();
  yield Cache.put('vt_' + vt, id, 21600);
  const person = {};
  PERSON_FIELDS.forEach(function (f) { person[f[0]] = v[f[0]] || ''; });
  person.nationalityName = v.nationalityName || '';
  const out = { found: true, person: person, vtoken: vt, hasPlatformProof: !!v.platformProof, govEmployee: v.govEmployee || '' };
  // كود المتطوع من ورقة Data (بلا بيانات بنكية)
  const pay = yield DB.get('payees', id);
  if (v.code || (pay && pay.code)) out.code = v.code || pay.code;
  return out;
}
function* apiLookupVerify() { fail('حدّث الصفحة'); }
function* verifiedFor(vtoken, id) { return !!vtoken && (yield Cache.get('vt_' + vtoken)) === id; }

// شروط القبول المشتركة: العمر، والموظف الحكومي، وإثبات التسجيل في منصة العمل التطوعي
function* eligibility(p, person, mustProve) {
  const age = ageOn(person.birthDate, today());
  if (age == null) fail('تاريخ الميلاد غير صحيح');
  if (age < MIN_AGE) fail('نعتذر، لا يُقبل التسجيل لمن تقل أعمارهم عن ' + toAr(MIN_AGE) + ' سنة');
  if (p.govEmployee !== 'نعم' && p.govEmployee !== 'لا') fail('حدد هل تعمل موظفا في جهة حكومية');
  const f = p.platformProof;
  if (f && f.b64) return f;
  if (!mustProve) return null;
  const vol = yield DB.get('volunteers', person.nationalId);
  if (vol && vol.platformProof && (yield* verifiedFor(p.vtoken, person.nationalId))) return null;
  fail('أرفق ما يثبت تسجيلك في منصة العمل التطوعي', 'proof');
}
// يحفظ الإثبات في الطلب، ويحدّث سجل المتطوع فقط إن كان صاحبه (نفس الجوال أو تحقق برمز)
function* keepProof(person, f, regName, verified, gov) {
  const v = yield DB.get('volunteers', person.nationalId);
  const mine = v && (verified || !v.phone || v.phone === person.phone);
  if (mine && (gov === 'نعم' || gov === 'لا') && v.govEmployee !== gov) { v.govEmployee = gov; yield DB.update('volunteers', v); }
  if (!f) return mine && v.platformProof ? v.platformProof : '';
  const id = yield* saveUpload(f, 'attachments', 'إثبات التسجيل في منصة العمل التطوعي - ' + regName, 'منصة العمل التطوعي');
  if (mine) { v.platformProof = id; yield DB.update('volunteers', v); }
  return id;
}
function* apiSubmit(p) {
  yield* rememberSite(p.siteUrl);
  const person = cleanPerson(p.person);
  const sigB64 = String(p.signature || '').split(',').pop();
  if (!sigB64) fail('التوقيع مطلوب');
  const proof = yield* eligibility(p, person, true);
  yield* assertContact(person);
  const s = yield* settings();
  let reg, prog, role = null;
  yield Lock.on();
  try {
    prog = yield* getProgram(p.programId);
    if (!prog || prog.state !== 'مفتوح') fail('التسجيل في هذا البرنامج مغلق');
    if (prog.kind === 'project') {
      if (prog.projStatus !== PROJECT.APPROVED) fail('المشروع لم يُعمّد بعد');
      if (!p.inviteCode || p.inviteCode !== prog.inviteCode) fail('رابط الدعوة غير صحيح');
    }
    const regs = yield DB.all('regs');
    const pub = publicProgram(prog, regs);
    if (pub.seatsLeft === 0) fail('اكتملت المقاعد في هذا البرنامج');
    if (prog.gender === 'رجال' && person.gender === 'أنثى') fail('هذا البرنامج للرجال');
    if (prog.gender === 'نساء' && person.gender === 'ذكر') fail('هذا البرنامج للنساء');
    if (regs.some(function (r) { return r.programId === prog.id && r.nationalId === person.nationalId && r.status !== STATUS.REJECTED; }))
      fail('سبق لك التسجيل في هذا البرنامج. افتح رابط المتابعة الذي وصلك بالبريد، أو استعده من الصفحة الرئيسية');
    if (prog.kind === 'project') {
      role = (yield DB.find('roles', { projectId: prog.id })).filter(function (x) { return x.id === p.roleId; })[0];
      if (!role) fail('اختر الدور');
      const taken = regs.filter(function (r) { return r.roleId === role.id && [STATUS.REJECTED, STATUS.ENDED].indexOf(r.status) < 0; }).length;
      if (num(role.count) && taken >= num(role.count)) fail('اكتمل العدد في هذا الدور، اختر دورا آخر');
    }
    if (p.govEmployee === 'نعم') yield* govCheck(person.nationalId, prog, role, '', 'me');
    const age = ageOn(person.birthDate, today());
    const minor = prog.kind === 'project' && age != null && age < s.minorAge;
    const guardianPhone = digits(p.guardianPhone);
    if (minor) {
      if (!okPhone(guardianPhone)) fail('اكتب جوال ولي الأمر، فعمرك أقل من ' + toAr(s.minorAge) + ' سنة');
      if (guardianPhone === person.phone) fail('جوال ولي الأمر يجب أن يختلف عن جوالك');
      if (!str(p.guardianName, 120)) fail('اكتب اسم ولي الأمر');
    }
    const emp = prog.employerSig && person.nationality !== 'سعودي' && !minor;
    const empPhone = digits(p.employerPhone);
    if (emp && !okPhone(empPhone)) fail('اكتب جوال صاحب العمل، فهذا البرنامج يحتاج توقيعه');
    const regId = yield* nextRegId();
    const answers = cleanAnswers(prog, p.answers);
    const vol = yield DB.get('volunteers', person.nationalId);
    reg = Object.assign(blankRow('regs'), {
      regId: regId, created: now(), updated: now(),
      status: minor ? STATUS.GUARDIAN : emp ? STATUS.EMPLOYER : (prog.kind === 'project' ? STATUS.PM : STATUS.PENDING),
      programId: prog.id, programName: prog.name, name: person.name, nationalId: person.nationalId, phone: person.phone,
      email: person.email, nationality: nationalityText(person), employerRequired: emp ? YES : NO,
      answersText: answersText(prog, answers), person: JSON.stringify(person), answers: JSON.stringify(answers),
      files: '{}', token: yield* newToken(), employerPhone: emp ? empPhone : '', employerToken: emp ? yield* newToken() : '',
      roleId: role ? role.id : '', roleTitle: role ? role.title : '',
      guardianRequired: minor ? YES : NO, guardianName: minor ? str(p.guardianName, 120) : '', guardianPhone: minor ? guardianPhone : '',
      guardianToken: minor ? yield* newToken() : '', code: vol && vol.code ? vol.code : ''
    });
    yield DB.insert('regs', reg);
  } finally { yield Lock.off(); }

  reg.signatureId = yield Files.put('signatures', 'توقيع المتطوع - ' + reg.regId + '.png', 'image/png', sigB64);
  const files = yield* saveQuestionFiles(prog, reg, p.files, {});
  const verified = yield* verifiedFor(p.vtoken, person.nationalId);
  yield* upsertVolunteer(person, verified);
  const proofId = yield* keepProof(person, proof, reg.name + ' - ' + reg.regId, verified, p.govEmployee);
  if (proofId) files.platformProof = proofId;
  reg.files = JSON.stringify(files);
  yield DB.update('regs', reg);
  let waSent = null;
  if (reg.status === STATUS.GUARDIAN) waSent = yield* sendSignerLink(reg, prog, 'guardian');
  else if (reg.status === STATUS.EMPLOYER) waSent = yield* sendSignerLink(reg, prog, 'employer');
  yield Cache.del('config');
  yield* mailVolunteerReceived(reg, prog);
  const waits = { };
  waits[STATUS.EMPLOYER] = '<p>بانتظار توقيع صاحب العمل إلكترونيا' + (waSent ? '' : ' (<strong>تعذر إرسال الواتساب</strong>، افتح التسجيل في اللوحة وأرسل الرابط يدويا)') + '.</p>';
  waits[STATUS.GUARDIAN] = '<p>بانتظار توقيع ولي الأمر إلكترونيا' + (waSent ? '' : ' (<strong>تعذر إرسال الواتساب</strong>)') + '.</p>';
  waits[STATUS.PM] = '<p>التسجيل بانتظار موافقة مدير المشروع وتسكينه.</p>';
  waits[STATUS.PENDING] = '<p>التسجيل بانتظار الاعتماد.</p>';
  yield* mailAdmin('تسجيل جديد: ' + reg.name + ' — ' + prog.name, 'تسجيل جديد', regSummaryHtml(reg) + (waits[reg.status] || ''));
  if (reg.status === STATUS.PM) yield* alertProjectManagers(prog, 'تسجيل جديد بانتظار موافقتك: ' + reg.name);
  return { regId: reg.regId, token: reg.token, status: reg.status, waSent: waSent };
}

function* apiStatus(p) {
  const r = yield* regByToken(p.token);
  const prog = (yield* getProgram(r.programId)) || { name: r.programName, questions: [] };
  const o = publicProgram(prog, yield DB.all('regs'));
  if (!o.charterText) o.charterText = yield* defaultText();
  const reg = { regId: r.regId, created: r.created, status: r.status, programName: r.programName, programId: r.programId,
    employerRequired: r.employerRequired === YES, hasEmployer: !!(r.employerId || r.employerSigId), note: r.note, reason: r.reason,
    employerPhone: maskPhone(r.employerPhone), employerPhoneFull: r.status === STATUS.CHANGES ? r.employerPhone : '', employerSignedAt: r.employerSignedAt,
    approvedAt: r.approvedAt, person: J(r.person, {}), answers: J(r.answers, {}),
    roleId: r.roleId, roleTitle: r.roleTitle, guardianRequired: r.guardianRequired === YES, guardianName: r.guardianName,
    guardianPhone: maskPhone(r.guardianPhone), guardianPhoneFull: r.status === STATUS.CHANGES ? r.guardianPhone : '', guardianSignedAt: r.guardianSignedAt,
    hasPlatformProof: !!J(r.files, {}).platformProof };
  if (r.status === STATUS.CHANGES) { const v = yield DB.get('volunteers', r.nationalId); reg.govEmployee = (v && v.govEmployee) || ''; }
  const out = { reg: reg, program: o };
  if (prog.kind === 'project') Object.assign(out, yield* volunteerProjectView(r, prog));
  return out;
}

function* apiDoc(p) {
  const r = yield* regByToken(p.token);
  if (p.which === 'final') {
    if (!r.finalId || r.status !== STATUS.APPROVED && r.status !== STATUS.ENDED) fail('الوثيقة غير جاهزة بعد');
    return yield* fileOut(r.finalId, 'ميثاق التطوع - ' + r.regId + '.pdf');
  }
  yield* ensureDraft(r, yield* getProgram(r.programId));
  return yield* fileOut(r.draftId, 'ميثاق التطوع - ' + r.regId + ' - للتوقيع.pdf');
}

// ——— توقيع صاحب العمل أو ولي الأمر (من رابط الواتساب) ———
const SIGNERS = {
  employer: { phone: 'employerPhone', token: 'employerToken', sig: 'employerSigId', at: 'employerSignedAt', wa: 'waStatus', status: STATUS.EMPLOYER,
    msg: 'contract_confirm', label: 'صاحب العمل', folder: 'employer' },
  guardian: { phone: 'guardianPhone', token: 'guardianToken', sig: 'guardianSigId', at: 'guardianSignedAt', wa: 'guardianWaStatus', status: STATUS.GUARDIAN,
    msg: 'contract_confirm', label: 'ولي الأمر', folder: 'employer' }
};
function* regBySignerToken(t) {
  t = String(t || '');
  if (!/^[a-f0-9]{32,}$/.test(t)) fail('الرابط غير صحيح');
  let r = yield DB.one('regs', { employerToken: t }), kind = 'employer';
  if (!r) { r = yield DB.one('regs', { guardianToken: t }); kind = 'guardian'; }
  if (!r) fail('الرابط غير صحيح أو منتهي');
  return { r: r, kind: kind };
}
function* apiEmployerView(p) {
  const x = yield* regBySignerToken(p.etoken), r = x.r, S = SIGNERS[x.kind];
  if ([STATUS.EMPLOYER, STATUS.GUARDIAN, STATUS.PM, STATUS.ASSIGNED, STATUS.PENDING, STATUS.APPROVED, STATUS.CHANGES].indexOf(r.status) < 0) fail('هذا الطلب لم يعد متاحا');
  const prog = (yield* getProgram(r.programId)) || { name: r.programName, questions: [] };
  const o = publicProgram(prog, []); delete o.platform; delete o.questions;
  if (!o.charterText) o.charterText = yield* defaultText();
  o.managerName = (yield* withManager(Object.assign({}, prog))).managerName;
  const per = J(r.person, {});
  const out = { signed: !!r[S.sig], volunteer: r.name, regId: r.regId, program: o, signer: x.kind, signerLabel: S.label, created: r.created,
    employerRequired: r.employerRequired === YES, signerPhone: r[S.phone] || '',
    person: { name: per.name, nationalId: per.nationalId, nationality: per.nationality, nationalityName: per.nationalityName, gender: per.gender, birthDate: per.birthDate,
      phone: per.phone, email: per.email, city: per.city, district: per.district, qualification: per.qualification, major: per.major, employer: per.employer, jobTitle: per.jobTitle } };
  if (prog.kind === 'project' && r.roleId) { const rl = yield DB.get('roles', r.roleId); out.role = publicRole(rl); if (out.role) out.role.weekHours = round2(roleWeekHours(prog, rl)); out.scheduleText = scheduleText(prog.schedule); }
  if (r.guardianRequired === YES) out.guardianName = r.guardianName;
  return out;
}
function* apiEmployerSign(p) {
  const sigB64 = String(p.signature || '').split(',').pop();
  if (!sigB64) fail('التوقيع مطلوب');
  let r, S, kind;
  yield Lock.on();
  try {
    const x = yield* regBySignerToken(p.etoken); r = x.r; kind = x.kind; S = SIGNERS[kind];
    if (r[S.sig]) fail('سبق التوقيع على هذا الميثاق');
    if (r.status !== S.status) fail('هذا الطلب لم يعد بانتظار توقيعك');
    if (kind === 'employer') {
      // بيانات صاحب العمل في الميثاق
      const en = str(p.signerName, 120), eid = digits(p.signerIdNo);
      if (en.length < 2) fail('اكتب اسم صاحب العمل أو المنشأة', 'signerName');
      if (!/^\d{10}$/.test(eid)) fail('رقم الهوية أو السجل ١٠ أرقام', 'signerIdNo');
      r.employerName = en; r.employerIdNo = eid;
    }
    r[S.sig] = yield Files.put(S.folder, 'توقيع ' + S.label + ' - ' + r.name + ' - ' + r.regId + '.png', 'image/png', sigB64);
    r[S.at] = now(); r.updated = now();
    r.status = yield* nextStatusAfterSign(r);
    if (r.draftId) { yield Files.del(r.draftId); r.draftId = ''; }
    yield DB.update('regs', r);
  } finally { yield Lock.off(); }
  const prog = yield* getProgram(r.programId);
  if (r.status === STATUS.EMPLOYER) yield* sendSignerLink(r, prog, 'employer');
  const nextTxt = r.status === STATUS.PM ? 'وانتقل طلبك لمدير المشروع' : r.status === STATUS.EMPLOYER ? 'وباقي توقيع صاحب العمل' : 'وانتقل طلبك للمشرف للاعتماد';
  yield* mail(r.email, 'وقّع ' + S.label + ' على ميثاقك — ' + r.programName, 'وقّع ' + S.label,
    '<p>أهلا ' + h(firstName(r.name)) + '،</p><p>وقّع ' + S.label + ' على ميثاق تطوعك في <strong>' + h(r.programName) + '</strong>، ' + nextTxt + '.</p>',
    { text: 'متابعة التسجيل', url: yield* trackLink(r) });
  yield* mailAdmin('وقّع ' + S.label + ': ' + r.name + ' — ' + r.programName, 'وقّع ' + S.label + ' إلكترونيا', regSummaryHtml(r) + '<p>الحالة الآن: ' + h(r.status) + '.</p>');
  if (r.status === STATUS.PM && prog) yield* alertProjectManagers(prog, 'تسجيل جديد بانتظار موافقتك: ' + r.name);
  return {};
}
// الحالة بعد اكتمال توقيع طرف: ولي الأمر ← صاحب العمل ← مدير المشروع أو الاعتماد
function* nextStatusAfterSign(r) {
  if (r.guardianRequired === YES && !r.guardianSigId) return STATUS.GUARDIAN;
  if (r.employerRequired === YES && !r.employerSigId && !r.employerId) return STATUS.EMPLOYER;
  const prog = yield* getProgram(r.programId);
  return prog && prog.kind === 'project' ? STATUS.PM : STATUS.PENDING;
}
function* apiResendEmployer(p) {
  const r = yield* regByToken(p.token);
  const kind = r.status === STATUS.GUARDIAN ? 'guardian' : r.status === STATUS.EMPLOYER ? 'employer' : '';
  if (!kind) fail('لا يمكن الإرسال في هذه المرحلة');
  const S = SIGNERS[kind], k = 'wa_' + r.regId;
  if (yield Cache.get(k)) fail('انتظر دقيقة قبل إعادة الإرسال');
  const ph = digits(p.phone);
  if (ph) {
    if (!okPhone(ph)) fail('رقم الجوال غير صحيح');
    if (kind === 'guardian' && ph === r.phone) fail('جوال ولي الأمر يجب أن يختلف عن جوالك');
    r[S.phone] = ph; r[S.token] = yield* newToken();
  }
  if (!r[S.phone]) fail('اكتب جوال ' + S.label);
  if (!r[S.token]) r[S.token] = yield* newToken();
  r.updated = now();
  yield DB.update('regs', r);
  yield Cache.put(k, '1', 60);
  const ok = yield* sendSignerLink(r, (yield* getProgram(r.programId)) || { name: r.programName }, kind);
  const out = { waSent: ok };
  out[kind === 'guardian' ? 'guardianPhone' : 'employerPhone'] = maskPhone(r[S.phone]);
  return out;
}
function* signerLink(r, kind) { return ((yield* siteBase()) || '') + 'index.html#e=' + r[SIGNERS[kind].token]; }
function* employerLink(r) { return yield* signerLink(r, 'employer'); }
function* sendSignerLink(r, prog, kind) {
  const S = SIGNERS[kind];
  let ok = false;
  try {
    const res = yield* notify({ phone: r[S.phone] }, S.msg, [r.name, prog.name || r.programName, yield* signerLink(r, kind)], { noFallback: true, waOnly: true, forceWa: kind === 'guardian', ref: r.regId });
    ok = !!res.ok;
    if (!ok) throw new Error('الواتساب غير مفعّل أو النموذج غير معتمد');
  } catch (err) { yield Sys.log(String(err)); yield* notifyAdminError('تعذر إرسال واتساب ' + S.label + ' للتسجيل ' + r.regId, err); }
  r[S.wa] = (ok ? 'أُرسل ' : 'تعذر ') + now();
  if (yield DB.get('regs', r.regId)) yield DB.update('regs', r);
  return ok;
}
function* apiTestWhatsapp(p) {
  const to = digits(p.to);
  if (!okPhone(to)) fail('رقم الجوال غير صحيح');
  try { yield* sendWhatsapp(to, ['متطوع تجريبي', 'برنامج تجريبي', ((yield* siteBase()) || 'https://www.Gheras.sa/')]); }
  catch (err) { fail('تعذر الإرسال: ' + err.message); }
  return {};
}

function* apiResubmit(p) {
  yield* rememberSite(p.siteUrl);
  const r = yield* regByToken(p.token);
  if (r.status !== STATUS.CHANGES) fail('لا يمكن التعديل في هذه المرحلة');
  const prog = yield* getProgram(r.programId);
  if (!prog) fail('البرنامج غير موجود');
  const person = cleanPerson(p.person);
  if (person.nationalId !== r.nationalId) fail('لا يمكن تغيير رقم الهوية في التعديل');
  const prevFiles = J(r.files, {});
  const proof = yield* eligibility(p, person, !prevFiles.platformProof);
  yield* assertContact(person);
  if (p.govEmployee === 'نعم') yield* govCheck(person.nationalId, prog, r.roleId ? yield DB.get('roles', r.roleId) : null, r.regId, 'me');
  const minor = r.guardianRequired === YES;
  const emp = prog.employerSig && person.nationality !== 'سعودي' && !minor;
  const empPhone = digits(p.employerPhone) || r.employerPhone;
  if (emp && !r.employerSigId && !r.employerId && !okPhone(empPhone)) fail('اكتب جوال صاحب العمل');
  const answers = Object.assign(J(r.answers, {}), cleanAnswers(prog, p.answers));
  r.person = JSON.stringify(person); r.answers = JSON.stringify(answers); r.answersText = answersText(prog, answers);
  r.name = person.name; r.phone = person.phone; r.email = person.email; r.nationality = nationalityText(person);
  const rf = yield* saveQuestionFiles(prog, r, p.files, prevFiles);
  yield* upsertVolunteer(person, true);
  const proofId = yield* keepProof(person, proof, r.name + ' - ' + r.regId, true, p.govEmployee);
  if (proofId) rf.platformProof = proofId;
  r.files = JSON.stringify(rf);
  const sigB64 = String(p.signature || '').split(',').pop();
  if (sigB64) {
    if (r.signatureId) yield Files.del(r.signatureId);
    r.signatureId = yield Files.put('signatures', 'توقيع المتطوع - ' + r.regId + '.png', 'image/png', sigB64);
  }
  if (minor && p.guardianPhone) {
    const gp = digits(p.guardianPhone);
    if (!okPhone(gp)) fail('جوال ولي الأمر غير صحيح');
    if (gp === person.phone) fail('جوال ولي الأمر يجب أن يختلف عن جوالك');
    if (!r.guardianSigId && (gp !== r.guardianPhone || !r.guardianToken)) { r.guardianPhone = gp; r.guardianToken = yield* newToken(); }
  }
  if (minor && !r.guardianSigId && str(p.guardianName, 120)) r.guardianName = str(p.guardianName, 120);
  if (minor && !r.guardianSigId && (!okPhone(r.guardianPhone) || !r.guardianName)) fail('اكتب اسم ولي الأمر وجواله ليوقّع على ميثاقك');
  r.employerRequired = emp ? YES : NO;
  const needSig = emp && !r.employerSigId && !r.employerId;
  if (needSig && (empPhone !== r.employerPhone || !r.employerToken)) { r.employerPhone = empPhone; r.employerToken = yield* newToken(); }
  r.status = yield* nextStatusAfterSign(r);
  r.note = ''; r.updated = now();
  if (r.draftId) { yield Files.del(r.draftId); r.draftId = ''; }
  yield DB.update('regs', r);
  if (r.status === STATUS.GUARDIAN) yield* sendSignerLink(r, prog, 'guardian');
  else if (r.status === STATUS.EMPLOYER) yield* sendSignerLink(r, prog, 'employer');
  yield* mailAdmin('أعاد الإرسال بعد التعديل: ' + r.name + ' — ' + r.programName, 'أعاد المتطوع الإرسال', regSummaryHtml(r));
  if (r.status === STATUS.PM) yield* alertProjectManagers(prog, 'أعاد المتطوع الإرسال بعد التعديل: ' + r.name);
  return { status: r.status };
}

// ——— تحويل متطوع من التطوع العام إلى مشروع ———
// خياران للإدارة: رابط الدعوة (يختار المتطوع دوره بنفسه)، أو تسكين مباشر في دور (يراجع المتطوع الميثاق ويوقّع فقط)
function* generalRegFor(regId) {
  const r = yield DB.get('regs', str(regId, 40));
  if (!r) fail('التسجيل غير موجود');
  const prog = yield* getProgram(r.programId);
  if (!prog || prog.kind !== 'general') fail('التحويل لمشروع متاح لتسجيلات التطوع العام فقط');
  if (r.status === STATUS.REJECTED) fail('هذا التسجيل مرفوض');
  return r;
}
function* moveTargets(r) {
  const regs = yield DB.all('regs');
  const progs = (yield* allPrograms()).filter(function (x) { return x.kind === 'project' && x.projStatus === PROJECT.APPROVED && x.state === 'مفتوح'; });
  const out = [];
  for (let i = 0; i < progs.length; i++) {
    const g = progs[i];
    const already = regs.some(function (x) { return x.programId === g.id && x.nationalId === r.nationalId && x.status !== STATUS.REJECTED; });
    const roles = (yield* projectRoles(g.id)).map(function (rl) {
      const taken = regs.filter(function (x) { return x.roleId === rl.id && [STATUS.REJECTED, STATUS.ENDED].indexOf(x.status) < 0; }).length;
      return { id: rl.id, title: rl.title, kind: roleKind(rl), left: num(rl.count) ? Math.max(0, num(rl.count) - taken) : null, childContact: rl.childContact === YES };
    });
    out.push({ id: g.id, name: g.name, startDate: g.startDate || '', already: already, roles: roles });
  }
  return out;
}
function* apiMoveInfo(p) { const r = yield* generalRegFor(p.regId); return { projects: yield* moveTargets(r) }; }
function* apiMoveToProject(p) {
  yield* rememberSite(p.siteUrl);
  const r = yield* generalRegFor(p.regId);
  const prog = yield* getProgram(str(p.projectId, 40));
  if (!prog || prog.kind !== 'project' || prog.projStatus !== PROJECT.APPROVED || prog.state !== 'مفتوح') fail('المشروع غير متاح للتسجيل الآن');
  const person = J(r.person, {});
  if ((yield DB.find('regs', { nationalId: r.nationalId })).some(function (x) { return x.programId === prog.id && x.status !== STATUS.REJECTED; }))
    fail('المتطوع مسجل في هذا المشروع من قبل');
  if (prog.gender === 'رجال' && person.gender === 'أنثى') fail('هذا المشروع للرجال');
  if (prog.gender === 'نساء' && person.gender === 'ذكر') fail('هذا المشروع للنساء');
  if (p.mode === 'invite') {
    const link = yield* inviteLink(prog);
    yield* notify({ phone: r.phone, email: r.email, name: r.name }, 'volunteer_update', [firstName(r.name), prog.name,
      'رشحتك جمعية غراس للتطوع في هذا المشروع. افتح الرابط واختر دورك، وبياناتك تنسحب تلقائيا برقم هويتك', link], { ref: r.regId, link: link, linkText: 'اختر دورك' });
    yield* audit(p.who.name, 'دعوة لمشروع', r.regId, prog.name);
    return { mode: 'invite', link: link };
  }
  let reg, role;
  yield Lock.on();
  try {
    const regs = yield DB.all('regs');
    if (regs.some(function (x) { return x.programId === prog.id && x.nationalId === r.nationalId && x.status !== STATUS.REJECTED; })) fail('المتطوع مسجل في هذا المشروع من قبل');
    role = (yield DB.find('roles', { projectId: prog.id })).filter(function (x) { return x.id === p.roleId; })[0];
    if (!role) fail('اختر الدور');
    const taken = regs.filter(function (x) { return x.roleId === role.id && [STATUS.REJECTED, STATUS.ENDED].indexOf(x.status) < 0; }).length;
    if (num(role.count) && taken >= num(role.count)) fail('اكتمل العدد في هذا الدور، اختر دورا آخر');
    const vol = yield DB.get('volunteers', r.nationalId);
    if (vol && vol.govEmployee === YES) yield* govCheck(r.nationalId, prog, role, '', 'pm');
    const s = yield* settings();
    const age = ageOn(person.birthDate, today());
    const minor = age != null && age < s.minorAge;
    const emp = prog.employerSig && person.nationality !== 'سعودي' && !minor;
    const old = J(r.files, {});
    reg = Object.assign(blankRow('regs'), {
      regId: yield* nextRegId(), created: now(), updated: now(), status: STATUS.CHANGES,
      note: 'رشحتك الإدارة في «' + prog.name + '» بدور «' + role.title + '». راجع بياناتك والميثاق ووقّع لتأكيد مشاركتك' +
        (minor ? '، واكتب بيانات ولي أمرك ليوقّع' : emp ? '، واكتب جوال صاحب العمل ليوقّع' : ''),
      programId: prog.id, programName: prog.name, name: r.name, nationalId: r.nationalId, phone: r.phone, email: r.email,
      nationality: r.nationality, employerRequired: emp ? YES : NO, answersText: '', person: r.person, answers: '{}',
      files: JSON.stringify(old.platformProof ? { platformProof: old.platformProof } : {}), token: yield* newToken(),
      employerPhone: emp ? (r.employerPhone || '') : '', employerToken: '', roleId: role.id, roleTitle: role.title,
      guardianRequired: minor ? YES : NO, guardianName: '', guardianPhone: '', guardianToken: '', code: vol && vol.code ? vol.code : ''
    });
    yield DB.insert('regs', reg);
  } finally { yield Lock.off(); }
  const link = yield* trackLink(reg);
  yield* notify({ phone: reg.phone, email: reg.email, name: reg.name }, 'volunteer_update', [firstName(reg.name), prog.name,
    'رشحتك الإدارة بدور ' + role.title + '. افتح الرابط وراجع الميثاق ووقّع لتأكيد مشاركتك', link], { ref: reg.regId, link: link, linkText: 'راجع ووقّع' });
  yield* audit(p.who.name, 'تحويل لمشروع', reg.regId, prog.name + ' — ' + role.title + ' (من ' + r.regId + ')');
  yield Cache.del('config');
  return { mode: 'direct', regId: reg.regId, roleTitle: role.title };
}
route('moveInfo', apiMoveInfo, ['admin']);
route('moveToProject', apiMoveToProject, ['admin']);

function* apiResendLinks(p) {
  yield* rememberSite(p.siteUrl);
  const id = digits(p.nationalId), ph = digits(p.phone);
  const list = (yield DB.find('regs', { nationalId: id })).filter(function (r) { return r.phone === ph; });
  if (list.length) {
    let rows = '';
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      rows += '<tr><td style="padding:8px 0">' + h(r.programName) + '<br><small style="color:#6F6F6E">' + h(r.regId) + ' — ' + h(r.status) + '</small></td><td style="padding:8px 0;text-align:left"><a href="' + h(yield* trackLink(r)) + '" style="color:#1C437D">فتح</a></td></tr>';
    }
    yield* mail(list[0].email, 'روابط متابعة تسجيلاتك — تطوع غراس', 'روابط المتابعة',
      '<p>هذه روابط تسجيلاتك في تطوع غراس:</p><table style="width:100%;border-collapse:collapse">' + rows + '</table>');
  }
  return {};
}

// ===================== لوحة الإدارة (المرحلة الأولى) =====================
function* apiAdminLoad(p) {
  const regs = yield DB.all('regs');
  const stampId = yield KV.get('STAMP_ID');
  const w = yield* waConfig();
  const progs = yield* allPrograms();
  const sups = yield* activeSupervisors();
  return {
    programs: progs.map(function (x) { const o = publicProgram(x, regs); delete o.charterText; return o; }),
    supervisors: sups.map(function (s) { return { id: s.id, name: s.name, title: s.title, hasSignature: !!s.signatureId }; }),
    charters: (yield DB.all('charters')).filter(function (c) { return c.active !== NO; }).map(function (c) { return { id: c.id, name: c.name }; }),
    settings: { alertEmail: yield* alertEmail(), hasStamp: !!stampId, stamp: stampId ? yield* dataUrl(stampId) : '', hasUploader: !!(yield KV.get('UPLOADER_HASH')),
      wa: { phoneNumberId: w.phoneNumberId, template: w.template, lang: w.lang, url: w.url, hasKey: !!w.apiKey, ready: !!(w.apiKey && w.phoneNumberId) },
      phase2: yield* settings(), requestItems: requestPolicy(yield* settings()).items, templates: Object.keys(MSG).map(function (k) { return { key: k, cat: MSG[k].cat, text: MSG[k].text.slice(0, 90) }; }), env: ENV },
    regs: regs.reverse().map(lightReg)
  };
}

function* apiRegDetail(p) {
  const r = yield* regById(p.regId);
  yield* assertRegAccess(p.who, r);
  const prog = (yield* getProgram(r.programId)) || { name: r.programName, questions: [] };
  const files = J(r.files, {});
  const o = lightReg(r);
  Object.assign(o, { person: J(r.person, {}), answers: J(r.answers, {}), note: r.note, reason: r.reason,
    approvedBy: r.approvedBy, approvedAt: r.approvedAt, hasFinal: !!r.finalId, finalUrl: r.finalUrl,
    files: Object.keys(files).map(function (k) { return { key: k }; }), signature: r.signatureId ? yield* dataUrl(r.signatureId) : '',
    hasEmployerFile: !!r.employerId, employerPhone: r.employerPhone, employerSignedAt: r.employerSignedAt, waStatus: r.waStatus,
    employerLink: r.status === STATUS.EMPLOYER && r.employerToken ? yield* employerLink(r) : '',
    guardianName: r.guardianName, guardianPhone: r.guardianPhone, guardianSignedAt: r.guardianSignedAt, guardianWaStatus: r.guardianWaStatus,
    guardianLink: r.status === STATUS.GUARDIAN && r.guardianToken ? yield* signerLink(r, 'guardian') : '',
    pmBy: r.pmBy, pmAt: r.pmAt, sentAt: r.sentAt, platformStatus: r.platformStatus, code: r.code, roleId: r.roleId,
    age: ageOn(J(r.person, {}).birthDate, today()) });
  const vol = yield DB.get('volunteers', r.nationalId);
  o.govEmployee = vol && vol.govEmployee === YES;
  const out = { reg: o, program: publicProgram(prog, []) };
  if (r.roleId) { out.role = publicRole(yield DB.get('roles', r.roleId)); out.protection = yield* protectionStatus(r.nationalId); }
  return out;
}

function* apiAdminFile(p) {
  const r = yield* regById(p.regId);
  yield* assertRegAccess(p.who, r);
  if (p.kind === 'final') { if (!r.finalId) fail('لا توجد وثيقة معتمدة'); return yield* fileOut(r.finalId); }
  if (p.kind === 'draft') { yield* ensureDraft(r, yield* getProgram(r.programId)); return yield* fileOut(r.draftId); }
  if (p.kind === 'employer') { if (!r.employerId) fail('لم تُرفع وثيقة صاحب العمل'); return yield* fileOut(r.employerId); }
  const files = J(r.files, {});
  if (!files[p.kind]) fail('الملف غير موجود');
  return yield* fileOut(files[p.kind]);
}

function* apiCheckSupervisor(p) {
  const s = yield* checkSupervisor(p.supervisorId, p.code);
  const stampId = yield KV.get('STAMP_ID');
  if (!stampId) fail('لم يُرفع ختم الجمعية بعد، ارفعه من الإعدادات');
  return { name: s.name, title: s.title, signature: yield* dataUrl(s.signatureId), stamp: yield* dataUrl(stampId) };
}

function* apiApprove(p) {
  const s = yield* checkSupervisor(p.supervisorId, p.code);
  const r = yield* regById(p.regId);
  if (r.status !== STATUS.PENDING) fail('هذا التسجيل ليس بانتظار الاعتماد');
  if (r.employerRequired === YES && !r.employerSigId && !r.employerId) fail('لم يوقّع صاحب العمل بعد');
  if (r.guardianRequired === YES && !r.guardianSigId) fail('لم يوقّع ولي الأمر بعد');
  const prog = (yield* getProgram(r.programId)) || { name: r.programName, questions: [] };
  if (r.roleId) yield* assertProtection(r);
  const appr = { name: s.name, title: s.title, signatureId: s.signatureId, date: now() };
  if (r.employerId && !p.merged) {
    const charter = yield* buildPdf(r, prog, appr);
    const emp = yield Files.get(r.employerId);
    return { needMerge: true, charter: charter.b64, employer: { b64: emp.b64, mime: emp.mime, name: emp.name } };
  }
  const pdf = p.merged ? String(p.merged).split(',').pop() : (yield* buildPdf(r, prog, appr)).b64;
  let fresh;
  yield Lock.on();
  try {
    fresh = yield* regById(p.regId);
    if (fresh.status !== STATUS.PENDING) fail('اعتُمد هذا التسجيل أو تغيرت حالته قبل قليل');
    const name = 'ميثاق التطوع - ' + fresh.name + ' - ' + fresh.regId + '.pdf';
    fresh.finalId = yield Files.put('approved', name, 'application/pdf', pdf, prog.name || fresh.programName);
    fresh.status = STATUS.APPROVED; fresh.approvedBy = s.name + ' — ' + s.title; fresh.approvedAt = now(); fresh.updated = now();
    yield DB.update('regs', fresh);
  } finally { yield Lock.off(); }
  yield* mailVolunteerApproved(fresh, prog, { b64: pdf, mime: 'application/pdf', name: 'ميثاق التطوع - ' + fresh.regId + '.pdf' });
  if (prog.kind === 'project') yield* afterAssignmentApproved(fresh, prog);
  yield* audit(s.name, 'تعميد التسكين', fresh.regId, prog.name);
  return { status: STATUS.APPROVED };
}

function* apiRequestChanges(p) {
  const r = yield* regById(p.regId);
  yield* assertRegAccess(p.who, r);
  if ([STATUS.PENDING, STATUS.EMPLOYER, STATUS.GUARDIAN, STATUS.PM, STATUS.ASSIGNED].indexOf(r.status) < 0) fail('لا يمكن طلب تعديل في هذه المرحلة');
  const note = String(p.note || '').trim(); if (!note) fail('اكتب الملاحظة');
  r.status = STATUS.CHANGES; r.note = note.slice(0, 2000); r.updated = now();
  yield DB.update('regs', r);
  const link = yield* trackLink(r);
  yield* mail(r.email, 'مطلوب تعديل على تسجيلك — ' + r.programName, 'مطلوب تعديل',
    '<p>أهلا ' + h(firstName(r.name)) + '،</p><p>راجع فريق الجمعية تسجيلك في <strong>' + h(r.programName) + '</strong>، ويحتاج تعديلا بسيطا:</p>' +
    '<p style="background:#F4F6FA;border-right:4px solid #A9CF45;padding:12px 16px;border-radius:10px">' + h(r.note) + '</p>' +
    '<p>افتح الرابط، وعدّل المطلوب، ثم أعد الإرسال.</p>', { text: 'عدّل تسجيلك', url: link });
  yield* notify({ phone: r.phone }, 'volunteer_update', [firstName(r.name), r.programName, 'مطلوب تعديل: ' + r.note.slice(0, 200), link], { waOnly: true, ref: r.regId });
  return {};
}

function* apiReject(p) {
  const r = yield* regById(p.regId);
  yield* assertRegAccess(p.who, r);
  if (r.status === STATUS.APPROVED) fail('لا يمكن رفض تسجيل معتمد');
  const reason = String(p.reason || '').trim(); if (!reason) fail('اكتب السبب');
  r.status = STATUS.REJECTED; r.reason = reason.slice(0, 2000); r.updated = now();
  yield DB.update('regs', r);
  yield Cache.del('config');
  yield* mail(r.email, 'بخصوص تسجيلك في ' + r.programName, 'شكرا لاهتمامك',
    '<p>أهلا ' + h(firstName(r.name)) + '،</p><p>نشكرك على رغبتك في التطوع معنا في <strong>' + h(r.programName) + '</strong>. نعتذر عن عدم قبول التسجيل هذه المرة، للسبب التالي:</p>' +
    '<p style="background:#F4F6FA;border-right:4px solid #C4332B;padding:12px 16px;border-radius:10px">' + h(r.reason) + '</p><p>يسعدنا تسجيلك في فرص قادمة.</p>');
  return {};
}

// حفظ برنامج (المرحلة الأولى) أو مشروع (المرحلة الثانية، تكمله projects)
function* apiSaveProgram(p) {
  const x = p.program || {};
  let row = x.id ? yield DB.get('programs', x.id) : null;
  if (x.id && !row) fail('البرنامج غير موجود');
  const isGeneral = row && row.kind === 'general';
  const name = String(x.name || '').trim(); if (!name) fail('اكتب اسم البرنامج');
  const states = isGeneral ? ['مفتوح', 'مغلق'] : ['مفتوح', 'مغلق', 'مؤرشف'];
  const o = row || Object.assign(blankRow('programs'), { id: yield* newId('p'), kind: 'program', order: String(yield DB.count('programs')), created: now() });
  Object.assign(o, {
    name: name.slice(0, 120), desc: str(x.desc, 1500), state: states.indexOf(x.state) >= 0 ? x.state : 'مغلق',
    location: str(x.location, 300), startDate: str(x.startDate, 10), endDate: str(x.endDate, 10),
    days: (x.days || []).filter(function (d) { return DAYS.indexOf(d) >= 0; }).join('، '),
    timeFrom: str(x.timeFrom, 5), timeTo: str(x.timeTo, 5), hours: digits(x.hours).slice(0, 5), seats: digits(x.seats).slice(0, 5),
    gender: ['الكل', 'رجال', 'نساء'].indexOf(x.gender) >= 0 ? x.gender : 'الكل', employerSig: YES,
    extras: JSON.stringify((x.extras || []).filter(function (e) { return e && e.k; }).slice(0, 30).map(function (e) { return { k: str(e.k, 60), v: str(e.v, 1000) }; })),
    questions: JSON.stringify(yield* cleanQuestions(x.questions)),
    image: /^data:image\/(jpeg|png|webp);base64,/.test(x.image || '') && x.image.length < 49000 ? x.image : '',
    platform: JSON.stringify(cleanPlatform(x.platform)),
    updated: now()
  });
  yield* applyTemplate(o, p);
  if (row) yield DB.update('programs', o); else yield DB.insert('programs', o);
  yield Cache.del('config');
  return { id: o.id };
}
// ميثاق البرنامج من مكتبة المواثيق ('' = الافتراضي). رفع ملفات Word وروابط Google Docs لم يعد مدعوما.
function* applyTemplate(o, p) {
  if ((p.template && p.template.b64) || p.templateLink) fail('رفع ملف Word أو رابط Google Docs لم يعد مدعوما. اكتب الميثاق في «الإعدادات الرئيسية ← المواثيق» واختره هنا');
  const cid = p.charterId != null ? str(p.charterId, 40) : o.charterId;
  if (cid) {
    const c = yield DB.get('charters', cid);
    if (c && c.active !== NO) { o.charterId = c.id; o.templateId = ''; o.templateName = c.name; o.charterText = c.text; return; }
    if (p.charterId != null) fail('الميثاق غير موجود في المكتبة');
  }
  o.charterId = ''; o.templateId = ''; o.templateName = ''; o.charterText = '';
}

function cleanPlatform(x) {
  x = x || {};
  const t = ['mainField', 'subField', 'coordinator', 'coordinatorPhone', 'level', 'participation', 'publishDate', 'volunteerType', 'disability', 'disabilityTypes', 'languages', 'interview', 'supervisor', 'videoUrl'];
  const long = ['orgBenefits', 'tasks', 'extraReqs', 'volBenefits', 'support'];
  const n = ['hourValue', 'ageFrom', 'ageTo', 'waitlist'];
  const b = ['urgent', 'publishNow', 'remote', 'govPartner'];
  const o = {};
  t.forEach(function (k) { o[k] = str(x[k], 300); });
  long.forEach(function (k) { o[k] = str(x[k], 3000); });
  n.forEach(function (k) { o[k] = String(x[k] == null ? '' : x[k]).replace(/[^\d.]/g, '').slice(0, 8); });
  b.forEach(function (k) { o[k] = !!x[k]; });
  o.govPartner = false; // الموظف الحكومي يُقبل بحد ساعاته الشهري، ولا تُقسم الفرص بالشراكة الحكومية
  return o;
}
// حقول المنصة التي يكملها موظف المنصة من حسابه (لا تظهر لمدير المشروع)
const PL_OFFICER = ['mainField', 'subField', 'participation', 'publishNow', 'publishDate', 'orgBenefits', 'volBenefits', 'support', 'videoUrl'];
// مهام المتطوع في المنصة: تُولّد من الأدوار ومهامها
function tasksFromRoles(roles) {
  const rs = (roles || []).filter(function (r) { return r.title; });
  if (!rs.length) return '';
  const clean = function (t) { return String(t || '').replace(/^مثال:\s*/, '').replace(/\s+/g, ' ').trim().replace(/[.،]$/, ''); };
  if (rs.length === 1) return rs[0].title + ': ' + clean(rs[0].tasks) + '.';
  return 'يشارك المتطوع في أحد الأدوار التالية حسب تسكينه:\n' + rs.map(function (r) {
    return '- ' + r.title + (num(r.count) ? ' (' + toAr(num(r.count)) + ')' : '') + ': ' + (clean(r.tasks) || 'مهام الدور حسب توجيه مدير المشروع') + '.';
  }).join('\n');
}
// موظف المنصة يكمل حقوله من بيانات المنصة
function* apiPlatformSave(p) {
  need(p.who, ['platform']);
  const row = yield DB.get('programs', str(p.id, 40));
  if (!row || row.kind === 'general') fail('البرنامج غير موجود');
  const cur = J(row.platform, {}), x = cleanPlatform(Object.assign({}, cur, p.platform || {}));
  PL_OFFICER.forEach(function (k) { cur[k] = x[k]; });
  if (!cur.publishNow && cur.publishDate && !/^\d{4}-\d{2}-\d{2}$/.test(cur.publishDate)) fail('تاريخ النشر غير صحيح');
  row.platform = JSON.stringify(cur); row.updated = now();
  yield DB.update('programs', row);
  yield Cache.del('config');
  yield* audit(p.who.name, 'بيانات منصة العمل التطوعي', row.id, row.name);
  return { platform: cur };
}
// مرفقات طلب التنفيذ: الترخيص (وتاريخ انتهائه)، والموافقات، ومصفوفة المسؤوليات، واتفاقيات الشراكة
const PROJECT_FILES = { license: 'ترخيص المركز الوطني', approvals: 'موافقة', raci: 'مصفوفة المسؤوليات', partnership: 'اتفاقية شراكة' };
function* apiProjectFile(p) {
  const prog = yield* projectFor(p.who, p.projectId, 'manage');
  const kind = PROJECT_FILES[p.kind] ? p.kind : fail('نوع المرفق غير معروف');
  const st = prog.projStatus || PROJECT.DRAFT;
  // الترخيص يُرفع حتى بعد طلب التنفيذ (لا يُعمّد المشروع بدونه)، والباقي أثناء التعديل
  if (st === PROJECT.CLOSED || (kind !== 'license' && !canEditProject(p.who, prog))) fail('لا يعدّل المشروع الآن');
  const row = yield DB.get('programs', prog.id), req = J(row.request, {});
  const files = req.files = req.files || {};
  const multi = kind === 'approvals' || kind === 'partnership';
  if (p.remove) {
    const id = str(p.remove, 80);
    if (multi) files[kind] = (files[kind] || []).filter(function (f) { return f.id !== id; });
    else if (files[kind] && files[kind].id === id) delete files[kind];
    yield Files.del(id);
  }
  if (p.file && p.file.b64) {
    const label = str(p.label, 120) || PROJECT_FILES[kind];
    const id = yield* saveUpload(p.file, 'projects', label + ' - ' + row.name, row.name);
    const meta = { id: id, name: label, file: str(p.file.name, 160), at: now() };
    if (multi) { files[kind] = (files[kind] || []).concat([meta]).slice(-20); }
    else { if (files[kind]) yield Files.del(files[kind].id); files[kind] = meta; }
  }
  if (kind === 'license' && 'expiry' in p) {
    const d = str(p.expiry, 10);
    if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) fail('تاريخ انتهاء الترخيص غير صحيح');
    req.licenseExpiry = d;
  }
  row.request = JSON.stringify(req); row.updated = now();
  yield DB.update('programs', row);
  yield* audit(p.who.name, 'مرفق طلب التنفيذ', row.id, PROJECT_FILES[kind] + (p.remove ? ' (حذف)' : ''));
  const q = cleanRequest(req, req);
  return { files: q.files, licenseExpiry: q.licenseExpiry, license: { state: licenseState(q), warning: licenseWarning(q) } };
}
function* apiProjectFileGet(p) {
  const prog = yield* projectFor(p.who, p.projectId, 'view');
  const f = (prog.request || {}).files || {}, id = str(p.id, 80);
  const all = [].concat(f.license || [], f.approvals || [], f.raci || [], f.partnership || []);
  const meta = all.filter(function (x) { return x && x.id === id; })[0];
  if (!meta) fail('المرفق غير موجود');
  return yield* fileOut(id, meta.name + ' - ' + prog.name);
}
function* apiPlatformLoad() {
  const vols = {};
  (yield DB.all('volunteers')).forEach(function (v) { vols[v.nationalId] = v; });
  const all = yield DB.all('regs');
  const regs = all.filter(function (r) { return r.status === STATUS.APPROVED || r.status === STATUS.ENDED; }).map(function (r) {
    const per = Object.assign({}, vols[r.nationalId] || {}, J(r.person, {}));
    return { regId: r.regId, programId: r.programId, approvedAt: r.approvedAt, person: per, roleTitle: r.roleTitle, platformStatus: r.platformStatus || '', platformUpdated: r.platformUpdated || '' };
  });
  const programs = (yield* allPrograms()).filter(function (p) { return p.kind !== 'general'; }).map(function (p) {
    const o = publicProgram(p, all); delete o.charterText; delete o.questions; return o;
  });
  return { programs: programs, regs: regs };
}

function* apiPreviewTemplate(p) {
  const prog = yield* getProgram(p.programId); if (!prog) fail('البرنامج غير موجود');
  const s = (yield* activeSupervisors()).filter(function (x) { return x.signatureId; })[0];
  const fake = { regId: 'GV-0000', created: now(), employerRequired: prog.employerSig ? YES : NO,
    person: JSON.stringify({ name: 'اسم المتطوع التجريبي', nationalId: '2000000000', nationality: 'غير سعودي', nationalityName: 'مصري',
      gender: 'ذكر', birthDate: '1995-01-01', phone: '0500000000', email: 'test@example.com', city: 'الرياض', district: 'السويدي',
      qualification: 'بكالوريوس', major: 'تربية', employer: 'جهة العمل', jobTitle: 'معلم' }) };
  if (prog.kind === 'project') { const roles = yield DB.find('roles', { projectId: prog.id }); if (roles[0]) { fake.roleId = roles[0].id; fake.roleTitle = roles[0].title; } }
  const pdf = yield* buildPdf(fake, prog, { name: s ? s.name : 'اسم المشرف', title: s ? s.title : 'صفة المشرف', signatureId: s ? s.signatureId : '', date: now() });
  return { b64: pdf.b64, mime: 'application/pdf', name: 'معاينة الميثاق - ' + prog.name + '.pdf' };
}

function* apiSaveSupervisor(p) {
  const x = p.supervisor || {};
  let o = x.id ? yield DB.get('supervisors', x.id) : null;
  const isNew = !o;
  const name = str(x.name, 80), title = str(x.title, 80);
  if (!name || !title) fail('اكتب الاسم والصفة');
  if (!o) {
    if (!x.code || String(x.code).length < 4) fail('رمز الاعتماد ٤ خانات على الأقل');
    if (!x.signature) fail('ارفع صورة التوقيع');
    o = Object.assign(blankRow('supervisors'), { id: yield* newId('s'), active: YES });
  }
  o.name = name; o.title = title; o.updated = now();
  if (x.code) { if (String(x.code).length < 4) fail('رمز الاعتماد ٤ خانات على الأقل'); o.codeHash = yield* hash('sup|' + o.id + '|' + x.code); }
  if (x.signature) {
    if (o.signatureId) yield Files.del(o.signatureId);
    o.signatureId = yield Files.put('signatures', 'توقيع المشرف - ' + name + '.png', 'image/png', String(x.signature).split(',').pop());
  }
  if (isNew) yield DB.insert('supervisors', o); else yield DB.update('supervisors', o);
  return {};
}
function* apiRemoveSupervisor(p) {
  const o = yield DB.get('supervisors', p.id);
  if (!o) fail('المشرف غير موجود');
  o.active = NO; o.updated = now(); yield DB.update('supervisors', o);
  return {};
}

function* apiSaveSettings(p) {
  if (p.alertEmail != null) {
    const em = String(p.alertEmail).trim();
    if (em && !okEmail(em)) fail('البريد غير صحيح');
    yield KV.set('ALERT_EMAIL', em || CONFIG.ALERT_EMAIL);
  }
  if (p.stamp) {
    const old = yield KV.get('STAMP_ID');
    yield KV.set('STAMP_ID', yield Files.put('signatures', 'ختم الجمعية.png', 'image/png', String(p.stamp).split(',').pop()));
    if (old) yield Files.del(old);
  }
  if (p.uploaderCode) {
    if (String(p.uploaderCode).length < 6) fail('رمز موظف المنصة ٦ خانات على الأقل');
    const hc = yield* hash(String(p.uploaderCode));
    if (hc === (yield KV.get('ADMIN_HASH'))) fail('رمز موظف المنصة لازم يختلف عن رمز الإدارة');
    yield KV.set('UPLOADER_HASH', hc);
  }
  if (p.wa) {
    const w = p.wa;
    yield KV.set('WA_PHONE_ID', str(w.phoneNumberId, 60).replace(/\s/g, ''));
    yield KV.set('WA_TEMPLATE', str(w.template, 120) || CONFIG.WA_TEMPLATE);
    yield KV.set('WA_LANG', str(w.lang, 12) || CONFIG.WA_LANG);
    const u = str(w.url, 300);
    if (u && !/^https:\/\/[^\s"'<>]+$/.test(u)) fail('عنوان الإرسال غير صحيح');
    yield KV.set('WA_URL', u);
    if (w.apiKey) yield KV.set('WA_KEY', str(w.apiKey, 400));
  }
  if (p.newAdminCode) {
    if (String(p.newAdminCode).length < 6) fail('رمز الدخول ٦ خانات على الأقل');
    yield KV.set('ADMIN_HASH', yield* hash(String(p.newAdminCode)));
  }
  if (p.phase2) yield KV.set('SETTINGS', JSON.stringify(cleanSettings(p.phase2, yield* settings())));
  return {};
}

function* apiAdminVolunteers() {
  const progs = {};
  (yield* allPrograms()).forEach(function (p) { progs[p.id] = p; });
  const vols = yield DB.all('volunteers');
  const regs = (yield DB.all('regs')).map(function (r) {
    const p = progs[r.programId] || {};
    return { regId: r.regId, nationalId: r.nationalId, programName: r.programName, status: r.status, hours: p.hours || '',
      startDate: p.startDate || '', endDate: p.endDate || '', created: r.created, approvedAt: r.approvedAt, person: J(r.person, {}), roleTitle: r.roleTitle };
  });
  const credited = yield* creditedHoursByVolunteer();
  return { volunteers: vols, regs: regs, credited: credited };
}
function* apiDeleteVolunteer(p) {
  const id = digits(p.nationalId);
  yield Lock.on();
  try {
    const o = yield DB.get('volunteers', id);
    if (!o) fail('المتطوع غير موجود');
    yield DB.remove('volunteers', id);
    yield* audit('الإدارة', 'حذف متطوع من السجل', id, o.name);
  } finally { yield Lock.off(); }
  return {};
}
function* apiImportVolunteers(p) {
  const rows = (p.rows || []).slice(0, 5000);
  yield Lock.on();
  try {
    const all = yield DB.all('volunteers'), idx = {};
    all.forEach(function (o) { idx[o.nationalId] = o; });
    let added = 0, updated = 0;
    const dirty = [];
    rows.forEach(function (x) {
      const q = cleanImported(x); if (!q) return;
      const o = idx[q.nationalId];
      if (o) {
        Object.keys(q).forEach(function (k) { if (q[k]) o[k] = q[k]; });
        o.updated = now(); if (dirty.indexOf(o) < 0) dirty.push(o); updated++;
      } else {
        const n = Object.assign(blankRow('volunteers'), q, { source: 'ملف', created: now(), updated: now() });
        idx[q.nationalId] = n; dirty.push(n); added++;
      }
    });
    yield DB.save('volunteers', dirty);
    return { added: added, updated: updated };
  } finally { yield Lock.off(); }
}
function cleanImported(x) {
  x = x || {};
  const q = {};
  PERSON_FIELDS.forEach(function (f) { q[f[0]] = str(x[f[0]], 150); });
  q.nationalityName = str(x.nationalityName, 60);
  q.nationalId = digits(q.nationalId);
  if (!okId(q.nationalId) || !q.name) return null;
  if (['سعودي', 'غير سعودي'].indexOf(q.nationality) < 0) q.nationality = q.nationalId[0] === '1' ? 'سعودي' : 'غير سعودي';
  if (['ذكر', 'أنثى'].indexOf(q.gender) < 0) q.gender = '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(q.birthDate)) q.birthDate = '';
  q.phone = digits(q.phone); if (!okPhone(q.phone)) q.phone = '';
  q.email = q.email.toLowerCase(); if (!okEmail(q.email)) q.email = '';
  if (x.code) q.code = str(x.code, 40);
  return q;
}

// ===================== الميثاق والوثائق =====================
function* ensureDraft(r, prog) {
  if (r.draftId && (yield Files.get(r.draftId))) return;
  r.draftId = '';
  prog = prog || { name: r.programName, questions: [] };
  const pdf = yield* buildPdf(r, prog, null);
  r.draftId = yield Files.put('drafts', 'الميثاق بتوقيع المتطوع - ' + r.name + ' - ' + r.regId + '.pdf', 'application/pdf', pdf.b64);
  if (yield DB.get('regs', r.regId)) yield DB.update('regs', r);
}
// يولّد PDF من القالب: البيانات مكان {الأماكن} والصور مكان {توقيع_المتطوع} {توقيع_صاحب_العمل} {توقيع_ولي_الأمر} {الختم} {توقيع_المشرف}
function* buildPdf(r, prog, appr) {
  const person = J(r.person, {});
  const role = r.roleId ? yield DB.get('roles', r.roleId) : null;
  prog = yield* withManager(Object.assign({}, prog));
  const stampId = yield KV.get('STAMP_ID');
  const job = {
    name: 'ميثاق التطوع - ' + (r.regId || ''),
    text: prog.charterText || (yield* defaultText()) || '',
    map: Object.assign(placeholderMap(person, prog, r, appr, role), yield* charterVars(prog), programExtras(prog)),
    images: {
      'توقيع_المتطوع': [r.signatureId || '', 150, 70],
      'توقيع_صاحب_العمل': [r.employerSigId || '', 150, 70],
      'توقيع_ولي_الأمر': [r.guardianSigId || '', 150, 70],
      'الختم': [appr && stampId ? stampId : '', 105, 105],
      'توقيع_المشرف': [appr && appr.signatureId ? appr.signatureId : '', 150, 70]
    },
    // قالب قديم بلا مكان للتوقيع: يضاف في آخر الميثاق
    append: []
  };
  if (r.employerSigId) job.append.push({ key: 'توقيع_صاحب_العمل', text: 'توقيع صاحب العمل (إلكترونيا ' + fmtDate(String(r.employerSignedAt || '').slice(0, 10)) + '): {توقيع_صاحب_العمل}' });
  if (r.guardianSigId) job.append.push({ key: 'توقيع_ولي_الأمر', text: 'موافقة ولي الأمر ' + (r.guardianName || '') + ' (إلكترونيا ' + fmtDate(String(r.guardianSignedAt || '').slice(0, 10)) + '): {توقيع_ولي_الأمر}' });
  if (role) job.append.push({ key: 'الدور', text: 'الدور: {الدور} — المهام: {مهام_الدور} — الساعات: {ساعات_الدور} — النقل: {تكلفة_النقل} — الإعاشة: {تكلفة_الإعاشة} — التعامل المباشر مع الأطفال: {التعامل_مع_الأطفال}' });
  return yield Docs.render(job);
}
function placeholderMap(person, prog, r, appr, role) {
  const m = {};
  PERSON_FIELDS.forEach(function (f) {
    m[f[2]] = f[0] === 'nationality' ? nationalityText(person) : f[0] === 'birthDate' ? fmtDate(person.birthDate) : (person[f[0]] || '');
  });
  m['البرنامج'] = prog.name || '';
  m['المكان'] = prog.location || '';
  m['تاريخ_البداية'] = fmtDate(prog.startDate);
  m['تاريخ_النهاية'] = fmtDate(prog.endDate);
  m['الأيام'] = (prog.days || []).join('، ');
  m['الوقت'] = programTime(prog);
  m['الساعات'] = prog.hours ? toAr(prog.hours) : '';
  m['رقم_التسجيل'] = r.regId || '';
  m['تاريخ_التسجيل'] = fmtDate(r.created || now());
  m['التاريخ'] = fmtDate(today());
  m['اسم_المشرف'] = appr ? appr.name : '';
  m['صفة_المشرف'] = appr ? appr.title : '';
  m['تاريخ_الاعتماد'] = appr ? fmtDate(appr.date || today()) : '';
  m['ولي_الأمر'] = r.guardianName || '';
  m['كود_المتطوع'] = r.code || '';
  if (role) {
    m['الدور'] = role.title || '';
    m['مهام_الدور'] = role.tasks || '';
    m['ساعات_الدور'] = role.hours ? toAr(role.hours) + ' ساعة' : '';
    m['تكلفة_النقل'] = money(role.transport) + (num(role.transport) ? costBasisText(role.costBasis) : '');
    m['تكلفة_الإعاشة'] = money(role.meal) + (num(role.meal) ? costBasisText(role.costBasis) : '');
    m['التعامل_مع_الأطفال'] = role.childContact === YES ? 'نعم' : 'لا';
    m['أجر_الساعة'] = num(role.hourRate) ? money(role.hourRate) : '—';
    m['ساعات_الأيام'] = scheduleText(J(prog.scheduleRaw || '', null) || prog.schedule || []);
  }
  // نموذج الميثاق المعتمد
  const kind = roleKind(role);
  m['نوع_الفرصة'] = kind;
  m['إداري'] = kind === 'إداري' ? 'نعم' : '';
  m['ميداني'] = kind === 'ميداني' ? 'نعم' : '';
  m['غير_سعودي'] = person.nationality && person.nationality !== 'سعودي' ? 'نعم' : '';
  m['صاحب_العمل_مطلوب'] = r.employerRequired === YES ? 'نعم' : '';
  m['مدير_المشروع'] = prog.managerName || '';
  m['فترة_العمل'] = workPeriod(prog);
  const wk = role && prog.kind === 'project' ? roleWeekHours(prog, role) : prog.kind !== 'project' ? programWeekHours(prog) : 0;
  m['ساعات_الأسبوع'] = wk ? toAr(round2(wk)) : '';
  m['تكاليف_النقل_والإعاشة'] = role ? roleCostText(role) : '';
  m['تاريخ_البداية_هجري'] = fmtHijri(prog.startDate);
  m['تاريخ_التسجيل_هجري'] = fmtHijri(String(r.created || now()).slice(0, 10));
  m['تاريخ_الاعتماد_هجري'] = appr ? fmtHijri(String(appr.date || today()).slice(0, 10)) : '';
  m['التاريخ_هجري'] = fmtHijri(today());
  m['اسم_صاحب_العمل'] = r.employerName || '';
  m['هوية_صاحب_العمل'] = r.employerIdNo || '';
  m['جوال_صاحب_العمل'] = r.employerPhone || '';
  m['تاريخ_توقيع_صاحب_العمل'] = r.employerSignedAt ? fmtDate(String(r.employerSignedAt).slice(0, 10)) : '';
  m['جوال_ولي_الأمر'] = r.guardianPhone || '';
  m['تاريخ_توقيع_ولي_الأمر'] = r.guardianSignedAt ? fmtDate(String(r.guardianSignedAt).slice(0, 10)) : '';
  Object.assign(m, programExtras(prog));
  return m;
}
// اسم مدير المشروع (المشرف في الميثاق)
function* withManager(prog) {
  if (!prog || prog.managerName != null) return prog;
  const st = prog.managerId ? yield DB.get('staff', prog.managerId) : null;
  prog.managerName = st ? st.name : '';
  return prog;
}
function programExtras(prog) {
  const m = {};
  (prog.extras || []).forEach(function (x) { if (x && x.k) m[String(x.k).trim().replace(/\s+/g, '_')] = x.v || ''; });
  return m;
}
// قيم متغيرات الميثاق (من مكتبة المواثيق): ميثاق البرنامج، وإلا الافتراضي
function* charterVars(prog) {
  let c = prog && prog.charterId ? yield DB.get('charters', prog.charterId) : null;
  if (!c || c.active === NO) { const dc = yield KV.get('DEFAULT_CHARTER'); c = dc && !(prog && prog.templateId) ? yield DB.get('charters', dc) : null; }
  return c ? J(c.vars, {}) : {};
}
function money(v) { const n = num(v); return n ? toAr(round2(n)) + ' ريال' : '—'; }
function costBasisText(b) { return { day: ' عن كل يوم حضور', hour: ' عن كل ساعة', month: ' شهريا', program: ' للبرنامج كاملا' }[b] || ''; }

function* defaultText() {
  const dc = yield KV.get('DEFAULT_CHARTER');
  if (dc) { const c = yield DB.get('charters', dc); if (c && c.active !== NO && c.text) return c.text; }
  const v = yield Cache.get('default_text');
  if (v) return v;
  let t = '';
  try { t = yield Docs.builtinText(); } catch (e) { yield Sys.log(String(e)); }
  try { if (t) yield Cache.put('default_text', t, 3600); } catch (e) {}
  return t;
}

// ===================== الإيميلات =====================
function* mailVolunteerReceived(r, prog) {
  const waits = {};
  waits[STATUS.EMPLOYER] = '<p><strong>باقي خطوة وحدة:</strong> أرسلنا رابط التوقيع لصاحب العمل على الواتساب. يفتحه ويقرأ الميثاق ويوقّع من جواله، وأول ما يوقّع يوصل طلبك للمشرف للاعتماد.</p>';
  waits[STATUS.GUARDIAN] = '<p><strong>باقي خطوة وحدة:</strong> أرسلنا رابط الموافقة والتوقيع لولي أمرك على الواتساب. أول ما يوقّع يوصل طلبك لمدير المشروع.</p>';
  waits[STATUS.PM] = '<p>تسجيلك الآن عند مدير المشروع للموافقة والتسكين، ثم تعتمده الإدارة وتوصلك الوثيقة المعتمدة على هذا البريد.</p>';
  const body = '<p>أهلا ' + h(firstName(r.name)) + '،</p><p>وصلنا تسجيلك في <strong>' + h(prog.name) + '</strong>' + (r.roleTitle ? ' (دور: ' + h(r.roleTitle) + ')' : '') + '، ورقم تسجيلك <strong dir="ltr">' + h(r.regId) + '</strong>.</p>' +
    (waits[r.status] || '<p>تسجيلك الآن عند فريق الجمعية للمراجعة والاعتماد، وتوصلك الوثيقة المعتمدة على هذا البريد.</p>') +
    '<p style="color:#6F6F6E;font-size:13px">احتفظ بهذا الإيميل؛ الرابط خاص بك ويفتح تسجيلك من أي جهاز.</p>';
  const title = r.status === STATUS.EMPLOYER ? 'خطوة أخيرة: توقيع صاحب العمل' : r.status === STATUS.GUARDIAN ? 'خطوة أخيرة: توقيع ولي الأمر' : 'وصل تسجيلك';
  yield* mail(r.email, 'وصل تسجيلك في ' + prog.name + ' — تطوع غراس', title, body, { text: 'متابعة التسجيل', url: yield* trackLink(r) });
}
function* mailVolunteerApproved(r, prog, pdf) {
  yield* mail(r.email, 'اعتُمد تسجيلك في ' + prog.name + ' — تطوع غراس', 'مبروك، اعتُمد تسجيلك',
    '<p>أهلا ' + h(firstName(r.name)) + '،</p><p>اعتمدت الجمعية تسجيلك في <strong>' + h(prog.name) + '</strong>' + (r.roleTitle ? ' بدور <strong>' + h(r.roleTitle) + '</strong>' : '') + '. أرفقنا لك ميثاق التطوع موقعا ومختوما من جميع الأطراف.</p>' +
    (prog.startDate ? '<p>يبدأ البرنامج في ' + fmtDate(prog.startDate) + (prog.location ? ' — ' + h(prog.location) : '') + '.</p>' : '') +
    (prog.kind === 'project' ? '<p>من رابط المتابعة تحضّر بنفسك في موعدك، وتشوف ساعاتك المعتمدة في أي وقت.</p>' : '') +
    '<p>نتطلع لأثرك معنا.</p>', { text: 'متابعة التسجيل', url: yield* trackLink(r) }, [pdf]);
}
function regSummaryHtml(r) {
  const row = function (k, v) { return v ? '<tr><td style="padding:4px 0;color:#6F6F6E;width:130px">' + k + '</td><td style="padding:4px 0">' + h(v) + '</td></tr>' : ''; };
  return '<table style="width:100%;border-collapse:collapse;margin:0 0 12px">' + row('الاسم', r.name) + row('البرنامج', r.programName) + row('الدور', r.roleTitle) +
    row('رقم التسجيل', r.regId) + row('الجنسية', r.nationality) + row('الجوال', r.phone) + row('البريد', r.email) + row('الحالة', r.status) + '</table>';
}

// ===================== أدوات البيانات =====================
function* allPrograms() { return (yield DB.all('programs')).map(programFromRow); }
function* getProgram(id) { const o = id ? yield DB.get('programs', id) : null; return o ? programFromRow(o) : null; }
function programFromRow(o) {
  return {
    id: o.id, order: Number(o.order) || 0, state: o.state || 'مغلق', kind: o.kind || 'program', name: o.name, desc: o.desc,
    location: o.location, startDate: o.startDate, endDate: o.endDate,
    days: o.days ? o.days.split('،').map(function (s) { return s.trim(); }).filter(function (s) { return s; }) : [],
    timeFrom: o.timeFrom, timeTo: o.timeTo, hours: o.hours, seats: o.seats, gender: o.gender || 'الكل',
    // توقيع صاحب العمل لغير السعوديين إلزامي في كل البرامج والمشاريع
    employerSig: true, extras: J(o.extras, []), questions: J(o.questions, []),
    templateId: o.templateId, templateName: o.templateName, charterText: o.charterText, image: o.image, platform: J(o.platform, {}),
    managerId: o.managerId || '', deputyId: o.deputyId || '', projStatus: o.projStatus || '', gherasProgram: o.gherasProgram || '',
    size: o.size || '', schedule: J(o.schedule, []), geo: J(o.geo, null), midCheck: o.midCheck === YES, inviteCode: o.inviteCode || '',
    submittedAt: o.submittedAt || '', projApprovedAt: o.projApprovedAt || '', projApprovedBy: o.projApprovedBy || '', returnNote: o.returnNote || '',
    clonedFrom: o.clonedFrom || '', createdBy: o.createdBy || '', created: o.created || '', charterId: o.charterId || '',
    audience: J(o.audience, []), request: J(o.request, {})
  };
}
function publicProgram(p, regs) {
  const used = regs.filter(function (r) { return r.programId === p.id && r.status !== STATUS.REJECTED; }).length;
  const o = Object.assign({}, p);
  delete o.templateId; delete o.inviteCode; delete o.request; // طلب التنفيذ داخلي: يُرسل في صفحة المشروع فقط
  o.used = used;
  o.seatsLeft = p.seats ? Math.max(0, Number(p.seats) - used) : null;
  o.workPeriod = workPeriod(p);
  if (p.kind !== 'project') o.weekHours = round2(programWeekHours(p));
  return o;
}
function lightReg(r) {
  return { regId: r.regId, created: r.created, status: r.status, programId: r.programId, programName: r.programName, name: r.name,
    nationalId: r.nationalId, phone: r.phone, nationality: r.nationality, saudi: r.nationality === 'سعودي',
    employerRequired: r.employerRequired === YES, hasEmployer: !!(r.employerId || r.employerSigId), updated: r.updated,
    roleTitle: r.roleTitle || '', guardianRequired: r.guardianRequired === YES, platformStatus: r.platformStatus || '' };
}
function* regByToken(t) {
  t = String(t || '');
  if (!/^[a-f0-9]{32,}$/.test(t)) fail('الرابط غير صحيح');
  const r = yield DB.one('regs', { token: t });
  if (!r) fail('الرابط غير صحيح أو منتهي');
  return r;
}
function* regById(id) { const r = yield DB.get('regs', id); if (!r) fail('التسجيل غير موجود'); return r; }
function* activeSupervisors() { return (yield DB.all('supervisors')).filter(function (s) { return s.active !== NO; }); }
function* checkSupervisor(id, code) {
  yield* throttle('sup');
  const s = yield DB.get('supervisors', id);
  if (!s || s.active === NO || !code || s.codeHash !== (yield* hash('sup|' + s.id + '|' + code))) { yield* failed('sup'); fail('رمز الاعتماد غير صحيح'); }
  if (!s.signatureId) fail('لم يُرفع توقيع هذا المشرف، ارفعه من صفحة المشرفين');
  return s;
}
function* throttle(k) { const n = Number((yield Cache.get('fail_' + k)) || 0); if (n >= 15) fail('محاولات كثيرة خاطئة، حاول بعد ١٠ دقائق'); }
function* failed(k) { const n = Number((yield Cache.get('fail_' + k)) || 0) + 1; yield Cache.put('fail_' + k, String(n), 600); }

function cleanPerson(x) {
  x = x || {};
  const p = {};
  PERSON_FIELDS.forEach(function (f) { p[f[0]] = str(x[f[0]], 150); });
  p.nationalityName = str(x.nationalityName, 60);
  p.nationalId = digits(p.nationalId); p.phone = digits(p.phone);
  p.email = p.email.toLowerCase();
  if (!okId(p.nationalId)) fail('رقم الهوية أو الإقامة غير صحيح');
  if (!okPhone(p.phone)) fail('رقم الجوال غير صحيح');
  if (!okEmail(p.email)) fail('البريد الإلكتروني غير صحيح');
  if (p.name.split(/\s+/).filter(function (s) { return s; }).length < 3) fail('اكتب الاسم كاملا');
  if (['سعودي', 'غير سعودي'].indexOf(p.nationality) < 0) fail('اختر الجنسية');
  if (p.nationality === 'سعودي' && p.nationalId[0] !== '1') fail('رقم الهوية الوطنية يبدأ بـ ١');
  if (p.nationality === 'غير سعودي' && p.nationalId[0] !== '2') fail('رقم الإقامة يبدأ بـ ٢');
  if (['ذكر', 'أنثى'].indexOf(p.gender) < 0) fail('اختر الجنس');
  if (p.nationality === 'سعودي') p.nationalityName = '';
  return p;
}
function* cleanQuestions(list) {
  const types = ['text', 'long', 'number', 'choice', 'multi', 'yesno', 'date', 'file'];
  const out = [];
  const src = (list || []).filter(function (q) { return q && q.label; }).slice(0, 40);
  for (let i = 0; i < src.length; i++) {
    const q = src[i];
    out.push({ id: /^[\w-]{1,30}$/.test(q.id || '') ? q.id : 'q' + (yield Sys.uuid()).slice(0, 6), label: str(q.label, 200),
      type: types.indexOf(q.type) >= 0 ? q.type : 'text', required: !!q.required,
      options: (q.options || []).map(function (o) { return str(o, 120); }).filter(function (o) { return o; }).slice(0, 40) });
  }
  return out;
}
function cleanAnswers(prog, a) {
  a = a || {};
  const out = {};
  (prog.questions || []).forEach(function (q) {
    let v = a[q.id];
    if (q.type === 'multi') v = (Array.isArray(v) ? v : []).map(function (x) { return str(x, 120); }).filter(function (x) { return q.options.indexOf(x) >= 0; });
    else v = str(v, 3000);
    if (q.id === 'q_hours' && v) { const n = Number(digits(v)); if (!(n >= 1 && n <= 8)) fail('عدد الساعات في يوم التطوع من ١ إلى ٨'); v = String(n); }
    out[q.id] = v;
  });
  return out;
}
function answersText(prog, a) {
  return (prog.questions || []).map(function (q) {
    const v = a[q.id]; const t = Array.isArray(v) ? v.join('، ') : (v || '—');
    return q.label + ': ' + t;
  }).join('\n');
}
function* saveQuestionFiles(prog, r, files, prev) {
  const out = Object.assign({}, prev || {});
  const qs = (prog.questions || []).filter(function (q) { return q.type === 'file'; });
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i], f = files && files[q.id];
    if (f && f.b64) {
      if (out[q.id]) yield Files.del(out[q.id]);
      out[q.id] = yield* saveUpload(f, 'attachments', q.label + ' - ' + r.name + ' - ' + r.regId, prog.name);
    }
  }
  return out;
}
function* saveUpload(f, folderKey, name, sub) {
  if (!f || !f.b64) fail('الملف مفقود');
  const mime = /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.mime) ? f.mime : '';
  if (!mime) fail('نوع الملف غير مدعوم، ارفع صورة أو PDF');
  const b64 = String(f.b64).split(',').pop();
  if (Math.floor(b64.length * 3 / 4) > CONFIG.MAX_FILE_MB * 1048576) fail('حجم الملف أكبر من ' + toAr(CONFIG.MAX_FILE_MB) + ' م.ب');
  const ext = mime === 'application/pdf' ? '.pdf' : mime === 'image/png' ? '.png' : '.jpg';
  return yield Files.put(folderKey, name + ext, mime, b64, sub || '');
}
function* upsertVolunteer(p, verified) {
  const o = yield DB.get('volunteers', p.nationalId);
  if (o && o.phone && o.phone !== p.phone && !verified) return;
  const row = o || Object.assign(blankRow('volunteers'), { created: now(), source: 'تسجيل' });
  Object.assign(row, p, { updated: now() });
  if (o) yield DB.update('volunteers', row); else yield DB.insert('volunteers', row);
}
function* nextRegId() {
  const n = Number((yield KV.get('SEQ')) || 1000) + 1;
  yield KV.set('SEQ', String(n));
  return 'GV-' + n;
}
function* fileOut(id, name) {
  const f = yield Files.get(id);
  if (!f) fail('الملف غير موجود');
  return { b64: f.b64, mime: f.mime, name: name || f.name };
}
function* dataUrl(id) { const f = id ? yield Files.get(id) : null; return f ? 'data:' + f.mime + ';base64,' + f.b64 : ''; }
function* trackLink(r) { return ((yield* siteBase()) || '') + 'index.html#t=' + r.token; }
function programTime(p) { return p.timeFrom && p.timeTo ? 'من ' + fmtTime(p.timeFrom) + ' إلى ' + fmtTime(p.timeTo) : ''; }
function nationalityText(p) { return p.nationality === 'سعودي' ? 'سعودي' : (p.nationalityName || 'غير سعودي'); }

// ———— core/20-auth.js ————
/* الحسابات والدخول.
 * - رمز الإدارة (المرحلة الأولى) يبقى يعمل: صلاحية admin، ورمز موظف المنصة: صلاحية platform.
 * - الحسابات بالأسماء (مدير مشروع، نائب، المعتمدون، مسؤول المنصة…) تدخل بالجوال أو الهوية وكلمة مرور
 *   (تضبطها الإدارة، ويغيّرها صاحب الحساب من «حسابي»)، وتنشأ لها جلسة ٣٠ يوما. لا يوجد رمز تحقق على الجوال.
 * - روابط الدخول بضغطة (في رسائل الاعتماد) تفتح الجلسة مباشرة لعملية محددة. */

const SESSION_DAYS = 30;

function* staffList() { return (yield DB.all('staff')).filter(function (s) { return s.active !== NO; }); }
function staffRoles(s) { return String(s.roles || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean); }
function publicStaff(s) { return s ? { id: s.id, name: s.name, phone: s.phone, email: s.email, nationalId: s.nationalId, roles: staffRoles(s), title: s.title, active: s.active !== NO, hasPassword: !!s.passHash } : null; }

// من هو صاحب الطلب؟ { kind, id, name, roles }
function* whoAmI(p) {
  if (p.admin) {
    yield* throttle('admin');
    const hc = yield* hash(String(p.admin));
    if (hc === (yield KV.get('ADMIN_HASH'))) return { kind: 'code', id: 'admin', name: 'الإدارة', roles: ['admin'] };
    const up = (yield KV.get('UPLOADER_HASH')) || (isTest() ? yield* hash(TEST_UPLOADER_CODE) : '');
    if (up && hc === up) return { kind: 'code', id: 'uploader', name: 'موظف منصة التطوع', roles: ['platform'] };
    yield* failed('admin'); fail('رمز الدخول غير صحيح', 'auth');
  }
  if (p.sess) {
    const t = String(p.sess);
    if (!/^[a-f0-9]{32,}$/.test(t)) fail('انتهت الجلسة، ادخل من جديد', 'auth');
    const s = yield DB.get('sessions', t);
    if (!s || stampMs(s.expires) < nowMs()) fail('انتهت الجلسة، ادخل من جديد', 'auth');
    const st = yield DB.get('staff', s.who);
    if (!st || st.active === NO) fail('الحساب غير نشط', 'auth');
    return { kind: 'staff', id: st.id, name: st.name, roles: staffRoles(st), phone: st.phone, email: st.email, nationalId: st.nationalId };
  }
  fail('سجّل الدخول أولا', 'auth');
}
function has(who, role) { return who.roles.indexOf(role) >= 0 || who.roles.indexOf('admin') >= 0; }
function need(who, roles) {
  if (who.roles.indexOf('admin') >= 0) return;
  for (let i = 0; i < roles.length; i++) if (who.roles.indexOf(roles[i]) >= 0) return;
  fail('ليس لديك صلاحية لهذه العملية', 'perm');
}

// ——— كلمة المرور ———
const PASS_MIN = 8;
function* passHash(staffId, pw) { return yield* hash('pw|' + staffId + '|' + pw); }
function checkPass(pw) {
  pw = String(pw || '');
  if (pw.length < PASS_MIN) fail('كلمة المرور ' + toAr(PASS_MIN) + ' خانات على الأقل');
  if (pw.length > 128) fail('كلمة المرور طويلة');
  return pw;
}
function* apiStaffLogin(p) {
  const key = normPhone(p.login), pw = String(p.password || '');
  if (!key) fail('اكتب جوالك أو رقم هويتك');
  if (!pw) fail('اكتب كلمة المرور');
  yield* throttle('pw_' + key);
  const st = (yield* staffList()).filter(function (s) { return normPhone(s.phone) === key || s.nationalId === key; })[0];
  yield* testPassword(st);
  if (!st || !st.passHash || st.passHash !== (yield* passHash(st.id, pw))) {
    yield* failed('pw_' + key);
    fail('الجوال أو كلمة المرور غير صحيحة. إذا لم تُضبط لك كلمة مرور فاطلبها من الإدارة');
  }
  return yield* openSession(st.id);
}
// صاحب الحساب يغيّر كلمة مروره (بعد الدخول، ومنها الدخول بضغطة من رابط الرسالة)
function* apiMePassword(p) {
  if (p.who.kind !== 'staff') fail('رمز الإدارة يتغير من «الإعدادات ← الواتساب والرموز»');
  const st = yield DB.get('staff', p.who.id);
  if (!st) fail('الحساب غير موجود');
  st.passHash = yield* passHash(st.id, checkPass(p.password));
  st.updated = now();
  yield DB.update('staff', st);
  yield* audit(st.name, 'تغيير كلمة المرور', st.id, '');
  return {};
}
function* openSession(staffId) {
  const st = yield DB.get('staff', staffId);
  if (!st || st.active === NO) fail('الحساب غير نشط');
  const token = yield* newToken();
  yield DB.insert('sessions', { token: token, who: st.id, kind: 'staff', created: now(), expires: now(nowMs() + SESSION_DAYS * 86400000) });
  st.lastLogin = now(); yield DB.update('staff', st);
  return { sess: token, me: publicStaff(st) };
}
function* apiLogout(p) {
  if (p.sess) { const s = yield DB.get('sessions', String(p.sess)); if (s) { s.expires = now(); yield DB.update('sessions', s); } }
  return {};
}
// صورة الحساب: لحسابات الموظفين في جدول staff، وللدخول بالرمز (الإدارة / موظف المنصة) في KV
function* myPhoto(w) {
  if (w.kind === 'staff') { const s = yield DB.get('staff', w.id); return s && s.photoId ? yield* dataUrl(s.photoId) : ''; }
  const id = yield KV.get('PHOTO_' + w.id);
  return id ? yield* dataUrl(id) : '';
}
function* apiMePhoto(p) {
  const w = p.who;
  let b64 = '', mime = 'image/jpeg';
  if (!p.clear) {
    const m = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(String(p.photo || ''));
    if (!m) fail('اختر صورة بصيغة PNG أو JPG');
    mime = m[1]; b64 = m[2];
    if (b64.length > 420000) fail('الصورة كبيرة، اختر صورة أصغر');
  }
  const put = function* () { return b64 ? yield Files.put('signatures', 'صورة ' + w.name + (mime === 'image/png' ? '.png' : '.jpg'), mime, b64) : ''; };
  if (w.kind === 'staff') {
    const s = yield DB.get('staff', w.id); if (!s) fail('الحساب غير موجود');
    const old = s.photoId; s.photoId = yield* put(); s.updated = now(); yield DB.update('staff', s);
    if (old) yield Files.del(old);
  } else {
    const old = yield KV.get('PHOTO_' + w.id);
    yield KV.set('PHOTO_' + w.id, yield* put());
    if (old) yield Files.del(old);
  }
  return { photo: yield* myPhoto(w) };
}
function* apiMe(p) {
  const w = p.who;
  const out = { me: { id: w.id, name: w.name, roles: w.roles, kind: w.kind, photo: yield* myPhoto(w) }, env: ENV };
  return out;
}

// ——— روابط الدخول بضغطة ———
function* magicLink(staffId, purpose, ref, days) {
  const token = yield* newToken();
  yield DB.insert('links', { token: token, who: staffId, purpose: purpose, ref: ref || '', created: now(), expires: now(nowMs() + (days || 7) * 86400000), usedAt: '' });
  return ((yield* siteBase()) || '') + 'admin.html#k=' + token;
}
function* apiMagic(p) {
  const t = String(p.k || '');
  if (!/^[a-f0-9]{32,}$/.test(t)) fail('الرابط غير صحيح');
  const l = yield DB.get('links', t);
  if (!l || stampMs(l.expires) < nowMs()) fail('انتهت صلاحية الرابط، ادخل بجوالك وكلمة المرور');
  l.usedAt = now(); yield DB.update('links', l);
  const s = yield* openSession(l.who);
  s.purpose = l.purpose; s.ref = l.ref;
  return s;
}

// ——— إدارة الحسابات (الإدارة) ———
function* apiStaffList(p) {
  need(p.who, ['admin']);
  return { staff: (yield DB.all('staff')).map(publicStaff) };
}
function* apiSaveStaff(p) {
  need(p.who, ['admin']);
  const x = p.staff || {};
  let o = x.id ? yield DB.get('staff', x.id) : null;
  const isNew = !o;
  if (x.id && !o) fail('الحساب غير موجود');
  const name = str(x.name, 120); if (name.split(/\s+/).length < 2) fail('اكتب الاسم');
  const phone = normPhone(x.phone); if (!okPhone(phone)) fail('رقم الجوال غير صحيح');
  const email = str(x.email, 120).toLowerCase(); if (email && !okEmail(email)) fail('البريد غير صحيح');
  const nid = digits(x.nationalId); if (nid && !okId(nid)) fail('رقم الهوية غير صحيح');
  const roles = (x.roles || []).filter(function (r) { return ROLES[r]; });
  const dup = (yield DB.all('staff')).filter(function (s) { return s.id !== (o && o.id) && s.active !== NO && s.phone === phone; })[0];
  if (dup) fail('الجوال مستخدم لحساب آخر: ' + dup.name);
  o = o || Object.assign(blankRow('staff'), { id: yield* newId('u'), created: now(), active: YES });
  Object.assign(o, { name: name, phone: phone, email: email, nationalId: nid, roles: roles.join(','), title: str(x.title, 120), updated: now() });
  if (x.active != null) o.active = x.active ? YES : NO;
  if (x.password) o.passHash = yield* passHash(o.id, checkPass(x.password));
  if (isNew) yield DB.insert('staff', o); else yield DB.update('staff', o);
  yield* audit(p.who.name, isNew ? 'إضافة حساب' : 'تعديل حساب', o.id, name + ' — ' + o.roles);
  return { id: o.id };
}
// إنشاء حساب أو إضافة صلاحية لشخص من أسماء المنصة (سجل المتطوعين) أو حساب موجود
function* ensureStaff(person, role, title) {
  const all = yield DB.all('staff');
  let o = all.filter(function (s) { return (person.id && s.id === person.id) || (person.nationalId && s.nationalId === person.nationalId) || (person.phone && s.phone === person.phone); })[0];
  if (!o) {
    if (!okPhone(person.phone || '')) fail('لا يوجد جوال صحيح لهذا الشخص في المنصة');
    o = Object.assign(blankRow('staff'), { id: yield* newId('u'), name: person.name, phone: person.phone, email: person.email || '', nationalId: person.nationalId || '',
      roles: role, title: title || '', active: YES, created: now(), updated: now() });
    yield DB.insert('staff', o);
    return o;
  }
  const roles = staffRoles(o);
  if (roles.indexOf(role) < 0) roles.push(role);
  o.roles = roles.join(','); o.active = YES; o.updated = now();
  yield DB.update('staff', o);
  return o;
}
// أسماء المنصة: المتطوعون والحسابات، للبحث عند اختيار مدير مشروع أو نائب
function* apiPeopleSearch(p) {
  need(p.who, ['admin', 'pm']);
  const q = str(p.q, 60);
  if (q.length < 2) return { people: [] };
  const dq = digits(q);
  const match = function (o) { return String(o.name || '').indexOf(q) >= 0 || (dq.length >= 4 && (String(o.phone || '').indexOf(dq) >= 0 || String(o.nationalId || '').indexOf(dq) >= 0)); };
  const out = [], seen = {};
  (yield DB.all('staff')).filter(match).forEach(function (s) { seen[s.phone] = 1; out.push({ id: s.id, name: s.name, phone: maskPhone(s.phone), source: 'حساب', roles: staffRoles(s) }); });
  (yield DB.all('volunteers')).filter(match).forEach(function (v) { if (!seen[v.phone]) out.push({ nationalId: v.nationalId, name: v.name, phone: maskPhone(v.phone), source: 'متطوع' }); });
  return { people: out.slice(0, 20) };
}
function* personFromPick(pick) {
  pick = pick || {};
  if (pick.id) { const s = yield DB.get('staff', pick.id); if (s) return { id: s.id, name: s.name, phone: s.phone, email: s.email, nationalId: s.nationalId }; }
  if (pick.nationalId) { const v = yield DB.get('volunteers', digits(pick.nationalId)); if (v) return { name: v.name, phone: v.phone, email: v.email, nationalId: v.nationalId }; }
  fail('اختر شخصا من القائمة');
}

// المعتمدون الثلاثة (المرحلة الثانية): تنشأ حساباتهم بأسمائهم، والأرقام تدخل من الإعدادات
const APPROVERS = [
  ['exec', 'عمر بن سعد آل الشيخ', 'المدير التنفيذي'],
  ['programs', 'محمد بن سلمان الصفار', 'مدير إدارة البرامج والأثر التنموي'],
  ['finance', 'سلطان بن عبيد العتيبي', 'المحاسب']
];
function* seedApprovers() {
  const all = yield DB.all('staff');
  for (let i = 0; i < APPROVERS.length; i++) {
    const a = APPROVERS[i];
    if (all.some(function (s) { return staffRoles(s).indexOf(a[0]) >= 0; })) continue;
    yield DB.insert('staff', Object.assign(blankRow('staff'), { id: yield* newId('u'), name: a[1], title: a[2], roles: a[0], active: YES, created: now(), updated: now() }));
  }
}
function* approverOf(role) { return (yield* staffList()).filter(function (s) { return staffRoles(s).indexOf(role) >= 0; })[0] || null; }

// ———— core/30-projects.js ————
/* الجزء الأول: بوابة مدير المشروع.
 * - الإدارة تختار مدير كل مشروع من أسماء المنصة، ومدير المشروع يختار نائبه من صفحته.
 * - المشروع: حقول «إنشاء فرصة تطوعية» في المنصة الوطنية + أدوار (العدد، الساعات، المهام، النقل والإعاشة، التعامل المباشر مع الأطفال)
 *   + ساعات كل يوم (مثل: الأحد إلى الثلاثاء ٤ ساعات، والأربعاء ٨).
 * - يطلب مدير المشروع التنفيذ، فتعمّده الإدارة أو تعيده بملاحظة. بعد التعميد يصير له رابط دعوة.
 * المشروع صف في ورقة «البرامج» بنوع project، وأدواره في ورقة «الأدوار». */

const SIZES = ['كبرى', 'صغرى'];
const COST_BASIS = ['day', 'hour', 'month', 'program'];
const PROJECT_EDITABLE = [PROJECT.DRAFT, PROJECT.RETURNED];

// ——— ساعات الأيام ———
// حد منصة العمل التطوعي: ٨ ساعات في اليوم للبرنامج الواحد (الدوام والمهام الطارئة والساعات الإضافية معا)،
// ومجموع المتطوع في برامج غراس كلها في اليوم قد يتجاوزها
const DAY_CAP = 8;
const DAY_CAP_MSG = 'لا تقبل منصة العمل التطوعي أكثر من ٨ ساعات في اليوم للبرنامج الواحد';
// [{ day: 0..6 (الأحد=0), from: 'HH:mm', hours: 4 }]
function cleanSchedule(list) {
  const seen = {}, out = [];
  (Array.isArray(list) ? list : []).forEach(function (x) {
    const d = Math.round(num(x && x.day, -1));
    if (!(d >= 0 && d <= 6) || seen[d]) return;
    const from = timeToMin(x.from), hrs = round2(num(x.hours));
    if (from == null) fail('حدد وقت البداية ليوم ' + DAYS[d]);
    if (!(hrs > 0)) fail('ساعات يوم ' + DAYS[d] + ' غير صحيحة');
    if (hrs > DAY_CAP) fail(DAY_CAP_MSG + '، وساعات يوم ' + DAYS[d] + ' ' + toAr(hrs));
    if (from + hrs * 60 > 24 * 60) fail('دوام يوم ' + DAYS[d] + ' يتجاوز منتصف الليل');
    seen[d] = 1;
    out.push({ day: d, from: minToTime(from), hours: hrs });
  });
  return out.sort(function (a, b) { return a.day - b.day; });
}
// «الأحد إلى الثلاثاء ٤ ساعات، والأربعاء ٨ ساعات»
function scheduleText(s) {
  s = Array.isArray(s) ? s : [];
  if (!s.length) return '';
  const groups = [];
  s.forEach(function (x) {
    const g = groups[groups.length - 1];
    if (g && g.hours === x.hours && g.from === x.from && g.last === x.day - 1) { g.last = x.day; g.n++; }
    else groups.push({ first: x.day, last: x.day, hours: x.hours, from: x.from, n: 1 });
  });
  const hrs = function (n) { return n === 1 ? 'ساعة' : n === 2 ? 'ساعتان' : toAr(n) + (n >= 3 && n <= 10 ? ' ساعات' : ' ساعة'); };
  const parts = groups.map(function (g) {
    const days = g.n === 1 ? DAYS[g.first] : g.n === 2 ? DAYS[g.first] + ' و' + DAYS[g.last] : DAYS[g.first] + ' إلى ' + DAYS[g.last];
    return days + ' ' + hrs(g.hours) + ' (من ' + fmtTime(g.from) + ')';
  });
  return parts.length === 1 ? parts[0] : parts.slice(0, -1).join('، ') + '، و' + parts[parts.length - 1];
}
// مواعيد المشروع بين تاريخين: [{ date, from, to, hours }]
function projectSessions(prog, from, to) {
  const sched = Array.isArray(prog.schedule) ? prog.schedule : J(prog.schedule, []);
  if (!sched.length || !prog.startDate || !prog.endDate) return [];
  const a = from && from > prog.startDate ? from : prog.startDate;
  const b = to && to < prog.endDate ? to : prog.endDate;
  const byDay = {}; sched.forEach(function (x) { byDay[x.day] = x; });
  const out = [];
  for (let d = a, i = 0; d <= b && i < 800; d = addDays(d, 1), i++) {
    const x = byDay[weekday(d)];
    if (x) out.push({ date: d, from: x.from, to: minToTime(timeToMin(x.from) + Math.round(x.hours * 60)), hours: x.hours });
  }
  return out;
}
function scheduleTotals(prog) {
  const ss = projectSessions(prog);
  let total = 0, maxDay = 0;
  ss.forEach(function (x) { total += x.hours; if (x.hours > maxDay) maxDay = x.hours; });
  return { sessions: ss.length, hours: round2(total), maxDay: maxDay };
}

// ——— الأدوار ———
// نوع الفرصة في الميثاق: إداري أو ميداني (الافتراضي ميداني)
const ROLE_KINDS = ['ميداني', 'إداري'];
function roleKind(r) { return r && r.kind === 'إداري' ? 'إداري' : 'ميداني'; }
function publicRole(r) {
  if (!r) return null;
  return { id: r.id, order: num(r.order), title: r.title, count: num(r.count), hours: num(r.hours), tasks: r.tasks || '',
    transport: num(r.transport), meal: num(r.meal), costBasis: r.costBasis || 'day', childContact: r.childContact === YES, hourRate: num(r.hourRate),
    dailyHours: r.dailyHours === '' || r.dailyHours == null ? 'all' : r.dailyHours === 'all' ? 'all' : num(r.dailyHours), days: r.days === '' || r.days == null ? '' : num(r.days),
    kind: roleKind(r), dates: roleDates(r) };
}
function roleDates(r) { const d = Array.isArray(r.dates) ? r.dates : J(r.dates, []); return Array.isArray(d) ? d.filter(function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x); }) : []; }
// مواعيد الدور: أيامه المختارة من أيام المشروع (أو أول «عدد الأيام» في البيانات القديمة، أو كلها)، وساعاته في اليوم
function roleSessions(prog, role, from, to) {
  const ss = projectSessions(prog, from, to);
  if (!role) return ss;
  const dates = roleDates(role), days = role.days === '' || role.days == null ? 0 : num(role.days);
  const daily = role.dailyHours === '' || role.dailyHours == null || role.dailyHours === 'all' ? 'all' : num(role.dailyHours);
  let set = null;
  if (dates.length) { set = {}; dates.forEach(function (d) { set[d] = 1; }); }
  else if (days > 0) { set = {}; projectSessions(prog).slice(0, days).forEach(function (x) { set[x.date] = 1; }); }
  return ss.filter(function (x) { return !set || set[x.date]; }).map(function (x) {
    const h = daily === 'all' ? x.hours : Math.min(daily, x.hours);
    return { date: x.date, from: x.from, to: minToTime(timeToMin(x.from) + Math.round(h * 60)), hours: h };
  });
}
function* projectRoles(projectId) {
  return (yield DB.find('roles', { projectId: projectId })).sort(function (a, b) { return num(a.order) - num(b.order); });
}
function roleCostText(r) {
  const b = costBasisText(r.costBasis);
  const parts = [];
  if (num(r.transport)) parts.push('نقل ' + money(r.transport) + b);
  if (num(r.meal)) parts.push('إعاشة ' + money(r.meal) + b);
  return parts.join('، ') || 'بلا تكاليف';
}

// ——— الصلاحيات على مشروع ———
function isManager(who, prog) { return has(who, 'admin') || (prog.managerId && prog.managerId === who.id); }
function isProjectStaff(who, prog) { return isManager(who, prog) || (prog.deputyId && prog.deputyId === who.id); }
function canSeeProject(who, prog) {
  return isProjectStaff(who, prog) || ['programs', 'exec', 'finance', 'platform'].some(function (r) { return who.roles.indexOf(r) >= 0; });
}
function* projectFor(who, id, level) {
  const prog = yield* getProgram(id);
  if (!prog || prog.kind !== 'project') fail('المشروع غير موجود');
  const ok = level === 'manage' ? isManager(who, prog) : level === 'staff' ? isProjectStaff(who, prog) : canSeeProject(who, prog);
  if (!ok) fail('ليس لديك صلاحية على هذا المشروع', 'perm');
  return prog;
}
function* staffName(id) { if (!id) return null; const s = yield DB.get('staff', id); return s ? publicStaff(s) : null; }

// ——— القوائم ———
function* apiProjects(p) {
  const who = p.who;
  const regs = yield DB.all('regs');
  const roles = yield DB.all('roles');
  const staff = {}; (yield DB.all('staff')).forEach(function (s) { staff[s.id] = s; });
  const list = (yield* allPrograms()).filter(function (x) { return x.kind === 'project' && canSeeProject(who, x); });
  const out = list.map(function (x) {
    const rr = regs.filter(function (r) { return r.programId === x.id; });
    const by = {}; rr.forEach(function (r) { by[r.status] = (by[r.status] || 0) + 1; });
    const ro = roles.filter(function (r) { return r.projectId === x.id; });
    return { id: x.id, name: x.name, projStatus: x.projStatus || PROJECT.DRAFT, state: x.state, gherasProgram: x.gherasProgram, size: x.size, audienceText: audienceText(x.audience),
      startDate: x.startDate, endDate: x.endDate, location: x.location, image: x.image,
      manager: staff[x.managerId] ? staff[x.managerId].name : '', managerId: x.managerId, deputy: staff[x.deputyId] ? staff[x.deputyId].name : '', deputyId: x.deputyId,
      roles: ro.length, seats: ro.reduce(function (a, r) { return a + num(r.count); }, 0), regs: rr.length, byStatus: by,
      mine: x.managerId === who.id ? 'manager' : x.deputyId === who.id ? 'deputy' : '', updated: x.updated, submittedAt: x.submittedAt, returnNote: x.returnNote };
  }).sort(function (a, b) { return String(b.updated || '').localeCompare(String(a.updated || '')); });
  const s = yield* settings();
  return { projects: out, gherasPrograms: s.gherasPrograms, sizes: SIZES, policy: editorPolicy(s), canCreate: has(who, 'admin') || who.roles.indexOf('pm') >= 0 };
}

function* apiProjectGet(p) {
  const prog = yield* projectFor(p.who, p.id, 'view');
  const o = publicProgram(prog, yield DB.all('regs'));
  if (isManager(p.who, prog) && prog.inviteCode) o.inviteLink = yield* inviteLink(prog);
  const roles = (yield* projectRoles(prog.id)).map(publicRole);
  const regs = (yield DB.find('regs', { programId: prog.id })).map(function (r) {
    const x = lightReg(r); x.roleId = r.roleId; x.pmAt = r.pmAt; x.sentAt = r.sentAt; return x;
  });
  roles.forEach(function (r) { r.taken = regs.filter(function (x) { return x.roleId === r.id && [STATUS.REJECTED, STATUS.ENDED].indexOf(x.status) < 0; }).length; });
  const s = yield* settings();
  if (isProjectStaff(p.who, prog) || ['admin', 'programs', 'exec', 'finance'].some(function (r) { return has(p.who, r); })) {
    o.request = cleanRequest(prog.request, prog.request);
    o.license = { state: licenseState(o.request), warning: licenseWarning(o.request) };
    o.requestMissing = PROJECT_EDITABLE.indexOf(prog.projStatus || PROJECT.DRAFT) >= 0 ? requestMissing(prog.request, s) : [];
  }
  return { project: o, roles: roles, regs: isProjectStaff(p.who, prog) || has(p.who, 'admin') ? regs : [],
    manager: yield* staffName(prog.managerId), deputy: yield* staffName(prog.deputyId), totals: scheduleTotals(prog), scheduleText: scheduleText(prog.schedule),
    can: { manage: isManager(p.who, prog), edit: canEditProject(p.who, prog), admin: has(p.who, 'admin'), staff: isProjectStaff(p.who, prog) },
    gherasPrograms: s.gherasPrograms, sizes: SIZES, policy: editorPolicy(s), audienceText: audienceText(prog.audience) };
}
// ما يحتاجه محرر المشروع من الإعدادات
function editorPolicy(s) { return { rolePolicy: s.rolePolicy, hourValue: s.hourValue, audience: AUDIENCE, request: requestPolicy(s) }; }
function canEditProject(who, prog) {
  if (has(who, 'admin')) return true;
  return isManager(who, prog) && PROJECT_EDITABLE.indexOf(prog.projStatus || PROJECT.DRAFT) >= 0;
}
function* inviteLink(prog) { return ((yield* siteBase()) || '') + 'index.html#j=' + prog.inviteCode; }

// ——— طلب التنفيذ (منهجية المبادرات) ———
// [المفتاح، الاسم، basic: لكل المشاريع | large: للمشروع الكبير فقط]
const REQ_ITEMS = [
  ['problemGoal', 'المشكلة والهدف', 'basic'], ['strategic', 'الارتباط بهدف في الخطة الاستراتيجية', 'basic'],
  ['valueField', 'المجال أو القيمة أو المهارة (مصفوفة القيم)', 'basic'], ['beneficiary', 'المستفيد الرئيسي', 'basic'],
  ['segment', 'شريحة المستفيدين', 'basic'], ['target', 'العدد المستهدف وشروط القبول', 'basic'],
  ['indicators', 'مؤشرات النجاح ومستهدفاتها', 'basic'], ['scope', 'النطاق والمخرجات الملتزم بها', 'basic'],
  ['team', 'أعضاء الفريق وأدوارهم', 'basic'], ['timeline', 'الجدول الزمني', 'basic'], ['risks', 'أبرز المخاطر', 'basic'],
  ['safety', 'السلامة وحماية الطفل', 'basic'], ['license', 'الموافقات والتراخيص', 'basic'], ['budget', 'ميزانية المشروع', 'basic'],
  ['outreach', 'قناة الوصول وطريقة التسجيل', 'large'], ['logic', 'النموذج المنطقي', 'large'], ['donor', 'الالتزامات تجاه المانح أو الشريك', 'large'],
  ['raci', 'مصفوفة المسؤوليات', 'large'], ['volNeeds', 'احتياج المتطوعين أو المتعاقدين', 'large'], ['resources', 'الموارد البشرية والمادية لكل مهمة', 'large'],
  ['milestones', 'المحطات ونقاط المراجعة', 'large'], ['partnership', 'اتفاقيات الشراكة أو الرعاية', 'large']
];
const REQ_KEYS = REQ_ITEMS.map(function (x) { return x[0]; });
const SIZE_QS = [['duration', 'هل مدة المشروع أكثر من أسبوعين؟'], ['cost', 'هل تكلفته أكثر من ٣٠ ألف ريال؟'], ['donor', 'هل يوجد مانح يشترط تقارير؟'], ['strategic', 'هل هو مبادرة استراتيجية؟']];
const REPORT_FREQ = ['أسبوعي', 'كل أسبوعين', 'شهري', 'ربع سنوي', 'عند كل محطة'];
function cleanRequest(x, old) {
  x = x || {}; old = old || {};
  const t = function (v, n) { return str(v, n || 3000); };
  const rows = function (list, keys, max) {
    return (Array.isArray(list) ? list : []).slice(0, max || 40).map(function (r) { const o = {}; keys.forEach(function (k) { o[k] = t(r && r[k], 600); }); return o; })
      .filter(function (o) { return keys.some(function (k) { return o[k]; }); });
  };
  const date = function (v) { v = str(v, 10); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''; };
  const n10 = function (v) { const n = whole(v); return n >= 1 && n <= 10 ? String(n) : ''; };
  const yn = function (v) { return ['yes', 'no', 'unsure'].indexOf(v) >= 0 ? v : ''; };
  const o = {
    problem: t(x.problem), goal: t(x.goal), strategic: t(x.strategic, 200), valueField: t(x.valueField, 200),
    beneficiary: AUDIENCE[x.beneficiary] ? x.beneficiary : '', segAge: t(x.segAge, 120), segGender: t(x.segGender, 20),
    segStages: (Array.isArray(x.segStages) ? x.segStages : []).map(function (v) { return str(v, 120); }).filter(Boolean).slice(0, 20),
    targetCount: whole(x.targetCount) >= 1 ? String(whole(x.targetCount)) : '', admission: t(x.admission),
    indicators: rows(x.indicators, ['name', 'target'], 20),
    scopeIn: t(x.scopeIn), scopeOut: t(x.scopeOut), outputs: t(x.outputs),
    team: rows(x.team, ['name', 'role'], 40),
    timeline: rows(x.timeline, ['task', 'owner', 'from', 'to'], 60).map(function (r) { r.from = date(r.from); r.to = date(r.to); return r; }),
    risks: rows(x.risks, ['risk', 'likelihood', 'impact', 'treatment'], 5).map(function (r) { r.likelihood = n10(r.likelihood); r.impact = n10(r.impact); return r; }),
    safetyRatio: t(x.safetyRatio, 600), safetyPlace: t(x.safetyPlace), safetyTransport: t(x.safetyTransport), safetyPhoto: t(x.safetyPhoto),
    licenseExpiry: date(x.licenseExpiry),
    budget: rows(x.budget, ['item', 'cost'], 60).map(function (r) { r.cost = String(round2(num(String(r.cost).replace(/[^\d.]/g, ''))) || ''); return r; }),
    sizeQ: {},
    outreach: t(x.outreach), regMethod: t(x.regMethod, 600), regDate: date(x.regDate),
    logicActivities: t(x.logicActivities), logicOutputs: t(x.logicOutputs), logicOutcomes: t(x.logicOutcomes), logicImpact: t(x.logicImpact),
    donor: t(x.donor), raci: t(x.raci), volNeeds: t(x.volNeeds),
    resources: rows(x.resources, ['task', 'resources'], 40),
    milestones: rows(x.milestones, ['milestone', 'date'], 40).map(function (r) { r.date = date(r.date); return r; }),
    reportFreq: REPORT_FREQ.indexOf(x.reportFreq) >= 0 ? x.reportFreq : '',
    na: {},
    files: old.files || {} // المرفقات تُرفع وتُحذف من projectFile فقط
  };
  SIZE_QS.forEach(function (q) { o.sizeQ[q[0]] = yn((x.sizeQ || {})[q[0]]); });
  REQ_KEYS.forEach(function (k) { if (k !== 'license' && x.na && x.na[k]) o.na[k] = true; });
  return o;
}
// الحجم: أي «نعم» أو «لا أعرف» = كبير، والأربعة «لا» = صغير
function requestSize(q) {
  q = q || {};
  const v = SIZE_QS.map(function (x) { return q[x[0]] || ''; });
  if (v.some(function (a) { return a === 'yes' || a === 'unsure'; })) return 'كبير';
  return v.every(function (a) { return a === 'no'; }) ? 'صغير' : '';
}
// ترخيص المركز الوطني: ساري | منتهي | ناقص
function licenseState(req) {
  const f = (req.files || {}).license;
  if (!f || !req.licenseExpiry) return 'ناقص';
  return req.licenseExpiry >= today() ? 'ساري' : 'منتهي';
}
function licenseWarning(req) {
  const st = licenseState(req || {});
  return st === 'ساري' ? '' : st === 'منتهي' ? 'ترخيص المركز الوطني (تصريح النشاط) منتهي منذ ' + fmtDate(req.licenseExpiry) + '. لا يُعمّد المشروع حتى يُرفع ترخيص ساري.'
    : 'لم يُرفع ترخيص المركز الوطني (تصريح النشاط) وتاريخ انتهائه. لا يُعمّد المشروع حتى يُرفع ترخيص ساري.';
}
function reqFilled(k, q, large) {
  const has = function (v) { return !!String(v == null ? '' : v).trim(); };
  const all = function (list, keys) { return list.length > 0 && list.every(function (r) { return keys.every(function (x) { return has(r[x]); }); }); };
  const f = q.files || {};
  switch (k) {
    case 'problemGoal': return has(q.problem) && has(q.goal);
    case 'strategic': return has(q.strategic);
    case 'valueField': return has(q.valueField);
    case 'beneficiary': return has(q.beneficiary);
    case 'segment': return has(q.segAge) && (!q.beneficiary || !AUDIENCE[q.beneficiary].genders.length || has(q.segGender)) && (q.beneficiary !== 'children' || q.segStages.length > 0);
    case 'target': return has(q.targetCount) && has(q.admission);
    case 'indicators': return all(q.indicators, ['name', 'target']);
    case 'scope': return has(q.scopeIn) && has(q.scopeOut) && has(q.outputs);
    case 'team': return all(q.team, ['name', 'role']);
    case 'timeline': return all(q.timeline, large ? ['task', 'owner', 'from', 'to'] : ['task', 'from', 'to']);
    case 'risks': return q.risks.length >= 3 && all(q.risks, ['risk', 'likelihood', 'impact', 'treatment']);
    case 'safety': return has(q.safetyRatio) && has(q.safetyPlace) && has(q.safetyTransport) && has(q.safetyPhoto);
    case 'license': return true; // لا يمنع طلب التنفيذ، ويمنع التعميد حتى يُرفع ترخيص ساري
    case 'budget': return all(q.budget, ['item', 'cost']);
    case 'outreach': return has(q.outreach) && has(q.regMethod) && has(q.regDate);
    case 'logic': return has(q.logicActivities) && has(q.logicOutputs) && has(q.logicOutcomes) && has(q.logicImpact);
    case 'donor': return has(q.donor);
    case 'raci': return has(q.raci) || !!f.raci;
    case 'volNeeds': return has(q.volNeeds);
    case 'resources': return all(q.resources, ['task', 'resources']);
    case 'milestones': return all(q.milestones, ['milestone', 'date']) && has(q.reportFreq);
    case 'partnership': return !!(f.partnership && f.partnership.length);
  }
  return true;
}
// ما ينقص طلب التنفيذ حسب الإعدادات (الإلزامي) وحجم المشروع، و«لا ينطبق» يُعفي من الحقل
function requestMissing(q, s) {
  q = cleanRequest(q, q);
  const m = [], size = requestSize(q.sizeQ), large = size === 'كبير', opt = s.requestOptional || [];
  SIZE_QS.forEach(function (x) { if (!q.sizeQ[x[0]]) m.push('سؤال الحجم: ' + x[1]); });
  REQ_ITEMS.forEach(function (it) {
    if (it[2] === 'large' && !large) return;
    if (opt.indexOf(it[0]) >= 0 || q.na[it[0]]) return;
    if (it[0] === 'strategic' && !(s.strategicGoals || []).length) return; // لم تُضف القائمة في الإعدادات بعد
    if (it[0] === 'valueField' && !(s.valuesMatrix || []).length) return;
    if (!reqFilled(it[0], q, large)) m.push(it[1]);
  });
  return m;
}
function requestPolicy(s) {
  return { items: REQ_ITEMS.map(function (x) { return { key: x[0], label: x[1], group: x[2], required: (s.requestOptional || []).indexOf(x[0]) < 0 }; }),
    sizeQs: SIZE_QS.map(function (x) { return { key: x[0], text: x[1] }; }), reportFreq: REPORT_FREQ,
    strategicGoals: s.strategicGoals || [], valuesMatrix: s.valuesMatrix || [], stages: s.stages || [] };
}

// ——— الحفظ ———
function cleanGeo(g) {
  if (!g || g.lat === '' || g.lat == null) return null;
  const lat = num(g.lat, NaN), lng = num(g.lng, NaN), radius = Math.round(num(g.radius, 150));
  if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) fail('إحداثيات الموقع غير صحيحة');
  if (!(radius >= 20 && radius <= 5000)) fail('نصف قطر النطاق بين ٢٠ و٥٠٠٠ متر');
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, radius: radius, label: str(g.label, 120) };
}
// بيانات المنصة للمشروع: القيمة التقديرية للساعة من الإعدادات حسب مستوى التطوع
function projectPlatform(x, s) {
  const o = cleanPlatform(x);
  const hv = (s.hourValue || {})[o.level];
  if (hv !== '' && hv != null) o.hourValue = String(hv);
  return o;
}
// تصنيف البرنامج: الفئات المستفيدة، ولكل فئة حجمها وجنسها
const AUDIENCE = { children: { name: 'الأطفال', genders: ['بنين', 'بنات', 'الكل'] }, workers: { name: 'العاملون مع الطفل', genders: ['رجال', 'نساء', 'الكل'] }, orgs: { name: 'المؤسسات والجهات', genders: [] } };
function cleanAudience(list) {
  const seen = {}, out = [];
  (Array.isArray(list) ? list : []).forEach(function (x) {
    const a = x && AUDIENCE[x.cat]; if (!a || seen[x.cat]) return;
    seen[x.cat] = 1;
    out.push({ cat: x.cat, size: SIZES.indexOf(x.size) >= 0 ? x.size : '', gender: a.genders.length ? (a.genders.indexOf(x.gender) >= 0 ? x.gender : '') : '' });
  });
  return out;
}
// حجم المبادرة للسقف: كبرى إذا كانت أي فئة كبرى
function audienceSize(list) { return list.some(function (x) { return x.size === 'كبرى'; }) ? 'كبرى' : list.some(function (x) { return x.size; }) ? 'صغرى' : ''; }
function audienceText(list) {
  return (list || []).map(function (x) { const a = AUDIENCE[x.cat]; return a ? a.name + (x.gender ? ' (' + x.gender + ')' : '') + (x.size ? ' — ' + x.size : '') : ''; }).filter(Boolean).join('، ');
}
function* apiProjectSave(p) {
  const who = p.who, x = p.project || {};
  let row = x.id ? yield DB.get('programs', x.id) : null;
  if (x.id && (!row || row.kind !== 'project')) fail('المشروع غير موجود');
  const isNew = !row;
  if (isNew) { if (!has(who, 'admin') && who.roles.indexOf('pm') < 0) fail('إنشاء المشاريع لمدير المشروع أو الإدارة', 'perm'); }
  else {
    const cur = programFromRow(row);
    if (!isManager(who, cur)) fail('ليس لديك صلاحية على هذا المشروع', 'perm');
    if (!canEditProject(who, cur)) {
      // بعد طلب التنفيذ: النطاق الجغرافي وتأكيد المنتصف فقط (والباقي عبر الإدارة)
      if (cur.projStatus === PROJECT.SUBMITTED) fail('المشروع بانتظار التعميد، ولا يعدّل حتى يُعمّد أو يُعاد');
      // الحقل الغائب لا يُمسح: يتغير ما أُرسل فقط
      if ('geo' in x) row.geo = JSON.stringify(cleanGeo(x.geo));
      if ('midCheck' in x) row.midCheck = x.midCheck ? YES : NO;
      row.updated = now();
      yield DB.update('programs', row);
      yield* audit(who.name, 'تعديل نطاق المشروع', row.id, row.name);
      return { id: row.id, limited: true };
    }
  }
  const name = str(x.name, 120); if (!name) fail('اكتب اسم المشروع');
  const s = yield* settings();
  const o = row || Object.assign(blankRow('programs'), { id: yield* newId('p'), kind: 'project', order: String(yield DB.count('programs')),
    created: now(), createdBy: who.name, projStatus: PROJECT.DRAFT, state: 'مغلق', managerId: who.kind === 'staff' && who.roles.indexOf('pm') >= 0 ? who.id : '' });
  const sched = cleanSchedule(x.schedule);
  const prevReq = row ? J(row.request, {}) : {};
  const req = cleanRequest(x.request, prevReq), size = requestSize(req.sizeQ);
  // تصنيف البرنامج يُشتق من المستفيد الرئيسي وشريحته (يبقى للتقارير القديمة)
  const audience = req.beneficiary ? [{ cat: req.beneficiary, size: size === 'كبير' ? 'كبرى' : size ? 'صغرى' : '',
    gender: AUDIENCE[req.beneficiary].genders.indexOf(req.segGender) >= 0 ? req.segGender : '' }] : cleanAudience(x.audience);
  // بيانات المنصة: مدير المشروع يكتب المنسق وأسئلة المتطوع، وموظف المنصة يكتب الباقي من حسابه
  const prevPl = row ? J(row.platform, {}) : {};
  const plat = projectPlatform(x.platform, s);
  PL_OFFICER.forEach(function (k) { if (k in prevPl) plat[k] = prevPl[k]; });
  const startDate = str(x.startDate, 10), endDate = str(x.endDate, 10);
  if (startDate && endDate && endDate < startDate) fail('تاريخ النهاية قبل البداية');
  Object.assign(o, {
    name: name, desc: str(x.desc, 1500), location: str(x.location, 300), startDate: startDate, endDate: endDate,
    gender: ['الكل', 'رجال', 'نساء'].indexOf(x.gender) >= 0 ? x.gender : 'الكل', employerSig: YES,
    extras: JSON.stringify((x.extras || []).filter(function (e) { return e && e.k; }).slice(0, 30).map(function (e) { return { k: str(e.k, 60), v: str(e.v, 1000) }; })),
    questions: JSON.stringify(yield* cleanQuestions(x.questions)),
    image: /^data:image\/(jpeg|png|webp);base64,/.test(x.image || '') && x.image.length < 49000 ? x.image : '',
    gherasProgram: s.gherasPrograms.indexOf(x.gherasProgram) >= 0 ? x.gherasProgram : '',
    audience: JSON.stringify(audience), size: size, request: JSON.stringify(req),
    schedule: JSON.stringify(sched), geo: JSON.stringify(cleanGeo(x.geo)), midCheck: x.midCheck ? YES : NO,
    updated: now()
  });
  // الحقول المشتقة لواجهة المرحلة الأولى والمنصة الوطنية
  const pr = programFromRow(o);
  const tot = scheduleTotals(pr);
  o.days = sched.map(function (d) { return DAYS[d.day]; }).join('، ');
  o.timeFrom = sched.length ? minToTime(Math.min.apply(null, sched.map(function (d) { return timeToMin(d.from); }))) : '';
  o.timeTo = sched.length ? minToTime(Math.max.apply(null, sched.map(function (d) { return timeToMin(d.from) + Math.round(d.hours * 60); }))) : '';
  o.hours = tot.hours ? String(tot.hours) : '';
  // الأدوار
  const roles = yield* saveRoles(o.id, x.roles, pr, isNew, s.rolePolicy);
  o.seats = String(roles.reduce(function (a, r) { return a + num(r.count); }, 0) || '');
  // تلقائي في بيانات المنصة: مهام المتطوع من الأدوار، ومشرف الفترة مدير المشروع
  plat.tasks = tasksFromRoles(roles) || plat.tasks;
  const mgr = yield* staffName(o.managerId);
  if (mgr) plat.supervisor = mgr.name;
  o.platform = JSON.stringify(plat);
  // الميثاق واحد معتمد من مكتبة الإعدادات: لا يُختار من صفحة المشروع
  if (!('charterId' in p)) p.charterId = o.charterId || '';
  yield* applyTemplate(o, p);
  if (isNew) yield DB.insert('programs', o); else yield DB.update('programs', o);
  yield Cache.del('config');
  yield* audit(who.name, isNew ? 'إنشاء مشروع' : 'تعديل مشروع', o.id, name);
  return { id: o.id };
}
// رقم صحيح فقط (يقبل الأرقام العربية)، وإلا NaN
function whole(v) { const t = String(v == null ? '' : v).trim().replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }); return /^\d+$/.test(t) ? Number(t) : NaN; }
function* saveRoles(projectId, list, prog, isNew, policy) {
  list = Array.isArray(list) ? list.slice(0, 40) : [];
  policy = policy || {};
  const sessions = projectSessions(prog), maxDay = sessions.reduce(function (a, x) { return Math.max(a, x.hours); }, 0);
  const valid = {}; sessions.forEach(function (x) { valid[x.date] = 1; });
  const old = isNew ? [] : yield* projectRoles(projectId);
  const keep = {}, out = [];
  for (let i = 0; i < list.length; i++) {
    const x = list[i] || {};
    const title = str(x.title, 120); if (!title) fail('اكتب اسم الدور رقم ' + toAr(i + 1));
    const count = whole(x.count); if (!(count >= 1 && count <= 5000)) fail('عدد المتطوعين في دور «' + title + '» يجب أن يكون عددا صحيحا');
    const top = Math.min(DAY_CAP, Math.ceil(maxDay) || DAY_CAP);
    let daily = x.dailyHours === 'all' || x.dailyHours === '' || x.dailyHours == null ? 'all' : whole(x.dailyHours);
    if (daily !== 'all' && !(daily >= 1 && daily <= top)) fail('ساعات دور «' + title + '» في اليوم من ١ إلى ' + toAr(top) + ' (لا تتجاوز ساعات البرنامج في اليوم)');
    // أيام الدور: تواريخ مختارة من أيام المشروع (الفارغ = كل الأيام)
    let dates = '', days = '';
    if (Array.isArray(x.dates)) {
      const pick = x.dates.filter(function (d, k, a) { return valid[d] && a.indexOf(d) === k; }).sort();
      if (sessions.length && !pick.length) fail('اختر أيام دور «' + title + '» من أيام المشروع');
      if (pick.length && pick.length < sessions.length) { dates = JSON.stringify(pick); days = String(pick.length); }
    } else if (x.days !== '' && x.days != null) {
      const n = whole(x.days);
      if (sessions.length && !(n >= 1 && n <= sessions.length)) fail('عدد أيام دور «' + title + '» رقم صحيح من ١ إلى ' + toAr(sessions.length || 1));
      if (n >= 1 && n < sessions.length) days = String(n);
    }
    const probe = { dailyHours: String(daily), days: days, dates: dates };
    const hours = sessions.length ? round2(roleSessions(prog, probe).reduce(function (a, s) { return a + s.hours; }, 0)) : round2(num(x.hours));
    if (!(hours >= 0 && hours <= 5000)) fail('ساعات دور «' + title + '» غير صحيحة');
    // التكاليف من السياسة (الإعدادات)، وما لم تحدده السياسة يكتبه مدير المشروع. أجر الساعة من السياسة فقط (لا يكتبه مدير المشروع)
    const pick = function (k) { return policy[k] !== '' && policy[k] != null ? num(policy[k]) : num(x[k]); };
    const transport = round2(pick('transport')), meal = round2(pick('meal'));
    const basis = policy.transport !== '' && policy.transport != null || policy.meal !== '' && policy.meal != null ? policy.costBasis : x.costBasis;
    if (transport < 0 || meal < 0 || transport > 100000 || meal > 100000) fail('تكاليف دور «' + title + '» غير صحيحة');
    let r = x.id ? old.filter(function (o) { return o.id === x.id; })[0] : null;
    const isNewRole = !r;
    const hourRate = policy.hourRate !== '' && policy.hourRate != null ? round2(num(policy.hourRate)) : r ? round2(num(r.hourRate)) : 0;
    r = r || Object.assign(blankRow('roles'), { id: yield* newId('r'), projectId: projectId });
    Object.assign(r, { order: String(i), title: title, count: String(count), hours: String(hours || ''), tasks: str(x.tasks, 2000),
      transport: String(transport || ''), meal: String(meal || ''), costBasis: COST_BASIS.indexOf(basis) >= 0 ? basis : 'day',
      childContact: x.childContact ? YES : NO, hourRate: String(hourRate || ''), dailyHours: String(daily), days: days, dates: dates, kind: roleKind(x), updated: now() });
    if (isNewRole) yield DB.insert('roles', r); else yield DB.update('roles', r);
    keep[r.id] = 1; out.push(r);
  }
  const gone = old.filter(function (o) { return !keep[o.id]; });
  if (gone.length) {
    const regs = yield DB.find('regs', { programId: projectId });
    for (let i = 0; i < gone.length; i++) {
      if (regs.some(function (r) { return r.roleId === gone[i].id && r.status !== STATUS.REJECTED; })) fail('لا يمكن حذف دور «' + gone[i].title + '» وفيه متطوعون');
      yield DB.remove('roles', gone[i].id);
    }
  }
  return out;
}

// ——— مدير المشروع ونائبه ———
function* apiProjectSetManager(p) {
  need(p.who, ['admin']);
  const prog = yield* projectFor(p.who, p.id, 'manage');
  const row = yield DB.get('programs', prog.id);
  const person = yield* personFromPick(p.pick);
  const st = yield* ensureStaff(person, 'pm', 'مدير مشروع');
  row.managerId = st.id; row.updated = now();
  if (row.deputyId === st.id) row.deputyId = '';
  yield DB.update('programs', row);
  yield* audit(p.who.name, 'تعيين مدير مشروع', row.id, st.name);
  const link = yield* magicLink(st.id, 'project', row.id, 14);
  yield* notify(st, 'staff_alert', [firstName(st.name), 'عُيّنت مديرا لمشروع، أكمل بياناته وأدواره ثم اطلب التنفيذ', row.name, link], { link: link, linkText: 'فتح المشروع', ref: row.id });
  return { manager: publicStaff(st) };
}
function* apiProjectSetDeputy(p) {
  const prog = yield* projectFor(p.who, p.id, 'manage');
  const row = yield DB.get('programs', prog.id);
  if (!p.pick) { row.deputyId = ''; row.updated = now(); yield DB.update('programs', row); yield* audit(p.who.name, 'إزالة نائب', row.id, row.name); return { deputy: null }; }
  const person = yield* personFromPick(p.pick);
  const st = yield* ensureStaff(person, 'deputy', 'نائب مدير مشروع');
  if (st.id === row.managerId) fail('النائب لازم يختلف عن مدير المشروع');
  row.deputyId = st.id; row.updated = now();
  yield DB.update('programs', row);
  yield* audit(p.who.name, 'تعيين نائب', row.id, st.name);
  const link = yield* magicLink(st.id, 'project', row.id, 14);
  yield* notify(st, 'staff_alert', [firstName(st.name), 'اختارك ' + (p.who.name || 'مدير المشروع') + ' نائبا له', row.name, link], { link: link, linkText: 'فتح المشروع', ref: row.id });
  return { deputy: publicStaff(st) };
}

// ——— طلب التنفيذ والتعميد ———
function projectMissing(prog, roles) {
  const m = [];
  if (!prog.desc) m.push('الوصف');
  if (!prog.location) m.push('المكان');
  if (!prog.startDate || !prog.endDate) m.push('التاريخ');
  if (!prog.schedule.length) m.push('ساعات الأيام');
  if (!prog.gherasProgram) m.push('برنامج غراس');
  if (!prog.image) m.push('شعار البرنامج');
  if (!roles.length) m.push('دور واحد على الأقل');
  if (roles.some(function (r) { return !str(r.tasks, 10); })) m.push('مهام كل دور');
  if (!prog.geo) m.push('موقع الحضور');
  // ما يكتبه مدير المشروع من بيانات المنصة (المنسق وأسئلة المتطوع)، والباقي يكمله موظف المنصة
  const pl = prog.platform || {};
  [['coordinator', 'المنسق'], ['coordinatorPhone', 'جوال المنسق'], ['level', 'مستوى التطوع'], ['volunteerType', 'نوع المتطوعين'], ['ageFrom', 'العمر من'], ['ageTo', 'العمر إلى'],
    ['disability', 'مناسبة لذوي الإعاقة'], ['languages', 'اللغة المطلوبة'], ['interview', 'المقابلة الشخصية'], ['extraReqs', 'المتطلبات الإضافية']]
    .forEach(function (f) { if (!str(pl[f[0]], 10)) m.push(f[1]); });
  if (prog.schedule.length && !projectSessions(prog).length) m.push('لا توجد أيام دوام بين التاريخين');
  if (!prog.managerId) m.push('مدير المشروع');
  return m;
}
function* apiProjectSubmit(p) {
  const prog = yield* projectFor(p.who, p.id, 'manage');
  if (PROJECT_EDITABLE.indexOf(prog.projStatus || PROJECT.DRAFT) < 0) fail('المشروع ' + prog.projStatus);
  const roles = yield* projectRoles(prog.id);
  const miss = projectMissing(prog, roles).concat(requestMissing(prog.request, yield* settings()));
  if (miss.length) fail('أكمل قبل طلب التنفيذ: ' + miss.join('، '));
  const row = yield DB.get('programs', prog.id);
  row.projStatus = PROJECT.SUBMITTED; row.submittedAt = now(); row.returnNote = ''; row.updated = now();
  yield DB.update('programs', row);
  yield* audit(p.who.name, 'طلب تنفيذ مشروع', row.id, row.name);
  const tot = scheduleTotals(prog);
  const cost = roles.reduce(function (a, r) { return a + num(r.count); }, 0);
  yield* mailAdmin('طلب تنفيذ مشروع: ' + row.name, 'مشروع بانتظار التعميد',
    '<p>طلب <strong>' + h(p.who.name) + '</strong> تنفيذ مشروع <strong>' + h(row.name) + '</strong> (' + h(prog.gherasProgram) + ').</p>' +
    '<p>' + fmtDate(prog.startDate) + ' — ' + fmtDate(prog.endDate) + '، ' + h(scheduleText(prog.schedule)) + '، ' + toAr(tot.sessions) + ' يوم دوام، ' + toAr(cost) + ' متطوع في ' + toAr(roles.length) + ' أدوار.</p>');
  yield* alertStaffRole('admin', 'مشروع بانتظار التعميد', row);
  const lw = licenseWarning(prog.request);
  if (lw) yield* alertProjectManagers(prog, lw);
  return { projStatus: row.projStatus, licenseWarning: lw };
}
function* apiProjectDecide(p) {
  need(p.who, ['admin']);
  const prog = yield* projectFor(p.who, p.id, 'manage');
  if (prog.projStatus !== PROJECT.SUBMITTED) fail('المشروع ليس بانتظار التعميد');
  const row = yield DB.get('programs', prog.id);
  if (p.decision === 'approve') {
    const lw = licenseWarning(prog.request);
    if (lw) fail(lw);
    row.projStatus = PROJECT.APPROVED; row.state = 'مفتوح'; row.projApprovedAt = now(); row.projApprovedBy = p.who.name;
    if (!row.inviteCode) row.inviteCode = (yield* newToken()).slice(0, 12);
  } else if (p.decision === 'return') {
    const note = str(p.note, 1500); if (!note) fail('اكتب ملاحظة الإعادة');
    row.projStatus = PROJECT.RETURNED; row.returnNote = note;
  } else fail('قرار غير معروف');
  row.updated = now();
  yield DB.update('programs', row);
  yield Cache.del('config');
  yield* audit(p.who.name, p.decision === 'approve' ? 'تعميد مشروع' : 'إعادة مشروع', row.id, row.name + (row.returnNote && p.decision !== 'approve' ? ' — ' + row.returnNote : ''));
  const fresh = programFromRow(row);
  if (p.decision === 'approve') yield* alertProjectManagers(fresh, 'عُمّد المشروع، وصار رابط الدعوة جاهزا لإرساله للمتطوعين');
  else yield* alertProjectManagers(fresh, 'أُعيد المشروع للتعديل: ' + row.returnNote.slice(0, 200));
  return { projStatus: row.projStatus, inviteLink: row.inviteCode ? yield* inviteLink(fresh) : '' };
}
function* apiProjectClose(p) {
  need(p.who, ['admin']);
  const prog = yield* projectFor(p.who, p.id, 'manage');
  const row = yield DB.get('programs', prog.id);
  if (p.reopen) { if (row.projStatus !== PROJECT.CLOSED) fail('المشروع ليس منتهيا'); row.projStatus = PROJECT.APPROVED; row.state = 'مفتوح'; }
  else { row.projStatus = PROJECT.CLOSED; row.state = 'مغلق'; }
  row.updated = now();
  yield DB.update('programs', row);
  yield Cache.del('config');
  yield* audit(p.who.name, p.reopen ? 'إعادة فتح مشروع' : 'إنهاء مشروع', row.id, row.name);
  return { projStatus: row.projStatus };
}
// فتح التسجيل وإغلاقه مؤقتا (بعد التعميد)
function* apiProjectState(p) {
  const prog = yield* projectFor(p.who, p.id, 'manage');
  if (prog.projStatus !== PROJECT.APPROVED) fail('يفتح التسجيل بعد التعميد');
  const row = yield DB.get('programs', prog.id);
  row.state = p.open ? 'مفتوح' : 'مغلق'; row.updated = now();
  yield DB.update('programs', row);
  yield Cache.del('config');
  return { state: row.state };
}

// ——— نسخ مشروع سابق ———
function* apiProjectClone(p) {
  const who = p.who;
  if (!has(who, 'admin') && who.roles.indexOf('pm') < 0) fail('النسخ لمدير المشروع أو الإدارة', 'perm');
  const src = yield DB.get('programs', p.id);
  if (!src || src.kind !== 'project') fail('المشروع غير موجود');
  const sp = programFromRow(src);
  if (!isManager(who, sp) && !has(who, 'admin')) fail('تنسخ مشاريعك فقط', 'perm');
  const o = clone(src);
  Object.assign(o, { id: yield* newId('p'), order: String(yield DB.count('programs')), name: str(src.name + ' (نسخة)', 120),
    projStatus: PROJECT.DRAFT, state: 'مغلق', startDate: '', endDate: '', hours: '', inviteCode: '', submittedAt: '', projApprovedAt: '', projApprovedBy: '',
    returnNote: '', clonedFrom: src.id, createdBy: who.name, created: now(), updated: now(), deputyId: src.deputyId,
    managerId: who.kind === 'staff' && who.roles.indexOf('pm') >= 0 ? who.id : src.managerId });
  yield DB.insert('programs', o);
  const roles = yield* projectRoles(src.id);
  for (let i = 0; i < roles.length; i++) {
    const r = clone(roles[i]); r.id = yield* newId('r'); r.projectId = o.id; r.updated = now(); r.dates = ''; r.days = '';
    yield DB.insert('roles', r);
  }
  yield* audit(who.name, 'نسخ مشروع', o.id, 'من ' + src.name);
  return { id: o.id };
}

// ——— التنبيهات ———
function* alertProjectManagers(prog, what) {
  const ids = [prog.managerId, prog.deputyId].filter(Boolean);
  for (let i = 0; i < ids.length; i++) {
    const st = yield DB.get('staff', ids[i]);
    if (!st || st.active === NO) continue;
    const link = yield* magicLink(st.id, 'project', prog.id, 7);
    yield* notify(st, 'staff_alert', [firstName(st.name), what, prog.name, link], { link: link, linkText: 'فتح المشروع', ref: prog.id });
  }
}
function* alertStaffRole(role, what, row) {
  const list = (yield* staffList()).filter(function (s) { return staffRoles(s).indexOf(role) >= 0; });
  for (let i = 0; i < list.length; i++) {
    const link = yield* magicLink(list[i].id, 'project', row.id, 7);
    yield* notify(list[i], 'staff_alert', [firstName(list[i].name), what, row.name, link], { link: link, linkText: 'فتح المشروع', ref: row.id });
  }
}

// موقع الحضور من رابط خرائط Google: الروابط المختصرة (maps.app.goo.gl) تُفتح هنا لأن المتصفح لا يقرأ وجهتها
function geoFromText(t) {
  t = String(t || '');
  try { t = decodeURIComponent(t); } catch (e) { /* يبقى كما هو */ }
  const pats = [/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/, /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/, /[?&](?:q|ll|query|destination|center)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /\/maps\/search\/(-?\d{1,2}\.\d+),\s*\+?(-?\d{1,3}\.\d+)/, /\[(-?\d{1,2}\.\d{4,}),(-?\d{1,3}\.\d{4,})\]/];
  for (let i = 0; i < pats.length; i++) {
    const m = t.match(pats[i]);
    if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180) return { lat: +(+m[1]).toFixed(6), lng: +(+m[2]).toFixed(6) };
  }
  return null;
}
function* apiGeoResolve(p) {
  const url = str(p.url, 600);
  const g0 = geoFromText(url); if (g0) return g0;
  let host = '';
  try { host = new URL(url).hostname.toLowerCase(); } catch (e) { fail('الرابط غير صحيح'); }
  if (!/^(maps\.app\.goo\.gl|goo\.gl|g\.co|(www\.|maps\.)?google\.[a-z.]+)$/.test(host)) fail('الصق رابطا من خرائط Google');
  const r = yield Net.fetch(url, { method: 'get', headers: { 'user-agent': 'Mozilla/5.0', 'accept-language': 'ar' } });
  const g = geoFromText(r.url) || geoFromText(r.text);
  if (!g) fail('تعذر قراءة الموقع من الرابط، افتح الموقع في الخرائط وانسخ الرابط من شريط العنوان');
  return g;
}
route('geoResolve', apiGeoResolve, ['admin', 'pm', 'deputy', 'programs']);
route('projects', apiProjects, ['pm', 'deputy', 'programs', 'exec', 'finance', 'platform']);
route('projectGet', apiProjectGet, ['pm', 'deputy', 'programs', 'exec', 'finance', 'platform']);
route('projectSave', apiProjectSave, ['pm']);
route('projectSetManager', apiProjectSetManager, ['admin']);
route('projectSetDeputy', apiProjectSetDeputy, ['pm']);
route('projectSubmit', apiProjectSubmit, ['pm']);
route('projectDecide', apiProjectDecide, ['admin']);
route('projectClose', apiProjectClose, ['admin']);
route('projectState', apiProjectState, ['pm']);
route('projectClone', apiProjectClone, ['pm']);
route('projectFile', apiProjectFile, ['pm']);
route('projectFileGet', apiProjectFileGet, ['pm', 'deputy', 'programs', 'exec', 'finance']);

// ———— core/31-joining.js ————
/* الجزء الثاني: الانضمام والاعتماد وبوابة المتطوع.
 * - رابط دعوة لكل مشروع: يرى المتطوع الدور ومهامه وساعاته وتكاليفه قبل الالتزام، وتنتقل كلها إلى ميثاقه.
 * - ربط المتطوع بكوده في ورقة Data (استيراد الورقة كما هي): تظهر بياناته عند إدخال هويته.
 * - من عمره أقل من ١٨ يوقّع ولي أمره الميثاق بنفس آلية صاحب العمل (10-phase1.js: SIGNERS).
 * - لا تسكين في دور فيه تعامل مباشر مع الأطفال قبل استيفاء متطلبات الحماية المعتمدة.
 * - مدير المشروع يوافق ويسكّن ثم يرسل، والإدارة تعمّد (apiApprove في 10-phase1.js)، مع تنبيهات الواتساب.
 * - المهام الطارئة: تضاف قبل موعدها ولو في نفس اليوم، بمبرر واعتماد الإدارة.
 * - بوابة المتطوع: دوره ومواعيده وساعاته المعتمدة ومتطلبات الحماية وشهادة الخبرة. */

const PROT = { OK: 'مستوفى', PENDING: 'بانتظار التحقق', REJECTED: 'مرفوض', EXPIRED: 'منتهي', MISSING: 'غير مستوفى' };
const TASK = { PENDING: 'بانتظار الاعتماد', APPROVED: 'معتمدة', REJECTED: 'مرفوضة' };
const LIVE_REG = [STATUS.GUARDIAN, STATUS.EMPLOYER, STATUS.PM, STATUS.ASSIGNED, STATUS.PENDING, STATUS.CHANGES, STATUS.APPROVED];

// ===================== الموظف الحكومي: حد الساعات الشهري =====================
/* يُقبل الموظف الحكومي، والعبرة بساعاته: لا تتجاوز ١٠٠ ساعة في الشهر الميلادي، مجموعة من كل تسجيلاته القائمة
 * في غراس (وثيقة النطاق: «سقف لساعات المتطوع في غراس كلها لا في البرنامج وحده»). التطوع العام بلا ساعات فيُقبل دائما. */
const GOV_MONTH_HOURS = 100;
function monthName(k) { const m = String(k).match(/^(\d{4})-(\d{2})$/); return m ? MONTHS_AR[+m[2] - 1] + ' ' + toAr(m[1]) : ''; }
function addMonthHours(out, k, h) { if (h > 0) out[k] = round2((out[k] || 0) + h); }
// ساعات الدور في كل شهر { 'yyyy-mm': ساعات } بنفس حساب ساعات الدور (أول «عدد أيام الدور» من أيام المشروع)
function roleMonthHours(prog, role) { return roleHoursBy(prog, role, function (d) { return d.slice(0, 7); }); }
// ساعات الدور مجمّعة بمفتاح من التاريخ (الشهر أو الأسبوع)
function roleHoursBy(prog, role, keyOf) {
  const ss = roleSessions(prog, role), out = {};
  ss.forEach(function (x) { addMonthHours(out, keyOf(x.date), x.hours); });
  if (!ss.length && num(role.hours)) addMonthHours(out, keyOf(String(prog.startDate || today()).slice(0, 10)), num(role.hours)); // بلا جدول: كل الساعات في البداية
  return out;
}
// ساعات العمل التطوعي في الأسبوع (للميثاق): أعلى أسبوع، والأسبوع يبدأ الأحد
function weekStart(d) { return addDays(d, -weekday(d)); }
function roleWeekHours(prog, role) {
  if (!prog || !role) return 0;
  const by = roleHoursBy(prog, role, weekStart);
  return Object.keys(by).reduce(function (m, k) { return Math.max(m, by[k]); }, 0);
}
function programWeekHours(prog) {
  const out = {}, a = timeToMin(prog.timeFrom), b = timeToMin(prog.timeTo), days = prog.days || [];
  const daily = a != null && b != null && b > a ? (b - a) / 60 : 0;
  if (daily && prog.startDate && prog.endDate && days.length)
    for (let d = prog.startDate, i = 0; d <= prog.endDate && i < 800; d = addDays(d, 1), i++) if (days.indexOf(DAYS[weekday(d)]) >= 0) addMonthHours(out, weekStart(d), daily);
  return Object.keys(out).reduce(function (m, k) { return Math.max(m, out[k]); }, 0);
}
// فترة العمل: صباحية أو مسائية من وقت البداية
function workPeriod(prog) {
  let from = prog && prog.timeFrom;
  if (!from && prog && prog.kind === 'project') { const ss = projectSessions(prog); if (ss.length) from = ss[0].from; }
  const m = timeToMin(from);
  return m == null ? '' : m < 12 * 60 ? 'فترة صباحية' : 'فترة مسائية';
}
// البرنامج (بلا أدوار): أيامه في كل شهر × ساعات اليوم
function programMonthHours(prog) {
  const out = {}, a = timeToMin(prog.timeFrom), b = timeToMin(prog.timeTo), days = prog.days || [];
  const daily = a != null && b != null && b > a ? (b - a) / 60 : 0;
  if (daily && prog.startDate && prog.endDate && days.length)
    for (let d = prog.startDate, i = 0; d <= prog.endDate && i < 800; d = addDays(d, 1), i++) if (days.indexOf(DAYS[weekday(d)]) >= 0) addMonthHours(out, d.slice(0, 7), daily);
  if (!Object.keys(out).length && num(prog.hours)) addMonthHours(out, String(prog.startDate || today()).slice(0, 7), num(prog.hours));
  return out;
}
function* regMonthHours(g, progs) {
  const prog = progs[g.programId] || (progs[g.programId] = yield* getProgram(g.programId));
  if (!prog || prog.kind === 'general') return {};
  if (prog.kind === 'project') { const role = g.roleId ? yield DB.get('roles', g.roleId) : null; return role ? roleMonthHours(prog, role) : {}; }
  return programMonthHours(prog);
}
// أكبر تجاوز للحد بإضافة ساعات جديدة إلى ساعات المتطوع القائمة، أو null
function* govOver(nationalId, add, exceptRegId) {
  const regs = (yield DB.find('regs', { nationalId: nationalId })).filter(function (g) { return LIVE_REG.indexOf(g.status) >= 0 && g.regId !== exceptRegId; });
  const have = {}, progs = {};
  for (let i = 0; i < regs.length; i++) { const m = yield* regMonthHours(regs[i], progs); Object.keys(m).forEach(function (k) { addMonthHours(have, k, m[k]); }); }
  let worst = null;
  Object.keys(add).forEach(function (k) {
    const t = round2((have[k] || 0) + add[k]);
    if (t > GOV_MONTH_HOURS && (!worst || t > worst.hours)) worst = { month: k, hours: t, own: add[k], other: have[k] || 0 };
  });
  return worst;
}
function govOverText(w, who) {
  const m = monthName(w.month), lim = toAr(GOV_MONTH_HOURS);
  const you = who === 'pm' ? 'ساعات المتطوع' : 'ساعاتك';
  if (w.other) return 'لا تتجاوز ساعات الموظف الحكومي ' + lim + ' ساعة في الشهر، ومع ' + you + ' في مشاريع أخرى تصل في ' + m + ' إلى ' + toAr(w.hours) + ' ساعة. ' + (who === 'pm' ? 'اختر دورا بساعات أقل' : 'اختر دورا بساعات أقل');
  return 'لا تتجاوز ساعات الموظف الحكومي ' + lim + ' ساعة في الشهر، وساعات هذا الدور في ' + m + ' ' + toAr(w.own) + ' ساعة. اختر دورا بساعات أقل';
}
function* govCheck(nationalId, prog, role, exceptRegId, who) {
  if (!prog || prog.kind === 'general') return;
  const add = prog.kind === 'project' ? (role ? roleMonthHours(prog, role) : {}) : programMonthHours(prog);
  const w = yield* govOver(nationalId, add, exceptRegId);
  if (w) fail(govOverText(w, who), 'gov');
}
// للواجهة قبل الإرسال: هل يناسب الدور الموظف الحكومي مع تسجيلاته الأخرى؟
function* apiGovCheck(p) {
  const id = digits(p.nationalId);
  if (!okId(id)) fail('رقم الهوية غير صحيح');
  const n = Number((yield Cache.get('govchk_n')) || 0);
  if (n >= CONFIG.LOOKUP_LIMIT) fail('يوجد ضغط الآن، حاول بعد قليل');
  yield Cache.put('govchk_n', String(n + 1), 600);
  let prog, role = null;
  if (p.code) {
    prog = yield* projectByInvite(p.code);
    role = (yield* projectRoles(prog.id)).filter(function (x) { return x.id === p.roleId; })[0] || null;
  } else prog = yield* getProgram(p.programId);
  try { yield* govCheck(id, prog, role, '', 'me'); } catch (e) { if (e && e.code === 'gov') return { fits: false, msg: e.message }; throw e; }
  return { fits: true };
}

// ===================== الجوال والبريد لهوية واحدة =====================
// لا يُقبل جوال أو بريد مرتبط بهوية أخرى في سجل المتطوعين.
// وفي البيانات القديمة التي تكرر فيها الرقم بهويتين، يبقى لأسبقهما تسجيلا.
function* contactTaken(person) {
  const phone = normPhone(person.phone), email = String(person.email || '').toLowerCase();
  const vols = yield DB.all('volunteers'), out = { phone: false, email: false };
  const mine = vols.filter(function (v) { return v.nationalId === person.nationalId; })[0];
  vols.forEach(function (v) {
    if (v.nationalId === person.nationalId) return;
    if (mine && mine.created && v.created && mine.created < v.created) return; // هو الأسبق

    if (phone && normPhone(v.phone) === phone) out.phone = true;
    if (email && String(v.email || '').toLowerCase() === email) out.email = true;
  });
  return out;
}
const CONTACT_MSG = { phone: 'رقم الجوال هذا مسجل بهوية أخرى لدينا. اكتب رقم جوالك أنت', email: 'البريد الإلكتروني هذا مسجل بهوية أخرى لدينا. اكتب بريدك أنت' };
function* assertContact(person) {
  const t = yield* contactTaken(person);
  if (t.phone) fail(CONTACT_MSG.phone, 'phone');
  if (t.email) fail(CONTACT_MSG.email, 'email');
}
function* apiContactCheck(p) {
  const id = digits(p.nationalId);
  if (!okId(id)) return { phone: '', email: '' };
  const n = Number((yield Cache.get('contact_n')) || 0);
  if (n >= CONFIG.LOOKUP_LIMIT) return { phone: '', email: '' }; // الخادم يتحقق عند الإرسال على كل حال
  yield Cache.put('contact_n', String(n + 1), 600);
  const t = yield* contactTaken({ nationalId: id, phone: digits(p.phone), email: str(p.email, 120) });
  return { phone: t.phone ? CONTACT_MSG.phone : '', email: t.email ? CONTACT_MSG.email : '' };
}

// ===================== رابط الدعوة =====================
function* projectByInvite(code) {
  code = str(code, 40);
  if (!/^[a-f0-9]{8,}$/.test(code)) fail('رابط الدعوة غير صحيح');
  const row = yield DB.one('programs', { inviteCode: code });
  if (!row || row.kind !== 'project') fail('رابط الدعوة غير صحيح');
  return programFromRow(row);
}
function* apiJoinInfo(p) {
  const prog = yield* projectByInvite(p.code);
  if (prog.projStatus === PROJECT.CLOSED) fail('انتهى هذا المشروع');
  if (prog.projStatus !== PROJECT.APPROVED) fail('المشروع لم يُعمّد بعد');
  const regs = yield DB.all('regs');
  const o = publicProgram(prog, regs); delete o.platform;
  if (!o.charterText) o.charterText = yield* defaultText();
  const roles = (yield* projectRoles(prog.id)).map(function (r) {
    const x = publicRole(r);
    x.taken = regs.filter(function (g) { return g.roleId === r.id && LIVE_REG.indexOf(g.status) >= 0; }).length;
    x.left = Math.max(0, x.count - x.taken);
    const mh = roleMonthHours(prog, r);
    x.monthMax = Object.keys(mh).reduce(function (a, k) { return Math.max(a, mh[k]); }, 0);
    x.weekHours = round2(roleWeekHours(prog, r));
    return x;
  });
  const s = yield* settings();
  o.managerName = (yield* withManager(Object.assign({}, prog))).managerName;
  return { program: o, roles: roles, govMonthHours: GOV_MONTH_HOURS, scheduleText: scheduleText(prog.schedule), totals: scheduleTotals(prog), open: prog.state === 'مفتوح', minorAge: s.minorAge };
}

// ===================== ورقة Data (الأكواد وبيانات الصرف) =====================
// الصفوف تأتي من الواجهة بعد قراءة ملف Excel: { code, name, nationalId, phone, email, birthDate, nationality, programs, bankName, iban, holder, qualification, major, district }
function* apiImportData(p) {
  const rows = Array.isArray(p.rows) ? p.rows.slice(0, 5000) : [];
  if (!rows.length) fail('لا توجد صفوف');
  const pays = {}, vols = {};
  (yield DB.all('payees')).forEach(function (x) { pays[x.nationalId] = x; });
  (yield DB.all('volunteers')).forEach(function (x) { vols[x.nationalId] = x; });
  const outP = [], outV = [], errors = [];
  let added = 0, updated = 0;
  rows.forEach(function (x, i) {
    const id = digits(x.nationalId), code = str(x.code, 30);
    if (!okId(id)) { errors.push({ row: x.row || i + 1, error: 'رقم هوية غير صحيح', name: str(x.name, 80) }); return; }
    if (!code) { errors.push({ row: x.row || i + 1, error: 'بلا كود', name: str(x.name, 80) }); return; }
    const iban = String(x.iban || '').replace(/\s+/g, '').toUpperCase();
    const old = pays[id];
    const pr = Object.assign(old || blankRow('payees'), { nationalId: id, code: code, name: str(x.name, 120) || (old && old.name) || '',
      bankName: str(x.bankName, 60) || (old && old.bankName) || '', iban: /^SA\d{22}$/.test(iban) ? iban : (old && old.iban) || '',
      extra: JSON.stringify({ programs: str(x.programs, 300), holder: str(x.holder, 60), phone: digits(x.phone) }), source: 'ورقة Data', updated: now() });
    pays[id] = pr; outP.push(pr);
    if (old) updated++; else added++;
    // سجل المتطوعين: نكمل الفارغ فقط، ونربط الكود
    const v = vols[id] || Object.assign(blankRow('volunteers'), { nationalId: id, created: now(), source: 'ورقة Data' });
    const set = function (k, val) { if (val && !v[k]) v[k] = val; };
    set('name', str(x.name, 120)); const ph = digits(x.phone); set('phone', ph.length === 9 && ph[0] === '5' ? '0' + ph : ph);
    set('email', str(x.email, 120).toLowerCase()); set('birthDate', /^\d{4}-\d{2}-\d{2}$/.test(x.birthDate || '') ? x.birthDate : '');
    set('qualification', str(x.qualification, 60)); set('major', str(x.major, 60)); set('district', str(x.district, 60));
    const nat = str(x.nationality, 40);
    if (nat && !v.nationality) { if (/سعود/.test(nat)) v.nationality = 'سعودي'; else { v.nationality = 'غير سعودي'; v.nationalityName = nat; } }
    v.code = code; v.updated = now();
    vols[id] = v; outV.push(v);
  });
  if (outP.length) yield DB.save('payees', outP);
  if (outV.length) yield DB.save('volunteers', outV);
  // التسجيلات القائمة تأخذ الكود
  const regs = (yield DB.all('regs')).filter(function (r) { return !r.code && pays[r.nationalId]; });
  regs.forEach(function (r) { r.code = pays[r.nationalId].code; });
  if (regs.length) yield DB.save('regs', regs);
  yield* audit(p.who.name, 'استيراد ورقة Data', '', added + ' جديد، ' + updated + ' محدث');
  return { added: added, updated: updated, errors: errors.slice(0, 200), linkedRegs: regs.length };
}
function* apiDataSummary(p) {
  const pays = yield DB.all('payees');
  const vols = yield DB.all('volunteers');
  const regs = (yield DB.all('regs')).filter(function (r) { return r.status === STATUS.APPROVED && r.roleId; });
  const noCode = regs.filter(function (r) { return !r.code; }).map(function (r) { return { regId: r.regId, name: r.name, nationalId: r.nationalId, programName: r.programName }; });
  const q = str(p.q, 60), dq = digits(q);
  const found = q.length >= 2 ? pays.filter(function (x) { return String(x.name).indexOf(q) >= 0 || x.code === q || (dq.length >= 4 && x.nationalId.indexOf(dq) >= 0); }).slice(0, 30)
    .map(function (x) { return { nationalId: x.nationalId, code: x.code, name: x.name, bankName: x.bankName, iban: maskIban(x.iban) }; }) : [];
  return { payees: pays.length, withIban: pays.filter(function (x) { return x.iban; }).length, coded: vols.filter(function (v) { return v.code; }).length,
    noCode: noCode, found: found, lastImport: pays.reduce(function (a, x) { return x.updated > a ? x.updated : a; }, '') };
}
// ربط يدوي لكود متطوع (لمن ليس في ورقة Data بعد)
function* apiSetCode(p) {
  const id = digits(p.nationalId), code = str(p.code, 30);
  if (!okId(id) || !code) fail('رقم الهوية والكود مطلوبان');
  const v = yield DB.get('volunteers', id); if (!v) fail('المتطوع غير موجود في السجل');
  v.code = code; v.updated = now(); yield DB.update('volunteers', v);
  const regs = (yield DB.find('regs', { nationalId: id })); regs.forEach(function (r) { r.code = code; });
  if (regs.length) yield DB.save('regs', regs);
  yield* audit(p.who.name, 'ربط كود', id, code);
  return {};
}

// ===================== متطلبات حماية الطفل =====================
// مستمدة من نظام حماية الطفل (المرسوم الملكي م/١٤ وتعديلاته)، وتعدّل من الإدارة
function* seedProtReqs() {
  const list = [
    ['إقرار الالتزام بنظام حماية الطفل',
      'أقرّ بأني اطلعت على نظام حماية الطفل، وألتزم بحماية الأطفال من كل أشكال الإيذاء والإهمال: الإساءة الجسدية أو النفسية أو الجنسية، والكلمات المسيئة التي تحط من كرامة الطفل، والتمييز ضده، وتعريضه لمشاهد غير مناسبة لسنه، وكل ما يهدد سلامته أو صحته الجسدية أو النفسية. وأتعهد بإبلاغ الجهات المختصة والجمعية فورا عند اطلاعي على أي حالة إيذاء أو إهمال (المادة الحادية والعشرون)، وأعلم أن مخالفة ذلك تعرضني للعقوبات المقررة نظاما.',
      NO, ''],
    ['شهادة خلو سوابق', 'ارفع صورة شهادة خلو السوابق سارية (من أبشر أو الجهة المختصة).', YES, '12'],
    ['دورة في حماية الطفل', 'ارفع شهادة حضور دورة أو ورشة في حماية الطفل أو التعامل الآمن مع الأطفال.', YES, '24']
  ];
  for (let i = 0; i < list.length; i++) {
    yield DB.insert('protReqs', Object.assign(blankRow('protReqs'), { id: yield* newId('pr'), order: String(i), title: list[i][0], desc: list[i][1],
      needsFile: list[i][2], validMonths: list[i][3], active: YES, updated: now() }));
  }
}
function* activeProtReqs() { return (yield DB.all('protReqs')).filter(function (x) { return x.active !== NO; }).sort(function (a, b) { return num(a.order) - num(b.order); }); }
function* protectionStatus(nid) {
  const reqs = yield* activeProtReqs();
  const mine = yield DB.find('protection', { nationalId: String(nid) });
  const items = reqs.map(function (q) {
    // الأحدث (وعند تساوي الوقت: الأخير إدخالا)
    let last = null;
    mine.forEach(function (x) { if (x.reqId === q.id && (!last || String(x.submittedAt) >= String(last.submittedAt))) last = x; });
    let st = last ? last.status : PROT.MISSING;
    if (st === PROT.OK && last.expiresAt && last.expiresAt < today()) st = PROT.EXPIRED;
    return { reqId: q.id, title: q.title, desc: q.desc, needsFile: q.needsFile === YES, status: st, note: last ? last.note : '', expiresAt: last ? last.expiresAt : '',
      submittedAt: last ? last.submittedAt : '', id: last ? last.id : '' };
  });
  return { ok: items.every(function (x) { return x.status === PROT.OK; }), items: items };
}
function* assertProtection(r, role) {
  role = role || (r.roleId ? yield DB.get('roles', r.roleId) : null);
  if (!role || role.childContact !== YES) return;
  const st = yield* protectionStatus(r.nationalId);
  if (!st.ok) {
    const miss = st.items.filter(function (x) { return x.status !== PROT.OK; }).map(function (x) { return x.title + ' (' + x.status + ')'; });
    fail('دور «' + role.title + '» فيه تعامل مباشر مع الأطفال، ولم يستوف المتطوع متطلبات الحماية: ' + miss.join('، '));
  }
}
// المتطوع يستوفي من رابط متابعته: إقرار أو مرفق
function* apiProtSubmit(p) {
  const r = yield* regByToken(p.token);
  const q = yield DB.get('protReqs', p.reqId);
  if (!q || q.active === NO) fail('المتطلب غير موجود');
  const st = yield* protectionStatus(r.nationalId);
  const cur = st.items.filter(function (x) { return x.reqId === q.id; })[0];
  if (cur && (cur.status === PROT.OK || cur.status === PROT.PENDING)) fail(cur.status === PROT.OK ? 'هذا المتطلب مستوفى' : 'المرفق بانتظار التحقق');
  const row = Object.assign(blankRow('protection'), { id: yield* newId('pv'), nationalId: r.nationalId, reqId: q.id, submittedAt: now() });
  if (q.needsFile === YES) {
    const f = p.file || {};
    const b64 = String(f.b64 || '').split(',').pop();
    if (!b64) fail('ارفع الملف');
    if (b64.length * 3 / 4 > CONFIG.MAX_FILE_MB * 1048576) fail('الملف كبير');
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.mime || '')) fail('الملف صورة أو PDF');
    row.fileId = yield Files.put('protection', q.title + ' - ' + r.name + ' - ' + r.nationalId + (f.mime === 'application/pdf' ? '.pdf' : '.jpg'), f.mime, b64, r.nationalId);
    row.status = PROT.PENDING;
  } else {
    if (!p.ack) fail('وافق على الإقرار');
    row.status = PROT.OK; row.verifiedBy = 'إقرار إلكتروني من ' + r.name; row.verifiedAt = now();
    if (num(q.validMonths)) row.expiresAt = addDays(today(), Math.round(num(q.validMonths) * 30.4));
  }
  yield DB.insert('protection', row);
  if (row.status === PROT.PENDING) yield* mailAdmin('مرفق حماية بانتظار التحقق: ' + r.name, 'تحقق من مرفق حماية', '<p>رفع <strong>' + h(r.name) + '</strong> «' + h(q.title) + '». راجعه من تبويب «الحماية».</p>');
  return { status: row.status };
}
function* apiProtQueue(p) {
  const reqs = {}; (yield DB.all('protReqs')).forEach(function (q) { reqs[q.id] = q; });
  const vols = {}; (yield DB.all('volunteers')).forEach(function (v) { vols[v.nationalId] = v; });
  const rows = (yield DB.all('protection')).filter(function (x) { return p.all ? true : x.status === PROT.PENDING; })
    .sort(function (a, b) { return String(b.submittedAt).localeCompare(String(a.submittedAt)); }).slice(0, 300);
  return { items: rows.map(function (x) { return { id: x.id, nationalId: x.nationalId, name: (vols[x.nationalId] || {}).name || '', req: (reqs[x.reqId] || {}).title || '', status: x.status,
    submittedAt: x.submittedAt, hasFile: !!x.fileId, note: x.note, expiresAt: x.expiresAt, verifiedBy: x.verifiedBy }; }), reqs: (yield* activeProtReqs()).concat([]).map(function (q) {
    return { id: q.id, title: q.title, desc: q.desc, needsFile: q.needsFile === YES, validMonths: q.validMonths, order: num(q.order) }; }) };
}
function* apiProtFile(p) {
  const x = yield DB.get('protection', p.id); if (!x || !x.fileId) fail('لا يوجد مرفق');
  return yield* fileOut(x.fileId);
}
function* apiProtReview(p) {
  const x = yield DB.get('protection', p.id); if (!x) fail('غير موجود');
  if (x.status !== PROT.PENDING) fail('ليس بانتظار التحقق');
  const q = yield DB.get('protReqs', x.reqId);
  if (p.decision === 'approve') {
    x.status = PROT.OK;
    const exp = str(p.expiresAt, 10);
    x.expiresAt = /^\d{4}-\d{2}-\d{2}$/.test(exp) ? exp : q && num(q.validMonths) ? addDays(today(), Math.round(num(q.validMonths) * 30.4)) : '';
  } else if (p.decision === 'reject') {
    const note = str(p.note, 500); if (!note) fail('اكتب السبب');
    x.status = PROT.REJECTED; x.note = note;
  } else fail('قرار غير معروف');
  x.verifiedBy = p.who.name; x.verifiedAt = now();
  yield DB.update('protection', x);
  yield* audit(p.who.name, p.decision === 'approve' ? 'قبول متطلب حماية' : 'رفض متطلب حماية', x.nationalId, q ? q.title : '');
  const r = (yield DB.find('regs', { nationalId: x.nationalId })).filter(function (g) { return LIVE_REG.indexOf(g.status) >= 0; }).pop();
  if (r) yield* notify({ phone: r.phone, email: r.email, name: r.name }, 'volunteer_update', [firstName(r.name), r.programName,
    (q ? q.title : 'متطلب الحماية') + ': ' + (x.status === PROT.OK ? 'قُبل' : 'لم يُقبل — ' + x.note), yield* trackLink(r)], { ref: r.regId, link: yield* trackLink(r), linkText: 'متابعة' });
  return { status: x.status };
}
function* apiProtReqsSave(p) {
  const list = Array.isArray(p.reqs) ? p.reqs.slice(0, 30) : [];
  const old = yield DB.all('protReqs'), keep = {};
  for (let i = 0; i < list.length; i++) {
    const x = list[i] || {};
    const title = str(x.title, 150); if (!title) fail('اكتب عنوان المتطلب رقم ' + toAr(i + 1));
    let o = x.id ? old.filter(function (q) { return q.id === x.id; })[0] : null;
    const isNew = !o;
    o = o || Object.assign(blankRow('protReqs'), { id: yield* newId('pr') });
    Object.assign(o, { order: String(i), title: title, desc: str(x.desc, 3000), needsFile: x.needsFile ? YES : NO,
      validMonths: String(Math.max(0, Math.round(num(x.validMonths))) || ''), active: YES, updated: now() });
    if (isNew) yield DB.insert('protReqs', o); else yield DB.update('protReqs', o);
    keep[o.id] = 1;
  }
  // المتطلب المحذوف يوقف ولا يمسح (لحفظ سجل الاستيفاء)
  const off = old.filter(function (q) { return !keep[q.id] && q.active !== NO; });
  off.forEach(function (q) { q.active = NO; q.updated = now(); });
  if (off.length) yield DB.save('protReqs', off);
  yield* audit(p.who.name, 'تعديل متطلبات الحماية', '', list.map(function (x) { return x.title; }).join('، '));
  return {};
}

// ===================== مدير المشروع: الموافقة والتسكين والإرسال =====================
// صلاحية الوصول لتسجيل: الإدارة، أو فريق مشروعه
function* assertRegAccess(who, r) {
  if (has(who, 'admin')) return;
  const prog = yield* getProgram(r.programId);
  if (!prog || prog.kind !== 'project' || !isProjectStaff(who, prog)) fail('ليس لديك صلاحية على هذا التسجيل', 'perm');
}
function* apiPmAssign(p) {
  const r = yield* regById(p.regId);
  yield* assertRegAccess(p.who, r);
  const prog = yield* getProgram(r.programId);
  if (!prog || prog.kind !== 'project') fail('التسجيل ليس في مشروع');
  if ([STATUS.PM, STATUS.ASSIGNED].indexOf(r.status) < 0) fail('التسجيل ' + r.status);
  const role = (yield* projectRoles(prog.id)).filter(function (x) { return x.id === (p.roleId || r.roleId); })[0];
  if (!role) fail('اختر الدور');
  if (role.id !== r.roleId) {
    const taken = (yield DB.find('regs', { roleId: role.id })).filter(function (g) { return LIVE_REG.indexOf(g.status) >= 0 && g.regId !== r.regId; }).length;
    if (num(role.count) && taken >= num(role.count)) fail('اكتمل العدد في دور «' + role.title + '»');
  }
  yield* assertProtection(r, role);
  const vol = yield DB.get('volunteers', r.nationalId);
  if (vol && vol.govEmployee === 'نعم') yield* govCheck(r.nationalId, prog, role, r.regId, 'pm');
  const changed = r.roleId && role.id !== r.roleId;
  r.roleId = role.id; r.roleTitle = role.title; r.status = STATUS.ASSIGNED; r.pmBy = p.who.name; r.pmAt = now(); r.updated = now();
  if (changed && r.draftId) { yield Files.del(r.draftId); r.draftId = ''; } // الميثاق يتجدد بالدور الجديد
  yield DB.update('regs', r);
  yield* audit(p.who.name, 'موافقة وتسكين', r.regId, role.title);
  return { status: r.status, roleTitle: r.roleTitle };
}
function* apiPmSend(p) {
  const prog = yield* projectFor(p.who, p.projectId, 'staff');
  let regs = (yield DB.find('regs', { programId: prog.id })).filter(function (r) { return r.status === STATUS.ASSIGNED; });
  if (Array.isArray(p.regIds) && p.regIds.length) regs = regs.filter(function (r) { return p.regIds.indexOf(r.regId) >= 0; });
  if (!regs.length) fail('لا يوجد مسكّنون بانتظار الإرسال');
  for (let i = 0; i < regs.length; i++) yield* assertProtection(regs[i]);
  regs.forEach(function (r) { r.status = STATUS.PENDING; r.sentAt = now(); r.updated = now(); });
  yield DB.save('regs', regs);
  for (let i = 0; i < regs.length; i++) {
    const r = regs[i], link = yield* trackLink(r);
    yield* notify({ phone: r.phone, email: r.email, name: r.name }, 'volunteer_update', [firstName(r.name), prog.name, 'وافق مدير المشروع وسكّنك في دور ' + r.roleTitle + '، وتسكينك الآن عند الإدارة للتعميد', link], { ref: r.regId, link: link, linkText: 'متابعة' });
  }
  yield* audit(p.who.name, 'إرسال تسكين للإدارة', prog.id, regs.length + ' متطوع');
  yield* mailAdmin('تسكين بانتظار التعميد: ' + prog.name + ' (' + regs.length + ')', 'تسكين بانتظار التعميد',
    '<p>أرسل <strong>' + h(p.who.name) + '</strong> تسكين ' + toAr(regs.length) + ' متطوع في <strong>' + h(prog.name) + '</strong>:</p><ul>' +
    regs.map(function (r) { return '<li>' + h(r.name) + ' — ' + h(r.roleTitle) + '</li>'; }).join('') + '</ul>');
  yield* alertStaffRole('admin', 'تسكين ' + regs.length + ' متطوع بانتظار التعميد', { id: prog.id, name: prog.name });
  return { sent: regs.length };
}
// بعد تعميد الإدارة للتسكين
function* afterAssignmentApproved(r, prog) {
  const link = yield* trackLink(r);
  yield* notify({ phone: r.phone, name: r.name }, 'volunteer_update', [firstName(r.name), prog.name, 'اعتُمد تسكينك في دور ' + r.roleTitle + '، ومن الرابط تحضّر في مواعيدك وتتابع ساعاتك', link], { ref: r.regId, waOnly: true });
  yield* alertProjectManagers(prog, 'عُمّد تسكين ' + r.name + ' (' + r.roleTitle + ')');
}
// قائمة المشروع لفريقه: التسجيلات بتفاصيل التسكين
function* apiProjectRegs(p) {
  const prog = yield* projectFor(p.who, p.projectId, 'staff');
  const regs = yield DB.find('regs', { programId: prog.id });
  const roles = {}; (yield* projectRoles(prog.id)).forEach(function (r) { roles[r.id] = r; });
  const out = [];
  for (let i = 0; i < regs.length; i++) {
    const r = regs[i], role = roles[r.roleId];
    const o = lightReg(r);
    o.roleId = r.roleId; o.pmBy = r.pmBy; o.pmAt = r.pmAt; o.sentAt = r.sentAt; o.code = r.code; o.age = ageOn(J(r.person, {}).birthDate, today());
    o.guardianSignedAt = r.guardianSignedAt; o.employerSignedAt = r.employerSignedAt;
    if (role && role.childContact === YES) o.protection = (yield* protectionStatus(r.nationalId)).ok;
    out.push(o);
  }
  return { regs: out.reverse() };
}

// ===================== المهام الطارئة =====================
// ساعات المتطوع في يوم داخل مشروع واحد: دوام دوره + المهام الطارئة (المعتمدة والمنتظرة) + الساعات الإضافية لذلك اليوم
function* dayLoad(r, prog, date, skipId) {
  const role = r.roleId ? yield DB.get('roles', r.roleId) : null;
  const base = roleSessions(prog, role, date, date).reduce(function (a, x) { return a + x.hours; }, 0);
  const tasks = (yield DB.find('tasks', { projectId: prog.id })).filter(function (t) {
    return t.date === date && t.id !== skipId && t.status !== TASK.REJECTED && J(t.regs, []).indexOf(r.regId) >= 0;
  }).reduce(function (a, t) { return a + num(t.hours); }, 0);
  const extra = (yield DB.find('adjustments', { projectId: prog.id })).filter(function (a) {
    return a.regId === r.regId && a.type === 'hours' && a.date === date && a.id !== skipId && a.status !== TASK.REJECTED;
  }).reduce(function (a, x) { return a + num(x.value); }, 0);
  return { base: round2(base), tasks: round2(tasks), extra: round2(extra), total: round2(base + tasks + extra) };
}
// يرفض ما يجعل يوم المتطوع في المشروع أكثر من ٨ ساعات، ويسمّي من يتجاوزها
function* assertDayCap(prog, regs, date, add, skipId, what) {
  if (add > DAY_CAP) fail(DAY_CAP_MSG + '، و' + what + ' وحدها ' + toAr(add) + ' ساعات');
  const over = [];
  for (let i = 0; i < regs.length; i++) {
    const l = yield* dayLoad(regs[i], prog, date, skipId);
    if (l.total + add > DAY_CAP) {
      const parts = [];
      if (l.base) parts.push(toAr(l.base) + ' دوام');
      if (l.tasks) parts.push(toAr(l.tasks) + ' مهام طارئة');
      if (l.extra) parts.push(toAr(l.extra) + ' ساعات إضافية');
      over.push(regs[i].name + ' (عنده ' + (parts.join(' + ') || 'لا شيء') + '، والمتاح ' + toAr(Math.max(0, round2(DAY_CAP - l.total))) + ')');
    }
  }
  if (over.length) fail(DAY_CAP_MSG + ' (تشمل الدوام والمهام الطارئة والساعات الإضافية). يتجاوزها يوم ' + fmtDate(date) + ': ' + over.join('، '));
}
function* apiTaskRequest(p) {
  const prog = yield* projectFor(p.who, p.projectId, 'staff');
  if (prog.projStatus !== PROJECT.APPROVED) fail('المشروع غير معمّد');
  const x = p.task || {};
  const title = str(x.title, 200); if (!title) fail('اكتب المهمة');
  const reason = str(x.reason, 1000); if (!reason) fail('اكتب المبرر');
  const date = str(x.date, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('حدد التاريخ');
  const from = timeToMin(x.timeFrom); if (from == null) fail('حدد وقت البداية');
  const hours = round2(num(x.hours)); if (!(hours > 0)) fail('ساعات المهمة غير صحيحة');
  if (from + hours * 60 > 1440) fail('المهمة تتجاوز منتصف الليل');
  if (toMs(date, minToTime(from)) <= nowMs()) fail('المهمة الطارئة تضاف قبل موعدها');
  const ids = Array.isArray(x.regIds) ? x.regIds : [];
  const regs = (yield DB.find('regs', { programId: prog.id })).filter(function (r) { return ids.indexOf(r.regId) >= 0 && r.status === STATUS.APPROVED; });
  if (!regs.length) fail('اختر المتطوعين (المعتمدين في المشروع)');
  yield* assertDayCap(prog, regs, date, hours, '', 'المهمة');
  const t = Object.assign(blankRow('tasks'), { id: yield* newId('t'), projectId: prog.id, title: title, date: date, timeFrom: minToTime(from),
    timeTo: minToTime(from + Math.round(hours * 60)), hours: String(hours), reason: reason, regs: JSON.stringify(regs.map(function (r) { return r.regId; })),
    status: TASK.PENDING, requestedBy: p.who.name, requestedAt: now() });
  yield DB.insert('tasks', t);
  yield* audit(p.who.name, 'طلب مهمة طارئة', prog.id, title);
  yield* mailAdmin('مهمة طارئة بانتظار الاعتماد: ' + prog.name, 'مهمة طارئة',
    '<p>طلب <strong>' + h(p.who.name) + '</strong> مهمة «' + h(title) + '» في ' + h(prog.name) + ' يوم ' + fmtDate(date) + ' من ' + fmtTime(t.timeFrom) + ' (' + toAr(hours) + ' ساعات) لـ ' + toAr(regs.length) + ' متطوع.</p><p>المبرر: ' + h(reason) + '</p>');
  yield* alertStaffRole('admin', 'مهمة طارئة بانتظار الاعتماد: ' + title, { id: prog.id, name: prog.name });
  return { id: t.id };
}
function* apiTaskDecide(p) {
  need(p.who, ['admin']);
  const t = yield DB.get('tasks', p.id); if (!t) fail('المهمة غير موجودة');
  if (t.status !== TASK.PENDING) fail('المهمة ' + t.status);
  const prog = yield* getProgram(t.projectId);
  if (p.decision === 'approve') {
    if (toMs(t.date, t.timeFrom) <= nowMs()) fail('فات موعد المهمة');
    const ids = J(t.regs, []), regs = [];
    for (let i = 0; i < ids.length; i++) { const r = yield DB.get('regs', ids[i]); if (r) regs.push(r); }
    yield* assertDayCap(prog, regs, t.date, num(t.hours), t.id, 'المهمة');
    t.status = TASK.APPROVED;
  } else if (p.decision === 'reject') { t.status = TASK.REJECTED; t.note = str(p.note, 500); }
  else fail('قرار غير معروف');
  t.decidedBy = p.who.name; t.decidedAt = now();
  yield DB.update('tasks', t);
  yield* audit(p.who.name, t.status === TASK.APPROVED ? 'اعتماد مهمة طارئة' : 'رفض مهمة طارئة', t.id, t.title);
  if (t.status === TASK.APPROVED) {
    const ids = J(t.regs, []);
    for (let i = 0; i < ids.length; i++) {
      const r = yield DB.get('regs', ids[i]); if (!r) continue;
      const link = yield* trackLink(r);
      yield* notify({ phone: r.phone, email: r.email, name: r.name }, 'task_assigned', [firstName(r.name), prog.name, t.title, fmtDate(t.date) + ' ' + fmtTime(t.timeFrom), link], { ref: r.regId, link: link, linkText: 'التفاصيل' });
    }
  }
  yield* alertProjectManagers(prog, 'المهمة «' + t.title + '» ' + t.status + (t.note ? ': ' + t.note : ''));
  return { status: t.status };
}
function publicTask(t) {
  return { id: t.id, projectId: t.projectId, title: t.title, date: t.date, timeFrom: t.timeFrom, timeTo: t.timeTo, hours: num(t.hours), reason: t.reason,
    regs: J(t.regs, []), status: t.status, requestedBy: t.requestedBy, requestedAt: t.requestedAt, decidedBy: t.decidedBy, decidedAt: t.decidedAt, note: t.note };
}
function* apiTasks(p) {
  if (p.projectId) { yield* projectFor(p.who, p.projectId, 'staff'); return { tasks: (yield DB.find('tasks', { projectId: p.projectId })).map(publicTask).reverse() }; }
  need(p.who, ['admin']);
  return { tasks: (yield DB.all('tasks')).filter(function (t) { return t.status === TASK.PENDING; }).map(publicTask) };
}
function* approvedTasksFor(regId, projectId) {
  return (yield DB.find('tasks', { projectId: projectId })).filter(function (t) { return t.status === TASK.APPROVED && J(t.regs, []).indexOf(regId) >= 0; });
}

// ===================== بوابة المتطوع =====================
// مواعيد المتطوع: أيام المشروع + المهام الطارئة المعتمدة له
function* volunteerSessions(r, prog, from, to) {
  const role = r.roleId ? yield DB.get('roles', r.roleId) : null;
  const list = roleSessions(prog, role, from, to).map(function (s) { return { date: s.date, from: s.from, to: s.to, hours: s.hours, kind: 'day' }; });
  (yield* approvedTasksFor(r.regId, prog.id)).forEach(function (t) {
    if ((!from || t.date >= from) && (!to || t.date <= to)) list.push({ date: t.date, from: t.timeFrom, to: t.timeTo, hours: num(t.hours), kind: 'task', taskId: t.id, title: t.title });
  });
  return list.sort(function (a, b) { return (a.date + a.from).localeCompare(b.date + b.from); });
}
// الساعات المحتسبة للمتطوع في تسجيل (من الحضور المثبت)
function* creditedHours(regId) {
  const rows = (yield DB.find('attendance', { regId: regId })).filter(function (a) { return num(a.hours) > 0; });
  const total = round2(rows.reduce(function (s, a) { return s + num(a.hours); }, 0));
  return { total: total, days: rows.length, rows: rows };
}
function* volunteerProjectView(r, prog) {
  const role = r.roleId ? yield DB.get('roles', r.roleId) : null;
  const out = { role: publicRole(role), scheduleText: scheduleText(prog.schedule), totals: scheduleTotals(prog), geo: prog.geo ? { label: prog.geo.label, radius: prog.geo.radius } : null };
  if (r.status === STATUS.APPROVED && prog.projStatus !== PROJECT.CLOSED) {
    out.today = yield* dayState(r, prog, today()); out.nowMs = nowMs();
    if (prog.geo) { out.geo.lat = prog.geo.lat; out.geo.lng = prog.geo.lng; }
    if (isTest() && SIM && SIM.lat != null) out.simGeo = true;
  }
  if (role && role.childContact === YES || [STATUS.PM, STATUS.ASSIGNED, STATUS.PENDING, STATUS.APPROVED].indexOf(r.status) >= 0) out.protection = yield* protectionStatus(r.nationalId);
  out.protectionRequired = !!(role && role.childContact === YES);
  if (r.status === STATUS.APPROVED || r.status === STATUS.ENDED) {
    const all = yield* volunteerSessions(r, prog);
    const t = today();
    out.upcoming = all.filter(function (s) { return s.date >= t; }).slice(0, 8);
    out.sessionsTotal = all.length;
    const ch = yield* creditedHours(r.regId);
    out.hours = { credited: ch.total, days: ch.days, planned: round2(all.reduce(function (s, x) { return s + x.hours; }, 0)) };
    out.history = ch.rows.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).slice(0, 60).map(function (a) {
      return { date: a.date, schedFrom: a.schedFrom, schedTo: a.schedTo, status: a.status, hours: num(a.hours), kind: a.kind, method: a.method };
    });
    out.tasks = (yield* approvedTasksFor(r.regId, prog.id)).map(publicTask).map(function (x) { delete x.regs; delete x.reason; return x; });
    out.certificate = ch.total > 0;
  }
  return out;
}

// ===================== شهادة الخبرة =====================
function* certSerial(r) { return 'GH-' + String(r.regId).replace(/\D/g, '') + '-' + (yield* hash('cert|' + r.regId)).replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase(); }
function* apiCertificate(p) {
  const r = yield* regByToken(p.token);
  if ([STATUS.APPROVED, STATUS.ENDED].indexOf(r.status) < 0) fail('الشهادة بعد اعتماد التسكين');
  const prog = yield* getProgram(r.programId);
  const ch = yield* creditedHours(r.regId);
  if (!(ch.total > 0)) fail('لا توجد ساعات معتمدة بعد');
  const dates = ch.rows.map(function (a) { return a.date; }).sort();
  const pay = yield DB.get('payees', r.nationalId);
  return { cert: { name: r.name, nationalId: maskId(r.nationalId), program: prog ? prog.name : r.programName, gherasProgram: prog ? prog.gherasProgram : '', role: r.roleTitle,
    hours: ch.total, days: ch.days, from: dates[0], to: dates[dates.length - 1], issued: today(), serial: yield* certSerial(r), code: r.code || (pay && pay.code) || '',
    org: (yield* orgInfo()).orgName } };
}
function* apiCertVerify(p) {
  const s = str(p.serial, 40).toUpperCase();
  const m = s.match(/^GH-(\d+)-([A-Z0-9]{6})$/); if (!m) fail('رقم الشهادة غير صحيح');
  const r = (yield DB.all('regs')).filter(function (g) { return String(g.regId).replace(/\D/g, '') === m[1]; })[0];
  if (!r || (yield* certSerial(r)) !== s) fail('لا توجد شهادة بهذا الرقم');
  const ch = yield* creditedHours(r.regId);
  return { valid: true, name: r.name, program: r.programName, role: r.roleTitle, hours: ch.total };
}
function maskId(id) { id = String(id || ''); return id.length > 4 ? id.slice(0, 2) + '••••' + id.slice(-3) : id; }

route('joinInfo', apiJoinInfo, 'public');
route('importData', apiImportData, ['admin']);
route('dataSummary', apiDataSummary, ['admin', 'finance']);
route('setCode', apiSetCode, ['admin']);
route('protSubmit', apiProtSubmit, 'public');
route('protQueue', apiProtQueue, ['admin']);
route('protFile', apiProtFile, ['admin']);
route('protReview', apiProtReview, ['admin']);
route('protReqsSave', apiProtReqsSave, ['admin']);
route('pmAssign', apiPmAssign, ['pm', 'deputy']);
route('pmSend', apiPmSend, ['pm', 'deputy']);
route('projectRegs', apiProjectRegs, ['pm', 'deputy']);
route('taskRequest', apiTaskRequest, ['pm', 'deputy']);
route('taskDecide', apiTaskDecide, ['admin']);
route('tasks', apiTasks, ['pm', 'deputy']);
route('certificate', apiCertificate, 'public');
route('certVerify', apiCertVerify, 'public');

// ———— core/32-attendance.js ————
/* الجزء الثالث: الحضور.
 * - نطاق جغرافي لكل مشروع، والتحضير الذاتي من داخله فقط: من ٢٠ دقيقة قبل الموعد إلى ١٠ دقائق بعده (من الإعدادات).
 * - تسجيل الخروج: تنبيه على الجوال عند نهاية الدوام ومهلة ١٠ دقائق، وتأكيد منتصف الدوام إذا فعّله مدير المشروع.
 * - تحضير يدوي من مدير المشروع أو نائبه، بملاحظة.
 * - الساعات تحسب من الموعد المجدول لكل يوم (لا من وقت الوصول)، وضمن سقف غراس الشهري لكل متطوع في كل مشاريعه.
 * - تقرير أسبوعي للمتطوع.
 * كل الوصول للبيانات عبر DB، والمهام المجدولة عبر job() — فلا يتغير شيء هنا عند النقل. */

const ATT = { IN: 'حاضر الآن', DONE: 'مكتمل', REVIEW: 'بانتظار تأكيد المدير', ABSENT: 'غائب' };
const ATT_SELF = 'ذاتي', ATT_MANUAL = 'يدوي', ATT_AUTO = 'تلقائي';

// ——— الدورة (فترة السقف والمسير) ———
// cycle: من يوم البداية (٢١) إلى اليوم السابق له في الشهر التالي (٢٠) | month: الشهر الميلادي
// معرف الدورة = شهر نهايتها (yyyy-MM)
function cycleOf(date, s) {
  const m = String(date).match(/^(\d{4})-(\d{2})-(\d{2})/);
  let y = +m[1], mo = +m[2];
  const ym = function (yy, mm) { while (mm > 12) { mm -= 12; yy++; } while (mm < 1) { mm += 12; yy--; } return yy + '-' + pad2(mm); };
  if (s.capPeriod === 'month') {
    const start = ym(y, mo) + '-01', end = addDays(ym(y, mo + 1) + '-01', -1);
    return { id: ym(y, mo), start: start, end: end };
  }
  const sd = s.cycleStartDay || 21;
  if (+m[3] < sd) mo -= 1;
  const start = ym(y, mo) + '-' + pad2(sd), end = addDays(ym(y, mo + 1) + '-' + pad2(sd), -1);
  return { id: end.slice(0, 7), start: start, end: end };
}
function* capUsed(nid, cyc, excludeId) {
  return round2((yield DB.find('attendance', { nationalId: String(nid) })).filter(function (a) {
    return a.id !== excludeId && a.date >= cyc.start && a.date <= cyc.end;
  }).reduce(function (t, a) { return t + num(a.hours); }, 0));
}
// يقص الساعات عند سقف غراس الشهري
function* applyCap(row, hours) {
  const s = yield* settings();
  const cyc = cycleOf(row.date, s);
  const used = yield* capUsed(row.nationalId, cyc, row.id);
  const left = Math.max(0, round2(s.monthlyCap - used));
  if (hours > left) return { hours: left, note: 'قُصّت إلى سقف غراس (' + toAr(s.monthlyCap) + ' ساعة في الدورة)' };
  return { hours: hours, note: '' };
}
// ربع ساعة للأسفل
function quarter(h) { return Math.max(0, Math.floor(h * 4 + 1e-9) / 4); }

// ——— الموقع ———
function distanceM(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}
// في بيئة الاختبار: الموقع المحاكى (من لوحة المحاكاة) يحل محل موقع الجهاز
function positionFrom(p) {
  if (isTest() && SIM && SIM.lat != null && SIM.lng != null) return { lat: Number(SIM.lat), lng: Number(SIM.lng), acc: 5, sim: true };
  const lat = Number(p.lat), lng = Number(p.lng);
  if (!isFinite(lat) || !isFinite(lng) || (!lat && !lng)) fail('ما وصلنا موقعك. شغّل خدمة الموقع واسمح للمتصفح باستخدامها، ثم حاول مرة أخرى');
  return { lat: lat, lng: lng, acc: Math.max(0, num(p.acc)) };
}
function* assertInside(prog, pos) {
  const g = prog.geo;
  if (!g || !isFinite(Number(g.lat))) fail('لم يحدد مدير المشروع نطاق الحضور بعد، تواصل معه');
  const s = yield* settings();
  if (pos.acc > 300) fail('دقة الموقع ضعيفة (' + toAr(Math.round(pos.acc)) + ' متر). اقترب من نافذة أو شغّل الموقع الدقيق وحاول مرة أخرى');
  const d = distanceM({ lat: Number(g.lat), lng: Number(g.lng) }, pos);
  const allow = num(g.radius) + Math.min(pos.acc, s.geoTolerance);
  if (d > allow) fail('أنت خارج نطاق الحضور (' + (g.label ? g.label + '، ' : '') + 'تبعد ' + toAr(Math.round(d)) + ' متر). التحضير من داخل الموقع فقط');
  return Math.round(d);
}
const geoText = function (pos, d) { return round6(pos.lat) + ',' + round6(pos.lng) + (pos.acc ? ' ±' + Math.round(pos.acc) : '') + (d != null ? ' (' + d + 'م)' : '') + (pos.sim ? ' محاكاة' : ''); };
function round6(n) { return Math.round(n * 1e6) / 1e6; }

// ——— مواعيد اليوم وحالتها ———
function sessKey(s) { return s.kind === 'task' ? 't:' + s.taskId : 'day'; }
function rowKey(a) { return a.kind === 'task' ? 't:' + a.taskId : 'day'; }
function* dayState(r, prog, date) {
  const s = yield* settings();
  const sessions = yield* volunteerSessions(r, prog, date, date);
  const rows = (yield DB.find('attendance', { regId: r.regId })).filter(function (a) { return a.date === date; });
  const t = nowMs();
  return sessions.map(function (x) {
    const start = toMs(date, x.from), end = start + Math.round(x.hours * 60) * 60000, mid = start + Math.round(x.hours * 30) * 60000;
    const row = rows.filter(function (a) { return rowKey(a) === sessKey(x); })[0] || null;
    const o = { date: date, from: x.from, to: x.to, hours: x.hours, kind: x.kind, taskId: x.taskId || '', title: x.title || '',
      opensAt: start - s.checkInBefore * 60000, closesAt: start + s.checkInAfter * 60000, startAt: start, endAt: end, graceUntil: end + s.checkoutGrace * 60000,
      midCheck: !!prog.midCheck, midFrom: mid, midTo: mid + s.midWindow * 60000,
      row: row ? { id: row.id, status: row.status, inAt: row.inAt, outAt: row.outAt, midAt: row.midAt, hours: num(row.hours), method: row.method, note: row.note } : null, can: '' };
    if (!row && t >= o.opensAt && t <= o.closesAt) o.can = 'in';
    else if (row && row.status === ATT.IN) {
      if (o.midCheck && !row.midAt && t >= o.midFrom && t <= o.midTo) o.can = 'mid';
      else if (t <= o.graceUntil) o.can = 'out';
    }
    return o;
  });
}
function* liveReg(token) {
  const r = yield* regByToken(token);
  if (r.status !== STATUS.APPROVED) fail('الحضور بعد اعتماد تسكينك');
  const prog = yield* getProgram(r.programId);
  if (!prog || prog.kind !== 'project') fail('التسجيل ليس في مشروع');
  if (prog.projStatus === PROJECT.CLOSED) fail('انتهى المشروع');
  return { r: r, prog: prog };
}
function* pickSession(r, prog, want) {
  const list = yield* dayState(r, prog, today());
  const x = list.filter(function (s) { return s.can === want; })[0];
  return { x: x, list: list };
}

// ——— التحضير الذاتي ———
function* apiAttIn(p) {
  const L = yield* liveReg(p.token), r = L.r, prog = L.prog;
  const pick = yield* pickSession(r, prog, 'in');
  if (!pick.x) {
    const t = nowMs(), next = pick.list.filter(function (s) { return !s.row && t < s.opensAt; })[0];
    if (pick.list.some(function (s) { return s.row && s.row.status === ATT.IN; })) fail('سجّلت حضورك من قبل');
    if (next) fail('التحضير يفتح الساعة ' + fmtTime(minToTime(rParts(next.opensAt).H * 60 + rParts(next.opensAt).M)) + ' (قبل الموعد بـ ' + toAr((yield* settings()).checkInBefore) + ' دقيقة)');
    if (pick.list.length) fail('انتهت مهلة التحضير لموعد اليوم. تواصل مع مدير المشروع ليحضّرك يدويا');
    fail('لا يوجد لديك موعد اليوم');
  }
  const pos = positionFrom(p);
  const d = yield* assertInside(prog, pos);
  const x = pick.x;
  yield Lock.on();
  try {
    const dup = (yield DB.find('attendance', { regId: r.regId })).some(function (a) { return a.date === x.date && rowKey(a) === sessKey(x); });
    if (dup) fail('سجّلت حضورك من قبل');
    yield DB.insert('attendance', Object.assign(blankRow('attendance'), { id: yield* newId('at'), regId: r.regId, nationalId: r.nationalId, projectId: prog.id,
      date: x.date, kind: x.kind, taskId: x.taskId, schedFrom: x.from, schedTo: x.to, schedHours: String(x.hours), inAt: now(), inGeo: geoText(pos, d),
      method: ATT_SELF, status: ATT.IN, hours: '0', updated: now(), alerts: '{}' }));
  } finally { yield Lock.off(); }
  return { ok: true, at: now(), until: x.to };
}
function* openRow(r, x) {
  const row = yield DB.get('attendance', x.row.id);
  if (!row || row.status !== ATT.IN) fail('لا يوجد حضور مفتوح');
  return row;
}
function* apiAttMid(p) {
  const L = yield* liveReg(p.token), r = L.r, prog = L.prog;
  const pick = yield* pickSession(r, prog, 'mid');
  if (!pick.x) fail('تأكيد منتصف الدوام غير متاح الآن');
  const pos = positionFrom(p);
  const d = yield* assertInside(prog, pos);
  const row = yield* openRow(r, pick.x);
  row.midAt = now(); row.updated = now();
  row.midGeo = geoText(pos, d);
  yield DB.update('attendance', row);
  return { ok: true };
}
function* apiAttOut(p) {
  const L = yield* liveReg(p.token), r = L.r, prog = L.prog;
  const list = yield* dayState(r, prog, today());
  const x = list.filter(function (s) { return s.row && s.row.status === ATT.IN; })[0];
  if (!x) {
    if (list.some(function (s) { return s.row && s.row.status === ATT.REVIEW; })) fail('انتهت مهلة تسجيل الخروج. يراجع مدير المشروع حضورك');
    fail('لا يوجد حضور مفتوح لتسجيل خروجه');
  }
  if (nowMs() > x.graceUntil) fail('انتهت مهلة تسجيل الخروج. يراجع مدير المشروع حضورك');
  const pos = positionFrom(p);
  const d = yield* assertInside(prog, pos);
  const row = yield* openRow(r, x);
  row.outAt = now(); row.outGeo = geoText(pos, d); row.updated = now();
  yield* finishSelf(row, x, prog);
  yield DB.update('attendance', row);
  return { ok: true, status: row.status, hours: num(row.hours) };
}
// الساعات من الموعد المجدول: من بدايته إلى الخروج (أو نهايته إن خرج بعدها)، بربع الساعة
function* finishSelf(row, x, prog) {
  const out = Math.min(stampMs(row.outAt), x.endAt);
  let h = quarter((out - x.startAt) / 3600000);
  h = Math.min(h, num(row.schedHours));
  const notes = [];
  if (stampMs(row.outAt) < x.endAt) notes.push('خرج قبل نهاية الدوام');
  if (prog.midCheck && !row.midAt) {
    row.status = ATT.REVIEW; row.hours = '0';
    notes.push('لم يؤكد منتصف الدوام');
  } else {
    const c = yield* applyCap(row, h);
    row.hours = String(c.hours); row.status = ATT.DONE;
    if (c.note) notes.push(c.note);
  }
  if (notes.length) row.note = [row.note].concat(notes).filter(Boolean).join(' — ');
}

// ——— مدير المشروع: كشف اليوم والتحضير اليدوي ———
function* apiAttSheet(p) {
  const prog = yield* projectFor(p.who, p.projectId, 'staff');
  const days = projectSessions(prog).map(function (x) { return x.date; });
  // بلا تاريخ: اليوم إن كان يوم دوام، وإلا آخر يوم دوام مضى، وإلا أول يوم
  const t0 = today();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ? p.date : days.indexOf(t0) >= 0 ? t0 : (days.filter(function (d) { return d < t0; }).pop() || days[0] || t0);
  const regs = (yield DB.find('regs', { programId: prog.id })).filter(function (r) { return r.status === STATUS.APPROVED; });
  const out = [];
  for (let i = 0; i < regs.length; i++) {
    const st = yield* dayState(regs[i], prog, date);
    st.forEach(function (x) { out.push({ regId: regs[i].regId, name: regs[i].name, roleTitle: regs[i].roleTitle, session: x }); });
  }
  const s = yield* settings();
  return { date: date, today: today(), rows: out, days: days, editable: date <= today() && !(yield* attendanceLocked(prog.id, date)), cycle: cycleOf(date, s), cap: s.monthlyCap };
}
function* apiAttManual(p) {
  const r = yield* regById(p.regId);
  yield* assertRegAccess(p.who, r);
  if (r.status !== STATUS.APPROVED) fail('المتطوع غير معتمد في المشروع');
  const prog = yield* getProgram(r.programId);
  const date = str(p.date, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('حدد التاريخ');
  if (date > today()) fail('لا يحضّر يوم لم يأت بعد');
  if (yield* attendanceLocked(prog.id, date)) fail('اعتُمد مسير هذه الفترة، فلا يعدل حضورها');
  const x = (yield* dayState(r, prog, date)).filter(function (s) { return sessKey(s) === (p.taskId ? 't:' + p.taskId : 'day'); })[0];
  if (!x) fail('لا يوجد موعد لهذا المتطوع في هذا التاريخ');
  const note = str(p.note, 500);
  const present = p.present !== false && p.present !== 'false';
  if (x.row && x.row.method === ATT_SELF && !note) fail('اكتب سبب تعديل تحضير المتطوع الذاتي');
  let h = 0;
  if (present) {
    const f = timeToMin(p.from || x.from), t = timeToMin(p.to || x.to), sf = timeToMin(x.from), stt = timeToMin(x.to);
    if (f == null || t == null || t <= f) fail('وقت الحضور غير صحيح');
    h = quarter((Math.min(t, stt) - Math.max(f, sf)) / 60);
    if (!(h > 0)) fail('وقت الحضور خارج الموعد المجدول (' + fmtTime(x.from) + ' إلى ' + fmtTime(x.to) + ')');
  }
  let row = x.row ? yield DB.get('attendance', x.row.id) : null;
  const isNew = !row;
  row = row || Object.assign(blankRow('attendance'), { id: yield* newId('at'), regId: r.regId, nationalId: r.nationalId, projectId: prog.id, date: date,
    kind: x.kind, taskId: x.taskId, schedFrom: x.from, schedTo: x.to, schedHours: String(x.hours), alerts: '{}' });
  row.method = ATT_MANUAL; row.by = p.who.name; row.updated = now();
  const notes = [note];
  if (present) {
    const c = yield* applyCap(row, h);
    row.status = ATT.DONE; row.hours = String(c.hours);
    if (c.note) notes.push(c.note);
    if (!row.inAt) row.inAt = date + ' ' + (p.from || x.from);
    if (!row.outAt) row.outAt = date + ' ' + (p.to || x.to);
  } else { row.status = ATT.ABSENT; row.hours = '0'; }
  row.note = notes.filter(Boolean).join(' — ');
  if (isNew) yield DB.insert('attendance', row); else yield DB.update('attendance', row);
  yield* audit(p.who.name, present ? 'تحضير يدوي' : 'تغييب', r.regId, date + ' ' + row.hours + ' ساعة' + (note ? ' — ' + note : ''));
  return { status: row.status, hours: num(row.hours) };
}

// الساعات المحتسبة لكل متطوع (برقم الهوية) — لسجل المتطوعين
function* creditedHoursByVolunteer() {
  const out = {};
  (yield DB.all('attendance')).forEach(function (a) { if (num(a.hours) > 0) out[a.nationalId] = round2((out[a.nationalId] || 0) + num(a.hours)); });
  return out;
}

// ——— المهام المجدولة ———
// كل دقيقة (أو كل تشغيل للمؤقت): تنبيه الخروج والمنتصف، ووسم من فاتته المهلة
job({ name: 'attendance_tick', label: 'تنبيهات الخروج ومنتصف الدوام', due: function (c) { return now(c.ms); }, run: function* (c) {
  const open = yield DB.find('attendance', { status: ATT.IN });
  if (!open.length) return '';
  const s = c.s, t = c.ms, flagged = {}, sent = [];
  const progs = {}, regs = {};
  for (let i = 0; i < open.length; i++) {
    const a = open[i];
    const prog = progs[a.projectId] || (progs[a.projectId] = yield* getProgram(a.projectId));
    const r = regs[a.regId] || (regs[a.regId] = yield DB.get('regs', a.regId));
    if (!prog || !r) continue;
    const start = toMs(a.date, a.schedFrom), end = start + Math.round(num(a.schedHours) * 60) * 60000, mid = start + Math.round(num(a.schedHours) * 30) * 60000;
    const al = J(a.alerts, {});
    let dirty = false;
    const link = yield* trackLink(r);
    if (prog.midCheck && !a.midAt && t >= mid && !al.mid && t < end) {
      yield* notify({ phone: r.phone, email: r.email, name: r.name }, 'mid_check', [firstName(r.name), prog.name, s.midWindow, link], { ref: r.regId, link: link, linkText: 'أكّد وجودك' });
      al.mid = now(); dirty = true; sent.push('mid ' + r.regId);
    }
    if (t >= end && !al.out) {
      yield* notify({ phone: r.phone, email: r.email, name: r.name }, 'checkout_reminder', [firstName(r.name), prog.name, s.checkoutGrace, link], { ref: r.regId, link: link, linkText: 'سجّل خروجك' });
      al.out = now(); dirty = true; sent.push('out ' + r.regId);
    }
    if (t > end + s.checkoutGrace * 60000) {
      a.status = ATT.REVIEW; a.hours = '0';
      a.note = [a.note, 'لم يسجل الخروج خلال المهلة'].filter(Boolean).join(' — ');
      dirty = true;
      (flagged[prog.id] = flagged[prog.id] || []).push(r.name);
    }
    if (dirty) { a.alerts = JSON.stringify(al); a.updated = now(); yield DB.update('attendance', a); }
  }
  const ids = Object.keys(flagged);
  for (let i = 0; i < ids.length; i++) yield* alertProjectManagers(progs[ids[i]], 'حضور بانتظار تأكيدك (لم يسجل الخروج): ' + flagged[ids[i]].join('، '));
  return sent.length + ' تنبيه، ' + ids.length + ' مشروع فيه حضور للمراجعة';
} });
// نهاية اليوم: من لم يحضر موعده يسجل غائبا (اليوم والأمس، احتياطا لو فات تشغيل)
job({ name: 'attendance_absent', label: 'تسجيل الغياب نهاية اليوم', due: function (c) { return c.p.H >= 23 ? c.date : ''; }, run: function* (c) {
  const projects = (yield* allPrograms()).filter(function (p) { return p.kind === 'project' && p.projStatus === PROJECT.APPROVED; });
  let n = 0;
  for (let k = 0; k < projects.length; k++) {
    const prog = projects[k];
    const regs = (yield DB.find('regs', { programId: prog.id })).filter(function (r) { return r.status === STATUS.APPROVED; });
    for (let i = 0; i < regs.length; i++) {
      for (let back = 1; back >= 0; back--) {
        const date = addDays(c.date, -back);
        const st = yield* dayState(regs[i], prog, date);
        for (let j = 0; j < st.length; j++) {
          const x = st[j];
          if (x.row || nowMs() < x.graceUntil) continue;
          yield DB.insert('attendance', Object.assign(blankRow('attendance'), { id: yield* newId('at'), regId: regs[i].regId, nationalId: regs[i].nationalId, projectId: prog.id,
            date: date, kind: x.kind, taskId: x.taskId, schedFrom: x.from, schedTo: x.to, schedHours: String(x.hours), method: ATT_AUTO, status: ATT.ABSENT, hours: '0', updated: now(), alerts: '{}' }));
          n++;
        }
      }
    }
  }
  return n + ' غياب';
} });
// التقرير الأسبوعي للمتطوع
job({ name: 'weekly_report', label: 'التقرير الأسبوعي للمتطوعين', due: function (c) { return c.p.wd === c.s.weeklyDay && c.p.H >= c.s.weeklyHour ? c.date : ''; }, run: function* (c) {
  const from = addDays(c.date, -6);
  const regs = (yield DB.all('regs')).filter(function (r) { return r.status === STATUS.APPROVED && r.roleId; });
  let n = 0;
  for (let i = 0; i < regs.length; i++) {
    const r = regs[i];
    const rows = (yield DB.find('attendance', { regId: r.regId })).filter(function (a) { return a.date >= from && a.date <= c.date; });
    if (!rows.length) continue;
    const present = rows.filter(function (a) { return num(a.hours) > 0; }).length, absent = rows.filter(function (a) { return a.status === ATT.ABSENT; }).length;
    const hrs = round2(rows.reduce(function (t, a) { return t + num(a.hours); }, 0));
    const link = yield* trackLink(r);
    yield* notify({ phone: r.phone, email: r.email, name: r.name }, 'weekly_report', [firstName(r.name), arDays(present), arDays(absent), toAr(hrs) + ' ساعة', link], { ref: r.regId, link: link, linkText: 'التفاصيل' });
    n++;
  }
  return n + ' تقرير';
} });
function arDays(n) { return n === 0 ? 'لا أيام' : n === 1 ? 'يوما واحدا' : n === 2 ? 'يومين' : toAr(n) + (n <= 10 ? ' أيام' : ' يوما'); }

route('attIn', apiAttIn, 'public');
route('attOut', apiAttOut, 'public');
route('attMid', apiAttMid, 'public');
route('attSheet', apiAttSheet, ['pm', 'deputy']);
route('attManual', apiAttManual, ['pm', 'deputy']);

// ———— core/33-payroll.js ————
/* الجزء الرابع: المسير.
 * - يُحتسب من الحضور المثبت فقط: لا يدخل المسير إلا من له ميثاق معتمد ودور وحضور مثبت في الدورة.
 * - الإضافات (مكافأة، ساعات إضافية، خصم) يطلبها مدير المشروع وتعتمدها الإدارة، ثم يصله واتساب فيه
 *   «إعلام المتطوع» و«سأعلمه بنفسي».
 * - الدورة من ٢١ إلى ٢٠ (من الإعدادات). يوم ٢١ تُفتح دورة الشهر الماضي وتُرسل روابط الاعتماد بضغطة:
 *   مدير كل مشروع ← مدير إدارة البرامج ← المدير التنفيذي ← المالية. ويوم ٢٣ تنبيه بالمتأخر لمدير الإدارة.
 * - قبل الصرف بيوم: رسالة لكل متطوع بساعاته المعتمدة.
 * - التصدير يطابق كشف المكافآت الحالي (public/payroll-xlsx.js يبنيه من بيانات apiPayrollExport).
 * كل الوصول للبيانات عبر DB والمهام عبر job() — فلا يتغير شيء هنا عند النقل. */

const PAY = { OPEN: 'بانتظار الاعتماد', APPROVED: 'معتمد' };
const PAY_STAGES = ['pm', 'programs', 'exec', 'finance'];
const STAGE_TEXT = { pm: 'مديرو المشاريع', programs: 'مدير إدارة البرامج والأثر التنموي', exec: 'المدير التنفيذي', finance: 'المالية', done: 'اكتمل الاعتماد' };
const ADJ = { bonus: 'مكافأة', hours: 'ساعات إضافية', deduct: 'خصم' };
const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const PAYABLE = [STATUS.APPROVED, STATUS.ENDED];

// ——— الدورات ———
function prevCycle(date, s) { return cycleOf(addDays(cycleOf(date, s).start, -1), s); }
function cycleById(id, s) {
  if (!/^\d{4}-\d{2}$/.test(String(id))) fail('الدورة غير صحيحة');
  // آخر يوم في الدورة يقع في شهر معرفها
  const end = s.capPeriod === 'month' ? addDays(cycleOf(id + '-01', s).end, 0) : id + '-' + pad2((s.cycleStartDay || 21) - 1 || 1);
  return cycleOf(end, s);
}
// موعد الصرف المتوقع: نهاية الشهر الذي تنتهي فيه الدورة (تلقائيا)
function payoutOf(cyc) {
  const y = +String(cyc.end).slice(0, 4), m = +String(cyc.end).slice(5, 7);
  return y + '-' + pad2(m) + '-' + pad2(new Date(Date.UTC(y, m, 0)).getUTCDate());
}
function cycleTitle(id) { const m = +String(id).slice(5, 7); return MONTHS_AR[m - 1] + ' ' + String(id).slice(0, 4); }
function* cycleRow(id) { return yield DB.get('cycles', id); }
function cycleLog(c, entry) { const l = J(c.log, []); l.push(Object.assign({ at: now() }, entry)); c.log = JSON.stringify(l); }
function* pmApprovals(cycleId) { return (yield DB.find('approvals', { cycleId: cycleId })).filter(function (a) { return a.stage === 'pm'; }); }

// يقفل حضور مشروع في دورة اعتمد مديره مسيرها (أو اكتمل اعتمادها)
function* attendanceLocked(projectId, date) {
  const s = yield* settings();
  const cyc = cycleOf(date, s);
  const c = yield* cycleRow(cyc.id);
  if (!c) return false;
  if (c.status === PAY.APPROVED) return true;
  return (yield* pmApprovals(cyc.id)).some(function (a) { return a.projectId === projectId; });
}

// ——— الإضافات ———
function publicAdj(a) {
  return { id: a.id, projectId: a.projectId, regId: a.regId, type: a.type, typeText: ADJ[a.type] || a.type, value: num(a.value), reason: a.reason, cycleId: a.cycleId,
    status: a.status, requestedBy: a.requestedBy, requestedAt: a.requestedAt, decidedBy: a.decidedBy, decidedAt: a.decidedAt, notify: a.notify, notifiedAt: a.notifiedAt, date: a.date || '' };
}
function adjText(a) { const v = num(a.value); return a.type === 'hours' ? toAr(v) + ' ساعة إضافية' + (a.date ? ' يوم ' + fmtDate(a.date) : '') : (a.type === 'deduct' ? 'خصم ' : 'مكافأة ') + toAr(v) + ' ريال'; }
function* frozenFor(cycleId, projectId) { return (yield* pmApprovals(cycleId)).some(function (a) { return a.projectId === projectId; }); }

function* apiAdjRequest(p) {
  const prog = yield* projectFor(p.who, p.projectId, 'staff');
  if ([PROJECT.APPROVED, PROJECT.CLOSED].indexOf(prog.projStatus) < 0) fail('المشروع غير معمّد');
  const x = p.adj || {};
  const type = ADJ[x.type] ? x.type : fail('اختر نوع الإضافة');
  const value = round2(num(x.value));
  if (!(value > 0) || (type === 'hours' && value > DAY_CAP) || (type !== 'hours' && value > 50000)) fail(type === 'hours' && value > DAY_CAP ? DAY_CAP_MSG : 'القيمة غير صحيحة');
  const reason = str(x.reason, 1000); if (!reason) fail('اكتب المبرر');
  const ids = Array.isArray(x.regIds) ? x.regIds : [];
  const regs = (yield DB.find('regs', { programId: prog.id })).filter(function (r) { return ids.indexOf(r.regId) >= 0 && PAYABLE.indexOf(r.status) >= 0 && r.roleId; });
  if (!regs.length) fail('اختر المتطوعين (المعتمدين في المشروع)');
  let date = '';
  if (type === 'hours') {
    date = str(x.date, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('حدد يوم الساعات الإضافية');
    if (prog.startDate && date < prog.startDate || prog.endDate && date > prog.endDate) fail('يوم الساعات الإضافية خارج تواريخ المشروع');
    if (date > today()) fail('الساعات الإضافية تضاف بعد العمل، ليوم مضى أو اليوم');
    yield* assertDayCap(prog, regs, date, value, '', 'الساعات الإضافية');
  }
  const s = yield* settings(), cyc = cycleOf(today(), s), out = [];
  for (let i = 0; i < regs.length; i++) {
    const a = Object.assign(blankRow('adjustments'), { id: yield* newId('ad'), projectId: prog.id, scope: 'reg', regId: regs[i].regId, type: type, value: String(value),
      reason: reason, cycleId: cyc.id, status: TASK.PENDING, requestedBy: p.who.name, requestedAt: now(), date: date });
    yield DB.insert('adjustments', a); out.push(a.id);
  }
  yield* audit(p.who.name, 'طلب إضافة', prog.id, ADJ[type] + ' ' + value + ' — ' + regs.length + ' متطوع — ' + reason);
  yield* mailAdmin('إضافة بانتظار الاعتماد: ' + prog.name, 'إضافة على المسير',
    '<p>طلب <strong>' + h(p.who.name) + '</strong> ' + h(adjText({ type: type, value: value })) + ' لـ ' + toAr(regs.length) + ' متطوع في ' + h(prog.name) + '.</p><p>المبرر: ' + h(reason) + '</p>');
  yield* alertStaffRole('admin', 'إضافة بانتظار الاعتماد: ' + adjText({ type: type, value: value }), { id: prog.id, name: prog.name });
  return { ids: out };
}
function* apiAdjDecide(p) {
  need(p.who, ['admin']);
  const a = yield DB.get('adjustments', p.id); if (!a) fail('الإضافة غير موجودة');
  if (a.status !== TASK.PENDING) fail('الإضافة ' + a.status);
  const prog = yield* getProgram(a.projectId), r = yield DB.get('regs', a.regId);
  if (p.decision === 'approve') {
    if (a.type === 'hours' && a.date && r) yield* assertDayCap(prog, [r], a.date, num(a.value), a.id, 'الساعات الإضافية');
    a.status = TASK.APPROVED;
    // إن اعتُمد مسير المشروع في دورتها، تنتقل للدورة الجارية
    const s = yield* settings();
    if ((yield* frozenFor(a.cycleId, a.projectId)) || ((yield* cycleRow(a.cycleId)) || {}).status === PAY.APPROVED) a.cycleId = cycleOf(today(), s).id;
  } else if (p.decision === 'reject') { a.status = TASK.REJECTED; a.note = str(p.note, 500); }
  else fail('قرار غير معروف');
  a.decidedBy = p.who.name; a.decidedAt = now();
  yield DB.update('adjustments', a);
  yield* audit(p.who.name, a.status === TASK.APPROVED ? 'اعتماد إضافة' : 'رفض إضافة', a.id, adjText(a) + ' — ' + (r ? r.name : a.regId) + (p.note ? ' — ' + str(p.note, 300) : ''));
  if (a.status === TASK.APPROVED) {
    const mgr = prog && prog.managerId ? yield DB.get('staff', prog.managerId) : null;
    if (mgr && mgr.active !== NO) {
      const l1 = yield* magicLink(mgr.id, 'adj', a.id + ':volunteer', 14), l2 = yield* magicLink(mgr.id, 'adj', a.id + ':self', 14);
      yield* notify(mgr, 'adjustment_approved', [firstName(mgr.name), adjText(a), r ? r.name : '', prog.name, l1, l2], { link: l1, linkText: 'إعلام المتطوع', ref: a.id });
    }
  } else if (prog) yield* alertProjectManagers(prog, 'رُفضت إضافة ' + adjText(a) + ' لـ ' + (r ? r.name : '') + (p.note ? ': ' + str(p.note, 200) : ''));
  return { status: a.status, cycleId: a.cycleId };
}
// اختيار مدير المشروع بعد الاعتماد: volunteer (نرسل للمتطوع) | self (سيعلمه بنفسه)
function* apiAdjNotify(p) {
  const a = yield DB.get('adjustments', p.id); if (!a) fail('الإضافة غير موجودة');
  const prog = yield* projectFor(p.who, a.projectId, 'staff');
  if (a.status !== TASK.APPROVED) fail('الإضافة ' + a.status);
  const r = yield DB.get('regs', a.regId);
  if (a.notify) return { already: true, notify: a.notify, name: r ? r.name : '', text: adjText(a), project: prog.name };
  const choice = p.choice === 'self' ? 'self' : 'volunteer';
  if (choice === 'volunteer' && r) {
    const link = yield* trackLink(r);
    yield* notify({ phone: r.phone, email: r.email, name: r.name }, 'adjustment_notice', [firstName(r.name), adjText(a), prog.name, a.reason], { ref: r.regId, link: link, linkText: 'صفحة تطوعك' });
  }
  a.notify = choice === 'self' ? 'سيعلمه المدير' : 'أُعلم المتطوع'; a.notifiedAt = now();
  yield DB.update('adjustments', a);
  yield* audit(p.who.name, 'إعلام بإضافة', a.id, a.notify);
  return { notify: a.notify, name: r ? r.name : '', text: adjText(a), project: prog.name };
}
function* apiAdjList(p) {
  let list;
  if (p.projectId) { yield* projectFor(p.who, p.projectId, 'staff'); list = (yield DB.find('adjustments', { projectId: p.projectId })).reverse(); }
  else { need(p.who, ['admin']); list = (yield DB.all('adjustments')).filter(function (a) { return a.status === TASK.PENDING; }); }
  const names = {};
  for (let i = 0; i < list.length; i++) if (!names[list[i].regId]) { const r = yield DB.get('regs', list[i].regId); names[list[i].regId] = r ? r.name : ''; }
  return { adjustments: list.map(function (a) { const o = publicAdj(a); o.name = names[a.regId]; o.text = adjText(a); o.note = a.note || ''; return o; }) };
}

// ——— بنود المسير ———
function* payeeOf(nid) { return (yield DB.get('payees', nid)) || null; }
function costAmount(amount, basis, days, hours, firstInCycle) {
  if (!amount) return 0;
  if (basis === 'hour') return round2(amount * hours);
  if (basis === 'month') return amount;
  if (basis === 'program') return firstInCycle ? amount : 0;
  return round2(amount * days);
}
// يبني بنود مشروع في دورة (لا يحفظها)
function* buildProjectLines(cyc, prog, s) {
  const roles = {}; (yield* projectRoles(prog.id)).forEach(function (r) { roles[r.id] = r; });
  const regs = (yield DB.find('regs', { programId: prog.id })).filter(function (r) { return PAYABLE.indexOf(r.status) >= 0 && r.roleId && roles[r.roleId]; });
  if (!regs.length) return [];
  const atts = yield DB.find('attendance', { projectId: prog.id });
  const adjs = (yield DB.find('adjustments', { projectId: prog.id })).filter(function (a) { return a.cycleId === cyc.id && a.status === TASK.APPROVED; });
  const out = [];
  for (let i = 0; i < regs.length; i++) {
    const r = regs[i], role = roles[r.roleId];
    const mine = atts.filter(function (a) { return a.regId === r.regId; });
    const rows = mine.filter(function (a) { return a.date >= cyc.start && a.date <= cyc.end && num(a.hours) > 0; });
    if (!rows.length) continue; // لا يدخل المسير بلا حضور مثبت
    const notes = [];
    // حد المنصة: ٨ ساعات في اليوم للبرنامج الواحد (الدوام والمهام معا)
    const perDay = {};
    rows.forEach(function (a) { perDay[a.date] = round2((perDay[a.date] || 0) + num(a.hours)); });
    let cut = 0;
    Object.keys(perDay).forEach(function (d) { if (perDay[d] > DAY_CAP) { cut = round2(cut + perDay[d] - DAY_CAP); perDay[d] = DAY_CAP; } });
    if (cut) notes.push('قُصّت ' + toAr(cut) + ' ساعة تجاوزت ٨ ساعات في اليوم للبرنامج');
    const hours = round2(Object.keys(perDay).reduce(function (t, d) { return t + perDay[d]; }, 0));
    const days = Object.keys(rows.reduce(function (o, a) { o[a.date] = 1; return o; }, {})).length;
    const planned = round2(mine.filter(function (a) { return a.date >= cyc.start && a.date <= cyc.end; }).reduce(function (t, a) { return t + num(a.schedHours); }, 0));
    const firstEver = mine.filter(function (a) { return num(a.hours) > 0; }).map(function (a) { return a.date; }).sort()[0];
    const firstInCycle = firstEver >= cyc.start && firstEver <= cyc.end;
    const my = adjs.filter(function (a) { return a.regId === r.regId; });
    const sum = function (t) { return round2(my.filter(function (a) { return a.type === t; }).reduce(function (x, a) { return x + num(a.value); }, 0)); };
    // الساعات الإضافية: لا تُقبل إن جعلت اليوم أكثر من ٨ ساعات في البرنامج
    let extraH = 0, extraCut = 0;
    my.filter(function (a) { return a.type === 'hours'; }).forEach(function (a) {
      let v = num(a.value);
      if (a.date) { const room = Math.max(0, round2(DAY_CAP - (perDay[a.date] || 0))); if (v > room) { extraCut = round2(extraCut + v - room); v = room; } perDay[a.date] = round2((perDay[a.date] || 0) + v); }
      extraH = round2(extraH + v);
    });
    if (extraCut) notes.push('لم تُقبل ' + toAr(extraCut) + ' ساعة إضافية تتجاوز ٨ ساعات في اليوم للبرنامج');
    if (extraH > 0) {
      const left = Math.max(0, round2(s.monthlyCap - (yield* capUsed(r.nationalId, cyc))));
      if (extraH > left) { notes.push('قُصّت الساعات الإضافية إلى سقف غراس'); extraH = left; }
    }
    const credited = round2(hours + extraH), rate = num(role.hourRate) || num((s.rolePolicy || {}).hourRate);
    const transport = costAmount(num(role.transport), role.costBasis, days, credited, firstInCycle);
    const meal = costAmount(num(role.meal), role.costBasis, days, credited, firstInCycle);
    const bonus = sum('bonus'), deduct = sum('deduct');
    const total = round2(credited * rate + transport + meal + bonus - deduct);
    const payee = yield* payeeOf(r.nationalId), vol = yield DB.get('volunteers', r.nationalId);
    out.push(Object.assign(blankRow('lines'), {
      id: cyc.id + '-' + r.regId, cycleId: cyc.id, projectId: prog.id, regId: r.regId, nationalId: r.nationalId,
      code: (payee && payee.code) || r.code || (vol && vol.code) || '', name: r.name, roleTitle: role.title, gherasProgram: prog.gherasProgram || '',
      plannedHours: String(planned), hours: String(hours), credited: String(credited), transport: String(transport), meal: String(meal),
      extras: String(round2(bonus - deduct)), total: String(total),
      detail: JSON.stringify({ rate: rate, days: days, basis: role.costBasis || 'day', bonus: bonus, deduct: deduct, extraHours: extraH, project: prog.name,
        adjs: my.map(function (a) { return { type: a.type, value: num(a.value), reason: a.reason }; }), notes: notes }),
      frozenAt: ''
    }));
  }
  return out;
}
function* payrollProjects() {
  return (yield* allPrograms()).filter(function (p) { return p.kind === 'project' && [PROJECT.APPROVED, PROJECT.CLOSED].indexOf(p.projStatus) >= 0; });
}
// يعيد احتساب بنود المشاريع التي لم يعتمدها مديروها بعد
function* refreshCycle(c) {
  if (c.status !== PAY.OPEN || c.stage !== 'pm') return;
  const s = yield* settings(), cyc = { id: c.id, start: c.start, end: c.end };
  const frozen = {}; (yield* pmApprovals(c.id)).forEach(function (a) { frozen[a.projectId] = 1; });
  const old = (yield DB.find('lines', { cycleId: c.id })).filter(function (l) { return !frozen[l.projectId]; });
  const projects = (yield* payrollProjects()).filter(function (p) { return !frozen[p.id]; });
  let fresh = [];
  for (let i = 0; i < projects.length; i++) fresh = fresh.concat(yield* buildProjectLines(cyc, projects[i], s));
  const keep = {}; fresh.forEach(function (l) { keep[l.id] = 1; });
  for (let i = 0; i < old.length; i++) if (!keep[old[i].id]) yield DB.remove('lines', old[i].id);
  if (fresh.length) yield DB.save('lines', fresh);
}
function* openCycle(cyc) {
  const s = yield* settings();
  let c = yield* cycleRow(cyc.id);
  if (c) return c;
  c = Object.assign(blankRow('cycles'), { id: cyc.id, start: cyc.start, end: cyc.end, status: PAY.OPEN, stage: 'pm', created: now(),
    payoutDate: payoutOf(cyc, s), log: '[]', updated: now() });
  cycleLog(c, { action: 'فتح الدورة' });
  yield DB.insert('cycles', c);
  yield* refreshCycle(c);
  if (!(yield DB.find('lines', { cycleId: c.id })).length) {
    // لا يوجد من يدخل المسير: تُغلق الدورة بلا تنبيهات
    c.status = PAY.APPROVED; c.stage = 'done'; cycleLog(c, { action: 'لا يوجد من يدخل المسير في هذه الدورة' });
    yield DB.update('cycles', c);
    return c;
  }
  yield* afterStageChange(c);
  return c;
}
function summaryOf(lines) {
  const people = {}; let total = 0, hours = 0;
  lines.forEach(function (l) { people[l.nationalId] = 1; total += num(l.total); hours += num(l.credited); });
  return { people: Object.keys(people).length, lines: lines.length, total: Math.round(total), hours: round2(hours) };
}
function summaryText(sm) { return toAr(sm.people) + ' متطوع، ' + toAr(sm.hours) + ' ساعة، ' + toAr(sm.total) + ' ريال'; }

// بعد كل انتقال: من عليه الدور يصله رابط الاعتماد بضغطة
function* afterStageChange(c) {
  const lines = yield DB.find('lines', { cycleId: c.id });
  const title = cycleTitle(c.id);
  if (c.stage === 'pm') {
    const done = {}; (yield* pmApprovals(c.id)).forEach(function (a) { done[a.projectId] = 1; });
    const pids = Object.keys(lines.reduce(function (o, l) { o[l.projectId] = 1; return o; }, {})).filter(function (id) { return !done[id]; });
    if (!pids.length) { yield* advanceCycle(c, null); return; }
    for (let i = 0; i < pids.length; i++) {
      const prog = yield* getProgram(pids[i]);
      const mgr = prog && prog.managerId ? yield DB.get('staff', prog.managerId) : null;
      if (!mgr || mgr.active === NO) continue;
      const link = yield* magicLink(mgr.id, 'payroll', c.id + ':' + prog.id, 14);
      const sm = summaryOf(lines.filter(function (l) { return l.projectId === prog.id; }));
      yield* notify(mgr, 'payroll_approval', [firstName(mgr.name), title + ' — ' + prog.name, summaryText(sm), link], { link: link, linkText: 'اعتماد المسير', ref: c.id });
    }
    return;
  }
  if (c.stage === 'done') return;
  const st = yield* approverOf(c.stage);
  if (!st) { yield* mailAdmin('لا يوجد حساب لـ ' + STAGE_TEXT[c.stage], 'مسير ' + title, '<p>المسير بانتظار ' + h(STAGE_TEXT[c.stage]) + '، ولا يوجد حساب نشط بهذه الصلاحية. أضفه من «الحسابات».</p>'); return; }
  const link = yield* magicLink(st.id, 'payroll', c.id, 14);
  yield* notify(st, 'payroll_approval', [firstName(st.name), title, summaryText(summaryOf(lines)), link], { link: link, linkText: 'اعتماد المسير', ref: c.id });
}
function* advanceCycle(c, who) {
  const i = PAY_STAGES.indexOf(c.stage);
  c.stage = i >= 0 && i < PAY_STAGES.length - 1 ? PAY_STAGES[i + 1] : 'done';
  if (c.stage === 'done') {
    c.status = PAY.APPROVED;
    const lines = yield DB.find('lines', { cycleId: c.id });
    const at = now(); lines.forEach(function (l) { if (!l.frozenAt) l.frozenAt = at; });
    if (lines.length) yield DB.save('lines', lines);
  }
  c.updated = now();
  cycleLog(c, { action: c.stage === 'done' ? 'اكتمل الاعتماد' : 'انتقل إلى ' + STAGE_TEXT[c.stage], by: who ? who.name : 'النظام' });
  yield DB.update('cycles', c);
  yield* afterStageChange(c);
  // إن اكتمل الاعتماد بعد موعد رسالة الصرف، تُرسل الآن
  if (c.status === PAY.APPROVED && today() >= addDays(c.payoutDate, -1)) yield* sendPayoutHours(c);
}

// ——— الواجهة ———
function* visibleProjects(who) {
  const all = yield* payrollProjects();
  if (['admin', 'programs', 'exec', 'finance'].some(function (r) { return who.roles.indexOf(r) >= 0; })) return { all: true, ids: all.map(function (p) { return p.id; }), list: all };
  const mine = all.filter(function (p) { return isProjectStaff(who, p); });
  return { all: false, ids: mine.map(function (p) { return p.id; }), list: mine };
}
function publicLine(l) {
  const d = J(l.detail, {});
  return { id: l.id, projectId: l.projectId, regId: l.regId, code: l.code, name: l.name, roleTitle: l.roleTitle, gherasProgram: l.gherasProgram,
    plannedHours: num(l.plannedHours), hours: num(l.hours), credited: num(l.credited), rate: num(d.rate), days: num(d.days), transport: num(l.transport), meal: num(l.meal),
    bonus: num(d.bonus), deduct: num(d.deduct), extraHours: num(d.extraHours), adjs: d.adjs || [], notes: d.notes || [], total: num(l.total), frozen: !!l.frozenAt };
}
// الإضافات المرفوعة على مسير مشروع في دورة ولم تعتمدها الإدارة بعد
function* pendingAdjs(cycleId, projectId) {
  return (yield DB.find('adjustments', { projectId: projectId })).filter(function (a) { return a.cycleId === cycleId && a.status === TASK.PENDING; });
}
function* apiPayroll(p) {
  const s = yield* settings();
  const vis = yield* visibleProjects(p.who);
  const cycles = (yield DB.all('cycles')).sort(function (a, b) { return b.id.localeCompare(a.id); });
  const cur = cycleOf(today(), s);
  // الافتراضي: دورة بانتظار الاعتماد إن وُجدت، وإلا معاينة الدورة الجارية
  const pending = cycles.filter(function (x) { return x.status === PAY.OPEN; })[0];
  let id = str(p.cycleId, 7) || (pending ? pending.id : cur.id);
  let c = yield* cycleRow(id);
  if (c) yield* refreshCycle(c);
  const cyc = c ? { id: c.id, start: c.start, end: c.end } : cycleById(id, s);
  // دورة لم تُفتح بعد (الجارية): معاينة حية بلا حفظ
  let lines;
  if (c) lines = yield DB.find('lines', { cycleId: id });
  else { lines = []; for (let i = 0; i < vis.list.length; i++) lines = lines.concat(yield* buildProjectLines(cyc, vis.list[i], s)); }
  lines = lines.filter(function (l) { return vis.ids.indexOf(l.projectId) >= 0; });
  const appr = c ? yield DB.find('approvals', { cycleId: id }) : [];
  const byProj = {};
  lines.forEach(function (l) { (byProj[l.projectId] = byProj[l.projectId] || []).push(l); });
  const projects = [];
  const pids = Object.keys(byProj);
  for (let i = 0; i < pids.length; i++) {
    const prog = vis.list.filter(function (x) { return x.id === pids[i]; })[0] || (yield* getProgram(pids[i]));
    const a = appr.filter(function (x) { return x.stage === 'pm' && x.projectId === pids[i]; })[0];
    const mgr = yield* staffName(prog.managerId);
    const pend = a ? [] : yield* pendingAdjs(id, prog.id);
    const mayApprove = !!(c && c.status === PAY.OPEN && c.stage === 'pm' && !a && isManager(p.who, prog));
    projects.push({ id: prog.id, name: prog.name, gherasProgram: prog.gherasProgram, manager: mgr ? mgr.name : '', approvedBy: a ? a.by : '', approvedAt: a ? a.at : '',
      pendingAdj: pend.length, pendingAdjText: pend.slice(0, 5).map(adjText),
      canApprove: mayApprove && !pend.length, blocked: mayApprove && pend.length > 0, summary: summaryOf(byProj[pids[i]]) });
  }
  const stageHolder = c && c.stage !== 'pm' && c.stage !== 'done' ? c.stage : '';
  const warnings = [];
  const missing = {};
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (missing[l.nationalId]) continue;
    const py = yield* payeeOf(l.nationalId);
    const w = [];
    if (!l.code && !(py && py.code)) w.push('بلا كود');
    if (!py || !py.iban) w.push('بلا آيبان');
    if (!num(J(l.detail, {}).rate)) w.push('بلا أجر ساعة');
    if (w.length) { missing[l.nationalId] = 1; warnings.push({ name: l.name, regId: l.regId, issues: w }); }
  }
  return {
    cycle: { id: id, title: cycleTitle(id), start: cyc.start, end: cyc.end, opened: !!c, status: c ? c.status : 'لم تُفتح', stage: c ? c.stage : '',
      stageText: c ? STAGE_TEXT[c.stage] : '', payoutDate: c && c.status !== PAY.OPEN && c.payoutDate ? c.payoutDate : payoutOf(cyc), log: c ? J(c.log, []) : [],
      canApprove: !!(stageHolder && has(p.who, stageHolder)), canReturn: !!(c && c.status === PAY.OPEN && c.stage !== 'pm' && has(p.who, c.stage)) },
    cycles: cycles.map(function (x) { return { id: x.id, title: cycleTitle(x.id), status: x.status, stage: x.stage }; }),
    current: cur.id, stages: PAY_STAGES.map(function (k) { return { key: k, text: STAGE_TEXT[k] }; }),
    approvals: appr.filter(function (a) { return a.stage !== 'pm'; }).map(function (a) { return { stage: a.stage, by: a.by, at: a.at, note: a.note }; }),
    projects: projects, lines: lines.map(publicLine), summary: summaryOf(lines), warnings: warnings,
    canExport: ['admin', 'programs', 'exec', 'finance'].some(function (r) { return has(p.who, r); }), all: vis.all
  };
}
function* apiPayrollApprove(p) {
  const c = yield* cycleRow(str(p.cycleId, 7)); if (!c) fail('الدورة غير موجودة');
  if (c.status !== PAY.OPEN) fail('اكتمل اعتماد هذه الدورة');
  const note = str(p.note, 500);
  if (c.stage === 'pm') {
    const prog = yield* projectFor(p.who, p.projectId, 'manage');
    if (yield* frozenFor(c.id, prog.id)) fail('اعتمدت مسير هذا المشروع من قبل');
    yield* refreshCycle(c);
    const lines = (yield DB.find('lines', { cycleId: c.id })).filter(function (l) { return l.projectId === prog.id; });
    if (!lines.length) fail('لا يوجد في هذا المشروع من يدخل المسير');
    const pend = yield* pendingAdjs(c.id, prog.id);
    if (pend.length) fail('لا يمكن اعتماد المسير قبل اعتماد الإضافات المرفوعة عليه (' + toAr(pend.length) + ' بانتظار اعتماد الإدارة)');
    const at = now(); lines.forEach(function (l) { l.frozenAt = at; });
    yield DB.save('lines', lines);
    yield DB.insert('approvals', { id: yield* newId('ap'), cycleId: c.id, stage: 'pm', projectId: prog.id, by: p.who.name, at: at, note: note });
    cycleLog(c, { action: 'اعتماد مدير المشروع', projectId: prog.id, project: prog.name, by: p.who.name, note: note });
    c.updated = now(); yield DB.update('cycles', c);
    yield* audit(p.who.name, 'اعتماد مسير مشروع', c.id, prog.name);
    // اكتمل اعتماد كل المشاريع؟
    const all = yield DB.find('lines', { cycleId: c.id });
    const done = {}; (yield* pmApprovals(c.id)).forEach(function (a) { done[a.projectId] = 1; });
    if (all.every(function (l) { return done[l.projectId]; })) yield* advanceCycle(c, p.who);
    return { stage: c.stage, status: c.status };
  }
  need(p.who, [c.stage]);
  yield DB.insert('approvals', { id: yield* newId('ap'), cycleId: c.id, stage: c.stage, projectId: '', by: p.who.name, at: now(), note: note });
  cycleLog(c, { action: 'اعتماد ' + STAGE_TEXT[c.stage], by: p.who.name, note: note });
  yield* audit(p.who.name, 'اعتماد المسير', c.id, STAGE_TEXT[c.stage]);
  yield* advanceCycle(c, p.who);
  return { stage: c.stage, status: c.status };
}
// إعادة مسير مشروع لمديره (من صاحب المرحلة الحالية): يُفك تجميده ويرجع المسير لمرحلة مديري المشاريع
function* apiPayrollReturn(p) {
  const c = yield* cycleRow(str(p.cycleId, 7)); if (!c) fail('الدورة غير موجودة');
  if (c.status !== PAY.OPEN || c.stage === 'pm') fail('لا يمكن الإعادة في هذه المرحلة');
  need(p.who, [c.stage]);
  const note = str(p.note, 500); if (!note) fail('اكتب سبب الإعادة');
  const prog = yield* getProgram(p.projectId); if (!prog) fail('المشروع غير موجود');
  const a = (yield* pmApprovals(c.id)).filter(function (x) { return x.projectId === prog.id; })[0];
  if (!a) fail('المشروع غير معتمد في هذه الدورة');
  a.stage = 'returned'; a.note = [a.note, 'أُعيد: ' + note].filter(Boolean).join(' — ');
  yield DB.update('approvals', a);
  const lines = (yield DB.find('lines', { cycleId: c.id })).filter(function (l) { return l.projectId === prog.id; });
  lines.forEach(function (l) { l.frozenAt = ''; });
  if (lines.length) yield DB.save('lines', lines);
  // اعتمادات المراحل التالية تسقط، والمسير يرجع لمرحلة المديرين
  const later = (yield DB.find('approvals', { cycleId: c.id })).filter(function (x) { return PAY_STAGES.indexOf(x.stage) > 0; });
  for (let i = 0; i < later.length; i++) { later[i].stage = 'returned-' + later[i].stage; yield DB.update('approvals', later[i]); }
  c.stage = 'pm'; c.updated = now();
  cycleLog(c, { action: 'إعادة مسير مشروع لمديره', projectId: prog.id, project: prog.name, by: p.who.name, note: note });
  yield DB.update('cycles', c);
  yield* audit(p.who.name, 'إعادة مسير مشروع', c.id, prog.name + ' — ' + note);
  const mgr = prog.managerId ? yield DB.get('staff', prog.managerId) : null;
  if (mgr && mgr.active !== NO) {
    const link = yield* magicLink(mgr.id, 'payroll', c.id + ':' + prog.id, 14);
    yield* notify(mgr, 'staff_alert', [firstName(mgr.name), 'أُعيد مسير ' + cycleTitle(c.id) + ' للمراجعة: ' + note, prog.name, link], { link: link, linkText: 'مراجعة المسير', ref: c.id });
  }
  return { stage: c.stage };
}
// فتح دورة يدويا (الإدارة) إن تأخر المؤقت أو لدورة سابقة
function* apiPayrollOpen(p) {
  need(p.who, ['admin']);
  const s = yield* settings();
  const cyc = cycleById(str(p.cycleId, 7), s);
  if (today() <= cyc.end) fail('الدورة لم تنته بعد: تُفتح بعد ' + fmtDate(cyc.end));
  const c = yield* openCycle(cyc);
  yield* audit(p.who.name, 'فتح دورة المسير', c.id, '');
  return { id: c.id };
}

// ——— التصدير: بيانات كشف المكافآت ———
function* apiPayrollExport(p) {
  need(p.who, ['programs', 'exec', 'finance']);
  const s = yield* settings();
  const c = yield* cycleRow(str(p.cycleId, 7)); if (!c) fail('الدورة لم تُفتح بعد');
  yield* refreshCycle(c);
  const lines = yield DB.find('lines', { cycleId: c.id });
  const bank = has(p.who, 'finance');
  const cols = s.gherasPrograms.slice();
  const other = cols.indexOf('أخرى') >= 0 ? 'أخرى' : cols[cols.length - 1];
  const groups = {}, order = [];
  lines.forEach(function (l) {
    const d = J(l.detail, {}), k = l.nationalId + '|' + num(d.rate);
    if (!groups[k]) { groups[k] = { lines: [] }; order.push(k); }
    groups[k].lines.push(l);
  });
  const rows = [], data = [], seen = {};
  for (let i = 0; i < order.length; i++) {
    const g = groups[order[i]].lines, f = g[0], d0 = J(f.detail, {});
    const py = yield* payeeOf(f.nationalId), vol = yield DB.get('volunteers', f.nationalId);
    const rate = num(d0.rate);
    let hours = 0, addTotal = 0, deduct = 0;
    const dist = {}, roles = [], notes = [];
    g.forEach(function (l) {
      const d = J(l.detail, {});
      hours += num(l.credited); deduct += num(d.deduct);
      const add = num(l.transport) + num(l.meal) + num(d.bonus); addTotal += add;
      const col = cols.indexOf(l.gherasProgram) >= 0 ? l.gherasProgram : other;
      dist[col] = (dist[col] || 0) + num(l.total);
      if (roles.indexOf(l.roleTitle) < 0) roles.push(l.roleTitle);
      const parts = [d.project + ': ' + toAr(num(l.credited)) + ' س × ' + toAr(rate)];
      if (num(l.transport)) parts.push('نقل ' + toAr(num(l.transport)));
      if (num(l.meal)) parts.push('إعاشة ' + toAr(num(l.meal)));
      (d.adjs || []).forEach(function (a) { parts.push(adjText(a) + ' (' + a.reason + ')'); });
      (d.notes || []).forEach(function (n) { parts.push(n); });
      notes.push(parts.join('، '));
    });
    hours = round2(hours); addTotal = round2(addTotal); deduct = round2(deduct);
    // التوزيع بالريال الصحيح، والفرق على أكبر مركز ليطابق الصافي
    const net = Math.round(hours * rate - deduct + addTotal);
    const keys = Object.keys(dist);
    keys.forEach(function (k) { dist[k] = Math.round(dist[k]); });
    const diff = net - keys.reduce(function (t, k) { return t + dist[k]; }, 0);
    if (diff && keys.length) { const big = keys.sort(function (a, b) { return dist[b] - dist[a]; })[0]; dist[big] += diff; }
    const main = keys.sort(function (a, b) { return dist[b] - dist[a]; })[0] || '';
    rows.push({ code: f.code || (py && py.code) || '', name: f.name, role: roles.join('، '), hours: hours, rate: rate, bonus: addTotal, deduct: deduct, absent: 0,
      net: net, mainProgram: main, bankName: py ? py.bankName : '', transferName: py ? py.name : '', dist: dist, notes: notes.join(' | ') });
    if (!seen[f.nationalId]) {
      seen[f.nationalId] = 1;
      const progs = {}; lines.filter(function (l) { return l.nationalId === f.nationalId; }).forEach(function (l) { progs[J(l.detail, {}).project] = 1; });
      data.push({ code: f.code || (py && py.code) || '', name: f.name, programs: Object.keys(progs).join('، '), nationalId: f.nationalId,
        phone: vol ? vol.phone : '', birthDate: vol ? vol.birthDate : '', nationality: vol ? (vol.nationalityName || vol.nationality) : '', email: vol ? vol.email : '',
        qualification: vol ? vol.qualification : '', major: vol ? vol.major : '', district: vol ? vol.district : '',
        bankName: py ? py.bankName : '', iban: bank && py ? py.iban : '', holder: py ? py.name : '' });
    }
  }
  rows.sort(function (a, b) { return String(a.code || 'zz').localeCompare(String(b.code || 'zz')) || a.name.localeCompare(b.name); });
  yield* audit(p.who.name, 'تصدير المسير', c.id, rows.length + ' صف');
  const m = +c.id.slice(5, 7);
  return { cycle: { id: c.id, title: cycleTitle(c.id), status: c.status, stage: c.stage, start: c.start, end: c.end, payoutDate: c.payoutDate },
    sheetName: pad2(m) + ' - ' + MONTHS_AR[m - 1], month: MONTHS_AR[m - 1], year: c.id.slice(0, 4), programs: cols, rows: rows, data: data, withIban: bank };
}

// ——— رسالة الساعات قبل الصرف ———
function* sendPayoutHours(c) {
  const log = J(c.log, []);
  if (log.some(function (x) { return x.action === 'رسائل الساعات'; })) return 0;
  const lines = yield DB.find('lines', { cycleId: c.id });
  const per = {};
  lines.forEach(function (l) { (per[l.nationalId] = per[l.nationalId] || { hours: 0, regId: l.regId }).hours += num(l.credited); });
  const ids = Object.keys(per);
  for (let i = 0; i < ids.length; i++) {
    const r = yield DB.get('regs', per[ids[i]].regId); if (!r) continue;
    const link = yield* trackLink(r);
    yield* notify({ phone: r.phone, email: r.email, name: r.name }, 'payout_hours', [firstName(r.name), cycleTitle(c.id), toAr(round2(per[ids[i]].hours)), fmtDate(c.payoutDate)], { ref: r.regId, link: link, linkText: 'صفحة تطوعك' });
  }
  cycleLog(c, { action: 'رسائل الساعات', count: ids.length });
  yield DB.update('cycles', c);
  return ids.length;
}

// ——— المهام المجدولة ———
// يوم ٢١ (بداية الدورة) من ساعة التنبيه: فتح الدورة المنتهية وإرسال روابط الاعتماد
job({ name: 'payroll_open', label: 'فتح دورة المسير وإرسال روابط الاعتماد', due: function (c) {
  const cur = cycleOf(c.date, c.s);
  return c.date > cur.start || c.p.H >= c.s.payrollOpenHour ? prevCycle(c.date, c.s).id : '';
}, run: function* (c) {
  const cyc = prevCycle(c.date, c.s);
  if (yield* cycleRow(cyc.id)) return 'الدورة مفتوحة من قبل';
  const row = yield* openCycle(cyc);
  return 'فُتحت دورة ' + row.id + ' — ' + summaryText(summaryOf(yield DB.find('lines', { cycleId: row.id })));
} });
// يوم ٢٣: تنبيه مدير الإدارة بالمتأخر
job({ name: 'payroll_late', label: 'تنبيه تأخر اعتماد المسير', due: function (c) {
  return c.p.d >= c.s.lateAlertDay && c.p.H >= c.s.payrollOpenHour && c.date > cycleOf(c.date, c.s).start ? prevCycle(c.date, c.s).id : '';
}, run: function* (c) {
  const row = yield* cycleRow(prevCycle(c.date, c.s).id);
  if (!row || row.status !== PAY.OPEN) return 'لا تأخير';
  yield* refreshCycle(row);
  const late = [];
  if (row.stage === 'pm') {
    const done = {}; (yield* pmApprovals(row.id)).forEach(function (a) { done[a.projectId] = 1; });
    const pids = Object.keys((yield DB.find('lines', { cycleId: row.id })).reduce(function (o, l) { o[l.projectId] = 1; return o; }, {})).filter(function (id) { return !done[id]; });
    for (let i = 0; i < pids.length; i++) {
      const prog = yield* getProgram(pids[i]), mgr = prog ? yield* staffName(prog.managerId) : null;
      late.push(prog.name + (mgr ? ' (' + mgr.name + ')' : ''));
    }
  } else late.push(STAGE_TEXT[row.stage]);
  const to = [yield* approverOf('programs')];
  if (row.stage === 'programs') to.push(yield* approverOf('exec'));
  const title = cycleTitle(row.id);
  let n = 0;
  for (let i = 0; i < to.length; i++) {
    if (!to[i]) continue;
    const link = yield* magicLink(to[i].id, 'payroll', row.id, 7);
    yield* notify(to[i], 'payroll_late', [firstName(to[i].name), title, late.join('، '), link], { link: link, linkText: 'متابعة المسير', ref: row.id });
    n++;
  }
  return n + ' تنبيه — المتأخر: ' + late.join('، ');
} });
// قبل الصرف بيوم: ساعات كل متطوع
job({ name: 'payout_hours', label: 'رسالة الساعات المعتمدة قبل الصرف', due: function (c) {
  const prev = prevCycle(c.date, c.s);
  return c.date === addDays(payoutOf(prev, c.s), -1) && c.p.H >= c.s.payrollOpenHour ? prev.id : '';
}, run: function* (c) {
  const row = yield* cycleRow(prevCycle(c.date, c.s).id);
  if (!row) return 'لا دورة';
  if (row.status !== PAY.APPROVED) return 'المسير لم يكتمل اعتماده بعد (تُرسل الرسائل عند اكتماله)';
  return (yield* sendPayoutHours(row)) + ' رسالة';
} });

route('adjRequest', apiAdjRequest, ['pm', 'deputy']);
route('adjDecide', apiAdjDecide, ['admin']);
route('adjNotify', apiAdjNotify, ['pm', 'deputy']);
route('adjList', apiAdjList, ['pm', 'deputy']);
route('payroll', apiPayroll, ['pm', 'deputy', 'programs', 'exec', 'finance']);
route('payrollApprove', apiPayrollApprove, ['pm', 'programs', 'exec', 'finance']);
route('payrollReturn', apiPayrollReturn, ['programs', 'exec', 'finance']);
route('payrollOpen', apiPayrollOpen, ['admin']);
route('payrollExport', apiPayrollExport, ['programs', 'exec', 'finance']);

// ———— core/34-dashboard.js ————
/* الجزء الخامس: لوحة الإدارة.
 * - أرقام حية لكل برنامج ومشروع وللجمعية كلها: المعتمدون، طلبات قيد المراحل، الحاضرون الآن،
 *   ساعات الدورة الجارية ونسبة الحضور، وتكلفتها التقديرية من الحضور المثبت.
 * - حالة المنصة الوطنية لكل متطوع يدويا: دُعي ← قبل الدعوة ← أُضيف، ويصدّرها مسؤول المنصة. */

const PLATFORM_ST = ['دُعي', 'قبل الدعوة', 'أُضيف'];
const PIPELINE = [STATUS.GUARDIAN, STATUS.EMPLOYER, STATUS.PM, STATUS.ASSIGNED, STATUS.PENDING, STATUS.CHANGES];

function* apiPlatformStatus(p) {
  need(p.who, ['platform']);
  const st = str(p.status, 20);
  if (st && PLATFORM_ST.indexOf(st) < 0) fail('حالة غير معروفة');
  const ids = Array.isArray(p.regIds) ? p.regIds.slice(0, 2000) : [];
  if (!ids.length) fail('اختر المتطوعين');
  const out = [];
  for (let i = 0; i < ids.length; i++) {
    const r = yield DB.get('regs', String(ids[i]));
    if (!r || [STATUS.APPROVED, STATUS.ENDED].indexOf(r.status) < 0) continue;
    if ((r.platformStatus || '') === st) continue;
    r.platformStatus = st; r.platformUpdated = now();
    out.push(r);
  }
  if (out.length) yield DB.save('regs', out);
  yield* audit(p.who.name, 'حالة المنصة الوطنية', out.length + ' تسجيل', st || 'لم يُدعَ');
  return { updated: out.length, status: st, at: now() };
}

function platformCounts(regs) {
  const o = { none: 0 }; PLATFORM_ST.forEach(function (s) { o[s] = 0; });
  regs.forEach(function (r) { const s = r.platformStatus || ''; if (o[s] != null && s) o[s]++; else o.none++; });
  return o;
}

function* apiDashboard(p) {
  need(p.who, ['programs', 'exec', 'finance', 'platform']);
  const money = ['admin', 'programs', 'exec', 'finance'].some(function (r) { return has(p.who, r); });
  const s = yield* settings(), d = today(), cyc = cycleOf(d, s);
  const regs = yield DB.all('regs');
  const atts = (yield DB.all('attendance')).filter(function (a) { return a.date >= cyc.start && a.date <= cyc.end; });
  const progs = (yield* allPrograms()).filter(function (x) { return x.kind !== 'general' && x.state !== 'مؤرشف'; });
  const items = [];
  for (let i = 0; i < progs.length; i++) {
    const pr = progs[i], isProj = pr.kind === 'project';
    if (isProj && [PROJECT.APPROVED, PROJECT.CLOSED].indexOf(pr.projStatus) < 0) continue;
    const mine = regs.filter(function (r) { return r.programId === pr.id; });
    const ok = mine.filter(function (r) { return r.status === STATUS.APPROVED || r.status === STATUS.ENDED; });
    const it = { id: pr.id, name: pr.name, kind: isProj ? 'مشروع' : 'برنامج', gherasProgram: pr.gherasProgram || '', status: isProj ? pr.projStatus : pr.state,
      approved: ok.length, pipeline: mine.filter(function (r) { return PIPELINE.indexOf(r.status) >= 0; }).length, platform: platformCounts(ok),
      presentNow: 0, todayExpected: 0, hours: 0, present: 0, absent: 0, cost: null };
    if (isProj) {
      const pa = atts.filter(function (a) { return a.projectId === pr.id; });
      it.presentNow = pa.filter(function (a) { return a.date === d && a.status === ATT.IN; }).length;
      it.hours = round2(pa.reduce(function (t, a) { return t + num(a.hours); }, 0));
      it.present = pa.filter(function (a) { return num(a.hours) > 0 || a.status === ATT.IN; }).length;
      it.absent = pa.filter(function (a) { return a.status === ATT.ABSENT; }).length;
      if (pr.projStatus === PROJECT.APPROVED && projectSessions(pr, d, d).length) it.todayExpected = ok.filter(function (r) { return r.status === STATUS.APPROVED; }).length;
      if (money) it.cost = Math.round((yield* buildProjectLines(cyc, pr, s)).reduce(function (t, l) { return t + num(l.total); }, 0));
    }
    items.push(it);
  }
  const sum = function (k) { return items.reduce(function (t, x) { return t + (x[k] || 0); }, 0); };
  // حسب برنامج غراس (مراكز التكلفة)
  const byProgram = {};
  items.filter(function (x) { return x.kind === 'مشروع'; }).forEach(function (x) {
    const k = x.gherasProgram || 'أخرى', o = byProgram[k] = byProgram[k] || { name: k, projects: 0, approved: 0, hours: 0, cost: 0, presentNow: 0 };
    o.projects++; o.approved += x.approved; o.hours = round2(o.hours + x.hours); o.cost += x.cost || 0; o.presentNow += x.presentNow;
  });
  const okAll = regs.filter(function (r) { return r.status === STATUS.APPROVED || r.status === STATUS.ENDED; });
  const pipeline = {}; PIPELINE.forEach(function (st) { pipeline[st] = regs.filter(function (r) { return r.status === st; }).length; });
  const cycles = (yield DB.all('cycles')).sort(function (a, b) { return b.id.localeCompare(a.id); });
  const last = cycles[0] || null;
  const present = sum('present'), absent = sum('absent');
  return {
    at: now(), cycle: { id: cyc.id, title: cycleTitle(cyc.id), start: cyc.start, end: cyc.end }, money: money,
    totals: { projects: items.filter(function (x) { return x.kind === 'مشروع' && x.status === PROJECT.APPROVED; }).length,
      programs: items.filter(function (x) { return x.kind === 'برنامج'; }).length,
      volunteers: Object.keys(okAll.reduce(function (o, r) { o[r.nationalId] = 1; return o; }, {})).length, approved: okAll.length,
      pipeline: sum('pipeline'), presentNow: sum('presentNow'), todayExpected: sum('todayExpected'), hours: round2(sum('hours')),
      attendanceRate: present + absent ? Math.round(present * 100 / (present + absent)) : null, cost: money ? sum('cost') : null,
      registry: yield DB.count('volunteers') },
    pipeline: pipeline, platform: platformCounts(okAll), platformStates: PLATFORM_ST,
    byProgram: Object.keys(byProgram).map(function (k) { return byProgram[k]; }).sort(function (a, b) { return b.approved - a.approved; }),
    items: items.sort(function (a, b) { return b.presentNow - a.presentNow || b.approved - a.approved; }),
    payroll: last ? { id: last.id, title: cycleTitle(last.id), status: last.status, stage: STAGE_TEXT[last.stage] || '', payoutDate: last.payoutDate } : null
  };
}

route('platformStatus', apiPlatformStatus, ['platform']);
route('platformSave', apiPlatformSave, ['platform']);
route('dashboard', apiDashboard, ['programs', 'exec', 'finance', 'platform']);

// ———— core/35-seed.js ————
/* بيانات تجريبية لبيئة الاختبار فقط (كلها وهمية: أسماء أمثلة، جوالات 055…، آيبانات SA000…).
 * تنشئ حسابا لكل صلاحية، ومشرفا بختم، وصفوفا في ورقة Data، ومشروعين معمّدين:
 *   - الأول بدورين (أحدهما مع الأطفال) وساعات أيام مختلفة وتأكيد منتصف الدوام، وفيه متطوعان معتمدان
 *   - الثاني بلا تأكيد منتصف الدوام، وفيه متطوع معتمد
 * تُشغَّل من لوحة المحاكاة (simSeed)، ومرة واحدة فقط. */

const SEED_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
// بيئة الاختبار فقط: كلمات مرور مبدئية للحسابات التجريبية ورمز موظف المنصة، تُضبط إذا لم تكن مضبوطة.
// تغييرها من «الحسابات» أو «تغيير كلمة المرور» يبقى، فلا تُكتب فوق كلمة مرور موجودة.
const TEST_PASSWORDS = {
  '0550000001': 'gheras-pm1', '0550000002': 'gheras-dp2', '0550000003': 'gheras-pr3',
  '0550000004': 'gheras-ex4', '0550000005': 'gheras-fn5', '0550000006': 'gheras-pl6'
};
const TEST_UPLOADER_CODE = 'platform-2026';
function* testPassword(st) {
  const pw = isTest() && st && !st.passHash ? TEST_PASSWORDS[normPhone(st.phone)] : '';
  if (!pw) return false;
  st.passHash = yield* passHash(st.id, pw); st.updated = now();
  yield DB.update('staff', st);
  return true;
}
function* testDefaults() {
  if (!isTest()) return;
  if (!(yield KV.get('UPLOADER_HASH'))) yield KV.set('UPLOADER_HASH', yield* hash(TEST_UPLOADER_CODE));
  const staff = yield DB.all('staff');
  for (let i = 0; i < staff.length; i++) yield* testPassword(staff[i]);
}
const SEED_STAFF = [
  ['pm', 'خالد سعد العتيبي', '0550000001'],
  ['deputy', 'نورة محمد السبيعي', '0550000002'],
  ['programs', '', '0550000003'],
  ['exec', '', '0550000004'],
  ['finance', '', '0550000005'],
  ['platform', 'ريم عبدالعزيز الحربي', '0550000006']
];
// ورقة Data: الأول والثاني يُسجَّلان في المشروع، والثالث موجود في الورقة فقط لتجربة التعبئة التلقائية
const SEED_DATA = [
  ['1010000101', 'V-101', 'عبدالله سعد محمد الدوسري', '0550001101'],
  ['1010000102', 'V-102', 'فيصل ناصر علي الشمري', '0550001102'],
  ['1010000103', 'V-103', 'سلمان فهد عبدالرحمن المطيري', '0550001103'],
  ['1010000104', 'V-104', 'ماجد خالد سعد الحربي', '0550001104']
];

function* seedCall(action, p, who) {
  const def = ROUTES[action];
  if (!def) throw new Error('عملية غير معروفة: ' + action);
  p.who = who;
  return (yield* def[0](p)) || {};
}
function* seedWho(phone) {
  const st = (yield DB.all('staff')).filter(function (s) { return s.phone === phone; })[0];
  return { kind: 'staff', id: st.id, name: st.name, roles: staffRoles(st), phone: st.phone, email: st.email, nationalId: st.nationalId };
}

function* seedTestData(wipe) {
  if (!isTest()) fail('هذه العملية في بيئة الاختبار فقط');
  const done = yield KV.get('SEEDED');
  if (done && !wipe) return { already: true, seeded: J(done, {}) };
  const AD = { kind: 'code', id: 'admin', name: 'الإدارة', roles: ['admin'] };

  // ١) الحسابات: المعتمدون الثلاثة موجودون بأسمائهم، فنضع لهم جوالات وهمية فقط
  const staff = yield DB.all('staff');
  const accounts = [];
  for (let i = 0; i < SEED_STAFF.length; i++) {
    const role = SEED_STAFF[i][0], phone = SEED_STAFF[i][2];
    let st = staff.filter(function (s) { return s.phone === phone; })[0] || null;
    if (!st && !SEED_STAFF[i][1]) st = staff.filter(function (s) { return staffRoles(s).indexOf(role) >= 0; })[0] || null;
    if (st) yield* seedCall('saveStaff', { staff: { id: st.id, name: st.name, phone: phone, roles: staffRoles(st) } }, AD);
    else yield* seedCall('saveStaff', { staff: { name: SEED_STAFF[i][1], phone: phone, roles: [role] } }, AD);
    const who = yield* seedWho(phone);
    accounts.push({ role: role, name: who.name, phone: phone });
  }

  // ٢) المشرف والختم وورقة Data
  if (!(yield* activeSupervisors()).length) yield* seedCall('saveSupervisor', { supervisor: { name: 'مشرف تجريبي', title: 'مدير البرامج', code: '4321', signature: SEED_PNG } }, AD);
  yield* seedCall('saveSettings', { stamp: SEED_PNG }, AD);
  const sup = (yield* activeSupervisors())[0];
  yield* seedCall('importData', { rows: SEED_DATA.map(function (x, i) {
    return { nationalId: x[0], code: x[1], name: x[2], phone: x[3], bankName: 'بنك تجريبي', iban: 'SA00000000000000000000' + pad2(i + 1) };
  }) }, AD);

  // ٣) المشروعان (يبدآن اليوم ويستمران شهرين)
  const pm = yield* seedWho('0550000001'), d0 = today();
  const geo = { lat: 24.8, lng: 46.65, radius: 150, label: 'مدرسة النرجس (تجريبي)' };
  const p1 = yield* seedCall('projectSave', { project: {
    name: 'مخيم غراس الشتوي (تجريبي)', desc: 'مخيم تجريبي لاختبار المنصة', location: 'الرياض', startDate: d0, endDate: addDays(d0, 60),
    gherasProgram: 'لبنات', size: 'كبرى', midCheck: true,
    schedule: [{ day: 0, from: '16:00', hours: 4 }, { day: 2, from: '16:00', hours: 3 }, { day: 3, from: '14:00', hours: 8 }],
    platform: { mainField: 'تعليمي', subField: 'تعليم الأطفال' },
    roles: [{ title: 'ميسّر', count: 3, tasks: 'تيسير الأنشطة مع الأطفال', transport: 30, meal: 20, hourRate: 25, childContact: true },
      { title: 'منسق', count: 4, tasks: 'التجهيزات والتنسيق', transport: 30, hourRate: 20, childContact: false }],
    geo: geo } }, pm);
  yield* seedCall('projectSubmit', { id: p1.id }, pm);
  const inv1 = yield* seedCall('projectDecide', { id: p1.id, decision: 'approve' }, AD);
  const p2 = yield* seedCall('projectSave', { project: {
    name: 'نادي غراس الأسبوعي (تجريبي)', desc: 'نادٍ تجريبي بلا تأكيد منتصف الدوام', location: 'الرياض', startDate: d0, endDate: addDays(d0, 60),
    gherasProgram: 'نادي غراس', size: 'صغرى', midCheck: false,
    schedule: [{ day: 1, from: '17:00', hours: 3 }, { day: 4, from: '17:00', hours: 3 }],
    platform: { mainField: 'تعليمي', subField: 'تعليم الأطفال' },
    roles: [{ title: 'مساعد نشاط', count: 4, tasks: 'مساندة المدرب', transport: 25, hourRate: 18, childContact: false }],
    geo: { lat: 24.71, lng: 46.68, radius: 150, label: 'مركز الحي (تجريبي)' } } }, pm);
  yield* seedCall('projectSubmit', { id: p2.id }, pm);
  const inv2 = yield* seedCall('projectDecide', { id: p2.id, decision: 'approve' }, AD);

  // ٤) متطوعان من ورقة Data في «منسق» بالمشروع الأول، وثالث جديد في المشروع الثاني، حتى الاعتماد
  const code1 = String(inv1.inviteLink || '').split('#j=')[1], code2 = String(inv2.inviteLink || '').split('#j=')[1];
  const info1 = yield* seedCall('joinInfo', { code: code1 }, null), info2 = yield* seedCall('joinInfo', { code: code2 }, null);
  const coord = info1.roles.filter(function (r) { return r.title === 'منسق'; })[0];
  const plan = [[SEED_DATA[0], p1.id, code1, coord.id], [SEED_DATA[1], p1.id, code1, coord.id],
    [['1010000201', '', 'سعود عبدالله ناصر القحطاني', '0550001201'], p2.id, code2, info2.roles[0].id]];
  const regs = [];
  for (let i = 0; i < plan.length; i++) {
    const x = plan[i][0];
    const s = yield* seedCall('submit', { programId: plan[i][1], inviteCode: plan[i][2], roleId: plan[i][3], signature: SEED_PNG, answers: {}, person: {
      name: x[2], nationalId: x[0], nationality: 'سعودي', nationalityName: '', gender: 'ذكر', birthDate: '1996-03-1' + i, phone: x[3],
      email: 'v' + x[0] + '@example.com', city: 'الرياض', district: 'النرجس', qualification: 'بكالوريوس', major: 'تربية', employer: '', jobTitle: '' } }, null);
    yield* seedCall('pmAssign', { regId: s.regId }, pm);
    yield* seedCall('pmSend', { projectId: plan[i][1], regIds: [s.regId] }, pm);
    yield* seedCall('approve', { regId: s.regId, supervisorId: sup.id, code: '4321' }, AD);
    regs.push({ regId: s.regId, name: x[2], token: s.token, projectId: plan[i][1] });
  }
  const out = { at: now(), accounts: accounts, supervisorCode: '4321', projects: [
    { id: p1.id, name: 'مخيم غراس الشتوي (تجريبي)', invite: inv1.inviteLink, midCheck: true },
    { id: p2.id, name: 'نادي غراس الأسبوعي (تجريبي)', invite: inv2.inviteLink, midCheck: false }],
    volunteers: regs, dataOnly: { nationalId: SEED_DATA[2][0], name: SEED_DATA[2][2], code: SEED_DATA[2][1] } };
  yield KV.set('SEEDED', JSON.stringify(out));
  yield* testDefaults();
  return out;
}

// ———— core/50-main-settings.js ————
/* الإعدادات الرئيسية: بيانات الجمعية، المدراء والمدير المالي (المعتمدون)، مكتبة المواثيق، الأختام والتواقيع.
 * كلها للإدارة فقط. الملفات تُحفظ بنفس آلية الملفات (Files)، والأرقام والرموز لا تُعاد للواجهة. */

const ORG_DEFAULT = { orgName: CONFIG.ORG_NAME, senderName: CONFIG.SENDER_NAME, address: 'الرياض – السويدي الغربي', phone: '', website: 'www.Gheras.sa', license: '١١٩٨', supportEmail: '' };
function* orgInfo() {
  const s = J(yield KV.get('ORG'), {}), o = Object.assign({}, ORG_DEFAULT);
  Object.keys(o).forEach(function (k) { if (s[k] != null && String(s[k]).trim() !== '') o[k] = String(s[k]); });
  return o;
}
function* apiOrgSave(p) {
  const x = p.org || {}, o = {};
  Object.keys(ORG_DEFAULT).forEach(function (k) { o[k] = str(x[k], k === 'address' ? 200 : 120); });
  if (!o.orgName) fail('اكتب اسم الجمعية');
  if (!o.senderName) fail('اكتب اسم المرسل في الرسائل');
  if (o.supportEmail && !okEmail(o.supportEmail)) fail('بريد الدعم غير صحيح');
  if (o.website && !/^[\w.\-\/:?=&%#]+$/.test(o.website)) fail('عنوان الموقع غير صحيح');
  yield KV.set('ORG', JSON.stringify(o));
  yield Cache.del('config');
  yield* audit(p.who.name, 'تعديل بيانات الجمعية', '', o.orgName);
  return { org: yield* orgInfo() };
}

// ——— المعتمدون: المدير التنفيذي، مدير البرامج، المدير المالي ———
const APPROVER_ROLES = ['exec', 'programs', 'finance'];
function* approverView(s) {
  return { id: s.id, name: s.name, title: s.title, phone: s.phone, email: s.email, nationalId: s.nationalId, active: s.active !== NO,
    lastLogin: s.lastLogin || '', hasPassword: !!s.passHash, signature: yield* dataUrl(s.signatureId), stamp: yield* dataUrl(s.stampId) };
}
function* apiApproverSave(p) {
  const x = p.person || {}, role = String(p.role || '');
  if (APPROVER_ROLES.indexOf(role) < 0) fail('الصفة غير معروفة');
  let o = x.id ? yield DB.get('staff', x.id) : null;
  if (x.id && !o) fail('الحساب غير موجود');
  const isNew = !o;
  const name = str(x.name, 120); if (name.split(/\s+/).length < 2) fail('اكتب الاسم كاملا');
  const phone = digits(x.phone); if (!okPhone(phone)) fail('رقم الجوال غير صحيح، يبدأ بـ 05 ويتكون من ١٠ أرقام');
  const email = str(x.email, 120).toLowerCase(); if (email && !okEmail(email)) fail('البريد غير صحيح');
  const nid = digits(x.nationalId); if (nid && !okId(nid)) fail('رقم الهوية غير صحيح');
  const dup = (yield DB.all('staff')).filter(function (s) { return s.id !== (o && o.id) && s.active !== NO && s.phone === phone; })[0];
  if (dup) fail('الجوال مستخدم لحساب آخر: ' + dup.name);
  o = o || Object.assign(blankRow('staff'), { id: yield* newId('u'), created: now() });
  const roles = staffRoles(o); if (roles.indexOf(role) < 0) roles.push(role);
  Object.assign(o, { name: name, phone: phone, email: email, nationalId: nid, roles: roles.join(','), title: str(x.title, 120) || o.title || ROLES[role], active: YES, updated: now() });
  const img = function (v) { const b = String(v).split(',').pop(); if (b.length > 1400000) fail('الصورة كبيرة، صغّرها'); return b; };
  if (x.signature) { const old = o.signatureId; o.signatureId = yield Files.put('signatures', 'توقيع ' + name + '.png', 'image/png', img(x.signature)); if (old) yield Files.del(old); }
  else if (x.clearSignature && o.signatureId) { yield Files.del(o.signatureId); o.signatureId = ''; }
  if (x.stamp) { const old = o.stampId; o.stampId = yield Files.put('signatures', 'ختم ' + name + '.png', 'image/png', img(x.stamp)); if (old) yield Files.del(old); }
  else if (x.clearStamp && o.stampId) { yield Files.del(o.stampId); o.stampId = ''; }
  if (x.password) o.passHash = yield* passHash(o.id, checkPass(x.password));
  if (isNew) yield DB.insert('staff', o); else yield DB.update('staff', o);
  yield* audit(p.who.name, isNew ? 'إضافة ' + ROLES[role] : 'تعديل ' + ROLES[role], o.id, name);
  return { id: o.id };
}
function* apiApproverRemove(p) {
  const role = String(p.role || '');
  if (APPROVER_ROLES.indexOf(role) < 0) fail('الصفة غير معروفة');
  const o = yield DB.get('staff', p.id);
  if (!o) fail('الحساب غير موجود');
  const roles = staffRoles(o).filter(function (r) { return r !== role; });
  o.roles = roles.join(','); o.updated = now();
  if (!roles.length) o.active = NO;   // لا صفة له بعد الآن: يُعطَّل الحساب ولا يُحذف (يبقى في سجل العمليات)
  yield DB.update('staff', o);
  yield* audit(p.who.name, 'إزالة ' + ROLES[role], o.id, o.name);
  return {};
}

// ——— مكتبة المواثيق ———
function knownPlaceholders() {
  const m = placeholderMap({}, { extras: [] }, {}, { name: '', title: '' }, { title: '' });
  const set = {}; Object.keys(m).forEach(function (k) { set[k] = 1; });
  ['توقيع_المتطوع', 'توقيع_صاحب_العمل', 'توقيع_ولي_الأمر', 'الختم', 'توقيع_المشرف'].forEach(function (k) { set[k] = 1; });
  return set;
}
function charterTokens(text) {
  const seen = {}, out = [];
  String(text).replace(/\{([^{}\n]{1,60})\}/g, function (_, k) { k = k.trim(); if (!seen[k]) { seen[k] = 1; out.push(k); } return ''; });
  return out;
}
// الأماكن غير المعروفة: هي متغيرات الميثاق التي تُكتب قيمها من نموذج الميثاق
function charterWarnings(text) { const known = knownPlaceholders(); return charterTokens(text).filter(function (k) { return !known[k]; }); }
function* chartersList() {
  const dc = (yield KV.get('DEFAULT_CHARTER')) || '', progs = yield DB.all('programs');
  return (yield DB.all('charters')).map(function (c) {
    return { id: c.id, name: c.name, text: c.text, vars: J(c.vars, {}), active: c.active !== NO, isDefault: c.id === dc, updated: c.updated, createdBy: c.createdBy,
      usedBy: progs.filter(function (x) { return x.charterId === c.id; }).length,
      unknown: charterWarnings(c.text).filter(function (k) { return !String(J(c.vars, {})[k] || '').trim(); }) };
  });
}
function* apiCharterSave(p) {
  const x = p.charter || {};
  let o = x.id ? yield DB.get('charters', x.id) : null;
  if (x.id && !o) fail('الميثاق غير موجود');
  const isNew = !o;
  const name = str(x.name, 120); if (!name) fail('اكتب اسم الميثاق');
  const text = String(x.text == null ? '' : x.text).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  if (text.length < 40) fail('نص الميثاق قصير، اكتب الميثاق كاملا');
  if (text.length > 20000) fail('نص الميثاق طويل (الحد ٢٠٠٠٠ حرف)');
  const dupe = (yield DB.all('charters')).filter(function (c) { return c.id !== (o && o.id) && c.name === name; })[0];
  if (dupe) fail('يوجد ميثاق بنفس الاسم');
  o = o || Object.assign(blankRow('charters'), { id: yield* newId('c'), created: now(), createdBy: p.who.name, active: YES });
  // قيم المتغيرات: للأماكن غير المعروفة في النص فقط (المبلغ، المدة…)، وتُترك الأماكن المعروفة للنظام
  const vars = {}, known = knownPlaceholders();
  charterTokens(text).forEach(function (k) { if (!known[k]) vars[k] = str((x.vars || {})[k], 300); });
  Object.assign(o, { name: name, text: text, vars: JSON.stringify(vars), updated: now() });
  if (x.active != null) o.active = x.active ? YES : NO;
  if (isNew) yield DB.insert('charters', o); else yield DB.update('charters', o);
  // البرامج التي تستخدم هذا الميثاق تأخذ التعديل
  const used = (yield DB.all('programs')).filter(function (g) { return g.charterId === o.id; });
  used.forEach(function (g) { g.templateName = o.name; g.charterText = o.text; g.updated = now(); });
  if (used.length) yield DB.save('programs', used);
  if (p.makeDefault) yield KV.set('DEFAULT_CHARTER', o.id);
  yield Cache.del('config'); yield Cache.del('default_text');
  yield* audit(p.who.name, isNew ? 'إضافة ميثاق' : 'تعديل ميثاق', o.id, name);
  return { id: o.id, unknown: charterWarnings(text).filter(function (k) { return !vars[k]; }), updatedPrograms: used.length };
}
function* apiCharterDefault(p) {
  if (p.id) {
    const c = yield DB.get('charters', p.id);
    if (!c || c.active === NO) fail('الميثاق غير موجود أو معطّل');
    yield KV.set('DEFAULT_CHARTER', c.id);
  } else yield KV.set('DEFAULT_CHARTER', '');
  yield Cache.del('config'); yield Cache.del('default_text');
  yield* audit(p.who.name, 'تغيير الميثاق الافتراضي', p.id || '', p.id ? '' : 'الميثاق المدمج');
  return {};
}
function* apiCharterRemove(p) {
  const c = yield DB.get('charters', p.id);
  if (!c) fail('الميثاق غير موجود');
  const used = (yield DB.all('programs')).filter(function (g) { return g.charterId === c.id; });
  if (used.length) fail('الميثاق مستخدم في ' + toAr(used.length) + ' برنامج أو مشروع، غيّره فيها أولا (أو عطّله بدل الحذف)');
  if ((yield KV.get('DEFAULT_CHARTER')) === c.id) { yield KV.set('DEFAULT_CHARTER', ''); yield Cache.del('config'); yield Cache.del('default_text'); }
  yield DB.remove('charters', c.id);
  yield* audit(p.who.name, 'حذف ميثاق', c.id, c.name);
  return {};
}

// قوالب جاهزة للبدء: الأماكن المعروفة يملؤها النظام عند الإصدار، وغيرها (مثل {المبلغ}) تُكتب قيمها من نموذج الميثاق
const CHARTER_STARTERS = [
  { name: 'ميثاق تطوع عام', text: '[center][size=20][b][color=#1C437D]ميثاق التطوع — {البرنامج}[/color][/b][/size]\n\n[justify]أقرّ أنا المتطوع/ـة [b]{الاسم}[/b]، {الجنسية}، رقم الهوية أو الإقامة {رقم_الهوية}، جوال {الجوال}، بأنني تطوعت لدى جمعية غراس لتنمية الطفل في {البرنامج} ({المكان})، وذلك في الفترة من {تاريخ_البداية} إلى {تاريخ_النهاية}، وألتزم بما يلي:\n١. الحضور في المواعيد المحددة، والمحافظة على ساعات التطوع المتفق عليها.\n٢. المحافظة على سلامة الأطفال وخصوصيتهم، وعدم تصويرهم أو التواصل معهم خارج نطاق البرنامج.\n٣. اتباع تعليمات مدير المشروع والمشرفين، وحسن التعامل مع الجميع.\n٤. الحفاظ على سرية المعلومات التي أطلع عليها بحكم تطوعي.\n\nرقم التسجيل: {رقم_التسجيل} — تاريخ التسجيل: {تاريخ_التسجيل}\n\nتوقيع المتطوع:\n{توقيع_المتطوع}\n\nاعتماد الجمعية: {اسم_المشرف} — {صفة_المشرف}\n{الختم} {توقيع_المشرف}' },
  { name: 'ميثاق تطوع بمكافأة ونقل وإعاشة', text: '[center][size=20][b][color=#1C437D]ميثاق التطوع — {البرنامج}[/color][/b][/size]\n\n[justify]أقرّ أنا المتطوع/ـة [b]{الاسم}[/b]، رقم الهوية أو الإقامة {رقم_الهوية}، جوال {الجوال}، بأنني تطوعت بدور {الدور} في {البرنامج} ({المكان})، من {تاريخ_البداية} إلى {تاريخ_النهاية}.\n\nالمهام: {مهام_الدور}\nالساعات: {ساعات_الدور}\n\n[b]المكافأة والتكاليف:[/b]\n١. مكافأة التطوع: [b]{المبلغ} ريال[/b] تُصرف بعد اعتماد الساعات.\n٢. النقل: {تكلفة_النقل}\n٣. الإعاشة: {تكلفة_الإعاشة}\n\nكما ألتزم بالحضور في المواعيد، والمحافظة على سلامة الأطفال وخصوصيتهم، واتباع تعليمات مدير المشروع.\n\nرقم التسجيل: {رقم_التسجيل} — {تاريخ_التسجيل}\n\nتوقيع المتطوع:\n{توقيع_المتطوع}\n\nاعتماد الجمعية: {اسم_المشرف} — {صفة_المشرف}\n{الختم} {توقيع_المشرف}', vars: { 'المبلغ': '' } }
];

// ——— الصفحة كلها ———
function* apiMainSettings(p) {
  const staff = yield DB.all('staff'), out = [];
  for (let i = 0; i < APPROVER_ROLES.length; i++) {
    const role = APPROVER_ROLES[i], people = [];
    const list = staff.filter(function (s) { return staffRoles(s).indexOf(role) >= 0; });
    for (let j = 0; j < list.length; j++) people.push(yield* approverView(list[j]));
    out.push({ role: role, label: ROLES[role], people: people });
  }
  const stampId = yield KV.get('STAMP_ID'), sups = [];
  const sl = yield* activeSupervisors();
  for (let i = 0; i < sl.length; i++) sups.push({ id: sl[i].id, name: sl[i].name, title: sl[i].title, signature: yield* dataUrl(sl[i].signatureId) });
  let builtin = '';
  try { builtin = yield Docs.builtinText(); } catch (e) {}
  return { approvers: out, org: yield* orgInfo(), orgDefault: ORG_DEFAULT, charters: yield* chartersList(), builtinCharter: builtin,
    seals: { stamp: yield* dataUrl(stampId), supervisors: sups }, letterhead: yield* letterheadView(), starters: CHARTER_STARTERS };
}
function* apiStampClear(p) {
  const old = yield KV.get('STAMP_ID');
  if (old) { yield Files.del(old); yield KV.set('STAMP_ID', ''); yield* audit(p.who.name, 'حذف ختم الجمعية', '', ''); }
  return {};
}

// ——— الكليشة: خلفية الميثاق (صورة أو PDF) وهوامش النص ———
function* letterheadInfo() { return J(yield KV.get('LETTERHEAD'), null); }
function* apiLetterheadSave(p) {
  const cur = (yield* letterheadInfo()) || {}, x = p.layout || {};
  const clamp = function (v, lo, hi, d) { if (v == null || v === '') return d; const n = num(v, NaN); return n >= lo && n <= hi ? n : d; };
  const o = { id: cur.id || '', mime: cur.mime || '', name: cur.name || '',
    top: clamp(x.top, 0, 120, cur.top == null ? 45 : cur.top), bottom: clamp(x.bottom, 0, 120, cur.bottom == null ? 30 : cur.bottom),
    side: clamp(x.side, 5, 60, cur.side == null ? 20 : cur.side), size: clamp(x.size, 9, 22, cur.size == null ? 13 : cur.size) };
  if (p.file && p.file.b64) {
    const b64 = String(p.file.b64).split(',').pop(), bytes = Math.floor(b64.length * 3 / 4);
    if (bytes > 8 * 1048576) fail('الملف كبير (الحد ٨ ميغابايت)');
    const head = atob(b64.slice(0, 16)), png = head.charCodeAt(0) === 0x89 && head.charCodeAt(1) === 0x50, jpg = head.charCodeAt(0) === 0xFF && head.charCodeAt(1) === 0xD8, pdf = head.slice(0, 4) === '%PDF';
    if (!png && !jpg && !pdf) fail('الكليشة صورة PNG أو JPG أو ملف PDF');
    const old = o.id;
    o.id = yield Files.put('templates', 'كليشة الميثاق' + (pdf ? '.pdf' : png ? '.png' : '.jpg'), pdf ? 'application/pdf' : png ? 'image/png' : 'image/jpeg', b64);
    o.mime = pdf ? 'application/pdf' : png ? 'image/png' : 'image/jpeg'; o.name = str(p.file.name, 120) || 'كليشة';
    if (old) yield Files.del(old);
  }
  yield KV.set('LETTERHEAD', JSON.stringify(o));
  yield* audit(p.who.name, 'تعديل الكليشة', '', o.name);
  return { letterhead: yield* letterheadView() };
}
function* apiLetterheadClear(p) {
  const cur = yield* letterheadInfo();
  if (cur && cur.id) { yield Files.del(cur.id); cur.id = ''; cur.mime = ''; cur.name = ''; yield KV.set('LETTERHEAD', JSON.stringify(cur)); yield* audit(p.who.name, 'حذف الكليشة', '', ''); }
  return {};
}
function* letterheadView() {
  const c = (yield* letterheadInfo()) || {};
  return { has: !!c.id, name: c.name || '', mime: c.mime || '', image: c.id && /^image\//.test(c.mime) ? yield* dataUrl(c.id) : '',
    top: c.top == null ? 45 : c.top, bottom: c.bottom == null ? 30 : c.bottom, side: c.side == null ? 20 : c.side, size: c.size == null ? 13 : c.size };
}
// معاينة بميثاق المكتبة (أو الافتراضي) ببيانات تجريبية، وتواقيع المشرف والختم إن وُجدت
function* apiLetterheadPreview(p) {
  const prog = { name: 'برنامج تجريبي', location: 'الرياض', startDate: today(), endDate: addDays(today(), 30), days: ['الأحد', 'الثلاثاء'], hours: '40', extras: [], charterId: str(p.charterId, 40) };
  if (p.text) prog.charterText = String(p.text).slice(0, 20000);
  // قيم تجريبية لأماكن الدور حتى تظهر في المعاينة
  prog.extras = [['الدور', 'ميسّر'], ['مهام_الدور', 'تيسير الأنشطة مع الأطفال'], ['ساعات_الدور', '٤٠ ساعة'], ['تكلفة_النقل', '٣٠ ريال عن كل يوم حضور'], ['تكلفة_الإعاشة', '٢٠ ريال عن كل يوم حضور']].map(function (a) { return { k: a[0], v: a[1] }; });
  if (p.vars && typeof p.vars === 'object') Object.keys(p.vars).slice(0, 40).forEach(function (k) { prog.extras.push({ k: str(k, 60), v: str(p.vars[k], 300) }); });
  if (!prog.charterText && prog.charterId) { const c = yield DB.get('charters', prog.charterId); if (c) prog.charterText = c.text; }
  const fake = { regId: 'GV-0000', created: now(), name: 'اسم المتطوع التجريبي', person: JSON.stringify({ name: 'اسم المتطوع التجريبي', nationalId: '1010000000', nationality: 'سعودي', gender: 'ذكر', birthDate: '1998-01-01', phone: '0550000000', email: 'volunteer@example.com', city: 'الرياض', district: 'النرجس' }), code: 'V-000' };
  const s = (yield* activeSupervisors()).filter(function (x) { return x.signatureId; })[0];
  const pdf = yield* buildPdf(fake, prog, { name: s ? s.name : 'اسم المشرف', title: s ? s.title : 'صفة المشرف', signatureId: s ? s.signatureId : '', date: now() });
  return { b64: pdf.b64, mime: 'application/pdf', name: 'معاينة الميثاق.pdf' };
}

route('letterheadSave', apiLetterheadSave, ['admin']);
route('letterheadClear', apiLetterheadClear, ['admin']);
route('letterheadPreview', apiLetterheadPreview, ['admin']);
route('mainSettings', apiMainSettings, ['admin']);
route('orgSave', apiOrgSave, ['admin']);
route('approverSave', apiApproverSave, ['admin']);
route('approverRemove', apiApproverRemove, ['admin']);
route('charterSave', apiCharterSave, ['admin']);
route('charterDefault', apiCharterDefault, ['admin']);
route('charterRemove', apiCharterRemove, ['admin']);
route('stampClear', apiStampClear, ['admin']);
route('mePhotoSave', apiMePhoto, ['platform', 'pm', 'deputy', 'programs', 'exec', 'finance']);

// ———— core/90-router.js ————
/* الموجّه: كل عملية وصلاحيتها. المحوّل يستدعي handle(p) لكل طلب، وcronTick() للمهام المجدولة. */

// public: بلا دخول | مصفوفة صلاحيات: يلزم أحدها (والإدارة تملك الكل)
const ROUTES = {
  // ——— المتطوع (المرحلة الأولى) ———
  config: [apiConfig, 'public'], lookupStart: [apiLookupStart, 'public'], govCheck: [apiGovCheck, 'public'], contactCheck: [apiContactCheck, 'public'], lookupVerify: [apiLookupVerify, 'public'],
  submit: [apiSubmit, 'public'], status: [apiStatus, 'public'], doc: [apiDoc, 'public'],
  resubmit: [apiResubmit, 'public'], resendLinks: [apiResendLinks, 'public'],
  employerView: [apiEmployerView, 'public'], employerSign: [apiEmployerSign, 'public'], resendEmployer: [apiResendEmployer, 'public'],
  // ——— الإدارة (المرحلة الأولى) ———
  adminLogin: [function* (p) { yield* rememberSite(p.siteUrl); return { role: has(p.who, 'admin') ? 'admin' : 'uploader', me: { id: p.who.id, name: p.who.name, roles: p.who.roles, kind: p.who.kind, photo: yield* myPhoto(p.who) } }; }, ['platform', 'pm', 'deputy', 'programs', 'exec', 'finance']],
  platformLoad: [apiPlatformLoad, ['platform']], testWhatsapp: [apiTestWhatsapp, ['admin']], adminLoad: [apiAdminLoad, ['admin']],
  regDetail: [apiRegDetail, ['admin', 'pm', 'deputy']], adminFile: [apiAdminFile, ['admin', 'pm', 'deputy']],
  checkSupervisor: [apiCheckSupervisor, ['admin']], approve: [apiApprove, ['admin']], requestChanges: [apiRequestChanges, ['admin', 'pm', 'deputy']], reject: [apiReject, ['admin', 'pm']],
  saveProgram: [apiSaveProgram, ['admin']], previewTemplate: [apiPreviewTemplate, ['admin', 'pm']], saveSupervisor: [apiSaveSupervisor, ['admin']],
  removeSupervisor: [apiRemoveSupervisor, ['admin']], saveSettings: [apiSaveSettings, ['admin']],
  adminVolunteers: [apiAdminVolunteers, ['admin', 'platform']], importVolunteers: [apiImportVolunteers, ['admin']], deleteVolunteer: [apiDeleteVolunteer, ['admin']],
  // ——— الحسابات ———
  staffLogin: [apiStaffLogin, 'public'], magic: [apiMagic, 'public'],
  mePassword: [apiMePassword, ['platform', 'pm', 'deputy', 'programs', 'exec', 'finance']],
  logout: [apiLogout, 'public'], me: [apiMe, ['platform', 'pm', 'deputy', 'programs', 'exec', 'finance']],
  staffList: [apiStaffList, ['admin']], saveStaff: [apiSaveStaff, ['admin']], peopleSearch: [apiPeopleSearch, ['admin', 'pm']],
  // ——— بيئة الاختبار ———
  simGet: [apiSimGet, 'public'], simSet: [apiSimSet, 'public'], simRun: [apiSimRun, 'public'], simOutbox: [apiSimOutbox, 'public'], simSeed: [apiSimSeed, 'public']
};
// عمليات الأجزاء التالية (تسجلها route() في ملفاتها)
EXTRA_ROUTES.forEach(function (r) { ROUTES[r[0]] = [r[1], r[2]]; });

function* handle(p) {
  yield* beginRequest();
  const def = ROUTES[p && p.action];
  if (!def) fail('عملية غير معروفة');
  yield* migrate();
  if (def[1] !== 'public') {
    p.who = yield* whoAmI(p);
    need(p.who, def[1]);
  } else if (p.sess || p.admin) {
    try { p.who = yield* whoAmI(p); } catch (e) { p.who = null; }
  }
  return Object.assign({ ok: true }, (yield* def[0](p)) || {});
}
// يحوّل الخطأ إلى رد للواجهة
function errorReply(err) {
  return { ok: false, error: err && err.user ? err.message : 'حدث خطأ في الخادم، حاول مرة أخرى', code: err && err.code ? err.code : undefined };
}

// ===================== المهام المجدولة =====================
// كل مهمة: { name, every: 'tick' | 'daily', hour?, due(ctx) → مفتاح التشغيل أو '' , run(ctx) }
// المفتاح يمنع تكرار التشغيل (يحفظ في KV باسم JOB_<name>).
function* cronTick(only) {
  yield* beginRequest();
  yield* migrate();
  const s = yield* settings();
  const ctx = { ms: nowMs(), p: rParts(), date: today(), s: s };
  const ran = [];
  for (let i = 0; i < JOBS.length; i++) {
    const j = JOBS[i];
    if (only && j.name !== only) continue;
    const key = j.due(ctx);
    if (!key) continue;
    const last = yield KV.get('JOB_' + j.name);
    if (last === key && !only) continue;
    try {
      const r = yield* j.run(ctx);
      yield KV.set('JOB_' + j.name, key);
      ran.push({ job: j.name, key: key, result: r || '' });
    } catch (e) {
      yield Sys.log('job ' + j.name + ': ' + (e && e.stack ? e.stack : e));
      ran.push({ job: j.name, key: key, error: String(e.message || e) });
    }
  }
  return ran;
}

// ===================== محاكاة بيئة الاختبار =====================
function testOnly() { if (!isTest()) fail('هذه العملية في بيئة الاختبار فقط'); }
function* apiSimGet() {
  testOnly();
  const geos = (yield* allPrograms()).filter(function (p) { return p.kind === 'project' && p.geo && p.projStatus !== PROJECT.CLOSED; })
    .map(function (p) { return { name: p.name, lat: Number(p.geo.lat), lng: Number(p.geo.lng), radius: num(p.geo.radius), label: p.geo.label || '' }; });
  return { env: ENV, now: now(), nowMs: nowMs(), sim: SIM || null, geos: geos, jobs: JOBS.map(function (j) { return { name: j.name, label: j.label || j.name }; }) };
}
function* apiSimSet(p) {
  testOnly();
  const real = yield Sys.realNow();
  if (p.reset) { yield KV.set('SIM', ''); SIM = null; NOW_MS = real; return { now: now() }; }
  const o = Object.assign({}, SIM || {});
  // الموقع المحاكى (يحل محل موقع الجهاز في التحضير)
  if (p.clearGeo) { delete o.lat; delete o.lng; }
  if (p.lat != null && p.lng != null) {
    const lat = Number(p.lat), lng = Number(p.lng);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) fail('الإحداثيات غير صحيحة');
    o.lat = lat; o.lng = lng;
  }
  if (p.date || p.addMinutes || p.frozen != null) {
    let base = NOW_MS;
    if (p.date) { base = toMs(p.date, p.time || '09:00'); if (isNaN(base)) fail('التاريخ غير صحيح'); }
    if (p.addMinutes) base += Number(p.addMinutes) * 60000;
    o.base = base; o.setAt = real; o.frozen = !!p.frozen;
  }
  if (p.realTime) { delete o.base; delete o.setAt; delete o.frozen; }
  yield KV.set('SIM', JSON.stringify(o));
  SIM = o; NOW_MS = simNow(real);
  return { now: now(), sim: o };
}
function* apiSimRun(p) {
  testOnly();
  // تشغيل المهام المجدولة الآن على الوقت المحاكى (all: كل المهام المستحقة | job: مهمة بعينها ولو شُغّلت قبل)
  const ran = yield* cronTick(p.job || '');
  return { now: now(), ran: ran };
}
function* apiSimOutbox(p) {
  testOnly();
  const list = (yield DB.all('outbox')).slice(-Math.min(200, Number(p.limit) || 60)).reverse();
  return { messages: list };
}
function* apiSimSeed(p) {
  testOnly();
  return yield* seedTestData(!!p.wipe);
}

/* محوّل Cloudflare: ينفّذ التأثيرات على Workers + D1.
 * - كل جدول في TABLES جدول D1 بالاسم نفسه وأعمدة نصية، والمفتاح الأساسي pk.
 * - kv وcache جدولان صغيران. الملفات في D1 مقسّمة إلى قطع (لا يحتاج R2 ولا بطاقة دفع).
 * - المهام المجدولة: scheduled() كل ٥ دقائق ← cronTick().
 * - البيئة من متغير ENV في wrangler (test | prod).
 * - البريد غير مربوط بعد: الرسائل تذهب بالواتساب (Kapso) متى ضُبط، وإلا تُسجّل «تعذر» في جدول الرسائل. */

const CF_CHUNK = 900000; // حجم قطعة الملف (أقل من حد صف D1)
let CF_ENV = null, CF_DB = null, CF_READY = false, CF_QUEUE = Promise.resolve();

function cfQ(name) { return '"' + String(name).replace(/"/g, '') + '"'; }
function cfCols(t) { if (!TABLES[t]) throw new Error('جدول غير معروف: ' + t); return TABLES[t].cols.map(function (c) { return c[0]; }); }
function cfNorm(t, row) { const o = {}; cfCols(t).forEach(function (c) { o[c] = row[c] == null ? '' : String(row[c]); }); return o; }
function cfWhere(t, where) {
  const cols = cfCols(t), keys = Object.keys(where || {}), vals = [];
  const parts = keys.map(function (k) { if (cols.indexOf(k) < 0) throw new Error('عمود غير معروف: ' + t + '.' + k); vals.push(String(where[k])); return cfQ(k) + ' = ?'; });
  return { sql: parts.length ? ' WHERE ' + parts.join(' AND ') : '', vals: vals };
}
function cfUpsert(t, row) {
  const cols = cfCols(t), k = TABLES[t].pk, r = cfNorm(t, row);
  return CF_DB.prepare('INSERT INTO ' + cfQ(t) + ' (' + cols.map(cfQ).join(',') + ') VALUES (' + cols.map(function () { return '?'; }).join(',') +
    ') ON CONFLICT(' + cfQ(k) + ') DO UPDATE SET ' + cols.filter(function (c) { return c !== k; }).map(function (c) { return cfQ(c) + '=excluded.' + cfQ(c); }).join(','))
    .bind(...cols.map(function (c) { return r[c]; }));
}

// ينشئ الجداول الناقصة ويضيف الأعمدة الجديدة (لا يحذف شيئا)
// بصمة المخطط: إن طابقت المحفوظة في kv فالجداول جاهزة (استعلام واحد بدل فحص كل الجداول في كل عامل جديد)
function cfSchemaSig() { let x = 0; const s = JSON.stringify(Object.keys(TABLES).map(function (t) { return [t, cfCols(t)]; })); for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return 'v1:' + x; }
async function cfSchema() {
  if (CF_READY) return false;
  const sig = cfSchemaSig();
  try { const r = await CF_DB.prepare('SELECT v FROM kv WHERE k = ?').bind('CF_SCHEMA').first(); if (r && r.v === sig) { CF_READY = true; return false; } } catch (e) {}
  const have = {};
  (await CF_DB.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()).results.forEach(function (r) { have[r.name] = 1; });
  const st = [];
  if (!have.kv) st.push('CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT)');
  if (!have.cache) st.push('CREATE TABLE cache (k TEXT PRIMARY KEY, v TEXT, exp INTEGER)');
  if (!have.files) st.push('CREATE TABLE files (id TEXT PRIMARY KEY, folder TEXT, name TEXT, mime TEXT, sub TEXT, parts INTEGER, at TEXT)');
  if (!have.file_parts) st.push('CREATE TABLE file_parts (id TEXT, idx INTEGER, data TEXT, PRIMARY KEY (id, idx))');
  for (const t in TABLES) {
    const cols = cfCols(t), k = TABLES[t].pk;
    if (!have[t]) { st.push('CREATE TABLE ' + cfQ(t) + ' (' + cols.map(function (c) { return cfQ(c) + " TEXT NOT NULL DEFAULT ''" + (c === k ? ' PRIMARY KEY' : ''); }).join(', ') + ')'); continue; }
    const got = (await CF_DB.prepare('PRAGMA table_info(' + cfQ(t) + ')').all()).results.map(function (r) { return r.name; });
    cols.forEach(function (c) { if (got.indexOf(c) < 0) st.push('ALTER TABLE ' + cfQ(t) + ' ADD COLUMN ' + cfQ(c) + " TEXT NOT NULL DEFAULT ''"); });
  }
  if (st.length) await CF_DB.batch(st.map(function (s) { return CF_DB.prepare(s); }));
  CF_READY = true;
  return sig; // يُحفظ بعد setupData
}

function cfB64(buf) { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }

async function cfRaw(e) {
  const a = e.a;
  CF_RC.q++;
  switch (e.fx) {
    case 'db.all': return (await CF_DB.prepare('SELECT * FROM ' + cfQ(a[0]) + ' ORDER BY rowid').all()).results;
    case 'db.count': return (await CF_DB.prepare('SELECT COUNT(*) AS n FROM ' + cfQ(a[0])).first()).n;
    case 'db.get': cfCols(a[0]); return (await CF_DB.prepare('SELECT * FROM ' + cfQ(a[0]) + ' WHERE ' + cfQ(TABLES[a[0]].pk) + ' = ?').bind(a[1]).first()) || null;
    case 'db.find': { const w = cfWhere(a[0], a[1]); return (await CF_DB.prepare('SELECT * FROM ' + cfQ(a[0]) + w.sql + ' ORDER BY rowid').bind(...w.vals).all()).results; }
    case 'db.one': { const w = cfWhere(a[0], a[1]); return (await CF_DB.prepare('SELECT * FROM ' + cfQ(a[0]) + w.sql + ' ORDER BY rowid LIMIT 1').bind(...w.vals).first()) || null; }
    case 'db.insert': {
      const cols = cfCols(a[0]), k = TABLES[a[0]].pk, r = cfNorm(a[0], a[1]);
      if (!r[k]) throw new Error('مفتاح فارغ في ' + a[0]);
      try {
        await CF_DB.prepare('INSERT INTO ' + cfQ(a[0]) + ' (' + cols.map(cfQ).join(',') + ') VALUES (' + cols.map(function () { return '?'; }).join(',') + ')')
          .bind(...cols.map(function (c) { return r[c]; })).run();
      } catch (err) { if (/UNIQUE/i.test(String(err))) throw new Error('مكرر في ' + a[0] + ': ' + r[k]); throw err; }
      return true;
    }
    case 'db.update': {
      const cols = cfCols(a[0]), k = TABLES[a[0]].pk, r = cfNorm(a[0], a[1]), set = cols.filter(function (c) { return c !== k; });
      const res = await CF_DB.prepare('UPDATE ' + cfQ(a[0]) + ' SET ' + set.map(function (c) { return cfQ(c) + ' = ?'; }).join(',') + ' WHERE ' + cfQ(k) + ' = ?')
        .bind(...set.map(function (c) { return r[c]; }).concat([r[k]])).run();
      if (!res.meta.changes) throw new Error('غير موجود في ' + a[0] + ': ' + r[k]);
      return true;
    }
    case 'db.save': {
      const rows = a[1] || [];
      for (let i = 0; i < rows.length; i += 50) await CF_DB.batch(rows.slice(i, i + 50).map(function (o) { return cfUpsert(a[0], o); }));
      return true;
    }
    case 'db.remove': cfCols(a[0]); await CF_DB.prepare('DELETE FROM ' + cfQ(a[0]) + ' WHERE ' + cfQ(TABLES[a[0]].pk) + ' = ?').bind(a[1]).run(); return true;
    case 'file.put': {
      const id = 'f' + crypto.randomUUID().replace(/-/g, '').slice(0, 16), b64 = String(a[3] || ''), parts = [];
      for (let i = 0; i * CF_CHUNK < b64.length || i === 0; i++) parts.push(CF_DB.prepare('INSERT INTO file_parts (id, idx, data) VALUES (?,?,?)').bind(id, i, b64.slice(i * CF_CHUNK, (i + 1) * CF_CHUNK)));
      parts.push(CF_DB.prepare('INSERT INTO files (id, folder, name, mime, sub, parts, at) VALUES (?,?,?,?,?,?,?)').bind(id, String(a[0] || ''), String(a[1] || ''), String(a[2] || ''), String(a[4] || ''), parts.length, new Date().toISOString()));
      await CF_DB.batch(parts);
      return id;
    }
    case 'file.get': {
      const f = await CF_DB.prepare('SELECT * FROM files WHERE id = ?').bind(a[0]).first();
      if (!f) return null;
      const p = (await CF_DB.prepare('SELECT data FROM file_parts WHERE id = ? ORDER BY idx').bind(a[0]).all()).results;
      return { b64: p.map(function (x) { return x.data; }).join(''), mime: f.mime, name: f.name };
    }
    case 'file.del': await CF_DB.batch([CF_DB.prepare('DELETE FROM file_parts WHERE id = ?').bind(a[0]), CF_DB.prepare('DELETE FROM files WHERE id = ?').bind(a[0])]); return true;
    case 'kv.get': { const r = await CF_DB.prepare('SELECT v FROM kv WHERE k = ?').bind(a[0]).first(); return r ? r.v : null; }
    case 'kv.set': await CF_DB.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(a[0], String(a[1])).run(); return true;
    case 'kv.all': { const o = {}; (await CF_DB.prepare('SELECT k, v FROM kv').all()).results.forEach(function (r) { o[r.k] = r.v; }); return o; }
    case 'cache.get': { const r = await CF_DB.prepare('SELECT v, exp FROM cache WHERE k = ?').bind(a[0]).first(); if (!r) return null; if (r.exp < Date.now()) { await CF_DB.prepare('DELETE FROM cache WHERE k = ?').bind(a[0]).run(); return null; } return r.v; }
    case 'cache.put': await CF_DB.prepare('INSERT INTO cache (k, v, exp) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, exp = excluded.exp').bind(a[0], String(a[1]), Date.now() + a[2] * 1000).run(); return true;
    case 'cache.del': await CF_DB.prepare('DELETE FROM cache WHERE k = ?').bind(a[0]).run(); return true;
    case 'lock.on': case 'lock.off': return true; // الطلبات متسلسلة داخل العامل في cfRun
    case 'net.fetch': {
      const o = a[1] || {}, headers = Object.assign({}, o.headers || {});
      if (o.contentType) headers['content-type'] = o.contentType;
      const r = await fetch(a[0], { method: String(o.method || 'get').toUpperCase(), headers: headers, body: o.payload == null ? undefined : o.payload });
      return { status: r.status, text: await r.text(), url: r.url };
    }
    case 'mail.send': throw new Error('البريد غير مربوط في نسخة Cloudflare التجريبية');
    case 'mail.ready': return false;
    case 'docs.render': return { b64: await cfRenderCharter(a[0]), mime: 'application/pdf' };
    case 'docs.builtin': return CF_CHARTER;
    case 'sys.log': console.log('[log]', a[0]); return true;
    case 'sys.env': return (CF_ENV && CF_ENV.ENV) || 'prod';
    case 'sys.now': return Date.now();
    case 'sys.backup': {
      const counts = {};
      for (const t in TABLES) counts[t] = (await CF_DB.prepare('SELECT COUNT(*) AS n FROM ' + cfQ(t)).first()).n;
      await CF_DB.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind('LAST_BACKUP', JSON.stringify({ at: new Date().toISOString(), label: a[0], counts: counts })).run();
      return 'd1-time-travel'; // D1 يحفظ نسخا تلقائية (Time Travel) لثلاثين يوما
    }
    case 'sys.uuid': return crypto.randomUUID();
    case 'sys.sha256': return cfB64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(a[0]))));
  }
  throw new Error('تأثير غير معروف: ' + e.fx);
}

// ذاكرة الطلب الواحد: يُقرأ الجدول أو جدول kv مرة واحدة في الطلب، ثم تُخدم القراءات التالية منها
// والكتابة تذهب إلى D1 فورا وتُطبَّق على النسخة نفسها. تُفرَّغ مع كل طلب (عدة عوامل قد تعمل معا).
let CF_RC = { all: {}, kv: null, q: 0 };
function cfCopy(o) { return o ? Object.assign({}, o) : null; }
function cfMatch(row, where) { for (const k in where) if (String(row[k]) !== String(where[k])) return false; return true; }
async function cfTable(t) { if (!CF_RC.all[t]) CF_RC.all[t] = await cfRaw({ fx: 'db.all', a: [t] }); return CF_RC.all[t]; }
async function cfKv() { if (!CF_RC.kv) CF_RC.kv = await cfRaw({ fx: 'kv.all', a: [] }); return CF_RC.kv; }
async function cfExec(e) {
  const a = e.a, t = a[0];
  switch (e.fx) {
    case 'db.all': return (await cfTable(t)).map(cfCopy);
    case 'db.count': return (await cfTable(t)).length;
    case 'db.get': { cfCols(t); const k = TABLES[t].pk; return cfCopy((await cfTable(t)).filter(function (r) { return r[k] === a[1]; })[0] || null); }
    case 'db.find': cfWhere(t, a[1]); return (await cfTable(t)).filter(function (r) { return cfMatch(r, a[1]); }).map(cfCopy);
    case 'db.one': cfWhere(t, a[1]); return cfCopy((await cfTable(t)).filter(function (r) { return cfMatch(r, a[1]); })[0] || null);
    case 'db.insert': { await cfRaw(e); if (CF_RC.all[t]) CF_RC.all[t].push(cfNorm(t, a[1])); return true; }
    case 'db.update': {
      await cfRaw(e);
      const rows = CF_RC.all[t], k = TABLES[t].pk;
      if (rows) { const r = cfNorm(t, a[1]), i = rows.findIndex(function (x) { return x[k] === r[k]; }); if (i >= 0) rows[i] = r; }
      return true;
    }
    case 'db.save': {
      await cfRaw(e);
      const rows = CF_RC.all[t], k = TABLES[t].pk;
      if (rows) (a[1] || []).forEach(function (o) { const r = cfNorm(t, o), i = rows.findIndex(function (x) { return x[k] === r[k]; }); if (i >= 0) rows[i] = r; else rows.push(r); });
      return true;
    }
    case 'db.remove': { await cfRaw(e); if (CF_RC.all[t]) { const k = TABLES[t].pk; CF_RC.all[t] = CF_RC.all[t].filter(function (r) { return r[k] !== a[1]; }); } return true; }
    case 'kv.get': { const kv = await cfKv(); return kv[t] == null ? null : kv[t]; }
    case 'kv.set': await cfRaw(e); (await cfKv())[t] = String(a[1]); return true;
    case 'kv.all': return Object.assign({}, await cfKv());
  }
  return cfRaw(e);
}

// متغيرات النواة العامة (الوقت والبيئة) مشتركة داخل العامل، فننفذ الطلبات واحدا بعد الآخر
function cfRun(env, gen) {
  const job = CF_QUEUE.then(async function () {
    CF_ENV = env; CF_DB = env.DB; CF_RC = { all: {}, kv: null, q: 0 };
    const sig = await cfSchema();
    if (sig) {
      await runAsync((function* () { yield* beginRequest(); yield* setupData(); })(), cfExec);
      await CF_DB.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind('CF_SCHEMA', sig).run();
    }
    const t0 = Date.now(), out = await runAsync(gen(), cfExec);
    CF_RC.ms = Date.now() - t0;
    return out;
  });
  CF_QUEUE = job.catch(function () {});
  return job;
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === '/api') {
      if (req.method !== 'POST') return new Response('POST only', { status: 405 });
      let out;
      try {
        const p = await req.json();
        out = await cfRun(env, function* () { return yield* handle(p); });
      } catch (err) { if (!(err && err.user)) console.error(err && err.stack ? err.stack : err); out = errorReply(err); }
      return new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-db': CF_RC.q + 'q ' + CF_RC.ms + 'ms' } });
    }
    return env.ASSETS ? env.ASSETS.fetch(req) : new Response('not found', { status: 404 });
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(cfRun(env, function* () { return yield* cronTick(''); }).catch(function (e) { console.error(e && e.stack ? e.stack : e); }));
  }
};

// نموذج ميثاق التطوع المعتمد من الجمعية: يتكيف مع الجنسية (صاحب العمل) والعمر (ولي الأمر) ونوع الفرصة (إداري أو ميداني)
const CF_CHARTER = "[table]\n[head]ميثاق التطوع {رقم_التسجيل}\n[side=بيانات المتطوع]\nاسم المتطوع | {الاسم}\nالجنسية | {الجنسية} | رقم الهوية | {رقم_الهوية}\nتاريخ الميلاد | {تاريخ_الميلاد} | رقم الجوال | {الجوال}\nالبريد الالكتروني | {البريد}\n[/side]\n[/table]\n[table]\n[side=الفرصة التطوعية]\nاسم البرنامج | {البرنامج} | الإدارة التابع لها | البرامج والمشاريع\nالمشرف | {مدير_المشروع} | مسمى الفرصة التطوعية | {الدور}\nتاريخ البدء | {تاريخ_البداية_هجري} | فترة العمل | {فترة_العمل}\nتكاليف النقل والإعاشة | {تكاليف_النقل_والإعاشة} | عدد ساعات العمل التطوعي في الأسبوع | {ساعات_الأسبوع}\nمهام العمل التطوعي | [if=إداري]تنفيذ أعمال إدارية ومكتبية، من خلال اتباع أفضل الأساليب والمهارات اللازمة وفقاً للوائح المعتمدة في الجمعية وتنفيذ كافة الإجراءات المتعلقة بلوائح وسياسات وأنظمة الجمعية.[/if][if=ميداني]تقديم برامج تنموية وقيمية من خلال اتباع أفضل الأساليب والمهارات اللازمة وفقا للمناهج المعتمدة في الجمعية.[/if]\n[/side]\n[/table]\n[table]\n[head]التعهد\n١. يتعهد المتطوع بالالتزام بما ورد في نظام العمل التطوعي وسياسات وإجراءات قسم التطوع في الجمعية.[br]٢. يتعهد المتطوع بإنجاز الأعمال المسندة إليه على الوجه الصحيح.[br]٣. يتعهد المتطوع بالالتزام بالأخلاق الحسنة والمظهر الحسن.[br]٤. يقر المتطوع بأن المبالغ المرصودة للنقل والإعاشة هي التكاليف الفعلية واللازمة لإتمام العمل.\nاسم المتطوع | {الاسم}\n[w=20,22,26,32]التاريخ | {تاريخ_التسجيل_هجري} | جميع البيانات المذكورة أعلاه صحيحة وعليه جرى التوقيع | {توقيع_المتطوع}\nمشرف التطوع | {اسم_المشرف}\n[w=20,22,26,32]التاريخ | {تاريخ_الاعتماد_هجري} | جميع البيانات المذكورة أعلاه صحيحة وعليه جرى التوقيع | {توقيع_المشرف} {الختم}\n[/table]\n[if=صاحب_العمل_مطلوب]\n[table]\n[side=صاحب العمل]\nاسم صاحب العمل | {اسم_صاحب_العمل}\nرقم الهوية أو السجل | {هوية_صاحب_العمل} | رقم الجوال | {جوال_صاحب_العمل}\n[head]لا مانع لدينا من عمل المتطوع مع الجمعية\nالتوقيع | {توقيع_صاحب_العمل} | التاريخ | {تاريخ_توقيع_صاحب_العمل}\n[/side]\n[/table]\n[/if]\n[if=ولي_الأمر]\n[table]\n[side=ولي الأمر]\nاسم ولي الأمر | {ولي_الأمر} | رقم الجوال | {جوال_ولي_الأمر}\n[head]أوافق على تطوع ابني/ابنتي مع الجمعية وفق هذا الميثاق\nالتوقيع | {توقيع_ولي_الأمر} | التاريخ | {تاريخ_توقيع_ولي_الأمر}\n[/side]\n[/table]\n[/if]";

// الميثاق الفعلي: الكليشة المرفوعة خلفية، والنص من المكتبة أو من البرنامج
async function cfRenderCharter(job) {
  const lh = J((await cfRaw({ fx: 'kv.get', a: ['LETTERHEAD'] })), null);
  const out = { text: job.text || '', map: job.map || {}, append: job.append || [], images: {}, layout: lh || {}, letterhead: null };
  if (lh && lh.id) { const f = await cfRaw({ fx: 'file.get', a: [lh.id] }); if (f) out.letterhead = { b64: f.b64, mime: f.mime }; }
  const im = job.images || {};
  for (const k of Object.keys(im)) {
    if (!im[k][0]) continue;
    const f = await cfRaw({ fx: 'file.get', a: [im[k][0]] });
    if (f) out.images[k] = { b64: f.b64, w: im[k][1], h: im[k][2] };
  }
  try { return await renderCharter(out); }
  catch (e) { if (out.letterhead) { out.letterhead = null; return await renderCharter(out); } throw e; }   // كليشة تالفة: نكمل بلا خلفية
}
