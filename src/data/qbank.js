// =====================================================================
//  بنك الأسئلة: حالات سريرية + MCQ مكتوبة يدوياً لكل مرض،
//  ومولّد MCQ تلقائي من بيانات الأطلس (التعريف/العلامات/التشخيص/العلاج)
// =====================================================================
import { DISEASES, CATEGORIES, byId } from './diseases.js';
import { QB1 } from './qbank1.js';
import { QB2 } from './qbank2.js';
import { QB3 } from './qbank3.js';
import { QB4 } from './qbank4.js';
import { EN_QB, enOn, T } from '../i18n/content.js';
import { QX, loadQX, loadAllQX, QX_CATS } from './qx.js';
export { loadQX, loadAllQX, QX_CATS };

export const BANK = Object.fromEntries([...QB1, ...QB2, ...QB3, ...QB4].map((x) => [x.id, x]));

const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => shuffle(a).slice(0, n);

// سؤال جاهز بخيارات مخلوطة: { kind, did, stem?, q, options, answer, explain }
function build(kind, did, stem, q, correct, wrong, explain, level = 2) {
  const opts = shuffle([correct, ...wrong]);
  return { kind, did, stem, q, options: opts, answer: opts.indexOf(correct), explain, level };
}
// أسئلة البنك الموسّع لمرض واحد
export function extraOf(d, level = 0) {
  return (QX[d.id] || []).filter((x) => !level || x[0] === level).map(([lv, ar, en]) => {
    const v = enOn() && en ? en : ar;
    return v.length === 7 ? build('case', d.id, v[0], v[1], v[2], v.slice(3, 6), v[6], lv) : build('mcq', d.id, null, v[0], v[1], v.slice(2, 5), v[5], lv);
  });
}

const src = (d) => { const e = enOn() && EN_QB[d.id]; return e ? { c: e[0], m: e[1] } : BANK[d.id]; };
export function caseOf(d) {
  const b = src(d); if (!b) return null;
  const [v, q, c, w1, w2, w3, e] = b.c;
  return build('case', d.id, v, q, c, [w1, w2, w3], e, 2);
}
export function mcqOf(d) {
  const b = src(d); if (!b) return null;
  const [q, c, w1, w2, w3, e] = b.m;
  return build('mcq', d.id, null, q, c, [w1, w2, w3], e, 2);
}

