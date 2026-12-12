// =====================================================================
//  المواد الأساسية: ملخصات مركّزة + اختبارات لكل مادة (عربي/إنكليزي)
// =====================================================================
import { esc, go } from '../ui.js';
import { addXP, isLogged } from '../state.js';
import { isEn } from '../prefs.js';

export const SUBJECTS = [
  { id: 'anatomy', icon: '💀', ar: 'تشريح الرأس والرقبة', en: 'Head & Neck Anatomy', load: () => import('../data/sci_anatomy.js') },
  { id: 'pharm', icon: '💊', ar: 'الأدوية في طب الأسنان', en: 'Dental Pharmacology', load: () => import('../data/sci_pharm.js') },
  { id: 'radio', icon: '☢️', ar: 'الأشعة السنية', en: 'Dental Radiology', load: () => import('../data/sci_radio.js') },
  { id: 'anesth', icon: '💉', ar: 'التخدير الموضعي', en: 'Local Anaesthesia', load: () => import('../data/sci_anesth.js') },
  { id: 'materials', icon: '🧪', ar: 'المواد السنية', en: 'Dental Materials', load: () => import('../data/sci_materials.js') },
];
const L = (ar, en) => (isEn() ? en : ar);
const LV = { 1: ['🟢', 'سهل', 'Easy'], 2: ['🟡', 'متوسط', 'Medium'], 3: ['🔴', 'صعب (بورد)', 'Hard (board)'] };
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const LS = 'dv_sci_best';
const best = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } };

export async function render(el, { params, query }) {
  const sid = params[0];
  const S = SUBJECTS.find((s) => s.id === sid);
  if (!S) return list(el);
  el.innerHTML = '<div class="card"><span class="spinner"></span></div>';
  const data = (await S.load()).default;
  if (query.quiz != null) return quiz(el, S, data, +query.quiz || 0);
  subject(el, S, data);
}

function list(el) {
  const b = best();
  el.innerHTML = `
  <div class="page-head"><div><h1>📚 ${L('المواد الأساسية', 'Basic Sciences')}</h1>
    <p>${L('ملخصات مركّزة للمواد التي يحتاجها طالب طب الأسنان، مع اختبار لكل مادة.', 'Focused summaries of core dental subjects, with a quiz for each.')}</p></div></div>
  <div class="sci-grid">${SUBJECTS.map((s) => `
    <a class="card sci-card" href="#/sci/${s.id}">
      <span class="sci-ic">${s.icon}</span>
      <b>${esc(L(s.ar, s.en))}</b>
      <small class="muted">${L('8 محاور · 20 سؤالاً', '8 topics · 20 questions')}</small>
      ${b[s.id] != null ? `<span class="badge acc">${L('أفضل نتيجة', 'Best')} ${b[s.id]}%</span>` : ''}
    </a>`).join('')}</div>`;
}

function subject(el, S, data) {
  el.innerHTML = `
  <div class="page-head">
    <div><a href="#/sci" class="small">← ${L('المواد الأساسية', 'Basic Sciences')}</a>
      <h1 style="margin-top:6px">${S.icon} ${esc(L(S.ar, S.en))}</h1></div>
    <div class="row"><a class="btn primary" href="#/sci/${S.id}?quiz=0">🧠 ${L('اختبر نفسك', 'Test yourself')}</a></div>
  </div>
  <div class="stack">${data.topics.map((t, i) => `
    <details class="card sci-topic" ${i === 0 ? 'open' : ''}>
      <summary><b>${i + 1}. ${esc(L(t.ar, t.en))}</b></summary>
      <ul>${t.p.map(([ar, en]) => `<li>${esc(L(ar, en))}</li>`).join('')}</ul>
    </details>`).join('')}
  </div>
  <div class="card" style="margin-top:14px">
    <b>🎯 ${L('اختر مستوى الاختبار', 'Choose quiz level')}</b>
    <div class="seg-tabs" style="margin-top:10px">
      ${[[0, '🎯', 'الكل', 'All'], [1, ...LV[1]], [2, ...LV[2]], [3, ...LV[3]]].map(([k, ic, ar, en]) => `<button onclick="location.hash='#/sci/${S.id}?quiz=${k}'">${ic} ${L(ar, en)}</button>`).join('')}
    </div>
  </div>
  <p class="small dim" style="margin-top:10px">⚠️ ${L('ملخص تعليمي للمراجعة؛ ارجع للمراجع المعتمدة وإرشادات بلدك للجرعات والبروتوكولات.', 'An educational summary for revision; check approved references and local guidelines for doses and protocols.')}</p>`;
}

