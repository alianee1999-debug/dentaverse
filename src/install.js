// =====================================================================
//  تثبيت التطبيق (PWA): أندرويد/كروم/إيدج مباشرة، وآيفون/آيباد بخطوات مصوّرة
// =====================================================================
import { icon } from './icons.js';
import { tr } from './prefs.js';

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;

const ua = navigator.userAgent;
const isIOS = () => /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isSafari = () => /safari/i.test(ua) && !/crios|fxios|edgios|chrome|android/i.test(ua);

export async function install() {
  if (window.__dvInstall) {
    const e = window.__dvInstall;
    e.prompt();
    const r = await e.userChoice.catch(() => null);
    window.__dvInstall = null;
    if (r?.outcome === 'accepted') document.documentElement.classList.add('is-app');
    return;
  }
  let steps;
  if (isIOS() && !isSafari()) {
    steps = [tr('افتح هذا الرابط في متصفح <b>Safari</b> (التثبيت على آيفون يعمل من Safari فقط).', 'Open this link in <b>Safari</b> (iPhone installs only from Safari).'),
      tr('ثم اتبع الخطوات نفسها: زر المشاركة ← إضافة إلى الشاشة الرئيسية.', 'Then: Share button → Add to Home Screen.')];
  } else if (isIOS()) {
    steps = [tr('اضغط زر <b>المشاركة</b> <span class="ins-ic">⬆︎</span> أسفل الشاشة.', 'Tap the <b>Share</b> button <span class="ins-ic">⬆︎</span> at the bottom.'),
      tr('مرّر للأسفل واختر <b>"إضافة إلى الشاشة الرئيسية"</b> ➕', 'Scroll and choose <b>"Add to Home Screen"</b> ➕'),
      tr('اضغط <b>"إضافة"</b> — ستظهر أيقونة التطبيق على شاشتك.', 'Tap <b>"Add"</b> — the app icon appears on your screen.')];
  } else {
    steps = [tr('افتح قائمة المتصفح <b>⋮</b> أعلى الشاشة.', 'Open the browser menu <b>⋮</b>.'),
      tr('اختر <b>"تثبيت التطبيق"</b> أو <b>"إضافة إلى الشاشة الرئيسية"</b>.', 'Choose <b>"Install app"</b> or <b>"Add to Home screen"</b>.'),
      tr('على الكمبيوتر: اضغط أيقونة التثبيت ⊕ في شريط العنوان.', 'On a computer: click the install icon ⊕ in the address bar.')];
  }
  const d = document.createElement('div');
  d.className = 'modal-bg';
  d.innerHTML = `<div class="card modal pad-lg ins-modal">
    <div class="ins-head"><img src="/icon-192.png" alt=""/><div><b>${tr('ثبّت DentaVerse', 'Install DentaVerse')}</b><small>${tr('يفتح كتطبيق مستقل، أسرع، ويعمل جزئياً دون إنترنت', 'Opens like a real app, faster, partly offline')}</small></div></div>
    <ol class="ins-steps">${steps.map((s) => `<li>${s}</li>`).join('')}</ol>
    <button class="btn primary" style="width:100%">${tr('حسناً', 'Got it')}</button></div>`;
  d.onclick = (e) => { if (e.target === d || e.target.tagName === 'BUTTON') d.remove(); };
  document.body.appendChild(d);
}

// زر جاهز للإضافة في أي مكان
export const installBtn = (cls = 'btn ghost sm', label = true) =>
  `<button class="${cls} inst-btn" data-install title="${tr('ثبّت التطبيق', 'Install app')}">${icon('download', 16)}${label ? ` ${tr('ثبّت التطبيق', 'Install app')}` : ''}</button>`;
