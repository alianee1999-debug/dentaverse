// =====================================================================
//  بطاقات المراجعة الجاهزة: تُبنى تلقائياً من أطلس الأمراض وبنك الأسئلة
//  تعمل دون تسجيل (تقدم محلي بنظام Leitner) — ويمكن نسخها إلى "بطاقاتي" (SM-2)
// =====================================================================
import { DISEASES, CATEGORIES, byId } from '../data/diseases.js';
import { QX, loadQX } from '../data/qx.js';
import { T, enOn, loadEnContent } from '../i18n/content.js';
import { esc, go, toast } from '../ui.js';
import { addXP, isLogged, state } from '../state.js';

const LS = 'dv_decks';           // { cardKey: box(0..4) }
const getP = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } };
const setP = (p) => { try { localStorage.setItem(LS, JSON.stringify(p)); } catch {} };
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const short = (s, n = 260) => (s && s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s || '');

// ---------- بناء البطاقات لمرض ----------
const FIELDS = [
  ['def', 'ما هو', 'What is', '📖'],
  ['cause', 'الأسباب والعوامل المؤهبة:', 'Causes & risk factors:', '🧫'],
  ['signs', 'العلامات والأعراض:', 'Signs & symptoms:', '👁️'],
  ['dx', 'التشخيص:', 'Diagnosis:', '🔎'],
  ['tx', 'العلاج:', 'Treatment:', '💊'],
];
export function cardsFor(d) {
  const en = enOn(), name = T(d, 'name'), out = [];
  for (const [k, ar, eng, ic] of FIELDS) {
    const back = T(d, k); if (!back) continue;
    const front = k === 'def' ? `${ic} ${en ? eng : ar} ${name}${en ? '?' : '؟'}` : `${ic} ${en ? eng : ar}\n${name}`;
    out.push({ key: `${d.id}:${k}`, d: d.id, kind: k, front, back: short(back, 420) });
  }
  // أسئلة مباشرة من بنك الأسئلة (سهلة ومتوسطة أولاً) — حتى 4 بطاقات
  const qx = (QX[d.id] || []).map((x, i) => [x, i]).filter(([x]) => (en ? x[2] : x[1]).length === 6)
    .sort((a, b) => a[0][0] - b[0][0]).slice(0, 4);
  for (const [[lv, ar, eng], i] of qx) {
    const v = en ? eng : ar;
    out.push({ key: `${d.id}:q${i}`, d: d.id, kind: 'q', lv, front: `❓ ${v[0]}`, back: `✓ ${v[1]}\n\n${short(v[5], 220)}` });
  }
  return out;
}

const L = (ar, en) => (enOn() ? en : ar);
const BOXES = ['🆕', '1', '2', '3', '⭐'];

export async function render(el, { query }) {
  el.innerHTML = '<div class="card"><span class="spinner"></span></div>';
  if (enOn()) await loadEnContent().catch(() => {});
  if (query.d && byId(query.d)) {
    const d = byId(query.d);
    await loadQX([d.cat]);
    return study(el, cardsFor(d), T(d, 'name'), `decks?cat=${d.cat}`);
  }
  if (query.study) {
    const cat = query.study;
    await loadQX(cat === 'review' ? [...new Set(DISEASES.map((d) => d.cat))] : [cat]);
    const p = getP();
    let pool = (cat === 'review' ? DISEASES : DISEASES.filter((d) => d.cat === cat)).flatMap(cardsFor);
    if (cat === 'review') pool = pool.filter((c) => p[c.key] != null && p[c.key] < 2);
    // الأقل إتقاناً أولاً
    pool = shuffle(pool).sort((a, b) => (p[a.key] ?? -1) - (p[b.key] ?? -1)).slice(0, 20);
    const C = CATEGORIES.find((c) => c.id === cat);
    return study(el, pool, cat === 'review' ? '🔁 بطاقاتي الصعبة' : `${C?.icon || ''} ${C?.ar || ''}`, 'decks' + (cat === 'review' ? '' : `?cat=${cat}`));
  }
  if (query.cat) return catView(el, query.cat);
  home(el);
}

