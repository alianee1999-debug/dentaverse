// صفحة المرض بمشهد ثلاثي الأبعاد إقليمي (فك، مخاطية، غدد، مفصل…)
import * as THREE from 'three';
import { Viewer } from '../three/viewer.js';
import { buildScene, applyClips, REG_PARTS } from '../three/regional.js';
import { SCENES } from '../data/scenes.js';
import { byId, CATEGORIES, DISEASES } from '../data/diseases.js';
import { PARTS } from '../data/teeth.js';
import { esc, go } from '../ui.js';
import { addXP, isLogged } from '../state.js';
import { isEn } from '../prefs.js';
import { T } from '../i18n/content.js';
import { caseCard, wireCase } from './diseaseText.js';

const sec = (t, body) => `<div class="card dz-sec"><h4>${t}</h4><p style="margin:0">${esc(body)}</p></div>`;
const SEE_THROUGH = ['gingiva', 'mucosa', 'tongue', 'enamel', 'cementum', 'dentin', 'parotid', 'submandibular', 'sublingual', 'masseter', 'temporalis', 'temporal', 'denture', 'condyle', 'ramus', 'swelling'];

export async function render(el, { params }) {
  const d = byId(params[0]);
  const desc = d && SCENES[d.id];
  if (!d || !desc) { go('atlas'); return; }
  const cat = CATEGORIES.find((c) => c.id === d.cat);
  const idx = DISEASES.indexOf(d);
  const prev = DISEASES[idx - 1], next = DISEASES[idx + 1];
  let compare = false, clip = false, xray = false, paused = false;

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
  <div class="grid" style="grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);align-items:start" id="gridD">
    <div>
      <div class="viewer" id="v" style="height:62vh">
        <div class="overlay">
          <button class="chip" id="cmp">⚖️ مقارنة بالسليم</button>
          <button class="chip" id="clip">🔪 مقطع عرضي</button>
          <button class="chip" id="xray">👻 شفافية</button>
          <button class="chip" id="pause" hidden>⏸️ إيقاف الحركة</button>
        </div>
        <div id="pop"></div>
      </div>
      <p class="small dim" style="margin:8px 2px 0">👆 اضغط على أي جزء لمعرفة اسمه. اسحب للتدوير وقرّب بإصبعين.</p>
    </div>
    <div class="stack">
      ${sec('📖 التعريف', T(d, 'def'))}
      ${sec('🧫 السبب وعوامل الخطورة', T(d, 'cause'))}
      ${sec('👁️ العلامات والأعراض', T(d, 'signs'))}
      ${sec('🔎 التشخيص', T(d, 'dx'))}
      ${sec('💉 العلاج', T(d, 'tx'))}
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
  const viewer = new Viewer(el.querySelector('#v'), { distance: 70, onPick: (o) => {
    const part = o?.userData.part;
    let p = part && (REG_PARTS[part] || PARTS[part]);
    if (part === 'lesion' || part === 'swelling') p = { ar: d.ar, en: d.en, d: T(d, 'signs'), de: T(d, 'signs') };
    if (!p) { pop.innerHTML = ''; return; }
    const en = isEn(), ok = o.userData.healthy;
    const title = en ? `${p.en}${ok ? ' (healthy)' : ''}` : `${p.ar}${ok ? ' (سليم)' : ''}`;
    const body = en ? (p.de || (PARTS[part] ? p.d : '')) : (p.d || '');
    pop.innerHTML = `<div class="info-pop"><h4>${esc(title)} ${en ? '' : `<span class="small dim mono">${esc(p.en)}</span>`}</h4>${body ? `<p class="small" style="margin:0">${esc(body)}</p>` : ''}</div>`;
  } });

  let root = null;
  // ملاءمة الكاميرا لأبعاد المشهد الفعلية (طويل أو عريض) بدل القطر فقط
  function fit(obj) {
    const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const cam = viewer.camera, t = Math.tan((cam.fov * Math.PI) / 360);
    const dist = Math.max(size.y / 2 / t, size.x / 2 / (t * cam.aspect)) * 1.12 + size.z / 2;
    viewer.controls.target.copy(c);
    cam.position.copy(c).add(new THREE.Vector3(0.38, 0.28, 1).normalize().multiplyScalar(dist));
  }
  function build(refit) {
    root = new THREE.Group();
    const sick = buildScene(desc);
    root.add(sick);
    const anims = [...sick.userData.anims];
    if (compare) {
      const healthy = buildScene(desc, { healthy: true });
      healthy.traverse((o) => { o.userData.healthy = true; });
      const w = new THREE.Box3().setFromObject(sick).getSize(new THREE.Vector3()).x;
      const gap = w * 0.12 + 4;
      sick.position.x = (w + gap) / 2; healthy.position.x = -(w + gap) / 2;
      root.add(healthy);
      anims.push(...healthy.userData.anims);
    }
    root.userData.anims = paused ? [] : anims;
    root.userData._all = anims;
    el.querySelector('#pause').hidden = !anims.length;
    viewer.set(root);
    applyClips(root);
    if (xray) root.traverse((o) => {
      if (o.isMesh && SEE_THROUGH.includes(o.userData.part)) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.25; o.material.depthWrite = false; }
    });
    viewer.setClip(clip ? 'z' : null, 0.02);
    if (refit) fit(root);
    // نعرض اللحظة الأولى من الحركة حتى لو كانت متوقفة
    anims.forEach((f) => f(0.6));
  }
  build(true);
  wireCase(el, d);

  const tog = (id, fn, refit) => el.querySelector(id)?.addEventListener('click', (e) => { fn(); e.currentTarget.classList.toggle('on'); build(refit); });
  tog('#cmp', () => { compare = !compare; }, true);
  tog('#clip', () => { clip = !clip; });
  tog('#xray', () => { xray = !xray; });
  el.querySelector('#pause')?.addEventListener('click', (e) => {
    paused = !paused; e.currentTarget.classList.toggle('on', paused);
    e.currentTarget.textContent = paused ? '▶️ تشغيل الحركة' : '⏸️ إيقاف الحركة';
    viewer.anims = paused ? [] : root.userData._all;
  });

  const seen = JSON.parse(localStorage.getItem('dv_seen') || '[]');
  if (isLogged() && !seen.includes(d.id)) { seen.push(d.id); localStorage.setItem('dv_seen', JSON.stringify(seen)); addXP(2); }

  return () => viewer.dispose();
}