function quiz(el, S, data, level) {
  const pool = data.q.filter((x) => !level || x[0] === level);
  const qs = shuffle(pool).slice(0, 10).map(([lv, ar, en]) => {
    const v = isEn() ? en : ar, isCase = v.length === 7;
    const stem = isCase ? v[0] : null, q = isCase ? v[1] : v[0];
    const rest = isCase ? v.slice(2) : v.slice(1);
    const correct = rest[0], opts = shuffle(rest.slice(0, 4));
    return { lv, stem, q, options: opts, answer: opts.indexOf(correct), explain: rest[4] };
  });
  let i = 0, right = 0; const picked = [];
  const LET = isEn() ? ['A', 'B', 'C', 'D'] : ['أ', 'ب', 'ج', 'د'];
  if (!qs.length) { el.innerHTML = `<div class="card">${L('لا توجد أسئلة بهذا المستوى.', 'No questions at this level.')} <a href="#/sci/${S.id}">←</a></div>`; return; }
  const draw = () => {
    const q = qs[i], done = picked[i] != null;
    el.innerHTML = `
    <div class="qb-top"><button class="btn sm ghost" id="quit">✕ ${L('إنهاء', 'Quit')}</button>
      <div class="progress"><i style="width:${(i / qs.length) * 100}%"></i></div><span class="badge acc mono">${i + 1}/${qs.length}</span></div>
    <p class="small muted" style="margin:0 2px 10px">${S.icon} ${esc(L(S.ar, S.en))}</p>
    <div class="card qb-card">
      <div class="qb-kind row between"><span>${q.stem ? `🧑‍⚕️ ${L('حالة سريرية', 'Clinical case')}` : '✅ MCQ'}</span><span class="badge lv${q.lv}">${LV[q.lv][0]} ${L(LV[q.lv][1], LV[q.lv][2])}</span></div>
      ${q.stem ? `<div class="qb-stem">${esc(q.stem)}</div>` : ''}
      <h3 class="qb-q">${esc(q.q)}</h3>
      <div>${q.options.map((o, j) => `<button class="opt ${done ? (j === q.answer ? 'right' : picked[i] === j ? 'wrong' : 'dim') : ''}" data-j="${j}" ${done ? 'disabled' : ''}><span class="opt-l">${LET[j]}</span><span>${esc(o)}</span></button>`).join('')}</div>
      ${done ? `<div class="qb-exp ${picked[i] === q.answer ? 'ok' : 'no'}"><b>${picked[i] === q.answer ? '✓ ' + L('إجابة صحيحة', 'Correct') : '✗ ' + L('الإجابة الصحيحة: ', 'Correct answer: ') + esc(q.options[q.answer])}</b><p>${esc(q.explain)}</p></div>
      <button class="btn primary lg" id="next" style="width:100%;margin-top:14px">${i < qs.length - 1 ? L('التالي ←', 'Next →') : L('عرض النتيجة', 'Show result')}</button>` : ''}
    </div>`;
    el.querySelector('#quit').onclick = () => go('sci/' + S.id);
    el.querySelectorAll('.opt').forEach((b) => b.onclick = () => { picked[i] = +b.dataset.j; if (picked[i] === q.answer) right++; draw(); el.querySelector('.qb-exp')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
    el.querySelector('#next')?.addEventListener('click', () => { if (i < qs.length - 1) { i++; draw(); scrollTo({ top: 0 }); } else finish(); });
  };
  const finish = () => {
    const pct = Math.round((right / qs.length) * 100);
    const b = best(); if (b[S.id] == null || pct > b[S.id]) { b[S.id] = pct; try { localStorage.setItem(LS, JSON.stringify(b)); } catch {} }
    if (isLogged() && right) addXP(Math.min(right * 2, 30));
    el.innerHTML = `<div class="card qb-result">
      <div class="qb-score" style="--p:${pct}"><b>${pct}%</b><span>${right} / ${qs.length}</span></div>
      <h2>${pct >= 85 ? L('🏆 ممتاز!', '🏆 Excellent!') : pct >= 60 ? L('👏 جيد', '👏 Good') : L('📚 راجع الملخص', '📚 Review the summary')}</h2>
      <div class="row" style="justify-content:center"><button class="btn primary" id="again">🔁 ${L('اختبار جديد', 'New quiz')}</button><a class="btn" href="#/sci/${S.id}">📖 ${L('الملخص', 'Summary')}</a></div></div>`;
    el.querySelector('#again').onclick = () => quiz(el, S, data, level);
    scrollTo({ top: 0 });
  };
  draw();
}