// ---- المولّد التلقائي ----
const clip = (s, n = 120) => { s = String(s).split(/[.؛;]\s/)[0].trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const mask = (txt, d) => {
  let t = txt;
  const names = enOn() ? [d.en, d.en.split(' (')[0], d.en.split(' —')[0], d.en.split(' /')[0]] : [d.ar, d.ar.split(' (')[0], d.ar.split(' —')[0]];
  const repl = enOn() ? 'this condition' : 'هذه الحالة';
  for (const w of names) if (w && w.length > 3) t = t.split(w).join(repl);
  return t;
};
function peers(d, n) {
  const same = DISEASES.filter((x) => x.id !== d.id && x.cat === d.cat && x.id !== 'healthy' && x.id !== 'peri-implant-health');
  const pool = same.length >= n ? same : same.concat(DISEASES.filter((x) => x.id !== d.id && x.cat !== d.cat));
  return pick(pool, n);
}
const N = (d) => T(d, 'name');
const AUTO = [
  (d) => build('auto', d.id, null, enOn() ? `Which condition matches this description?\n“${clip(mask(T(d, 'def'), d), 220)}”` : `أي حالة يطابقها هذا الوصف؟\n«${clip(mask(T(d, 'def'), d), 220)}»`, N(d), peers(d, 3).map(N), `${N(d)}: ${clip(T(d, 'def'), 260)}`),
  (d) => build('auto', d.id, null, enOn() ? `A patient presents with: ${clip(mask(T(d, 'signs'), d), 220)}. Most likely diagnosis?` : `مريض لديه: ${clip(mask(T(d, 'signs'), d), 220)}. ما التشخيص الأرجح؟`, N(d), peers(d, 3).map(N), (enOn() ? `Key features of ${N(d)}: ` : `العلامات المميزة لـ ${N(d)}: `) + clip(T(d, 'signs'), 260)),
  (d) => build('auto', d.id, null, enOn() ? `Most appropriate treatment for “${N(d)}”?` : `ما العلاج الأنسب لـ «${N(d)}»؟`, clip(T(d, 'tx')), peers(d, 3).map((x) => clip(T(x, 'tx'))), (enOn() ? 'Treatment: ' : 'العلاج: ') + T(d, 'tx')),
  (d) => build('auto', d.id, null, enOn() ? `What supports the diagnosis of “${N(d)}”?` : `ما الذي يدعم تشخيص «${N(d)}»؟`, clip(mask(T(d, 'dx'), d)), peers(d, 3).map((x) => clip(mask(T(x, 'dx'), x))), (enOn() ? 'Diagnosis: ' : 'التشخيص: ') + T(d, 'dx')),
  (d) => build('auto', d.id, null, enOn() ? `The main cause or risk factor of “${N(d)}”?` : `ما السبب أو عامل الخطر الأهم في «${N(d)}»؟`, clip(T(d, 'cause')), peers(d, 3).map((x) => clip(T(x, 'cause'))), (enOn() ? 'Cause: ' : 'السبب: ') + T(d, 'cause')),
];
export const autoOf = (d, i = Math.floor(Math.random() * AUTO.length)) => {
  const q = AUTO[i % AUTO.length](d); q.level = 1;
  return new Set(q.options).size === q.options.length ? q : null; // تجنب الخيارات المكررة
};

// كل أسئلة مرض واحد (لصفحة المرض)
export function questionsFor(d) {
  const ex = extraOf(d);
  const base = [caseOf(d), mcqOf(d), ...ex].filter(Boolean).sort((a, b) => a.level - b.level);
  return ex.length ? base : [...base, autoOf(d, 0), autoOf(d, 1), autoOf(d, 2)].filter(Boolean);
}

// اختبار مختلط: mode = 'case' | 'mcq' | 'mix' ; cat = 'all' | id ; ids = قائمة أمراض محددة (للمراجعة)
// level: 0 الكل، 1 سهل، 2 متوسط، 3 صعب
export function makeExam({ mode = 'mix', cat = 'all', n = 10, ids = null, level = 0 }) {
  const pool = DISEASES.filter((d) => (cat === 'all' || d.cat === cat) && (!ids || ids.includes(d.id)));
  // كل الأسئلة المتاحة لكل مرض، ثم نختار بالتوازن بين الأمراض
  const per = pool.map((d) => {
    let qs = [caseOf(d), mcqOf(d), ...extraOf(d)];
    if (!QX[d.id] || level === 1) qs.push(autoOf(d, 0), autoOf(d, 1), autoOf(d, 2), autoOf(d, 3));
    qs = qs.filter(Boolean).filter((q) => (!level || q.level === level) && (mode === 'mix' || (mode === 'case' ? q.kind === 'case' : q.kind !== 'case')));
    return shuffle(qs);
  }).filter((a) => a.length);
  const out = [];
  let round = shuffle(per);
  while (out.length < n && round.length) {
    for (const a of round) { const q = a.pop(); if (q && !out.some((x) => x.q === q.q && x.stem === q.stem)) out.push(q); if (out.length >= n) break; }
    round = shuffle(round.filter((a) => a.length));
  }
  return shuffle(out);
}

export const stats = () => {
  const ex = Object.values(QX).flat();
  return {
    diseases: DISEASES.length,
    cases: Object.keys(BANK).length + ex.filter((x) => x[1].length === 7).length,
    mcq: Object.keys(BANK).length + DISEASES.length * AUTO.length + ex.filter((x) => x[1].length === 6).length,
  };
};
export { DISEASES, CATEGORIES, byId };
