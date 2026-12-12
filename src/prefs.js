// =====================================================================
//  تفضيلات المظهر واللغة: الوضع (داكن/فاتح)، اللون، الخط، الحجم، اللغة
//  تُحفظ في المتصفح وتُطبَّق فوراً
// =====================================================================
import { EN, PATTERNS } from './i18n/en.js';
import { sb } from './supabase.js';
import { state } from './state.js';

export const ACCENTS = {
  teal:    { a: '#3ee0c9', b: '#6c8cff', ar: 'فيروزي', en: 'Teal' },
  blue:    { a: '#4f9dff', b: '#8b7bff', ar: 'أزرق', en: 'Blue' },
  violet:  { a: '#a78bfa', b: '#f472b6', ar: 'بنفسجي', en: 'Violet' },
  rose:    { a: '#fb7185', b: '#fbbf24', ar: 'وردي', en: 'Rose' },
  amber:   { a: '#fbbf24', b: '#f97316', ar: 'ذهبي', en: 'Gold' },
  emerald: { a: '#34d399', b: '#22d3ee', ar: 'زمردي', en: 'Emerald' },
};
export const FONTS = {
  plex:    { css: "'IBM Plex Sans Arabic'", g: 'IBM+Plex+Sans+Arabic:wght@300;400;500;600;700', name: 'IBM Plex' },
  tajawal: { css: "'Tajawal'", g: 'Tajawal:wght@300;400;500;700;800', name: 'Tajawal' },
  cairo:   { css: "'Cairo'", g: 'Cairo:wght@300;400;500;600;700', name: 'Cairo' },
  almarai: { css: "'Almarai'", g: 'Almarai:wght@300;400;700;800', name: 'Almarai' },
  kufi:    { css: "'Noto Kufi Arabic'", g: 'Noto+Kufi+Arabic:wght@300;400;500;600;700', name: 'Noto Kufi' },
  readex:  { css: "'Readex Pro'", g: 'Readex+Pro:wght@300;400;500;600;700', name: 'Readex Pro' },
};
export const SIZES = { s: 14, m: 15, l: 16.5 };
const DEFAULTS = { lang: 'ar', mode: 'dark', accent: 'teal', font: 'plex', size: 'm' };
const KEY = 'dv_prefs';

export function getPrefs() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; }
}
export const lang = () => getPrefs().lang;
export const isEn = () => getPrefs().lang === 'en';
export const tr = (ar, en) => (isEn() ? en : ar);   // للنصوص الجديدة: tr('عربي', 'English')

const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');

export function applyPrefs(p = getPrefs()) {
  const root = document.documentElement;
  root.lang = p.lang; root.dir = p.lang === 'en' ? 'ltr' : 'rtl';
  root.dataset.mode = p.mode;
  const ac = ACCENTS[p.accent] || ACCENTS.teal;
  root.style.setProperty('--accent', ac.a);
  root.style.setProperty('--accent2', ac.b);
  root.style.setProperty('--acc-rgb', hexRgb(ac.a));
  root.style.setProperty('--acc2-rgb', hexRgb(ac.b));
  const f = FONTS[p.font] || FONTS.plex;
  if (!document.getElementById('dv-font-' + p.font)) {
    const l = document.createElement('link');
    l.id = 'dv-font-' + p.font; l.rel = 'stylesheet';
    l.href = `https://fonts.googleapis.com/css2?family=${f.g}&display=swap`;
    document.head.appendChild(l);
  }
  root.style.setProperty('--font', `${f.css}, 'IBM Plex Sans Arabic', system-ui, sans-serif`);
  root.style.fontSize = (SIZES[p.size] || 15) + 'px';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', p.mode === 'light' ? '#f4f6fb' : '#060a12');
}

export function setPrefs(patch) {
  const before = getPrefs();
  const p = { ...before, ...patch };
  localStorage.setItem(KEY, JSON.stringify(p));
  applyPrefs(p);
  if (patch.lang && patch.lang !== before.lang) window.dispatchEvent(new HashChangeEvent('hashchange')); // إعادة رسم الصفحة باللغة الجديدة
  return p;
}

