import { Viewer } from '../three/viewer.js';
import { buildSpecimen } from '../three/tooth.js';
import { isLogged } from '../state.js';
import { CONFIG } from '../config.js';
import { DISEASES } from '../data/diseases.js';

const FEATURES = [
  ['🦷', 'تشريح ثلاثي الأبعاد طبقة بطبقة', 'كل سن من الـ 32 مبنية إجرائياً بطبقاتها الحقيقية: مينا، عاج، لب، ملاط، رباط، لثة وعظم — مع مِشرط افتراضي لمقاطع عرضية حية.'],
  ['🧬', `أطلس ${DISEASES.length}+ مرضاً بالمجسّم`, 'كل مرض لثوي وسني ولبي وتطوري يظهر على سن ثلاثية الأبعاد، مع شريط زمني يُريك تطور المرض من البداية حتى المرحلة النهائية.', true],
  ['🧑‍⚕️', 'المريض الافتراضي (OSCE بالذكاء الاصطناعي)', 'مريض يتكلم ويشتكي بلهجته، تأخذ منه القصة، تطلب الفحوص والأشعة، تضع التشخيص — ثم يقيّمك ممتحن ذكي بالدرجات.', true],
  ['📊', 'مخطط اللثة الذكي', 'أدخل قياسات السبر لست نقاط حول كل سن، ويحسب التطبيق المرحلة والدرجة وفق تصنيف 2017 فوراً مع خريطة حرارية.', true],
  ['✨', 'معلّم ذكي يرى الصور', 'ارفع صورة شعاعية أو سريرية واسأل — يشرح الموجودات والتشخيص التفريقي بالعربية مع المصطلحات.'],
  ['📚', 'محاضرات تتحول لاختبارات', 'الأستاذ يرفع المحاضرة، والذكاء الاصطناعي يولّد منها اختباراً وبطاقات مراجعة وملخصاً للطلبة بنقرة.'],
  ['🃏', 'بطاقات بالتكرار المتباعد', 'خوارزمية SM-2 تجدول المراجعة في اللحظة التي توشك فيها على النسيان.'],
  ['🏆', 'نقاط ومستويات ولوحة صدارة', 'كل حالة تحلها وكل اختبار تنجزه يرفع مستواك من "طالب مبتدئ" حتى "أسطورة DentaVerse".'],
];

export async function render(el) {
  el.innerHTML = `
  <div class="land">
    <nav class="land-nav">
      <div class="brand" style="padding:0"><span class="logo">🦷</span><span>${CONFIG.APP_NAME}<small>${CONFIG.COLLEGE_NAME}</small></span></div>
      <div class="row">
        <button class="btn" id="installBtn">📲 ثبّت التطبيق</button>
        <a class="btn ghost" href="#/atlas">الأطلس</a>
        ${isLogged() ? '<a class="btn primary" href="#/dashboard">لوحتي ←</a>' : '<a class="btn ghost" href="#/login">دخول</a><a class="btn primary" href="#/register">إنشاء حساب</a>'}
      </div>
    </nav>
    <section class="hero">
      <div>
        <div class="pill">✨ <b>جديد</b> مريض افتراضي يتكلم + أطلس أمراض ثلاثي الأبعاد</div>
        <h1>كلية طب الأسنان<br/><span class="grad">في عالم ثلاثي الأبعاد</span></h1>
        <p class="lead">منصة تعليمية متكاملة للطلبة والأساتذة: محاضرات، تشريح تفاعلي، أطلس لكل أمراض الأسنان واللثة، وذكاء اصطناعي يدرّبك كما لو كنت في العيادة.</p>
        <div class="row" style="margin-top:24px">
          <a class="btn primary lg" href="#/${isLogged() ? 'dashboard' : 'register'}">ابدأ الآن مجاناً</a>
          <a class="btn lg" href="#/anatomy">🦷 جرّب المختبر ثلاثي الأبعاد</a>
        </div>
        <div class="row muted small" style="margin-top:26px;gap:22px">
          <span>🦷 32 سناً تشريحياً</span><span>🧬 ${DISEASES.length} حالة مرضية</span><span>🤖 Claude AI</span>
        </div>
      </div>
      <div class="hero-3d" id="hero3d"><div class="hint">اسحب للتدوير · انقر على أي طبقة</div></div>
    </section>
    <section class="features">
      <h2 style="text-align:center;font-size:1.8rem">أفكار لم تُطرق من قبل في تعليم طب الأسنان</h2>
      <p class="muted" style="text-align:center;margin-bottom:30px">كل ميزة صُممت لتحويل المعرفة النظرية إلى مهارة سريرية</p>
      <div class="grid auto">
        ${FEATURES.map(([i, t, d, n]) => `<div class="card feat ${n ? 'new' : ''}"><div class="fi">${i}</div><h3>${t}</h3><p class="muted small">${d}</p></div>`).join('')}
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
    d.innerHTML = `<div class="card modal pad-lg" style="text-align:center"><div style="font-size:42px">📲</div><p>${msg}</p><button class="btn primary">حسناً</button></div>`;
    d.onclick = (e) => { if (e.target === d || e.target.tagName === 'BUTTON') d.remove(); };
    document.body.appendChild(d);
  }

  const box = el.querySelector('#hero3d');
  let viewer = null;
  // نؤخر المجسّم قليلاً حتى تظهر الصفحة أولاً، ولا نسمح لفشله بتعطيلها
  const t = setTimeout(() => {
    try {
      viewer = new Viewer(box, { autoRotate: true, distance: 42 });
      viewer.controls.enableZoom = false;
      viewer.controls.enabled = !viewer.mobile; // على الهاتف: لا نحجز التمرير
      if (viewer.mobile) viewer.renderer.domElement.style.touchAction = 'pan-y';
      const spec = buildSpecimen('L6', { caries: 3, pulp: 'hyperemic' });
      viewer.set(spec);
      viewer.setClip('z', 0.05);
      viewer.frame(spec, 1.25);
    } catch (e) {
      console.error(e);
      box.innerHTML = '<div style="display:grid;place-items:center;height:100%;font-size:120px">🦷</div>';
    }
  }, 300);
  return () => { clearTimeout(t); viewer?.dispose(); };
}
