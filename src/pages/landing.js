import { isLogged } from '../state.js';
import { CONFIG } from '../config.js';
import { DISEASES } from '../data/diseases.js';
import { icon } from '../icons.js';

const FEATURES = [
  ['tooth', 'تشريح ثلاثي الأبعاد طبقة بطبقة', 'كل سن من الـ 32 بطبقاتها الحقيقية: مينا، عاج، لب، ملاط، رباط، لثة وعظم — مع مِشرط افتراضي لمقاطع عرضية حية.', 'anatomy'],
  ['layers', `أطلس ${DISEASES.length} مرضاً بالمجسّم`, 'كل مرض لثوي وسني ولبي وتطوري على سن ثلاثية الأبعاد، مع شريط زمني يُريك تطور المرض من بدايته حتى نهايته.', 'atlas', true],
  ['steth', 'المريض الافتراضي (OSCE)', 'مريض يتكلم ويشتكي بلهجته، تأخذ منه القصة وتطلب الفحوص والأشعة، ثم يقيّمك ممتحن ذكي بالدرجات.', 'patient', true],
  ['chart', 'مخطط اللثة الذكي', 'أدخل قياسات السبر، فيحسب التطبيق المرحلة والدرجة وفق تصنيف 2017 فوراً مع خريطة حرارية.', 'perio', true],
  ['sparkles', 'معلّم ذكي يرى الصور', 'ارفع صورة شعاعية أو سريرية واسأل — يشرح الموجودات والتشخيص التفريقي بالعربية.', 'tutor'],
  ['book', 'محاضرات تتحول لاختبارات', 'الأستاذ يرفع المحاضرة، والذكاء الاصطناعي يولّد منها اختباراً وبطاقات وملخصاً بنقرة.', 'lectures'],
  ['cards', 'تكرار متباعد ذكي', 'خوارزمية SM-2 تجدول مراجعتك في اللحظة التي توشك فيها على النسيان.', 'flashcards'],
  ['trophy', 'نقاط ومستويات وصدارة', 'كل حالة تحلها وكل اختبار تنجزه يرفع مستواك حتى "أسطورة DentaVerse".', 'dashboard'],
];

