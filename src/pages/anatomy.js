import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Viewer } from '../three/viewer.js';
import { buildSpecimen, buildArch, setPartVisible, setPartOpacity } from '../three/tooth.js';
import { TEETH, PARTS, fdiToKey, fdiToUniversal } from '../data/teeth.js';
import { esc, toast } from '../ui.js';
import { addXP, isLogged } from '../state.js';

// =====================================================================
//  نماذج CBCT الواقعية: Dental Scope / ToothFairy3 — CC BY-NC-SA 4.0
// =====================================================================
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
function loadGLB(url, onProgress) {
  if (!cache.has(url)) {
    cache.set(url, new Promise((res, rej) => loader.load(url, (g) => res(g.scene), onProgress, (e) => { cache.delete(url); rej(e); })));
  }
  return cache.get(url).then((s) => s.clone(true));
}

const LAYER_OF = (name) => {
  if (name.startsWith('enamel')) return 'enamel';
  if (name.startsWith('dentin')) return 'dentin';
  if (name.startsWith('cementum')) return 'cementum';
  if (name.startsWith('pdl')) return 'pdl';
  if (name.startsWith('pulp') || name.startsWith('canal')) return 'pulp';
  if (name.startsWith('gingiva')) return 'gingiva';
  if (name.includes('sinus')) return 'sinus';
  if (/maxill|mandib|alveolar|condyle/.test(name)) return 'bone';
  return null;
};
const DS = THREE.DoubleSide;
function realMaterial(part) {
  switch (part) {
    case 'enamel': return new THREE.MeshPhysicalMaterial({ color: 0xf4efe2, roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.15, sheen: 0.3, sheenColor: new THREE.Color('#dfe7ee'), side: DS });
    case 'dentin': return new THREE.MeshStandardMaterial({ color: 0xe8cf9c, roughness: 0.6, side: DS });
    case 'cementum': return new THREE.MeshStandardMaterial({ color: 0xe0c891, roughness: 0.8, side: DS });
    case 'pdl': return new THREE.MeshStandardMaterial({ color: 0x7fe3c4, transparent: true, opacity: 0.18, depthWrite: false, side: DS });
    case 'pulp': return new THREE.MeshStandardMaterial({ color: 0xe0525a, roughness: 0.45, emissive: 0x3a0000, side: DS });
    case 'gingiva': return new THREE.MeshPhysicalMaterial({ color: 0xe39a9a, roughness: 0.45, sheen: 0.6, sheenColor: new THREE.Color('#ffb3b3'), clearcoat: 0.3, side: DS });
    case 'bone': return new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.9, side: DS });
    case 'sinus': return new THREE.MeshStandardMaterial({ color: 0x6c8cff, transparent: true, opacity: 0.25, depthWrite: false, side: DS });
    default: return new THREE.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.3, side: DS });
  }
}
// ملفات CBCT تحتوي المواقع فقط بلا "نواظم" للسطح، فتظهر سوداء — نحسبها مرة واحدة
function ensureNormals(o) {
  const g = o.geometry;
  if (g && !g.attributes.normal) g.computeVertexNormals();
}
// تأطير الكاميرا بحيث يظهر الجسم كاملاً حتى على شاشة هاتف عمودية
function fitCamera(viewer, obj, pad = 1.35) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const cam = viewer.camera, v = THREE.MathUtils.degToRad(cam.fov / 2), h = Math.atan(Math.tan(v) * cam.aspect);
  const dist = Math.max(size.y / 2 / Math.tan(v), Math.max(size.x, size.z) / 2 / Math.tan(h)) * pad + Math.max(size.x, size.z) / 2;
  const dir = cam.position.clone().sub(viewer.controls.target).normalize();
  if (!isFinite(dir.x) || dir.lengthSq() < 0.5) dir.set(0.6, 0.25, 1).normalize();
  viewer.controls.target.copy(c);
  cam.position.copy(c).addScaledVector(dir, dist);
  cam.near = dist / 100; cam.far = dist * 50; cam.updateProjectionMatrix();
}
const isPhone = () => innerWidth < 900;

