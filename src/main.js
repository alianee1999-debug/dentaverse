import { sb, configured } from './supabase.js';
import { state, loadSession, loadProfile, isLogged, isTeacher, isAdmin, role, level } from './state.js';
import { esc, toast, go } from './ui.js';
import { CONFIG } from './config.js';
import { icon } from './icons.js';
import { applyPrefs, startTranslator, openSettings, translateNow, isEn } from './prefs.js';
import { loadEnContent } from './i18n/content.js';
import { install, installBtn } from './install.js';

// تحميل الصفحات عند الطلب (Code splitting طبيعي عبر ES modules)
const routes = {
  '':          { load: () => import('./pages/landing.js'), bare: true },
  login:       { load: () => import('./pages/auth.js'), bare: true, mode: 'login' },
  register:    { load: () => import('./pages/auth.js'), bare: true, mode: 'register' },
  dashboard:   { load: () => import('./pages/dashboard.js'), auth: true },
  lectures:    { load: () => import('./pages/lectures.js'), auth: true },
  lecture:     { load: () => import('./pages/lecture.js'), auth: true },
  quiz:        { load: () => import('./pages/quiz.js'), auth: true },
  prof:        { load: () => import('./pages/prof.js'), auth: true },
  teacher:     { load: () => import('./pages/teacher.js'), auth: true, guard: isTeacher },
  admin:       { load: () => import('./pages/admin.js'), auth: true, guard: isAdmin },
  anatomy:     { load: () => import('./pages/anatomy.js') },
  realistic:   { load: () => import('./pages/realistic.js') },
  atlas:       { load: () => import('./pages/atlas.js') },
  disease:     { load: () => import('./pages/diseaseView.js') },
  perio:       { load: () => import('./pages/perio.js') },
  patient:     { load: () => import('./pages/patient.js'), auth: true },
  tutor:       { load: () => import('./pages/tutor.js'), auth: true },
  flashcards:  { load: () => import('./pages/flashcards.js'), auth: true },
  qbank:       { load: () => import('./pages/qbank.js') },
  sci:         { load: () => import('./pages/sciences.js') },
  decks:       { load: () => import('./pages/decks.js') },
  live:        { load: () => import('./pages/live.js'), auth: true },
};

const NAV = [
  { sec: 'الرئيسية' },
  { r: 'dashboard', ic: 'home', t: 'لوحتي', auth: true },
  { r: 'lectures', ic: 'book', t: 'المحاضرات', auth: true },
  { r: 'live', ic: 'live', t: 'الامتحان المباشر', tag: 'LIVE', auth: true },
  { sec: 'المختبر الافتراضي' },
  { r: 'anatomy', ic: 'tooth', t: 'التشريح ثلاثي الأبعاد', tag: '3D' },
  { r: 'realistic', ic: 'cube', t: 'المجسّمات الواقعية', tag: 'جديد' },
  { r: 'atlas', ic: 'layers', t: 'أطلس الأمراض', tag: '3D' },
  { r: 'perio', ic: 'chart', t: 'مخطط اللثة الذكي' },
  { r: 'qbank', ic: 'quiz', t: 'بنك الأسئلة والحالات', tag: 'جديد' },
  { r: 'sci', ic: 'cap', t: 'المواد الأساسية', tag: 'جديد' },
  { r: 'decks', ic: 'cards', t: 'بطاقات المراجعة الجاهزة', tag: 'جديد' },
  { sec: 'الذكاء الاصطناعي' },
  { r: 'patient', ic: 'steth', t: 'المريض الافتراضي', tag: 'AI', auth: true },
  { r: 'tutor', ic: 'sparkles', t: 'المعلّم الذكي', tag: 'AI', auth: true },
  { r: 'flashcards', ic: 'cards', t: 'البطاقات الذكية', auth: true },
  { sec: 'الإدارة', guard: isTeacher },
  { r: 'teacher', ic: 'cap', t: 'لوحة الأستاذ', guard: isTeacher },
  { r: 'admin', ic: 'shield', t: 'لوحة الأدمن', guard: isAdmin },
];

// الشريط السفلي على الهاتف (مثل التطبيقات الأصلية)
const TABS = [
  { r: 'dashboard', ic: 'home', t: 'الرئيسية', auth: true, alt: { r: '', t: 'الرئيسية' } },
  { r: 'lectures', ic: 'book', t: 'المحاضرات', auth: true, alt: { r: 'perio', ic: 'chart', t: 'اللثة' } },
  { r: 'anatomy', ic: 'tooth', t: 'التشريح' },
  { r: 'atlas', ic: 'layers', t: 'الأطلس' },
];

// تسجيل الخروج: يمسح بيانات الجلسة الشخصية من هذا الجهاز (مهم في أجهزة المختبر المشتركة)
async function signOut() {
  try { await sb?.auth.signOut(); } catch { /* غير متصل */ }
  try { sessionStorage.clear(); ['dv_wrong', 'dv_qb_stats', 'dv_seen'].forEach((k) => localStorage.removeItem(k)); } catch { /* */ }
  state.session = null; state.profile = null; go('');
}