export async function render(el) {
  el.innerHTML = `
  <div class="land">
    <nav class="land-nav">
      <a class="brand" href="#/" style="padding:0"><img class="logo-img" src="/icon-192.png" alt=""/><span>${CONFIG.APP_NAME}<small>${CONFIG.COLLEGE_NAME}</small></span></a>
      <div class="row nav-actions">
        <button class="icon-btn" data-settings title="المظهر واللغة">${icon('palette', 19)}</button>
        <button class="icon-btn" id="installBtn" title="ثبّت التطبيق">${icon('download', 19)}</button>
        <a class="btn ghost hide-sm" href="#/atlas">الأطلس</a>
        ${isLogged() ? `<a class="btn primary sm" href="#/dashboard">لوحتي</a>` : `<a class="btn ghost sm hide-sm" href="#/login">دخول</a><a class="btn primary sm" href="#/register">إنشاء حساب</a>`}
      </div>
    </nav>
    <section class="hero">
      <div class="hero-text">
        <div class="pill"><span class="dot"></span> مريض افتراضي يتكلم + أطلس ثلاثي الأبعاد</div>
        <h1>كلية طب الأسنان<br/><span class="grad">في عالم ثلاثي الأبعاد</span></h1>
        <p class="lead">محاضرات، تشريح تفاعلي، أطلس لكل أمراض الأسنان واللثة، وذكاء اصطناعي يدرّبك كما لو كنت في العيادة.</p>
        <div class="cta">
          <a class="btn primary lg" href="#/${isLogged() ? 'dashboard' : 'register'}">${isLogged() ? 'ادخل إلى لوحتك' : 'ابدأ مجاناً'} ${icon('arrow', 18)}</a>
          <a class="btn lg" href="#/anatomy">${icon('tooth', 18)} المختبر ثلاثي الأبعاد</a>
        </div>
        <div class="stats">
          <div><b>32</b><span>سناً تشريحياً</span></div>
          <div><b>${DISEASES.length}</b><span>حالة مرضية</span></div>
          <div><b>AI</b><span>Gemini · Groq</span></div>
        </div>
      </div>
      <div class="hero-3d" id="hero3d">
        <div class="hero-poster" id="poster"><img src="/icon-512.png" alt=""/>
          <button class="btn" id="play3d">${icon('tooth', 18)} شغّل المجسّم ثلاثي الأبعاد</button></div>
        <div class="hint">اسحب للتدوير</div></div>
    </section>
    <section class="features">
      <div class="sec-head"><span class="eyebrow">الميزات</span><h2>أفكار لم تُطرق من قبل في تعليم طب الأسنان</h2></div>
      <div class="feat-grid">
        ${FEATURES.map(([i, t, d, r, n]) => `<a class="feat" href="#/${r}"><div class="fi">${icon(i, 22)}</div><div><h3>${t}${n ? ' <span class="new">جديد</span>' : ''}</h3><p>${d}</p></div></a>`).join('')}
      </div>
    </section>
    <footer class="footer">© ${new Date().getFullYear()} ${CONFIG.APP_NAME} · ${CONFIG.COLLEGE_NAME} · للأغراض التعليمية</footer>
  </div>`;

  // زر التثبيت: أندرويد/كروم/إيدج يدعمون التثبيت المباشر، وآيفون عبر زر المشاركة
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ib = el.querySelector('#installBtn');
  if (standalone) ib.remove();
  else ib.onclick = async () => {
    if (window.__dvInstall) { window.__dvInstall.prompt(); await window.__dvInstall.userChoice; window.__dvInstall = null; return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    alertBox(ios
      ? 'على آيفون: افتح الموقع في Safari ← اضغط زر المشاركة ⬆️ ← "إضافة إلى الشاشة الرئيسية".'
      : 'من قائمة المتصفح (⋮) اختر "تثبيت التطبيق" أو "إضافة إلى الشاشة الرئيسية". على الكمبيوتر: أيقونة التثبيت ⊕ في شريط العنوان.');
  };
  function alertBox(msg) {
    const d = document.createElement('div'); d.className = 'modal-bg';
    d.innerHTML = `<div class="card modal pad-lg" style="text-align:center"><div style="color:var(--accent)">${icon('download', 40)}</div><p>${msg}</p><button class="btn primary">حسناً</button></div>`;
    d.onclick = (e) => { if (e.target === d || e.target.tagName === 'BUTTON') d.remove(); };
    document.body.appendChild(d);
  }

  // المجسّم ثلاثي الأبعاد ثقيل: لا نحمّل مكتبته إلا عند الحاجة
  // على الكمبيوتر يبدأ تلقائياً بعد ظهور الصفحة، وعلى الهاتف بضغطة زر فقط
  const box = el.querySelector('#hero3d');
  let viewer = null, alive = true;
  async function start3d() {
    const btn = el.querySelector('#play3d');
    if (btn) btn.innerHTML = '<span class="spinner"></span>';
    try {
      const [{ Viewer }, { buildSpecimen }] = await Promise.all([import('../three/viewer.js'), import('../three/tooth.js')]);
      if (!alive) return;
      el.querySelector('#poster')?.remove();
      viewer = new Viewer(box, { autoRotate: true, distance: 42 });
      viewer.controls.enableZoom = false;
      if (viewer.mobile) viewer.renderer.domElement.style.touchAction = 'pan-y';
      viewer.controls.enabled = !viewer.mobile;
      const spec = buildSpecimen('L6', { caries: 3, pulp: 'hyperemic' });
      viewer.set(spec);
      viewer.setClip('z', 0.05);
      viewer.frame(spec, 1.25);
    } catch (e) {
      console.error(e);
      if (btn) btn.textContent = 'تعذر تشغيل المجسّم';
    }
  }
  el.querySelector('#play3d').onclick = start3d;
  const phone = matchMedia('(pointer: coarse)').matches || innerWidth < 900;
  const t = phone ? 0 : setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(start3d) : start3d()), 1200);
  return () => { alive = false; clearTimeout(t); viewer?.dispose(); };
}