const keyToFdi = (k) => (k[0] === 'U' ? 10 : 40) + +k[1];

const REAL_LAYERS = ['enamel', 'dentin', 'pulp', 'cementum', 'pdl'];
const SIMPLE_LAYERS = ['enamel', 'dentin', 'pulp', 'cementum', 'pdl', 'gingiva', 'bone'];
const CREDIT = `نماذج الأسنان: <a href="https://github.com/romisuki/dental-scope" target="_blank" rel="noopener">Dental Scope</a> مشتقة من بيانات <a href="https://ditto.ing.unimore.it/toothfairy3/" target="_blank" rel="noopener">ToothFairy3</a> CBCT (جامعة مودينا وريدجو إميليا وجامعة رادباود) · رخصة <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener">CC BY-NC-SA 4.0</a> · الفكّان: BodyParts3D (DBCLS) CC BY-SA 2.1 JP. حدود الطبقات الداخلية تقديرية تعليمية.`;

export async function render(el, { query }) {
  let key = TEETH[query.t] ? query.t : 'L6';
  let view = 'single';             // single | arch
  let real = query.simple ? false : true;   // واقعي CBCT أو مبسّط
  let token = 0;

  el.innerHTML = `
  <div class="page-head">
    <div><h1>🦷 مختبر التشريح ثلاثي الأبعاد</h1><p>أسنان حقيقية من أشعة CBCT بطبقاتها الداخلية: دوّر، قصّ، فكّك، وانقر على أي نسيج.</p></div>
    <div class="row">
      <div class="seg" id="viewSeg"><button class="on" data-v="single">سن مفردة</button><button data-v="arch">الفكّان</button></div>
      <div class="seg" id="realSeg"><button class="${real ? 'on' : ''}" data-r="1">واقعي CBCT</button><button class="${real ? '' : 'on'}" data-r="0">مبسّط</button></div>
      <button class="btn sm" id="shot">📸</button>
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
          <label class="row small"><input type="checkbox" id="labels"/> التسميات</label>
          <label class="row small"><input type="checkbox" id="spin"/> دوران تلقائي</label>
        </div>
        <div class="divider"></div>
        <button class="btn primary" style="width:100%" id="quizBtn">🎯 تحدي التشريح</button>
      </div>
      <div id="archCtrl" class="hidden">
        <h4>الفكّان الكاملان</h4>
        <p class="small muted">انقر على أي سن لمعرفة رقمها وجذورها وقنواتها، ثم افتحها بطبقاتها.</p>
        <div id="archToggles"></div>
        <h4>فتح الفم</h4>
        <input type="range" id="gap" min="0" max="1" step="0.01" value="0.25"/>
        <button class="btn sm" id="huntBtn" style="width:100%;margin-top:12px">🎯 اعثر على السن</button>
        <div id="archInfo" style="margin-top:14px"></div>
      </div>
      <p class="small dim" id="credit" style="margin:14px 0 0;line-height:1.7"></p>
    </div>
    <div class="viewer" id="v">
      <div class="overlay"><span class="badge acc" id="title"></span></div>
      <div id="labelLayer"></div>
      <div id="loadBox" class="real-loading hidden"><span class="spinner"></span><span id="loadTxt">جارٍ التحميل…</span></div>
      <div id="pop"></div>
    </div>
  </div>`;

  const $ = (s) => el.querySelector(s);
  const pop = $('#pop'), labelLayer = $('#labelLayer');
  let spec = null, arch = null, quiz = null, hunt = null;
  const st = { visible: {}, enOp: 1, clipA: '', clipV: 0, explode: 0, labels: false };
  SIMPLE_LAYERS.forEach((l) => (st.visible[l] = true));
  const viewer = new Viewer($('#v'), { distance: 50, onPick });

  const setLoading = (on, txt) => { $('#loadBox').classList.toggle('hidden', !on); if (txt) $('#loadTxt').textContent = txt; };
  const progress = (e) => { if (e.total) setLoading(true, `جارٍ التحميل… ${Math.round((e.loaded / e.total) * 100)}%`); };

  // ---------- عناصر التحكم ----------
  const picker = (a, id) => {
    $(id).innerHTML = [8, 7, 6, 5, 4, 3, 2, 1].map((p) => `<button data-k="${a}${p}" title="${esc(TEETH[a + p].ar)}">${p}</button>`).join('');
  };
  picker('U', '#upPick'); picker('L', '#loPick');
  el.querySelectorAll('.tooth-picker button').forEach((b) => b.addEventListener('click', () => { key = b.dataset.k; loadSingle(); }));

  function drawLayerToggles() {
    const list = real ? REAL_LAYERS : SIMPLE_LAYERS;
    $('#layers').innerHTML = list.map((l) => `
      <label class="toggle-row"><span><span class="swatch" style="background:${PARTS[l].color}"></span>${PARTS[l].ar} <span class="dim small">${PARTS[l].en}</span></span>
      <input type="checkbox" data-l="${l}" ${st.visible[l] ? 'checked' : ''}/></label>`).join('');
    el.querySelectorAll('#layers input').forEach((c) => c.addEventListener('change', () => { st.visible[c.dataset.l] = c.checked; applyState(); }));
  }
  $('#enOp').addEventListener('input', (e) => { st.enOp = +e.target.value; applyState(); });
  el.querySelectorAll('#clipSeg button').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('#clipSeg button').forEach((x) => x.classList.toggle('on', x === b));
    st.clipA = b.dataset.a; applyClip();
  }));
  $('#clipV').addEventListener('input', (e) => { st.clipV = +e.target.value; applyClip(); });
  $('#explode').addEventListener('input', (e) => { st.explode = +e.target.value; applyExplode(); });
  $('#labels').addEventListener('change', (e) => { st.labels = e.target.checked; labelLayer.innerHTML = ''; });
  $('#spin').addEventListener('change', (e) => { viewer.controls.autoRotate = e.target.checked; });
  $('#shot').addEventListener('click', () => { const a = document.createElement('a'); a.href = viewer.snapshot(); a.download = `dentaverse-${key}.png`; a.click(); });
  el.querySelectorAll('#viewSeg button').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('#viewSeg button').forEach((x) => x.classList.toggle('on', x === b));
    view = b.dataset.v; view === 'arch' ? loadArch() : loadSingle();
  }));
  el.querySelectorAll('#realSeg button').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('#realSeg button').forEach((x) => x.classList.toggle('on', x === b));
    real = b.dataset.r === '1'; view === 'arch' ? loadArch() : loadSingle();
  }));
  $('#quizBtn').addEventListener('click', startQuiz);
  $('#huntBtn').addEventListener('click', startHunt);

  // ---------- سن مفردة ----------
  async function loadSingle() {
    const my = ++token;
    view = 'single'; quiz = null;
    $('#singleCtrl').classList.remove('hidden'); $('#archCtrl').classList.add('hidden');
    el.querySelectorAll('.tooth-picker button').forEach((b) => b.classList.toggle('on', b.dataset.k === key));
    drawLayerToggles();
    const fdi = keyToFdi(key);
    $('#title').textContent = `${TEETH[key].ar} · ${fdi}`;
    $('#credit').innerHTML = real ? CREDIT : 'النموذج المبسّط إجرائي (يُبنى برمجياً) ويُستخدم في أطلس الأمراض.';
    labelLayer.innerHTML = '';

    if (real) {
      setLoading(true, 'جارٍ تحميل السن الحقيقية…');
      let scene;
      try { scene = await loadGLB(`/models/teeth/tooth-${fdi}.glb`, progress); }
      catch (e) { setLoading(true, 'تعذر تحميل النموذج — تأكد من رفع مجلد models/teeth'); return; }
      if (my !== token) return;
      const root = new THREE.Group();
      scene.traverse((o) => {
        if (!o.isMesh) return;
        const part = LAYER_OF(o.name || o.parent?.name || '');
        ensureNormals(o);
        o.material = realMaterial(part);
        o.userData.part = part;
      });
      root.add(scene);
      if (key[0] === 'U') scene.rotation.z = Math.PI;   // التاج للأعلى مثل السفلية
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      scene.position.sub(box.getCenter(new THREE.Vector3()));
      scene.traverse((o) => { if (o.isMesh) o.userData.p0 = o.position.clone(); });
      root.userData.H = box.getSize(new THREE.Vector3()).y;
      spec = root;
      viewer.set(root);
      viewer.camera.position.set(0.6, 0.25, 1);
      viewer.controls.target.set(0, 0, 0);
      fitCamera(viewer, root, 1.25);
      setLoading(false);
    } else {
      spec = buildSpecimen(key, {});
      viewer.set(spec);
      spec.rotation.y = 0.5;
      viewer.frame(spec, 1.35);
    }
    if (!real) { viewer.camera.near = 0.1; viewer.camera.far = 2000; viewer.camera.updateProjectionMatrix(); }
    // على الهاتف لا نغطي السن ببطاقة المعلومات — تظهر عند النقر فقط
    pop.innerHTML = isPhone() ? '<div class="info-pop mini"><span class="small">👆 انقر على أي طبقة لمعرفتها</span></div>' : toothCard(key);
    applyState(); applyClip(); applyExplode();
    viewer.anims.push(updateLabels);
  }

  // ---------- الفكّان ----------
  async function loadArch() {
    const my = ++token;
    view = 'arch'; quiz = null; hunt = null;
    $('#singleCtrl').classList.add('hidden'); $('#archCtrl').classList.remove('hidden');
    viewer.setClip(null); labelLayer.innerHTML = '';
    $('#title').textContent = real ? 'الفكّان — CBCT واقعي' : 'القوس السني — مبسّط';
    $('#credit').innerHTML = real ? CREDIT : '';
    $('#archInfo').innerHTML = '<p class="dim small">لم تختر سناً بعد.</p>';
    pop.innerHTML = '';
    const groups = real ? [['teeth', 'الأسنان', true], ['gingiva', 'اللثة', true], ['bone', 'العظم (الفكّان)', false], ['sinus', 'الجيوب الفكية', false]] : [['upper', 'الفك العلوي', true], ['lower', 'الفك السفلي', true]];
    $('#archToggles').innerHTML = groups.map(([k, t, on]) => `<label class="toggle-row"><span>${t}</span><input type="checkbox" data-g="${k}" ${on ? 'checked' : ''}/></label>`).join('');

    if (real) {
      setLoading(true, 'جارٍ تحميل الفكّين (6 ميغابايت)…');
      let scene;
      try { scene = await loadGLB('/models/core.glb', progress); }
      catch (e) { setLoading(true, 'تعذر تحميل models/core.glb'); return; }
      if (my !== token) return;
      scene.traverse((o) => {
        if (!o.isMesh) return;
        const n = o.name || '';
        const t = n.match(/tooth-(\d\d)/);
        ensureNormals(o);
        if (t) { o.userData = { part: 'tooth', fdi: +t[1] }; o.material = realMaterial('enamel'); }
        else { const p = LAYER_OF(n); o.userData = { part: p || 'bone' }; o.material = realMaterial(p || 'bone'); }
        o.userData.upper = /tooth-[12]\d|gingiva-upper|maxill/.test(n);
        o.userData.y0 = o.position.y;
      });
      arch = scene;
      viewer.set(scene);
      viewer.camera.position.set(0, 0.35, 1);
      viewer.controls.target.set(0, 0, 0);
      setLoading(false);
      const vis = () => el.querySelectorAll('#archToggles input').forEach((i) => {
        const g = i.dataset.g;
        scene.traverse((o) => { if (o.isMesh && ((g === 'teeth' && o.userData.part === 'tooth') || o.userData.part === g)) o.visible = i.checked; });
      });
      el.querySelectorAll('#archToggles input').forEach((i) => (i.onchange = vis)); vis();
      // نؤطّر الكاميرا على الأسنان واللثة فقط
      const fitBox = new THREE.Box3();
      scene.updateMatrixWorld(true);
      scene.traverse((o) => { if (o.isMesh && (o.userData.part === 'tooth' || o.userData.part === 'gingiva')) fitBox.expandByObject(o); });
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(...fitBox.getSize(new THREE.Vector3()).toArray()));
      proxy.position.copy(fitBox.getCenter(new THREE.Vector3())); proxy.updateMatrixWorld(true);
      fitCamera(viewer, proxy, 1.1);
      const setGap = () => { const g = +$('#gap').value * 1.4; scene.traverse((o) => { if (o.isMesh && o.userData.upper) o.position.y = o.userData.y0 + g; }); };
      $('#gap').oninput = setGap; setGap();
    } else {
      viewer.camera.near = 0.1; viewer.camera.far = 2000; viewer.camera.updateProjectionMatrix();
      arch = buildArch();
      viewer.set(arch);
      viewer.camera.position.set(0, 20, 95);
      viewer.controls.target.set(0, 0, -24);
      const setGap = () => { const g = +$('#gap').value * 20; arch.userData.teeth.forEach((t) => { const up = Math.floor(t.userData.fdi / 10) <= 2; const h = TEETH[t.userData.key].crownH; t.position.y = up ? g / 2 + h : -g / 2 - h; }); };
      $('#gap').oninput = setGap; setGap();
      el.querySelectorAll('#archToggles input').forEach((i) => (i.onchange = () => arch.userData.teeth.forEach((t) => { const up = Math.floor(t.userData.fdi / 10) <= 2; if ((i.dataset.g === 'upper') === up) t.visible = i.checked; })));
    }
  }

  // ---------- تطبيق الحالة ----------
  function applyState() {
    if (!spec || view !== 'single') return;
    (real ? REAL_LAYERS : SIMPLE_LAYERS).forEach((l) => setPartVisible(spec, l, st.visible[l]));
    setPartOpacity(spec, 'enamel', st.enOp);
  }
  function applyClip() { if (view === 'single') viewer.setClip(st.clipA || null, st.clipV); }
  function applyExplode() {
    if (!spec) return;
    const e = st.explode;
    if (real) {
      const H = spec.userData.H;
      const off = { enamel: 0.55, cementum: -0.3, pdl: -0.55 };
      spec.traverse((o) => {
        if (!o.isMesh || !o.userData.p0) return;
        o.position.copy(o.userData.p0);
        const k = off[o.userData.part];
        if (k) o.position.y += (key[0] === 'U' ? -1 : 1) * k * e * H / (o.parent?.scale?.y || 1);
      });
      return;
    }
    const s = spec.userData.spec;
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

  // تسميات عامة: مركز صندوق كل طبقة ظاهرة
  function updateLabels() {
    if (!st.labels || view !== 'single' || !spec) return;
    const seen = new Set(); const out = [];
    spec.traverse((o) => {
      const p = o.userData?.part;
      if (!o.isMesh || !p || seen.has(p) || !o.visible || !PARTS[p]) return;
      seen.add(p);
      const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
      const sc = viewer.toScreen(c);
      if (!sc.behind) out.push(`<div class="label3d" style="left:${sc.x}px;top:${sc.y}px;transform:translate(-50%,-50%)">${PARTS[p].ar}</div>`);
    });
    labelLayer.innerHTML = out.join('');
  }

  function toothCard(k) {
    const t = TEETH[k];
    return `<div class="info-pop"><h4>${esc(t.ar)}</h4><div class="dim small mono" style="text-align:end">${t.en}</div>
      <div class="small" style="margin-top:6px">الجذور: <b>${t.roots}</b> · القنوات: <b>${esc(t.canals)}</b> · البزوغ: <b>${esc(t.erupt)}</b></div>
      <div class="small muted" style="margin-top:6px">${esc(t.note)}</div></div>`;
  }

  function onPick(obj) {
    if (view === 'arch') {
      if (!obj) return;
      const fdi = obj.userData.fdi; if (!fdi) return;
      const k = fdiToKey(fdi); const t = TEETH[k];
      arch.traverse((o) => { if (o.isMesh && o.userData.fdi) o.material.emissive?.setHex(o.userData.fdi === fdi ? 0x0a5a50 : 0x000000); });
      if (hunt) return answerHunt(fdi, obj);
      // كل سن لها مادة مستقلة لتعمل الإضاءة على سن واحدة
      $('#archInfo').innerHTML = `<div class="card" style="padding:14px">
        <div class="row between"><b style="font-size:1.6rem" class="mono">${fdi}</b><span class="badge blue">Universal ${fdiToUniversal(fdi)}</span></div>
        <h3 style="margin-top:6px">${esc(t.ar)}</h3><div class="small dim mono">${t.en}</div>
        <div class="small" style="margin-top:8px">الجذور ${t.roots} · القنوات ${esc(t.canals)}<br/>البزوغ ${esc(t.erupt)}</div>
        <p class="small muted" style="margin-top:8px">${esc(t.note)}</p>
        <button class="btn sm primary" id="openOne">افتح طبقاتها الداخلية ←</button></div>`;
      $('#openOne').onclick = () => { key = k; el.querySelectorAll('#viewSeg button').forEach((x) => x.classList.toggle('on', x.dataset.v === 'single')); loadSingle(); };
      if (innerWidth < 1100) $('#archInfo').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (quiz) return answerQuiz(obj?.userData.part);
    if (!obj) { pop.innerHTML = toothCard(key); return; }
    const p = PARTS[obj.userData.part];
    if (!p) return;
    pop.innerHTML = `<div class="info-pop"><h4>${p.ar} <span class="dim small mono">${p.en}</span></h4><p class="small" style="margin:0">${esc(p.d)}</p></div>`;
  }

  // ---------- تحدي التشريح (الطبقات) ----------
  function startQuiz() {
    if (view !== 'single') return;
    quiz = { score: 0, round: 0, target: null };
    nextRound();
  }
  function nextRound() {
    const pool = (real ? REAL_LAYERS : SIMPLE_LAYERS).filter((l) => st.visible[l] && l !== 'pdl');
    quiz.target = pool[Math.floor(Math.random() * pool.length)];
    quiz.round++;
    pop.innerHTML = `<div class="info-pop"><h4>🎯 الجولة ${quiz.round}/5</h4><p style="margin:0">انقر على: <b style="color:var(--accent)">${PARTS[quiz.target].ar}</b> <span class="dim small">(${PARTS[quiz.target].en})</span></p><div class="small dim">💡 استخدم المقطع العرضي لرؤية الطبقات الداخلية · النتيجة: ${quiz.score}</div></div>`;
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

  // ---------- اعثر على السن (الفكّان) ----------
  function startHunt() {
    if (view !== 'arch') return;
    hunt = { round: 0, score: 0 };
    nextHunt();
  }
  function nextHunt() {
    const all = [11, 12, 13, 14, 15, 16, 17, 18, 21, 22, 23, 24, 25, 26, 27, 28, 31, 32, 33, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48];
    hunt.target = all[Math.floor(Math.random() * all.length)];
    hunt.round++;
    $('#archInfo').innerHTML = `<div class="card" style="padding:14px"><h4>🎯 الجولة ${hunt.round}/5</h4><p style="margin:0">انقر على السن <b class="mono" style="color:var(--accent);font-size:1.3rem">${hunt.target}</b></p><div class="small dim">${esc(TEETH[fdiToKey(hunt.target)].ar)} · النتيجة ${hunt.score}</div></div>`;
  }
  function answerHunt(fdi) {
    const ok = fdi === hunt.target;
    if (ok) hunt.score++;
    toast(ok ? '✅ صحيح!' : `❌ هذه السن ${fdi}`, ok ? 'ok' : 'err');
    if (hunt.round >= 5) {
      const s = hunt.score; hunt = null;
      $('#archInfo').innerHTML = `<div class="card" style="padding:14px"><h4>انتهى التحدي 🏁</h4><p style="margin:0">نتيجتك ${s}/5</p>${isLogged() && s ? `<div class="small" style="color:var(--accent)">+${s * 4} XP</div>` : ''}</div>`;
      if (isLogged() && s) addXP(s * 4);
    } else setTimeout(nextHunt, 500);
  }

  loadSingle();
  return () => { token++; viewer.dispose(); };
}
