// =====================================================================
//  بنك الأسئلة: حالات سريرية + MCQ مكتوبة يدوياً لكل مرض،
//  ومولّد MCQ تلقائي من بيانات الأطلس (التعريف/العلامات/التشخيص/العلاج)
// =====================================================================
import { DISEASES, CATEGORIES, byId } from './diseases.js';
import { QB1 } from './qbank1.js';
import { QB2 } from './qbank2.js';
import { QB3 } from './qbank3.js';
import { QB4 } from './qbank4.js';

export const BANK = Object.fromEntries([...QB1, ...QB2, ...QB3, ...QB4].map((x) => [x.id, x]));

const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => shuffle(a).slice(0, n);

// سؤال جاهز بخيارات مخلوطة: { kind, did, stem?, q, options, answer, explain }
function build(kind, did, stem, q, correct, wrong, explain) {
  const opts = shuffle([correct, ...wrong]);
  return { kind, did, stem, q, options: opts, answer: opts.indexOf(correct), explain };
}

export function caseOf(d) {
  const b = BANK[d.id]; if (!b) return null;
  const [v, q, c, w1, w2, w3, e] = b.c;
  return build('case', d.id, v, q, c, [w1, w2, w3], e);
}
export function mcqOf(d) {
  const b = BANK[d.id]; if (!b) return null;
  const [q, c, w1, w2, w3, e] = b.m;
  return build('mcq', d.id, null, q, c, [w1, w2, w3], e);
}

// ---- المولّد التلقائي ----
const clip = (s, n = 120) => { s = String(s).split(/[.؛]\s/)[0].trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const mask = (txt, d) => { let t = txt; for (const w of [d.ar, d.ar.split(' (')[0], d.ar.split(' —')[0]]) if (w && w.length > 3) t = t.split(w).join('هذه الحالة'); return t; };
function peers(d, n) {
  const same = DISEASES.filter((x) => x.id !== d.id && x.cat === d.cat && x.id !== 'healthy' && x.id !== 'peri-implant-health');
  const pool = same.length >= n ? same : same.concat(DISEASES.filter((x) => x.id !== d.id && x.cat !== d.cat));
  return pick(pool, n);
}
const AUTO = [
  (d) => build('auto', d.id, null, `أي حالة يطابقها هذا الوصف؟\n«${clip(mask(d.def, d), 220)}»`, d.ar, peers(d, 3).map((x) => x.ar), `${d.ar}: ${clip(d.def, 260)}`),
  (d) => build('auto', d.id, null, `مريض لديه: ${clip(mask(d.signs, d), 220)}. ما التشخيص الأرجح؟`, d.ar, peers(d, 3).map((x) => x.ar), `العلامات المميزة لـ ${d.ar}: ${clip(d.signs, 260)}`),
  (d) => build('auto', d.id, null, `ما العلاج الأنسب لـ «${d.ar}»؟`, clip(d.tx), peers(d, 3).map((x) => clip(x.tx)), `العلاج: ${d.tx}`),
  (d) => build('auto', d.id, null, `ما الذي يدعم تشخيص «${d.ar}»؟`, clip(mask(d.dx, d)), peers(d, 3).map((x) => clip(mask(x.dx, x))), `التشخيص: ${d.dx}`),
  (d) => build('auto', d.id, null, `ما السبب أو عامل الخطر الأهم في «${d.ar}»؟`, clip(d.cause), peers(d, 3).map((x) => clip(x.cause)), `السبب: ${d.cause}`),
];
export const autoOf = (d, i = Math.floor(Math.random() * AUTO.length)) => {
  const q = AUTO[i % AUTO.length](d);
  return new Set(q.options).size === q.options.length ? q : null; // تجنب الخيارات المكررة
};

// كل أسئلة مرض واحد (لصفحة المرض)
export function questionsFor(d) {
  return [caseOf(d), mcqOf(d), autoOf(d, 0), autoOf(d, 1), autoOf(d, 2)].filter(Boolean);
}

// اختبار مختلط: mode = 'case' | 'mcq' | 'mix' ; cat = 'all' | id ; ids = قائمة أمراض محددة (للمراجعة)
export function makeExam({ mode = 'mix', cat = 'all', n = 10, ids = null }) {
  let pool = DISEASES.filter((d) => (cat === 'all' || d.cat === cat) && (!ids || ids.includes(d.id)));
  if (mode === 'case') pool = pool.filter((d) => BANK[d.id]);
  const out = [];
  let guard = 0;
  while (out.length < n && pool.length && guard++ < n * 20) {
    const d = pool[Math.floor(Math.random() * pool.length)];
    let q = null;
    if (mode === 'case') q = caseOf(d);
    else if (mode === 'mcq') q = Math.random() < 0.4 ? mcqOf(d) : autoOf(d);
    else { const r = Math.random(); q = r < 0.35 ? caseOf(d) : r < 0.6 ? mcqOf(d) : autoOf(d); }
    if (q && !out.some((x) => x.q === q.q && x.stem === q.stem)) out.push(q);
    if (mode === 'case' && out.length >= pool.length) break;
  }
  return out;
}

export const stats = () => ({
  diseases: DISEASES.length,
  cases: Object.keys(BANK).length,
  mcq: Object.keys(BANK).length + DISEASES.length * AUTO.length,
});
export { DISEASES, CATEGORIES, byId };
