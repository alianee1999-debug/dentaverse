import { isLogged } from '../state.js';
import { CONFIG } from '../config.js';
import { DISEASES } from '../data/diseases.js';
import { icon } from '../icons.js';
import { go } from '../ui.js';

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
      <div class="hero-3d jaw-stage" id="hero3d">
        <div class="jaw-glow"></div>
        <div class="jaw-load" id="poster"><div class="jaw-ring"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19"/><circle id="jawPct" cx="22" cy="22" r="19" pathLength="100"/></svg>${icon('tooth', 22)}</div>
          <span id="jawTxt">جارٍ تحميل الفك ثلاثي الأبعاد…</span>
          <button class="btn sm" id="play3d" hidden>${icon('tooth', 16)} شغّل المجسّم ثلاثي الأبعاد</button></div>
        <div class="jaw-chips"><span class="glass-chip">🦷 32 سناً بترقيم FDI</span><span class="glass-chip">↕ فكّان متحركان</span></div>
        <div class="jaw-floor"></div>
        <a class="hint" href="#/realistic">${matchMedia('(pointer: coarse)').matches ? 'اضغط لفتح الفك التفاعلي' : 'اسحب للتدوير · افتح الفك التفاعلي'} ←</a></div>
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

  // الفك ثلاثي الأبعاد: يبدأ تلقائياً بعد ظهور الصفحة (ملف خفيف ~1.8 ميغابايت)
  // ويتوقف رسمه عندما يخرج من الشاشة. في وضع توفير البيانات يبدأ بضغطة زر فقط.
  const box = el.querySelector('#hero3d');
  let viewer = null, alive = true, io = null;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  async function start3d() {
    const btn = el.querySelector('#play3d'); if (btn) btn.hidden = true;
    const pct = el.querySelector('#jawPct'), txt = el.querySelector('#jawTxt');
    if (txt) txt.hidden = false;
    try {
      const { mountHeroJaw } = await import('../three/heroJaw.js');
      if (!alive) return;
      viewer = await mountHeroJaw(box, { still: reduce, onProgress: (f) => pct?.style.setProperty('stroke-dashoffset', String(100 - f * 100)) });
      if (!alive) { viewer.dispose(); return; }
      box.classList.add('ready');
      setTimeout(() => el.querySelector('#poster')?.remove(), 600);
      if (viewer.mobile) viewer.renderer.domElement.addEventListener('click', () => go('realistic'));
      io = new IntersectionObserver(([e]) => { if (viewer) viewer.paused = !e.isIntersecting; });
      io.observe(box);
    } catch (e) {
      console.error(e);
      if (txt) txt.textContent = 'تعذر تشغيل المجسّم';
      if (btn) btn.hidden = false;
    }
  }
  el.querySelector('#play3d').onclick = start3d;
  const saveData = navigator.connection?.saveData;
  let t = 0;
  if (saveData) { el.querySelector('#jawTxt').hidden = true; el.querySelector('#play3d').hidden = false; }
  else t = setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(start3d, { timeout: 1500 }) : start3d()), 350);
  return () => { alive = false; clearTimeout(t); io?.disconnect(); viewer?.dispose(); };
}
