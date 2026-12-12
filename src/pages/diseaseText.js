// صفحة المرض بدون مجسّم (نصية) + بطاقة الحالة السريرية المشتركة
import { byId, CATEGORIES, DISEASES } from '../data/diseases.js';
import { caseOf } from '../data/qbank.js';
import { esc, go } from '../ui.js';
import { addXP, isLogged } from '../state.js';
import { isEn } from '../prefs.js';
import { T } from '../i18n/content.js';

const sec = (t, body) => `<div class="card dz-sec"><h4>${t}</h4><p style="margin:0">${esc(body)}</p></div>`;

export async function render(el, { params }) {
  const d = byId(params[0]);
  if (!d) { go('atlas'); return; }
  const cat = CATEGORIES.find((c) => c.id === d.cat);
  const idx = DISEASES.indexOf(d);
  renderText(el, d, cat, DISEASES[idx - 1], DISEASES[idx + 1]);
}

// ---- حالة سريرية تفاعلية + رابط لكل أسئلة المرض ----
export function caseCard(d) {
  return `<div class="card qb-mini" id="caseBox">
    <div class="row between"><b>🧑‍⚕️ حالة سريرية — اختبر نفسك</b><span class="row" style="gap:10px"><a class="small" href="#/decks?d=${d.id}">🗂️ بطاقات</a><a class="small" href="#/qbank?d=${d.id}">كل الأسئلة ←</a></span></div>
    <div id="caseBody"></div></div>`;
}
export function wireCase(el, d) {
  const q = caseOf(d); const box = el.querySelector('#caseBody'); if (!q || !box) return;
  let picked = null;
  const draw = () => {
    box.innerHTML = `<div class="qb-stem">${esc(q.stem)}</div><p style="font-weight:700;margin:10px 0">${esc(q.q)}</p>
      ${q.options.map((o, j) => `<button class="opt ${picked === null ? '' : j === q.answer ? 'right' : j === picked ? 'wrong' : 'dim'}" data-j="${j}" ${picked !== null ? 'disabled' : ''}><span class="opt-l">${(isEn() ? 'ABCD' : 'أبجد')[j]}</span><span>${esc(o)}</span></button>`).join('')}
      ${picked !== null ? `<div class="qb-exp ${picked === q.answer ? 'ok' : 'no'}"><b>${picked === q.answer ? '✓ صحيح' : '✗ الإجابة: ' + esc(q.options[q.answer])}</b><p>${esc(q.explain)}</p></div>
      <a class="btn primary" style="width:100%;margin-top:10px" href="#/qbank?d=${d.id}">🧠 تدرّب على كل أسئلة هذا المرض</a>` : ''}`;
    box.querySelectorAll('.opt').forEach((b) => b.onclick = () => { picked = +b.dataset.j; if (picked === q.answer && isLogged()) addXP(2); draw(); });
  };
  draw();
}

// ---- عرض نصي للأمراض التي لا تحتاج مجسّماً (أكياس، أورام، مخاطية، مفصل…) ----
function renderText(el, d, cat, prev, next) {
  el.innerHTML = `
  <div class="page-head">
    <div>
      <a href="#/atlas?cat=${d.cat}" class="small">← ${cat.icon} ${esc(cat.ar)}</a>
      <h1 style="margin-top:6px">${d.icon} ${esc(d.ar)}</h1>
      <p class="mono dup-en" style="direction:ltr;text-align:right">${esc(d.en)}</p>
    </div>
    <div class="row">
      ${prev ? `<a class="btn sm" href="#/disease/${prev.id}">→ السابق</a>` : ''}
      ${next ? `<a class="btn sm" href="#/disease/${next.id}">التالي ←</a>` : ''}
    </div>
  </div>
  <div class="dz-text">
    <div class="stack">
      <div class="card dz-lead"><span class="dz-big">${d.icon}</span><p style="margin:0">${esc(T(d, 'def'))}</p></div>
      ${sec('🧫 السبب وعوامل الخطورة', T(d, 'cause'))}
      ${sec('👁️ العلامات والأعراض', T(d, 'signs'))}
      ${sec('🔎 التشخيص', T(d, 'dx'))}
      ${sec('💉 العلاج', T(d, 'tx'))}
    </div>
    <div class="stack">
      ${caseCard(d)}
      <div class="card"><div class="row">
        <a class="btn primary" href="#/tutor?q=${encodeURIComponent(isEn() ? `Explain ${d.en} in detail for my exams: pathogenesis, differential diagnosis and treatment.` : `اشرح لي ${d.ar} (${d.en}) بالتفصيل للامتحان: الآلية المرضية، التشخيص التفريقي، والعلاج`)}">✨ اشرحه لي بالذكاء الاصطناعي</a>
        <a class="btn" href="#/patient?topic=${encodeURIComponent(d.en)}">🧑‍⚕️ مريض افتراضي</a>
      </div></div>
      <p class="small dim">⚠️ محتوى تعليمي مختصر للمراجعة، وليس بديلاً عن المراجع والإشراف السريري.</p>
    </div>
  </div>`;
  wireCase(el, d);
  const seen = JSON.parse(localStorage.getItem('dv_seen') || '[]');
  if (isLogged() && !seen.includes(d.id)) { seen.push(d.id); localStorage.setItem('dv_seen', JSON.stringify(seen)); addXP(2); }
}
