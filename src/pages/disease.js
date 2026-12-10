import * as THREE from 'three';
import { Viewer } from '../three/viewer.js';
import { buildSpecimen, setPartOpacity } from '../three/tooth.js';
import { byId, CATEGORIES, DISEASES } from '../data/diseases.js';
import { TEETH, PARTS } from '../data/teeth.js';
import { esc, go } from '../ui.js';
import { addXP, isLogged } from '../state.js';
import { REAL_MODELS, embedHtml } from './realistic.js';
import { loadRealTooth, supportsReal } from '../three/realTooth.js';
import { isEn } from '../prefs.js';
import { caseCard, wireCase } from './diseaseText.js';

export async function render(el, { params }) {
  const d = byId(params[0]);
  if (!d) { go('atlas'); return; }
  const cat = CATEGORIES.find((c) => c.id === d.cat);
  const idx = DISEASES.indexOf(d);
  const prev = DISEASES[idx - 1], next = DISEASES[idx + 1];
  let stageI = d.stages ? Math.min(1, d.stages.length - 1) : -1;
  let compare = false, clip = false, xray = false, real = true, token = 0;

  el.innerHTML = `
  <div class="page-head">
    <div>
      <a href="#/atlas?cat=${d.cat}" class="small">← ${cat.icon} ${esc(cat.ar)}</a>
      <h1 style="margin-top:6px">${d.icon} ${esc(d.ar)}</h1>
      <p class="mono" style="direction:ltr;text-align:right">${esc(d.en)}</p>
    </div>
    <div class="row">
      ${prev ? `<a class="btn sm" href="#/disease/${prev.id}">→ السابق</a>` : ''}
      ${next ? `<a class="btn sm" href="#/disease/${next.id}">التالي ←</a>` : ''}
    </div>
  </div>
  <div class="grid" style="grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);align-items:start" id="gridD">
    <div>
      <div class="viewer" id="v" style="height:62vh">
        <div class="overlay">
          <button class="chip on" id="realT">🦷 سن حقيقية CBCT</button>
          <button class="chip" id="cmp">⚖️ مقارنة بالسليم</button>
          <button class="chip" id="clip">🔪 مقطع عرضي</button>
          <button class="chip" id="xray">👻 شفافية</button>
        </div>
        <div id="pop"></div>
        <div class="real-loading hidden" id="ld"><span class="spinner"></span><span>جارٍ تحميل السن الحقيقية…</span></div>
      </div>
      <p class="small dim" id="mnote" style="margin:8px 2px 0"></p>
      ${d.stages ? `<div class="card" style="margin-top:12px">
        <div class="row between"><b>⏱️ خط تطور المرض</b><span class="badge acc" id="stLabel"></span></div>
        <input type="range" id="stage" min="0" max="${d.stages.length - 1}" step="1" value="${stageI}" style="margin-top:10px"/>
        <div class="row between small dim">${d.stages.map((s) => `<span>${esc(s.label)}</span>`).join('')}</div>
      </div>` : ''}
    </div>
    <div class="stack">
      ${REAL_MODELS.some((m) => m.disease === d.id) ? `<div class="card" style="border-color:rgba(62,224,201,.4)"><div class="row between"><b>🔬 عينة حقيقية (micro-CT)</b><button class="btn sm primary" id="realBtn">اعرضها</button></div><div id="realBox"></div></div>` : ''}
      ${isEn() ? '<div class="notice info small no-tr">The detailed clinical text below is currently in Arabic. Tap <b>Explain it with AI</b> for a full English explanation.</div>' : ''}
      ${sec('📖 التعريف', d.def)}
      ${sec('🧫 السبب وعوامل الخطورة', d.cause)}
      ${sec('👁️ العلامات والأعراض', d.signs)}
      ${sec('🔎 التشخيص', d.dx)}
      ${sec('💉 العلاج', d.tx)}
      <div class="card"><div class="row">
        <a class="btn primary" href="#/tutor?q=${encodeURIComponent(isEn() ? `Explain ${d.en} in detail for my exams: pathogenesis, differential diagnosis and treatment.` : `اشرح لي ${d.ar} (${d.en}) بالتفصيل للامتحان: الآلية المرضية، التشخيص التفريقي، والعلاج`)}">✨ اشرحه لي بالذكاء الاصطناعي</a>
        <a class="btn" href="#/patient?topic=${encodeURIComponent(d.en)}">🧑‍⚕️ حالة مريض عن هذا المرض</a>
      </div></div>
      ${caseCard(d)}
      <p class="small dim">⚠️ النموذج ثلاثي الأبعاد توضيحي تعليمي مبسّط، وليس بديلاً عن الصور السريرية والشعاعية الحقيقية.</p>
    </div>
  </div>`;
  if (innerWidth < 1000) el.querySelector('#gridD').style.gridTemplateColumns = '1fr';

  const pop = el.querySelector('#pop');
  const viewer = new Viewer(el.querySelector('#v'), { distance: 48, onPick: (o) => {
    const p = o && PARTS[o.userData.part];
    pop.innerHTML = p ? `<div class="info-pop"><h4>${p.ar} <span class="small dim mono">${p.en}</span></h4><p class="small" style="margin:0">${esc(p.d)}</p></div>` : '';
  } });

  const CREDIT = 'السن: نموذج CBCT حقيقي من <a href="https://github.com/romisuki/dental-scope" target="_blank" rel="noopener">Dental Scope</a> / ToothFairy3 (CC BY-NC-SA 4.0). اللثة والعظم والآفة مرسومة توضيحياً فوقها.';
  async function build(refit) {
    const my = ++token;
    const viz = stageI >= 0 ? d.stages[stageI].viz : d.viz;
    const key = d.tooth;
    const useReal = real && supportsReal(viz);
    const note = el.querySelector('#mnote');
    let realSick = null, realHealthy = null;
    if (useReal) {
      el.querySelector('#ld').classList.remove('hidden');
      try {
        realSick = await loadRealTooth(key, viz);
        if (compare) realHealthy = await loadRealTooth(key, {});
      } catch (e) { console.warn(e); realSick = null; }
      el.querySelector('#ld').classList.add('hidden');
      if (my !== token) return null;
    }
    note.innerHTML = realSick ? CREDIT : (real && !supportsReal(viz) ? 'ℹ️ هذه الحالة تغيّر شكل السن نفسه (كسر، تآكل، شذوذ تطوري…) لذا تُعرض على النموذج المبسّط القابل للتشكيل.' : '');
    const root = new THREE.Group();
    const sick = buildSpecimen(key, viz, { real: realSick });
    root.add(sick);
    root.userData.anims = [...sick.userData.anims];
    if (compare) {
      const healthy = buildSpecimen(key, viz.implant ? { implant: true } : {}, { real: realHealthy });
      const w = TEETH[key].md * 2.6;
      sick.position.x = w / 2; healthy.position.x = -w / 2;
      root.add(healthy);
    }
    viewer.set(root);
    if (xray) root.traverse((o) => { if (o.isMesh && ['enamel', 'cementum', 'gingiva', 'crown'].includes(o.userData.part)) { setPartOpacity(o, o.userData.part, 0.28); } });
    viewer.setClip(clip ? 'z' : null, 0.02);
    if (stageI >= 0) el.querySelector('#stLabel').textContent = d.stages[stageI].label;
    if (refit) viewer.frame(root, compare ? 1.05 : 1.35);
    return root;
  }
  build(true);
  wireCase(el, d);

  const tog = (id, fn, refit) => el.querySelector(id).addEventListener('click', (e) => { fn(); e.currentTarget.classList.toggle('on'); build(refit); });
  tog('#realT', () => { real = !real; });
  tog('#cmp', () => { compare = !compare; }, true);
  tog('#clip', () => { clip = !clip; });
  tog('#xray', () => { xray = !xray; });
  el.querySelector('#stage')?.addEventListener('input', (e) => { stageI = +e.target.value; build(); });

  el.querySelector('#realBtn')?.addEventListener('click', (e) => {
    const m = REAL_MODELS.find((x) => x.disease === d.id);
    el.querySelector('#realBox').innerHTML = '<div style="margin-top:12px">' + embedHtml(m, '48vh') + '</div>';
    el.querySelector('#realBox iframe').addEventListener('load', () => el.querySelector('#realBox .real-loading')?.remove());
    e.target.remove();
  });

  // نقاط خبرة لأول زيارة لكل مرض
  const seen = JSON.parse(localStorage.getItem('dv_seen') || '[]');
  if (isLogged() && !seen.includes(d.id)) { seen.push(d.id); localStorage.setItem('dv_seen', JSON.stringify(seen)); addXP(2); }

  return () => { token++; viewer.dispose(); };
}

const sec = (t, body) => `<div class="card dz-sec"><h4>${t}</h4><p style="margin:0">${esc(body)}</p></div>`;
