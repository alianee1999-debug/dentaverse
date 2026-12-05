import * as THREE from 'three';
import { Viewer } from '../three/viewer.js';
import { buildSpecimen, buildArch, setPartVisible, setPartOpacity } from '../three/tooth.js';
import { TEETH, PARTS, fdiToKey, fdiToUniversal } from '../data/teeth.js';
import { esc, toast } from '../ui.js';
import { addXP, isLogged } from '../state.js';

const LAYERS = ['enamel', 'dentin', 'pulp', 'cementum', 'pdl', 'gingiva', 'bone'];

export async function render(el, { query }) {
  let key = TEETH[query.t] ? query.t : 'L6';
  let mode = 'single';
  el.innerHTML = `
  <div class="page-head">
    <div><h1>🦷 مختبر التشريح ثلاثي الأبعاد</h1><p>دوّر، قصّ، فكّك الطبقات، وانقر على أي نسيج لتتعرف عليه.</p></div>
    <div class="row">
      <div class="seg" id="modeSeg"><button class="on" data-m="single">سن مفردة</button><button data-m="arch">الفكان (32 سناً)</button></div>
      <a class="btn sm primary" href="#/realistic">✨ أسنان حقيقية (واقعي)</a>
      <button class="btn sm" id="shot">📸 لقطة</button>
    </div>
  </div>
  <div class="layout-3d">
    <div class="card ctrl" id="ctrl">
      <div id="singleCtrl">
        <h4>اختر السن</h4>
        <div class="small dim">العلوية</div>
        <div class="tooth-picker" id="upPick"></div>
        <div class="small dim" style="margin-top:6px">السفلية</div>
        <div class="tooth-picker" id="loPick"></div>
        <h4>الطبقات</h4>
        <div id="layers"></div>
        <h4>شفافية المينا</h4>
        <input type="range" id="enOp" min="0.05" max="1" step="0.01" value="1"/>
        <h4>المِشرط الافتراضي (مقطع عرضي)</h4>
        <div class="seg" id="clipSeg" style="width:100%;display:flex">
          <button class="on" data-a="" style="flex:1">بدون</button><button data-a="z" style="flex:1">إنسي-وحشي</button><button data-a="x" style="flex:1">دهليزي-لساني</button><button data-a="y" style="flex:1">أفقي</button>
        </div>
        <input type="range" id="clipV" min="-1" max="1" step="0.01" value="0" style="margin-top:8px"/>
        <h4>تفكيك الطبقات (Explode)</h4>
        <input type="range" id="explode" min="0" max="1" step="0.01" value="0"/>
        <div class="row" style="margin-top:12px">
          <label class="row small"><input type="checkbox" id="labels"/> إظهار التسميات</label>
          <label class="row small"><input type="checkbox" id="spin"/> دوران تلقائي</label>
        </div>
        <div class="divider"></div>
        <button class="btn primary" style="width:100%" id="quizBtn">🎯 تحدي التشريح</button>
      </div>
      <div id="archCtrl" class="hidden">
        <h4>الفكّان الكاملان</h4>
        <p class="small muted">انقر على أي سن لمعرفة رقمها بنظامَي FDI والعالمي، وعمر بزوغها، وعدد جذورها وقنواتها.</p>
        <div class="row"><label class="row small"><input type="checkbox" id="showUpper" checked/> الفك العلوي</label><label class="row small"><input type="checkbox" id="showLower" checked/> الفك السفلي</label></div>
        <h4>المسافة بين الفكين</h4>
        <input type="range" id="gap" min="0" max="20" step="0.5" value="6"/>
        <div id="archInfo" style="margin-top:14px"></div>
      </div>
    </div>
    <div class="viewer" id="v">
      <div class="overlay"><span class="badge acc" id="title"></span></div>
      <div id="labelLayer"></div>
      <div id="pop"></div>
    </div>
  </div>`;

  const vbox = el.querySelector('#v');
  const pop = el.querySelector('#pop');
  const labelLayer = el.querySelector('#labelLayer');
  let spec, arch, quiz = null;
  const state = { visible: Object.fromEntries(LAYERS.map((l) => [l, true])), enOp: 1, clipA: '', clipV: 0, explode: 0, labels: false };

  const viewer = new Viewer(vbox, { distance: 50, onPick });

  // ---- منتقي الأسنان ----
  const picker = (arch, id) => {
    el.querySelector(id).innerHTML = [8, 7, 6, 5, 4, 3, 2, 1].map((p) => `<button data-k="${arch}${p}" title="${esc(TEETH[arch + p].ar)}">${p}</button>`).join('');
  };
  picker('U', '#upPick'); picker('L', '#loPick');
  el.querySelectorAll('.tooth-picker button').forEach((b) => b.addEventListener('click', () => { key = b.dataset.k; loadSingle(); }));

  el.querySelector('#layers').innerHTML = LAYERS.map((l) => `
    <label class="toggle-row"><span><span class="swatch" style="background:${PARTS[l].color}"></span>${PARTS[l].ar} <span class="dim small">${PARTS[l].en}</span></span>
    <input type="checkbox" data-l="${l}" checked/></label>`).join('');
  el.querySelectorAll('#layers input').forEach((c) => c.addEventListener('change', () => { state.visible[c.dataset.l] = c.checked; applyState(); }));

  el.querySelector('#enOp').addEventListener('input', (e) => { state.enOp = +e.target.value; applyState(); });
  el.querySelectorAll('#clipSeg button').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('#clipSeg button').forEach((x) => x.classList.toggle('on', x === b));
    state.clipA = b.dataset.a; applyClip();
  }));
  el.querySelector('#clipV').addEventListener('input', (e) => { state.clipV = +e.target.value; applyClip(); });
  el.querySelector('#explode').addEventListener('input', (e) => { state.explode = +e.target.value; applyExplode(); });
  el.querySelector('#labels').addEventListener('change', (e) => { state.labels = e.target.checked; labelLayer.innerHTML = ''; });
  el.querySelector('#spin').addEventListener('change', (e) => { viewer.controls.autoRotate = e.target.checked; });
  el.querySelector('#shot').addEventListener('click', () => { const a = document.createElement('a'); a.href = viewer.snapshot(); a.download = `dentaverse-${key}.png`; a.click(); });
  el.querySelectorAll('#modeSeg button').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('#modeSeg button').forEach((x) => x.classList.toggle('on', x === b));
    mode = b.dataset.m; mode === 'arch' ? loadArch() : loadSingle();
  }));
  el.querySelector('#quizBtn').addEventListener('click', startQuiz);

  function loadSingle() {
    el.querySelector('#singleCtrl').classList.remove('hidden');
    el.querySelector('#archCtrl').classList.add('hidden');
    el.querySelectorAll('.tooth-picker button').forEach((b) => b.classList.toggle('on', b.dataset.k === key));
    spec = buildSpecimen(key, {});
    viewer.set(spec);
    spec.rotation.y = 0.5;
    viewer.frame(spec, 1.35);
    el.querySelector('#title').textContent = `${TEETH[key].ar} · ${TEETH[key].en}`;
    pop.innerHTML = toothCard(key);
    applyState(); applyClip(); applyExplode();
    viewer.anims.push(updateLabels);
  }

  function loadArch() {
    el.querySelector('#singleCtrl').classList.add('hidden');
    el.querySelector('#archCtrl').classList.remove('hidden');
    viewer.setClip(null);
    labelLayer.innerHTML = '';
    arch = buildArch();
    viewer.set(arch);
    viewer.camera.position.set(0, 20, 95);
    viewer.controls.target.set(0, 0, -24);
    el.querySelector('#title').textContent = 'القوس السني الدائم — ترقيم FDI';
    pop.innerHTML = '';
    const setGap = () => { const g = +el.querySelector('#gap').value; arch.userData.teeth.forEach((t) => { const up = Math.floor(t.userData.fdi / 10) <= 2; const h = TEETH[t.userData.key].crownH; t.position.y = up ? g / 2 + h : -g / 2 - h; }); };
    el.querySelector('#gap').oninput = setGap; setGap();
    el.querySelector('#showUpper').onchange = (e) => arch.userData.teeth.forEach((t) => { if (Math.floor(t.userData.fdi / 10) <= 2) t.visible = e.target.checked; });
    el.querySelector('#showLower').onchange = (e) => arch.userData.teeth.forEach((t) => { if (Math.floor(t.userData.fdi / 10) >= 3) t.visible = e.target.checked; });
    el.querySelector('#archInfo').innerHTML = '<p class="dim small">لم تختر سناً بعد.</p>';
  }

  function applyState() {
    if (!spec) return;
    LAYERS.forEach((l) => setPartVisible(spec, l, state.visible[l]));
    setPartOpacity(spec, 'enamel', state.enOp);
  }
  function applyClip() { if (mode === 'single') viewer.setClip(state.clipA || null, state.clipV); }
  function applyExplode() {
    if (!spec) return;
    const e = state.explode, s = spec.userData.spec;
    spec.traverse((o) => {
      if (!o.isMesh) return;
      const p = o.userData.part;
      if (p === 'enamel') o.position.y = e * s.crownH * 1.1;
      if (p === 'gingiva') o.position.y = -e * 4;
      if (p === 'bone') o.position.y = -e * 9;
      if (p === 'pdl') o.scale.setScalar(1.07 + e * 0.25);
    });
    const crown = spec.children[0]?.children[0]?.userData.crown;
    if (crown) crown.position.y = e * 3;
  }

  const anchors = { enamel: [0.35, 0.95], dentin: [0.25, 0.55], pulp: [0, 0.4], cementum: [0.35, -0.45], pdl: [0.42, -0.65], gingiva: [0.62, 0.05], bone: [0.85, -0.7] };
  function updateLabels() {
    if (!state.labels || mode !== 'single' || !spec) return;
    const s = spec.userData.spec;
    labelLayer.innerHTML = Object.entries(anchors).filter(([p]) => state.visible[p]).map(([p, [rx, ry]]) => {
      const v = new THREE.Vector3(rx * s.md, ry > 0 ? ry * s.crownH : ry * s.rootH, s.bl * 0.2);
      spec.localToWorld(v);
      const sc = viewer.toScreen(v);
      return sc.behind ? '' : `<div class="label3d" style="left:${sc.x}px;top:${sc.y}px;transform:translate(-50%,-50%)">${PARTS[p].ar}</div>`;
    }).join('');
  }

  function toothCard(k) {
    const t = TEETH[k];
    return `<div class="info-pop"><h4>${esc(t.ar)}</h4><div class="dim small mono" style="text-align:end">${t.en}</div>
      <div class="small" style="margin-top:6px">الجذور: <b>${t.roots}</b> · القنوات: <b>${esc(t.canals)}</b> · البزوغ: <b>${esc(t.erupt)}</b></div>
      <div class="small muted" style="margin-top:6px">${esc(t.note)}</div></div>`;
  }

  function onPick(obj) {
    if (mode === 'arch') {
      if (!obj) return;
      const fdi = obj.userData.fdi; const k = fdiToKey(fdi); const t = TEETH[k];
      arch.traverse((o) => { if (o.isMesh && o.userData.part === 'enamel') o.material.emissive?.setHex(o.userData.fdi === fdi ? 0x0a5a50 : 0x000000); });
      el.querySelector('#archInfo').innerHTML = `<div class="card" style="padding:14px">
        <div class="row between"><b style="font-size:1.6rem" class="mono">${fdi}</b><span class="badge blue">Universal ${fdiToUniversal(fdi)}</span></div>
        <h3 style="margin-top:6px">${esc(t.ar)}</h3><div class="small dim mono">${t.en}</div>
        <div class="small" style="margin-top:8px">الجذور ${t.roots} · القنوات ${esc(t.canals)}<br/>البزوغ ${esc(t.erupt)} · طول التاج ${t.crownH} ملم · الجذر ${t.rootH} ملم</div>
        <p class="small muted" style="margin-top:8px">${esc(t.note)}</p>
        <button class="btn sm primary" id="openOne">افتح هذه السن بالتفصيل ←</button></div>`;
      el.querySelector('#openOne').onclick = () => { key = k; mode = 'single'; el.querySelectorAll('#modeSeg button').forEach((x) => x.classList.toggle('on', x.dataset.m === 'single')); loadSingle(); };
      return;
    }
    if (quiz) return answerQuiz(obj?.userData.part);
    if (!obj) { pop.innerHTML = toothCard(key); return; }
    const p = PARTS[obj.userData.part];
    if (!p) return;
    pop.innerHTML = `<div class="info-pop"><h4>${p.ar} <span class="dim small mono">${p.en}</span></h4><p class="small" style="margin:0">${esc(p.d)}</p></div>`;
  }

  // ---- تحدي التشريح: انقر على النسيج المطلوب ----
  function startQuiz() {
    if (mode !== 'single') return;
    quiz = { score: 0, round: 0, target: null };
    nextRound();
  }
  function nextRound() {
    const pool = LAYERS.filter((l) => state.visible[l]);
    quiz.target = pool[Math.floor(Math.random() * pool.length)];
    quiz.round++;
    pop.innerHTML = `<div class="info-pop"><h4>🎯 الجولة ${quiz.round}/5</h4><p style="margin:0">انقر على: <b style="color:var(--accent)">${PARTS[quiz.target].ar}</b> <span class="dim small">(${PARTS[quiz.target].en})</span></p><div class="small dim">النتيجة: ${quiz.score}</div></div>`;
  }
  function answerQuiz(part) {
    const ok = part === quiz.target;
    if (ok) quiz.score++;
    toast(ok ? '✅ صحيح!' : `❌ هذا ${PARTS[part]?.ar || 'لا شيء'}`, ok ? 'ok' : 'err');
    if (quiz.round >= 5) {
      const s = quiz.score; quiz = null;
      pop.innerHTML = `<div class="info-pop"><h4>انتهى التحدي 🏁</h4><p style="margin:0">نتيجتك ${s}/5 ${s === 5 ? '🏆' : ''}</p>${isLogged() ? `<div class="small" style="color:var(--accent)">+${s * 4} XP</div>` : ''}</div>`;
      if (isLogged() && s) addXP(s * 4);
    } else nextRound();
  }

  loadSingle();
  return () => viewer.dispose();
}