// =====================================================================
//  طبقة الترجمة: تترجم نصوص الواجهة العربية إلى الإنجليزية تلقائياً
// =====================================================================
const AR = /[؀-ۿ]/;
const SPLIT = /^([^؀-ۿA-Za-z0-9]*)([\s\S]*?)([^؀-ۿA-Za-z0-9)]*)$/;
// نوحّد مفاتيح القاموس بنفس طريقة تقطيع النص (بدون رموز/علامات في الطرفين)
const NORM = {};
for (const [k, v] of Object.entries(EN)) {
  const mk = SPLIT.exec(k), core = (mk ? mk[2] : k).replace(/\s+/g, ' ').trim();
  const mv = SPLIT.exec(v);
  NORM[core] = mk && (mk[1] || mk[3]) && mv ? mv[2] : v;
}
export function translateText(raw) {
  if (!raw || !AR.test(raw)) return null;
  const m = SPLIT.exec(raw);
  const pre = m ? m[1] : '', core = (m ? m[2] : raw).replace(/\s+/g, ' ').trim(), post = m ? m[3] : '';
  const flip = (x) => x.replace(/[←→]/g, (c) => (c === '←' ? '→' : '←'));   // الأسهم تنعكس مع اتجاه اللغة
  if (NORM[core] != null) return flip(pre) + NORM[core] + flip(post);
  for (const [re, fn] of PATTERNS) {
    const mm = re.exec(core);
    if (mm) { const r = typeof fn === 'function' ? fn(...mm) : core.replace(re, fn); if (r == null || r === core) return null; return flip(pre) + r + flip(post); }
  }
  return null;
}
function walk(node) {
  if (node.nodeType === 3) { const t = translateText(node.nodeValue); if (t != null && t !== node.nodeValue) node.nodeValue = t; return; }
  if (node.nodeType !== 1) return;
  if (node.closest?.('.no-tr,script,style,.msg')) return;
  for (const a of ['placeholder', 'title', 'aria-label']) {
    const v = node.getAttribute?.(a); const t = v && translateText(v); if (t && t !== v) node.setAttribute(a, t);
  }
  if (node.tagName === 'TEXTAREA') return;   // نترجم التلميح فقط، لا ما يكتبه المستخدم
  node.childNodes.forEach(walk);
}
let obs = null;
export function startTranslator() {
  if (obs) return;
  // نوافذ التأكيد الأصلية (confirm/prompt) لا تمر عبر الصفحة، فنترجم نصها هنا
  const _confirm = window.confirm.bind(window), _prompt = window.prompt.bind(window);
  window.confirm = (m) => _confirm(isEn() ? (translateText(String(m)) ?? m) : m);
  window.prompt = (m, d) => _prompt(isEn() ? (translateText(String(m)) ?? m) : m, d);
  obs = new MutationObserver((muts) => {
    if (!isEn()) return;
    for (const m of muts) {
      if (m.type === 'characterData') walk(m.target);
      else m.addedNodes.forEach(walk);
    }
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  if (isEn()) walk(document.body);
}
export function translateNow() { if (isEn()) walk(document.body); }

// =====================================================================
//  نافذة الإعدادات
// =====================================================================
export function openSettings() {
  const p = getPrefs();
  const L = (ar, en) => (p.lang === 'en' ? en : ar);
  const bg = document.createElement('div');
  bg.className = 'modal-bg no-tr';
  bg.innerHTML = `<div class="card modal pad-lg settings" dir="${p.lang === 'en' ? 'ltr' : 'rtl'}">
    <div class="row between"><h3 style="margin:0">${L('🎨 المظهر واللغة', '🎨 Appearance & Language')}</h3><button class="icon-btn" data-close>✕</button></div>
    <div class="set-sec"><div class="set-h">${L('اللغة', 'Language')}</div>
      <div class="seg full" data-k="lang"><button data-v="ar">العربية</button><button data-v="en">English</button></div></div>
    <div class="set-sec"><div class="set-h">${L('الوضع', 'Mode')}</div>
      <div class="seg full" data-k="mode"><button data-v="dark">🌙 ${L('داكن', 'Dark')}</button><button data-v="light">☀️ ${L('فاتح', 'Light')}</button></div></div>
    <div class="set-sec"><div class="set-h">${L('لون التطبيق', 'Accent colour')}</div>
      <div class="swatches" data-k="accent">${Object.entries(ACCENTS).map(([k, a]) => `<button data-v="${k}" title="${L(a.ar, a.en)}" style="--a:${a.a};--b:${a.b}"><i></i><span>${L(a.ar, a.en)}</span></button>`).join('')}</div></div>
    <div class="set-sec"><div class="set-h">${L('الخط', 'Font')}</div>
      <div class="fonts" data-k="font">${Object.entries(FONTS).map(([k, f]) => `<button data-v="${k}" style="font-family:${f.css}"><b>أبجد Abc</b><span>${f.name}</span></button>`).join('')}</div></div>
    <div class="set-sec"><div class="set-h">${L('حجم الخط', 'Text size')}</div>
      <div class="seg full" data-k="size"><button data-v="s" style="font-size:.85em">${L('صغير', 'Small')}</button><button data-v="m">${L('متوسط', 'Medium')}</button><button data-v="l" style="font-size:1.12em">${L('كبير', 'Large')}</button></div></div>
    <p class="small dim" style="margin:6px 0 0">${L('تُحفظ اختياراتك على هذا الجهاز.', 'Your choices are saved on this device.')}</p>
    ${state.session ? `<div class="set-sec"><div class="set-h">🔒 ${L('تغيير كلمة المرور', 'Change password')}</div>
      <div class="row"><input class="input" type="password" id="np1" minlength="8" placeholder="${L('كلمة المرور الجديدة', 'New password')}" style="flex:1;min-width:140px" autocomplete="new-password"/>
      <input class="input" type="password" id="np2" minlength="8" placeholder="${L('تأكيدها', 'Confirm')}" style="flex:1;min-width:120px" autocomplete="new-password"/>
      <button class="btn" id="npSave">${L('حفظ', 'Save')}</button></div><div class="small" id="npMsg" style="margin-top:6px"></div></div>` : ''}
  </div>`;
  const mark = () => {
    const c = getPrefs();
    bg.querySelectorAll('[data-k]').forEach((g) => g.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('on', c[g.dataset.k] === b.dataset.v)));
  };
  bg.addEventListener('click', (e) => {
    if (e.target === bg || e.target.closest('[data-close]')) return bg.remove();
    const b = e.target.closest('[data-v]'); if (!b) return;
    const k = b.closest('[data-k]').dataset.k;
    setPrefs({ [k]: b.dataset.v });
    if (k === 'lang') { bg.remove(); openSettings(); return; }
    mark();
  });
  document.body.appendChild(bg);
  mark();
  bg.querySelector('#npSave')?.addEventListener('click', async (e) => {
    const a = bg.querySelector('#np1').value, b = bg.querySelector('#np2').value, msg = bg.querySelector('#npMsg');
    const say = (t, ok) => { msg.textContent = t; msg.style.color = ok ? 'var(--ok)' : 'var(--danger)'; };
    if (a.length < 8) return say(L('8 أحرف على الأقل', 'At least 8 characters'));
    if (a !== b) return say(L('كلمتا المرور غير متطابقتين', 'Passwords do not match'));
    e.target.disabled = true;
    const { error } = await sb.auth.updateUser({ password: a });
    e.target.disabled = false;
    if (error) return say(error.message);
    bg.querySelector('#np1').value = bg.querySelector('#np2').value = '';
    say(L('✓ تم تغيير كلمة المرور', '✓ Password changed'), true);
  });
  // الصق الترجمة على الخط المعروض في الأزرار
  fonts();
  function fonts() { Object.entries(FONTS).forEach(([k, f]) => { if (!document.getElementById('dv-font-' + k) && !document.getElementById('dv-fprev-' + k)) { const l = document.createElement('link'); l.id = 'dv-fprev-' + k; l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${f.g}&display=swap&text=${encodeURIComponent('أبجد Abc')}`; document.head.appendChild(l); } }); }
}
