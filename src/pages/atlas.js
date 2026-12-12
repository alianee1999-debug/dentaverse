import { DISEASES, CATEGORIES } from '../data/diseases.js';
import { esc, go } from '../ui.js';
import { T } from '../i18n/content.js';

export async function render(el, { query }) {
  let cat = query.cat || 'all', q = '';
  el.innerHTML = `
  <div class="page-head">
    <div><h1>🧬 أطلس أمراض الأسنان واللثة</h1><p>${DISEASES.length} مرضاً بالتعريف والتشخيص والعلاج، مع حالة سريرية لكل مرض، ومجسّمات ثلاثية الأبعاد لأمراض السن واللثة.</p></div>
    <input class="input" id="q" placeholder="ابحث بالعربية أو الإنجليزية… (مثلاً: pulpitis، انحسار)" style="max-width:380px"/>
  </div>
  <a href="#/qbank" class="card qb-banner"><span class="kp-ic">🧠</span><span><b>بنك الأسئلة والحالات السريرية</b><small>اختبر نفسك في كل الأمراض — MCQ وحالات مع شرح فوري</small></span><span class="badge acc">ابدأ ←</span></a>
  <div class="row chips-scroll" id="cats" style="margin-bottom:18px"></div>
  <div class="grid auto" id="list"></div>`;

  const cats = el.querySelector('#cats');
  cats.innerHTML = [`<span class="chip ${cat === 'all' ? 'on' : ''}" data-c="all">الكل · ${DISEASES.length}</span>`]
    .concat(CATEGORIES.map((c) => `<span class="chip ${cat === c.id ? 'on' : ''}" data-c="${c.id}">${c.icon} ${c.ar} · ${DISEASES.filter((d) => d.cat === c.id).length}</span>`)).join('');
  cats.querySelectorAll('.chip').forEach((ch) => ch.addEventListener('click', () => {
    cat = ch.dataset.c; cats.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === ch)); draw();
  }));
  el.querySelector('#q').addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); draw(); });

  function draw() {
    const items = DISEASES.filter((d) => (cat === 'all' || d.cat === cat) && (!q || `${d.ar} ${d.en} ${d.def} ${T(d, 'def')}`.toLowerCase().includes(q)));
    el.querySelector('#list').innerHTML = items.length ? items.map((d) => `
      <div class="card dz-card" data-id="${d.id}">
        <div class="row between"><span class="ic">${d.icon}</span>${d.stages ? `<span class="badge acc">${d.stages.length} مراحل</span>` : d.no3d ? '<span class="badge">🧑‍⚕️ حالة</span>' : '<span class="badge">3D</span>'}</div>
        <h3 style="margin:0">${esc(d.ar)}</h3>
        <div class="en mono dup-en">${esc(d.en)}</div>
        <p class="small muted" style="margin:0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(T(d, 'def'))}</p>
      </div>`).join('') : '<div class="empty">لا نتائج</div>';
    el.querySelectorAll('.dz-card').forEach((c) => c.addEventListener('click', () => go('disease/' + c.dataset.id)));
  }
  draw();
  requestAnimationFrame(() => cats.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }));
}
