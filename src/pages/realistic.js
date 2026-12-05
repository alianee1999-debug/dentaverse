// معرض المجسّمات الواقعية — عينات أسنان حقيقية (مسح ضوئي / micro-CT) معروضة عبر Sketchfab
// العرض المضمّن يُظهر اسم صاحب المجسّم ورخصته تلقائياً.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { esc, toast } from '../ui.js';
import { icon } from '../icons.js';
import { Viewer } from '../three/viewer.js';
import { TEETH, fdiToKey, fdiToUniversal } from '../data/teeth.js';
import { addXP, isLogged } from '../state.js';

export const REAL_MODELS = [
  { uid: 'local-teeth', local: '/models/human_teeth.glb', tris: '15.6k', heavy: false, cat: 'anatomy', ar: 'الفكّان الواقعيان — تفاعلي', en: 'Human Teeth (interactive, hosted)', by: 'Alexander Antipov · CC BY 4.0',
    d: 'نسخة مُحسّنة مستضافة داخل التطبيق: تفتح فوراً، وكل سن من الـ 32 قابلة للنقر بترقيم FDI. جرّب تحدي "اعثر على السن".' },
  { uid: 'cd766135210449ad87110dbeefa93af0', tris: '789k', heavy: true, cat: 'anatomy', ar: 'الرحى الثانية العلوية اليسرى (micro-CT)', en: 'Upper left second molar', by: 'Queen Mary University of London',
    d: 'سن حقيقية مقلوعة ممسوحة بالأشعة المقطعية الدقيقة في معهد طب الأسنان بجامعة كوين ماري. لاحظ الجذور الثلاثة وشكل الحدبات.' },
  { uid: 'daa374b3d2bd4a8ab18336267816b1df', tris: '1.8M', heavy: true, cat: 'anatomy', ar: 'رحى لبنية (micro-CT)', en: 'Human deciduous molar', by: 'micro-CT scan',
    d: 'رحى مؤقتة بدأ امتصاص جذورها تمهيداً لبزوغ السن الدائمة — مثال حي على الامتصاص الفيزيولوجي.' },
  { uid: 'b4310c8a094d4f1584b249f234bdfce2', tris: '1.7M', heavy: true, cat: 'pathology', disease: 'dens-invaginatus', ar: 'السن ضمن السن', en: 'Dens Invaginatus', by: 'micro-CT scan',
    d: 'عينة حقيقية يظهر فيها انغلاف المينا عميقاً داخل التاج، مع مقطع محوري وإعادة بناء حجمية.' },
  { uid: '842ccabc17cc4969b07809fc3a032d8c', tris: '5.2M', heavy: true, cat: 'pathology', disease: 'hypoplasia', ar: 'عيوب تكوّن المينا', en: 'Enamel Defects', by: 'micro-CT scan',
    d: 'سن ممسوحة بجهاز Bruker Skyscan 1172 تظهر فيها عيوب مينائية تكوّنت أثناء تطور التاج.' },
  { uid: '01478529f99646e4b7aafb827641fd38', tris: '—', heavy: true, cat: 'pathology', ar: 'الامتصاص داخل التاج قبل البزوغ', en: 'Pre-eruptive Intracoronal Resorption', by: 'micro-CT scan',
    d: 'تجاويف امتصاص داخل التاج. أُخفي الحد المينائي العاجي لتظهر التجاويف بوضوح.' },
];

// العينات الثقيلة لا تبدأ تلقائياً: تظهر صورتها فوراً ولا تُحمَّل إلا عند الضغط
export const embedUrl = (uid, auto = true) =>
  `https://sketchfab.com/models/${uid}/embed?autostart=${auto ? 1 : 0}&max_texture_size=1024&ui_theme=dark&ui_infos=1&ui_inspector=0&ui_settings=0&ui_vr=0&ui_ar=0&ui_help=0&ui_annotations=1&dnt=1&preload=1&transparent=0`;

export function embedHtml(m, h = '62vh') {
  return `${m.heavy ? `<div class="notice info small" style="margin-bottom:8px">🔬 عينة micro-CT عالية الدقة (${m.tris} مثلث): اضغط زر التشغيل ▶ داخل العارض لتحميلها — قد تستغرق 20–60 ثانية على الهاتف.</div>` : ''}
  <div class="real-frame" style="height:${h}">
    <div class="real-loading"><span class="spinner"></span><span>جارٍ فتح العارض…</span></div>
    <iframe title="${esc(m.en)}" src="${embedUrl(m.uid, !m.heavy)}" allow="autoplay; fullscreen; xr-spatial-tracking" allowfullscreen loading="lazy"></iframe>
  </div>
  <p class="small dim" style="margin:8px 2px 0">المجسّم: <b>${esc(m.en)}</b> — ${esc(m.by)} · عبر <a href="https://sketchfab.com/3d-models/${m.uid}" target="_blank" rel="noopener">Sketchfab</a> (الرخصة واسم المؤلف ظاهران داخل العارض).</p>`;
}