function mastery(ids) {
  const p = getP(); let seen = 0, mast = 0;
  for (const k in p) if (ids.has(k.split(':')[0])) { seen++; if (p[k] >= 3) mast++; }
  return { seen, mast };
}

function home(el) {
  const p = getP();
  const weak = Object.values(p).filter((b) => b < 2).length;
  el.innerHTML = `
  <div class="page-head"><div><h1>🗂️ بطاقات المراجعة الجاهزة</h1>
    <p>بطاقات لكل مرض في الأطلس: التعريف، الأسباب، العلامات، التشخيص، العلاج، وأهم الأسئلة. اقلب البطاقة وقيّم نفسك.</p></div>
    <a class="btn ghost" href="#/flashcards">🃏 البطاقات الذكية</a></div>
  <div class="card qb-me"><div><b>${DISEASES.length}</b> مرضاً</div><div><b>${Object.keys(p).length}</b> بطاقة درستها</div><div><b>${Object.values(p).filter((b) => b >= 3).length}</b> متقنة ⭐</div></div>
  ${weak ? `<a class="card qb-banner" href="#/decks?study=review"><span class="kp-ic">🔁</span><span><b>راجع بطاقاتك الصعبة</b><small>${weak} بطاقة تحتاج مراجعة</small></span><span class="badge acc">ابدأ ←</span></a>` : ''}
  <div class="sci-grid" style="margin-top:12px">${CATEGORIES.map((c) => {
    const ds = DISEASES.filter((d) => d.cat === c.id), m = mastery(new Set(ds.map((d) => d.id)));
    return `<a class="card sci-card" href="#/decks?cat=${c.id}">
      <span class="sci-ic">${c.icon}</span><b>${esc(c.ar)}</b>
      <small class="muted">${ds.length} مرضاً</small>
      ${m.seen ? `<div class="progress" style="width:100%"><i style="width:${Math.min(100, (m.mast / (ds.length * 9)) * 100)}%"></i></div><small class="dim">⭐ ${m.mast}</small>` : ''}
    </a>`; }).join('')}</div>`;
}

function catView(el, cat) {
  const C = CATEGORIES.find((c) => c.id === cat); if (!C) return go('decks');
  const ds = DISEASES.filter((d) => d.cat === cat), p = getP();
  el.innerHTML = `
  <div class="page-head"><div><a href="#/decks" class="small">← بطاقات المراجعة الجاهزة</a>
    <h1 style="margin-top:6px">${C.icon} ${esc(C.ar)}</h1></div>
    <a class="btn primary" href="#/decks?study=${cat}">▶️ ادرس 20 بطاقة من القسم</a></div>
  <div class="stack">${ds.map((d) => {
    const ks = Object.keys(p).filter((k) => k.startsWith(d.id + ':')), m = ks.filter((k) => p[k] >= 3).length;
    return `<a class="card row between dk-row" href="#/decks?d=${d.id}">
      <span><span class="dk-ic">${d.icon}</span> <b>${esc(T(d, 'name'))}</b></span>
      <span class="row" style="gap:6px">${ks.length ? `<span class="badge ${m === ks.length ? 'acc' : ''}">⭐ ${m}/${ks.length}</span>` : '<span class="badge">🆕</span>'}<span class="dim">${L("←", "→")}</span></span></a>`;
  }).join('')}</div>`;
}

