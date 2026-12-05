// معرض المجسّمات الواقعية — عينات أسنان حقيقية (مسح ضوئي / micro-CT) معروضة عبر Sketchfab
// العرض المضمّن يُظهر اسم صاحب المجسّم ورخصته تلقائياً.
import { esc } from '../ui.js';
import { icon } from '../icons.js';

export const REAL_MODELS = [
  { uid: 'c4c569f0e08948e2a572007a7a5726f2', cat: 'anatomy', ar: 'طقم الأسنان البشري الكامل', en: 'Human Teeth — full dentition', by: 'Alexander Antipov',
    d: 'الفكّان العلوي والسفلي بكل الأسنان الدائمة بألوان وملمس واقعي. مناسب لدراسة الشكل الخارجي والإطباق وترقيم الأسنان.' },
  { uid: 'cd766135210449ad87110dbeefa93af0', cat: 'anatomy', ar: 'الرحى الثانية العلوية اليسرى (micro-CT)', en: 'Upper left second molar', by: 'Queen Mary University of London',
    d: 'سن حقيقية مقلوعة ممسوحة بالأشعة المقطعية الدقيقة في معهد طب الأسنان بجامعة كوين ماري. لاحظ الجذور الثلاثة وشكل الحدبات.' },
  { uid: 'daa374b3d2bd4a8ab18336267816b1df', cat: 'anatomy', ar: 'رحى لبنية (micro-CT)', en: 'Human deciduous molar', by: 'micro-CT scan',
    d: 'رحى مؤقتة بدأ امتصاص جذورها تمهيداً لبزوغ السن الدائمة — مثال حي على الامتصاص الفيزيولوجي.' },
  { uid: 'b4310c8a094d4f1584b249f234bdfce2', cat: 'pathology', disease: 'dens-invaginatus', ar: 'السن ضمن السن', en: 'Dens Invaginatus', by: 'micro-CT scan',
    d: 'عينة حقيقية يظهر فيها انغلاف المينا عميقاً داخل التاج، مع مقطع محوري وإعادة بناء حجمية.' },
  { uid: '842ccabc17cc4969b07809fc3a032d8c', cat: 'pathology', disease: 'hypoplasia', ar: 'عيوب تكوّن المينا', en: 'Enamel Defects', by: 'micro-CT scan',
    d: 'سن ممسوحة بجهاز Bruker Skyscan 1172 تظهر فيها عيوب مينائية تكوّنت أثناء تطور التاج.' },
  { uid: '01478529f99646e4b7aafb827641fd38', cat: 'pathology', ar: 'الامتصاص داخل التاج قبل البزوغ', en: 'Pre-eruptive Intracoronal Resorption', by: 'micro-CT scan',
    d: 'تجاويف امتصاص داخل التاج. أُخفي الحد المينائي العاجي لتظهر التجاويف بوضوح.' },
];

export const embedUrl = (uid) =>
  `https://sketchfab.com/models/${uid}/embed?autostart=1&ui_theme=dark&ui_infos=1&ui_inspector=0&ui_settings=0&ui_vr=0&ui_ar=0&ui_help=0&ui_annotations=1&dnt=1&preload=1&transparent=0`;

export function embedHtml(m, h = '62vh') {
  return `<div class="real-frame" style="height:${h}">
    <div class="real-loading"><span class="spinner"></span><span>يُحمَّل المجسّم الحقيقي… قد يستغرق لحظات حسب سرعة الإنترنت</span></div>
    <iframe title="${esc(m.en)}" src="${embedUrl(m.uid)}" allow="autoplay; fullscreen; xr-spatial-tracking" allowfullscreen loading="lazy"></iframe>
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

  const show = () => {
    el.querySelector('#viewer').innerHTML = embedHtml(current);
    const fr = el.querySelector('iframe');
    fr.addEventListener('load', () => el.querySelector('.real-loading')?.remove());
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
        <span class="badge ${m.cat === 'pathology' ? 'warn' : 'acc'}">${m.cat === 'pathology' ? 'مرضي' : 'تشريح'}</span>
      </button>`).join('');
    el.querySelectorAll('.real-item').forEach((b) => b.onclick = () => { current = REAL_MODELS.find((m) => m.uid === b.dataset.u); show(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  };
  el.querySelectorAll('#cats button').forEach((b) => b.onclick = () => { cat = b.dataset.c; el.querySelectorAll('#cats button').forEach((x) => x.classList.toggle('on', x === b)); drawList(); });
  show();
}