export async function render(el, { params }) {
  let current = REAL_MODELS.find((m) => m.uid === params[0]) || REAL_MODELS[0];
  let cat = 'all';
  el.innerHTML = `
  <div class="page-head">
    <div><h1>المجسّمات الواقعية</h1><p>عينات أسنان بشرية حقيقية ممسوحة ضوئياً وبالأشعة المقطعية الدقيقة (micro-CT). دوّر بإصبعك وكبّر بإصبعين.</p></div>
    <a class="btn sm" href="#/anatomy">${icon('tooth', 16)} النموذج التفاعلي بالطبقات</a>
  </div>
  <div class="real-layout">
    <div>
      <div id="viewer"></div>
      <div class="card" id="info" style="margin-top:12px"></div>
    </div>
    <div>
      <div class="seg" id="cats" style="margin-bottom:10px;display:flex">
        <button data-c="all" class="on" style="flex:1">الكل</button><button data-c="anatomy" style="flex:1">تشريح</button><button data-c="pathology" style="flex:1">حالات مرضية</button>
      </div>
      <div id="list" class="real-list"></div>
    </div>
  </div>`;

  let local = null;
  const show = () => {
    local?.dispose(); local = null;
    if (current.local) { local = mountLocal(el.querySelector('#viewer'), current); }
    else {
      el.querySelector('#viewer').innerHTML = embedHtml(current);
      const fr = el.querySelector('iframe');
      fr.addEventListener('load', () => el.querySelector('.real-loading')?.remove());
    }
    el.querySelector('#info').innerHTML = `<h3 style="margin:0 0 4px">${esc(current.ar)}</h3><div class="mono small dim" style="direction:ltr;text-align:right">${esc(current.en)}</div>
      <p class="small muted" style="margin:8px 0 0">${esc(current.d)}</p>
      ${current.disease ? `<a class="btn sm" style="margin-top:10px" href="#/disease/${current.disease}">${icon('layers', 16)} اقرأ عن هذه الحالة في الأطلس</a>` : ''}`;
    drawList();
    window.history.replaceState(null, '', `#/realistic/${current.uid}`);
  };
  const drawList = () => {
    el.querySelector('#list').innerHTML = REAL_MODELS.filter((m) => cat === 'all' || m.cat === cat).map((m) => `
      <button class="real-item ${m.uid === current.uid ? 'on' : ''}" data-u="${m.uid}">
        <span class="ph">${icon(m.cat === 'pathology' ? 'layers' : 'tooth', 22)}</span>
        <span><b>${esc(m.ar)}</b><small>${esc(m.en)}</small></span>
        <span class="badge ${m.heavy ? 'warn' : 'ok'}">${m.heavy ? 'ثقيل' : 'سريع ⚡'}</span>
      </button>`).join('');
    el.querySelectorAll('.real-item').forEach((b) => b.onclick = () => { current = REAL_MODELS.find((m) => m.uid === b.dataset.u); show(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  };
  el.querySelectorAll('#cats button').forEach((b) => b.onclick = () => { cat = b.dataset.c; el.querySelectorAll('#cats button').forEach((x) => x.classList.toggle('on', x === b)); drawList(); });
  show();
  return () => local?.dispose();
}

// =====================================================================
//  العارض المحلي: يحمّل GLB المستضاف ويجعل كل سن قابلة للنقر
// =====================================================================
function mountLocal(box, m) {
  box.innerHTML = `
    <div class="viewer real-local" style="height:62vh">
      <div class="real-loading" id="ld"><span class="spinner"></span><span id="ldt">جارٍ تحميل المجسّم الواقعي…</span></div>
      <div class="overlay">
        <button class="chip" id="jaw">↕ افتح الفكّين</button>
        <button class="chip" id="gum">اللثة</button>
        <button class="chip" id="hunt">🎯 اعثر على السن</button>
      </div>
      <div id="pop"></div>
    </div>
    <p class="small dim" style="margin:8px 2px 0">المجسّم: "Human teeth" — Alexander Antipov، برخصة <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> · <a href="https://sketchfab.com/3d-models/human-teeth-c4c569f0e08948e2a572007a7a5726f2" target="_blank" rel="noopener">المصدر</a> · عدّلته DentaVerse (فصل الأسنان وترقيمها).</p>`;
  const vbox = box.querySelector('.viewer'), pop = box.querySelector('#pop');
  const teeth = [];
  let gums = null, upperOpen = 0, hunt = null, selected = null;
  const viewer = new Viewer(vbox, { distance: 14, onPick });
  viewer.controls.minDistance = 4; viewer.controls.maxDistance = 40;

  new GLTFLoader().load(m.local, (gltf) => {
    const root = gltf.scene;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const fdi = o.parent?.userData?.fdi ?? o.userData?.fdi ?? +(o.name.match(/T(\d\d)/)?.[1] || 0);
      if (/^T\d\d/.test(o.name) || fdi) {
        o.material = o.material.clone();
        o.userData = { part: 'tooth', fdi: fdi || +o.name.slice(1, 3) };
        teeth.push(o);
      } else { o.userData = { part: 'gums' }; gums = o; }
    });
    viewer.set(root);
    viewer.camera.position.set(0, 3, 13);
    const c = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3());
    viewer.controls.target.copy(c);
    viewer.camera.position.add(c);
    box.querySelector('#ld')?.remove();
    pop.innerHTML = `<div class="info-pop"><h4>انقر على أي سن</h4><p class="small" style="margin:0">لمعرفة اسمها ورقمها، وعدد جذورها وقنواتها، وعمر بزوغها.</p></div>`;
  }, (e) => { if (e.total) box.querySelector('#ldt').textContent = `جارٍ التحميل… ${Math.round((e.loaded / e.total) * 100)}%`; },
  () => { box.querySelector('#ldt').textContent = 'تعذر تحميل المجسّم. تأكد من رفع الملف models/human_teeth.glb'; });

  const isUpper = (fdi) => Math.floor(fdi / 10) <= 2;
  box.querySelector('#jaw').onclick = (e) => {
    upperOpen = upperOpen ? 0 : 1.6;
    teeth.forEach((t) => { if (isUpper(t.userData.fdi)) t.position.y = upperOpen; });
    e.currentTarget.classList.toggle('on', !!upperOpen);
  };
  box.querySelector('#gum').onclick = (e) => {
    if (!gums) return;
    const tr = gums.material.opacity === 1 || !gums.material.transparent;
    gums.material.transparent = tr; gums.material.opacity = tr ? 0.25 : 1; gums.material.depthWrite = !tr; gums.material.needsUpdate = true;
    e.currentTarget.classList.toggle('on', tr);
  };
  box.querySelector('#hunt').onclick = () => {
    const pool = teeth.map((t) => t.userData.fdi);
    hunt = { round: 0, score: 0 };
    next();
  };
  function next() {
    const pool = teeth.map((t) => t.userData.fdi);
    hunt.target = pool[Math.floor(Math.random() * pool.length)];
    hunt.round++;
    pop.innerHTML = `<div class="info-pop"><h4>🎯 الجولة ${hunt.round}/5</h4><p style="margin:0">انقر على السن رقم <b class="mono" style="color:var(--accent);font-size:1.2rem">${hunt.target}</b> (FDI)</p><div class="small dim">${esc(TEETH[fdiToKey(hunt.target)].ar)} · النتيجة ${hunt.score}</div></div>`;
  }
  function highlight(mesh, color) {
    teeth.forEach((t) => t.material.emissive?.setHex(0x000000));
    if (mesh) mesh.material.emissive?.setHex(color);
  }
  function onPick(obj) {
    if (!obj || obj.userData.part !== 'tooth') return;
    const fdi = obj.userData.fdi;
    if (hunt) {
      const ok = fdi === hunt.target;
      if (ok) hunt.score++;
      highlight(obj, ok ? 0x0f7a4a : 0x7a1020);
      toast(ok ? '✅ صحيح!' : `❌ هذه السن ${fdi}`, ok ? 'ok' : 'err');
      if (hunt.round >= 5) {
        const s = hunt.score; hunt = null;
        pop.innerHTML = `<div class="info-pop"><h4>انتهى التحدي 🏁</h4><p style="margin:0">نتيجتك ${s}/5</p>${isLogged() && s ? `<div class="small" style="color:var(--accent)">+${s * 4} XP</div>` : ''}</div>`;
        if (isLogged() && s) addXP(s * 4);
      } else setTimeout(next, 600);
      return;
    }
    selected = obj; highlight(obj, 0x0a5a50);
    const t = TEETH[fdiToKey(fdi)];
    pop.innerHTML = `<div class="info-pop">
      <div class="row between"><b class="mono" style="font-size:1.5rem">${fdi}</b><span class="badge blue">Universal ${fdiToUniversal(fdi)}</span></div>
      <h4 style="margin:4px 0 0">${esc(t.ar)}</h4><div class="small dim mono" style="direction:ltr;text-align:right">${t.en}</div>
      <div class="small" style="margin-top:6px">الجذور <b>${t.roots}</b> · القنوات <b>${esc(t.canals)}</b> · البزوغ <b>${esc(t.erupt)}</b></div>
      <p class="small muted" style="margin:6px 0 8px">${esc(t.note)}</p>
      <a class="btn sm primary" href="#/anatomy?t=${fdiToKey(fdi)}">شاهد طبقاتها الداخلية ←</a></div>`;
  }
  return { dispose: () => viewer.dispose() };
}