function study(el, cards, title, back) {
  if (!cards.length) { el.innerHTML = `<div class="card">${L('لا توجد بطاقات هنا الآن.', 'No cards here right now.')} <a href="#/${back}">←</a></div>`; return; }
  let i = 0, known = 0;
  const p = getP(), mixed = new Set(cards.map((x) => x.d)).size > 1;
  const draw = () => {
    const c = cards[i], box = p[c.key];
    el.innerHTML = `
    <div class="qb-top"><button class="btn sm ghost" id="quit">✕ إنهاء</button>
      <div class="progress"><i style="width:${(i / cards.length) * 100}%"></i></div><span class="badge acc mono">${i + 1}/${cards.length}</span></div>
    <div class="row between small muted" style="margin:0 2px 10px"><span>${esc(title)}</span><span title="Leitner">${box == null ? '🆕' : '📦 ' + BOXES[box]}</span></div>
    <div class="flash dk-flash" id="flash"><div class="flash-inner">
      <div class="flash-face"><div>${c.kind === 'q' && mixed ? `<small class="dim dk-dz">${esc(T(byId(c.d), 'name'))}</small>` : ''}<div class="dk-txt">${esc(c.front)}</div></div></div>
      <div class="flash-face back"><div class="dk-txt">${esc(c.back)}</div></div></div></div>
    <p class="small dim" style="text-align:center" id="hint">انقر البطاقة لقلبها</p>
    <div class="row hidden" id="grade" style="justify-content:center;gap:10px">
      <button class="btn danger" data-g="0">😵 لم أعرفها</button>
      <button class="btn" data-g="1">🤔 تقريباً</button>
      <button class="btn primary" data-g="2">😎 عرفتها</button>
    </div>
    ${isLogged() && i === 0 && !mixed ? `<button class="btn ghost sm" id="save" style="display:block;margin:14px auto 0">➕ انسخها إلى بطاقاتي (تكرار متباعد)</button>` : ''}`;
    const flip = () => { el.querySelector('#flash').classList.toggle('flipped'); el.querySelector('#grade').classList.remove('hidden'); el.querySelector('#hint').classList.add('hidden'); };
    el.querySelector('#flash').onclick = flip;
    document.onkeydown = (e) => { if (!el.isConnected) return; if (e.code === 'Space') { e.preventDefault(); flip(); } };
    el.querySelector('#quit').onclick = () => go(back);
    el.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => {
      const g = +b.dataset.g, cur = p[c.key] ?? 0;
      p[c.key] = g === 0 ? 0 : g === 1 ? Math.max(1, cur) : Math.min(4, cur + 1);
      if (g === 2) known++;
      if (g === 0 && !cards.slice(i + 1).some((x) => x.key === c.key)) cards.push(c); // تعود في آخر الجلسة
      setP(p);
      if (i < cards.length - 1) { i++; draw(); } else finish();
    });
    el.querySelector('#save')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      try {
        const { sb } = await import('../supabase.js');
        const deck = T(byId(cards[0].d), 'name').slice(0, 60);
        const rows = cards.map((x) => ({ user_id: state.session.user.id, deck, front: x.front, back: x.back }));
        const { error } = await sb.from('flashcards').insert(rows);
        if (error) throw error;
        toast(`✓ ${rows.length}`, 'ok'); e.target.textContent = '✓ ' + L('أُضيفت إلى بطاقاتي', 'Added to my cards');
      } catch (err) { toast(err.message, 'err'); e.target.disabled = false; }
    });
  };
  const finish = () => {
    document.onkeydown = null;
    const uniq = new Set(cards.map((c) => c.key)).size;
    if (isLogged() && known) addXP(Math.min(known, 20));
    el.innerHTML = `<div class="card qb-result">
      <div class="qb-score" style="--p:${Math.round((known / uniq) * 100)}"><b>${known}</b><span>/ ${uniq}</span></div>
      <h2>${known >= uniq * 0.8 ? '🏆 ممتاز!' : known >= uniq * 0.5 ? '👏 جيد' : '📚 استمر بالمراجعة'}</h2>
      <p class="muted">البطاقات التي لم تعرفها ستظهر في "راجع بطاقاتك الصعبة".</p>
      <div class="row" style="justify-content:center"><button class="btn primary" id="again">🔁 مرة أخرى</button><a class="btn" href="#/${back}">↩︎ رجوع</a></div></div>`;
    el.querySelector('#again').onclick = () => study(el, shuffle([...new Map(cards.map((c) => [c.key, c])).values()]), title, back);
    scrollTo({ top: 0 });
  };
  draw();
  return () => { document.onkeydown = null; };
}