let cleanup = null;
const app = document.getElementById('app');

// ---- تحميل مسبق للصفحات: الانتقال يصبح فورياً ----
const prefetched = new Set();
function prefetch(name) {
  const r = routes[name];
  if (!r || prefetched.has(name)) return;
  prefetched.add(name);
  r.load().catch(() => prefetched.delete(name));
}
// عند لمس أي رابط داخلي نبدأ تحميل صفحته قبل رفع الإصبع
['pointerdown', 'mouseover', 'touchstart'].forEach((ev) => document.addEventListener(ev, (e) => {
  const a = e.target.closest?.('a[href^="#/"]');
  if (a) prefetch(a.getAttribute('href').slice(2).split(/[/?]/)[0]);
}, { passive: true, capture: true }));
const idle = (fn) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 1500));

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = h.split('?');
  const [name, ...rest] = path.split('/');
  return { name: name || '', params: rest, query: Object.fromEntries(new URLSearchParams(query)) };
}

function shell(active) {
  const p = state.profile;
  const navHtml = NAV.filter((n) => (!n.auth || isLogged()) && (!n.guard || n.guard())).map((n) =>
    n.sec ? `<div class="nav-sec">${n.sec}</div>` :
    `<a href="#/${n.r}" class="${active === n.r ? 'active' : ''}"><span class="ic">${icon(n.ic, 19)}</span>${n.t}${n.tag ? `<span class="tag">${n.tag}</span>` : ''}</a>`
  ).join('');
  const lv = level(p?.xp || 0);
  const roleName = { student: 'طالب', teacher: 'أستاذ', admin: 'أدمن' }[role()] || 'زائر';
  return `
  <div class="shell">
    <aside class="side" id="side">
      <a class="brand" href="#/"><img class="logo-img" src="/icon-192.png" alt=""/><span>${CONFIG.APP_NAME}<small>${esc(CONFIG.COLLEGE_NAME)}</small></span></a>
      <nav class="nav">${navHtml}</nav>
      <div class="side-foot">
        ${installBtn('btn primary sm side-inst')}
        ${isLogged() && p ? `
          <div class="me"><div class="avatar">${esc((p.full_name || '?').trim()[0] || '?')}</div>
            <div style="min-width:0"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.full_name)}</div>
            <div class="small muted">${roleName}${p.stage ? ` · المرحلة ${p.stage}` : ''} · Lv ${lv.lvl}</div></div></div>
          <button class="btn ghost sm" style="width:100%;margin-bottom:6px" data-settings>${icon('palette', 16)} المظهر واللغة</button>
          <button class="btn ghost sm" style="width:100%" id="logout">${icon('logout', 16)} تسجيل الخروج</button>`
        : `<button class="btn ghost sm" style="width:100%;margin-bottom:6px" data-settings>${icon('palette', 16)} المظهر واللغة</button><a class="btn primary" style="width:100%" href="#/login">${icon('login', 16)} تسجيل الدخول</a>`}
      </div>
    </aside>
    <div style="min-width:0">
      <header class="topbar">
        <a class="tb-brand" href="#/"><img src="/icon-192.png" alt=""/><b>${CONFIG.APP_NAME}</b></a>
        <div class="tb-acts">${installBtn('icon-btn tb-inst', false)}<button class="icon-btn tb-set" data-settings title="المظهر واللغة">${icon('palette', 18)}</button></div>
        ${isLogged() && p ? `<a class="tb-me" href="#/dashboard"><span class="lv">Lv ${lv.lvl}</span><span class="avatar sm">${esc((p.full_name || '?').trim()[0] || '?')}</span></a>` : `<a class="btn primary sm" href="#/login">دخول</a>`}
      </header>
      <main class="main" id="page"></main>
    </div>
    <div class="side-scrim" id="scrim"></div>
    <nav class="bottom-nav">
      ${TABS.map((t) => { const x = t.auth && !isLogged() ? { ...t, ...t.alt, ic: t.alt.ic || t.ic } : t; return `<a href="#/${x.r}" class="${active === x.r ? 'on' : ''}">${icon(x.ic, 22)}<span>${x.t}</span></a>`; }).join('')}
      <button id="menuBtn" class="${['patient', 'tutor', 'flashcards', 'perio', 'qbank', 'sci', 'decks', 'live', 'teacher', 'admin', 'realistic'].includes(active) && isLogged() ? 'on' : ''}">${icon('menu', 22)}<span>المزيد</span></button>
    </nav>
  </div>`;
}

let renderId = 0;
async function render() {
  const my = ++renderId;   // إذا انتقل المستخدم بسرعة، نتجاهل نتائج الصفحة الأقدم
  const { name, params, query } = parseHash();
  const route = routes[name] || routes[''];
  if (cleanup) { try { cleanup(); } catch (e) { console.warn(e); } cleanup = null; }

  if (route.auth && !isLogged()) { sessionStorage.setItem('after_login', location.hash); return go('login'); }
  if (route.auth && isLogged() && !state.profile) {
    app.innerHTML = `<div class="card pad-lg" style="max-width:620px;margin:60px auto;text-align:center"><div style="font-size:48px">⚙️</div>
      <h2>لم يُعثر على ملفك الشخصي</h2><p class="muted">تأكد من تشغيل <span class="mono">supabase/schema.sql</span> قبل إنشاء الحسابات، ثم أنشئ حساباً جديداً.</p>
      <button class="btn" id="lo">تسجيل الخروج</button></div>`;
    document.getElementById('lo').onclick = signOut;
    return;
  }
  if (isLogged() && state.profile?.status === 'suspended' && !['', 'login', 'register'].includes(name)) {
    app.innerHTML = `<div class="card pad-lg" style="max-width:560px;margin:60px auto;text-align:center"><div style="font-size:48px">⛔</div>
      <h2>تم إيقاف حسابك</h2><p class="muted">تواصل مع إدارة التطبيق لمعرفة السبب أو لإعادة التفعيل.</p>
      <button class="btn" id="lo">تسجيل الخروج</button></div>`;
    document.getElementById('lo').onclick = signOut;
    return;
  }
  if (route.guard && !route.guard()) { toast('ليست لديك صلاحية لهذه الصفحة', 'err'); return go(isLogged() ? 'dashboard' : ''); }
  if (isLogged() && state.profile?.status === 'pending' && !['', 'login', 'register', 'anatomy', 'atlas', 'disease', 'perio'].includes(name)) {
    app.innerHTML = shell(name);
    document.getElementById('page').innerHTML = `<div class="card pad-lg" style="max-width:620px;margin:40px auto;text-align:center">
      <div style="font-size:54px">⏳</div><h2>حسابك بانتظار موافقة الإدارة</h2>
      <p class="muted">تم تسجيلك كأستاذ. سيتم تفعيل حسابك بعد مراجعة الأدمن. يمكنك حالياً استخدام المختبر ثلاثي الأبعاد والأطلس.</p>
      <a class="btn primary" href="#/anatomy">افتح المختبر ثلاثي الأبعاد</a></div>`;
    bindShell();
    return;
  }

  let mod;
  try { if (isEn()) await loadEnContent(); mod = await route.load(); }
  catch (e) { if (my !== renderId) return; console.error(e); app.innerHTML = `<div class="empty"><div class="big">⚠️</div><p>تعذر تحميل الصفحة. تحقق من اتصال الإنترنت.</p></div>`; return; }

  if (my !== renderId) return;
  let el;
  if (route.bare) { app.innerHTML = '<div id="page"></div>'; el = document.getElementById('page'); }
  else { app.innerHTML = shell(name); el = document.getElementById('page'); bindShell(); }
  window.scrollTo(0, 0);
  try {
    const c = (await mod.render(el, { params, query, mode: route.mode })) || null;
    if (my !== renderId) { try { c?.(); } catch { /* صفحة قديمة */ } return; }
    cleanup = c; translateNow();
    el.classList.remove('page-in'); void el.offsetWidth; el.classList.add('page-in');
  }
  catch (e) { console.error(e); el.innerHTML = `<div class="notice">حدث خطأ: ${esc(e.message)}</div>`; }
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-settings]')) { e.preventDefault(); openSettings(); return; }
  if (e.target.closest('[data-install]')) { e.preventDefault(); install(); return; }
  const p = e.target.closest('.viewer .info-pop');
  if (p && !e.target.closest('a,button')) p.classList.toggle('collapsed');
});

function bindShell() {
  document.getElementById('logout')?.addEventListener('click', signOut);
  const side = document.getElementById('side');
  const scrim = document.getElementById('scrim');
  const close = () => { side.classList.remove('open'); scrim?.classList.remove('on'); };
  document.getElementById('menuBtn')?.addEventListener('click', () => { side.classList.add('open'); scrim?.classList.add('on'); });
  scrim?.addEventListener('click', close);
  side?.querySelectorAll('a').forEach((a) => a.addEventListener('click', close));
}

async function boot() {
  applyPrefs();
  startTranslator();
  if (!configured) console.warn('Supabase غير مضبوط — عدّل src/config.js');
  await loadSession();
  sb?.auth.onAuthStateChange(async (evt, session) => {
    const was = !!state.session;
    state.session = session;
    if (session && (evt === 'SIGNED_IN' || evt === 'USER_UPDATED')) await loadProfile();
    if (!session) state.profile = null;
    if (was && !session) render(); // تسجيل الدخول تتولاه صفحة auth
  });
  window.addEventListener('hashchange', render);
  await render();
  // بعد ظهور الصفحة الأولى: نحمّل الصفحات الأكثر استخداماً في الخلفية
  idle(() => (isLogged() ? ['dashboard', 'lectures', 'lecture', 'prof', 'atlas', 'disease', 'tutor'] : ['login', 'register', 'atlas']).forEach(prefetch));
}
boot();
