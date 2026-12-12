import { sb } from '../supabase.js';
import { state, level, isTeacher, isAdmin, loadProfile } from '../state.js';
import { esc, seededPick, loading, toast } from '../ui.js';
import { DISEASES } from '../data/diseases.js';
import { icon } from '../icons.js';
import { T } from '../i18n/content.js';

export const KINDS = {
  lecture:  { ar: 'محاضرة', ic: '📚', cls: 'acc' },
  summary:  { ar: 'ملخص', ic: '📝', cls: 'blue' },
  schedule: { ar: 'البرنامج', ic: '🗓️', cls: 'warn' },
};

export function avatarHtml(p, size = 64, ring = null) {
  const name = (p?.full_name || '?').trim();
  // حرف واحد فقط: الحروف العربية المفصولة ("سا") تبدو غير صحيحة
  const initials = (name.replace(/^(أ\.\s?د\.|م\.\s?د\.|د\.|الدكتور|دكتور|أستاذ)\s*/, '').trim()[0] || '?').toUpperCase();
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = h % 360;
  const inner = p?.avatar_url
    ? `<img src="${esc(p.avatar_url)}" alt="" loading="lazy"/>`
    : `<span style="background:linear-gradient(135deg,hsl(${hue} 55% 42%),hsl(${(hue + 40) % 360} 60% 32%))">${esc(initials)}</span>`;
  return `<span class="av ${ring === true ? 'ring-new' : ring === false ? 'ring-seen' : ''}" style="--s:${size}px">${inner}</span>`;
}

export const skelStories = (n = 6) => Array.from({ length: n }, () => '<div class="story"><span class="sk sk-circle"></span><span class="sk sk-line" style="width:56px"></span></div>').join('');
export const skelPosts = (n = 3) => Array.from({ length: n }, () => `<div class="card post-sk"><div class="post-head"><span class="sk sk-circle" style="width:40px;height:40px"></span><div style="flex:1"><span class="sk sk-line" style="width:40%"></span><span class="sk sk-line" style="width:22%;margin-top:6px"></span></div></div><span class="sk sk-line" style="width:85%;height:14px;margin-top:14px"></span><span class="sk sk-line" style="width:60%;margin-top:8px"></span></div>`).join('');
const cacheGet = (k) => { try { return JSON.parse(sessionStorage.getItem('dv_c_' + k)); } catch { return null; } };
const cacheSet = (k, v) => { try { sessionStorage.setItem('dv_c_' + k, JSON.stringify(v)); } catch { /* ممتلئ */ } };

export function ago(d) {
  const s = (Date.now() - new Date(d)) / 1000;
  const rtf = new Intl.RelativeTimeFormat(document.documentElement.lang === 'en' ? 'en' : 'ar', { numeric: 'auto' });
  if (s < 60) return rtf.format(-Math.round(s), 'second');
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
  if (s < 604800) return rtf.format(-Math.round(s / 86400), 'day');
  return new Intl.DateTimeFormat(document.documentElement.lang === 'en' ? 'en' : 'ar-IQ', { dateStyle: 'medium' }).format(new Date(d));
}

// منشورات المحاضرات مرتبة بآخر نشاط (نشر أو ملخص جديد). تعمل حتى قبل تشغيل migration_v7.
const FEED_COLS = 'id,title,description,subject,stage,kind,file_type,video_url,created_at,profiles(full_name,avatar_url)';
export async function lectureFeed(apply, limit = 25) {
  let r = await apply(sb.from('lectures').select(`${FEED_COLS},summary_at,activity_at`)).order('activity_at', { ascending: false }).limit(limit);
  if (r.error && /activity_at|summary_at/.test(r.error.message)) r = await apply(sb.from('lectures').select(FEED_COLS)).order('created_at', { ascending: false }).limit(limit);
  return r;
}
// "ملخص جديد": أُضيف الملخص بعد النشر بأكثر من 10 دقائق، وخلال آخر 14 يوماً
export const newSummary = (l) => l.summary_at && new Date(l.summary_at) - new Date(l.created_at) > 6e5 && Date.now() - new Date(l.summary_at) < 14 * 864e5;

export function postCard(l) {
  const k = KINDS[l.kind] || KINDS.lecture;
  const t = l.profiles || {};
  return `<a class="post card kind-${l.kind || 'lecture'}" href="#/lecture/${l.id}">
    <div class="post-head">${avatarHtml({ full_name: t.full_name, avatar_url: t.avatar_url }, 40)}
      <div style="min-width:0;flex:1"><b class="ellip">${esc(t.full_name || '')}</b><div class="small dim">${newSummary(l) ? `أُضيف الملخص ${ago(l.summary_at)}` : ago(l.created_at)}</div></div>
      ${newSummary(l) ? '<span class="badge ok new-sum">📝 ملخص جديد</span>' : `<span class="badge ${k.cls}">${k.ic} ${k.ar}</span>`}</div>
    <h3 style="margin:10px 0 4px">${esc(l.title)}</h3>
    ${l.description ? `<p class="small muted clamp2" style="margin:0">${esc(l.description)}</p>` : ''}
    <div class="row small dim" style="margin-top:8px;gap:12px">${l.subject && l.subject !== 'عام' ? `<span>${esc(l.subject)}</span>` : ''}${l.stage ? `<span>المرحلة ${l.stage}</span>` : ''}${l.file_type ? `<span>📎 ${esc(l.file_type.toUpperCase())}</span>` : ''}${l.video_url ? '<span>🎬 فيديو</span>' : ''}</div>
  </a>`;
}

export async function render(el) {
  const p = state.profile;
  const lv = level(p.xp);
  const today = new Date().toISOString().slice(0, 10);
  const dod = seededPick(DISEASES, today);
  const hour = new Date().getHours();
  let uni = p.university_id || null;

  const { data: unis } = await sb.from('universities').select('*').order('name');
  const uniName = (id) => (unis || []).find((u) => u.id === id)?.name || '';

  const R = 26, C = 2 * Math.PI * R;
  el.innerHTML = `
  <section class="hello card">
    <div class="hello-text">
      <div class="small hello-uni" id="uniLine">${uni ? `🏛️ ${esc(uniName(uni))}` : ''}</div>
      <h1>${hour < 12 ? 'صباح الخير' : 'مساء الخير'}، ${esc((p.full_name || '').split(' ')[0])} 👋</h1>
      <div class="row" style="gap:8px;margin-top:10px">
        ${isAdmin() ? `<select id="uniPick" class="hello-select"><option value="">— اختر جامعة للعرض —</option>${(unis || []).map((u) => `<option value="${u.id}" ${u.id === uni ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>` : ''}
        ${isTeacher() ? `<a class="btn primary sm" href="#/teacher">${icon('cap', 16)} لوحة الأستاذ</a>` : ''}
      </div>
    </div>
    <div class="lvl" title="${lv.next - p.xp} XP للمستوى التالي">
      <svg viewBox="0 0 64 64" width="72" height="72"><circle cx="32" cy="32" r="${R}" class="lvl-bg"/><circle cx="32" cy="32" r="${R}" class="lvl-fg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - lv.pct / 100)}"/></svg>
      <div class="lvl-num"><b>${lv.lvl}</b><span>Lv</span></div>
      <div class="lvl-cap small">${lv.title}<br/><b class="mono">${p.xp} XP</b></div>
    </div>
  </section>

  ${!uni && !isAdmin() ? `<div class="card" style="margin-bottom:16px;border-color:rgba(var(--acc-rgb),.5)">
    <h3>🏛️ اختر جامعتك لتظهر لك محاضرات أساتذتها</h3>
    <div class="row"><select id="setUni" style="flex:1;min-width:200px"><option value="">— اختر —</option>${(unis || []).map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select>
    <button class="btn primary" id="saveUni">حفظ</button></div></div>` : ''}

  <section class="card" id="uniMap"></section>

  <section class="stories-wrap">
    <div class="row between" style="margin-bottom:8px"><h3 style="margin:0">أساتذة الكلية</h3><span class="small dim" id="storyHint"></span></div>
    <div class="stories" id="stories">${skelStories()}</div>
  </section>

  <div class="grid" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);margin-top:6px" id="dg">
    <div class="stack">
      <div class="row between"><h3 style="margin:0">آخر المنشورات</h3>
        <div class="seg chips" id="kindSeg"><button class="on" data-k="">الكل</button><button data-k="lecture">محاضرات</button><button data-k="summary">ملخصات</button><button data-k="schedule">البرنامج</button></div></div>
      <div id="feed" class="stack">${skelPosts()}</div>
    </div>
    <div class="stack">
      <div class="tools">
        <a href="#/anatomy" class="tool t1">${icon('tooth', 22)}<span>التشريح</span></a>
        <a href="#/atlas" class="tool t2">${icon('layers', 22)}<span>الأطلس</span></a>
        <a href="#/patient" class="tool t3">${icon('steth', 22)}<span>المريض الافتراضي</span></a>
        <a href="#/tutor" class="tool t4">${icon('sparkles', 22)}<span>المعلّم الذكي</span></a>
        <a href="#/flashcards" class="tool t5">${icon('cards', 22)}<span>البطاقات <b id="due"></b></span></a>
        <a href="#/qbank" class="tool t6">${icon('quiz', 22)}<span>بنك الأسئلة</span></a>
        <a href="#/sci" class="tool t2">${icon('cap', 22)}<span>المواد الأساسية</span></a>
        <a href="#/decks" class="tool t4">${icon('cards', 22)}<span>بطاقات جاهزة</span></a>
      </div>
      <div class="card" id="annCard" style="display:none"><h3>📢 إعلانات الكلية</h3><div id="ann"></div></div>
      <a class="card" href="#/disease/${dod.id}" style="display:block;color:inherit">
        <div class="small muted">🧬 مرض اليوم</div>
        <h3 style="margin:6px 0">${dod.icon} ${esc(dod.ar)}</h3>
        <p class="small muted clamp2" style="margin:0">${esc(T(dod, 'def'))}</p>
      </a>
      <div class="card"><h3>🏆 صدارة طلاب الكلية</h3><div id="lb">${loading()}</div></div>
    </div>
  </div>`;
  if (innerWidth < 1000) el.querySelector('#dg').style.gridTemplateColumns = '1fr';

  // خارطة الجامعة (تُحمَّل بعد الرسم الأول حتى لا تؤخر الصفحة)
  let map = null;
  const drawMap = async () => {
    const { mountUniMap } = await import('./uniMap.js');
    map?.destroy(); const box = el.querySelector('#uniMap'); if (!box) return;
    map = mountUniMap(box, { unis, uni });
  };
  drawMap();

  el.querySelector('#saveUni')?.addEventListener('click', async () => {
    const v = el.querySelector('#setUni').value; if (!v) return;
    const { error } = await sb.from('profiles').update({ university_id: v }).eq('id', p.id);
    if (error) return toast(error.message, 'err');
    await loadProfile(); toast('تم الحفظ ✓', 'ok'); render(el);
  });
  el.querySelector('#uniPick')?.addEventListener('change', (e) => { uni = e.target.value || null; el.querySelector('#uniLine').textContent = uni ? `🏛️ ${uniName(uni)}` : ''; loadAll(); drawMap(); });

  let kind = '';
  el.querySelectorAll('#kindSeg button').forEach((b) => (b.onclick = () => { kind = b.dataset.k; el.querySelectorAll('#kindSeg button').forEach((x) => x.classList.toggle('on', x === b)); el.querySelector('#feed').innerHTML = skelPosts(2); loadFeed(); }));

  async function loadStories() {
    const box = el.querySelector('#stories');
    if (!uni) { box.innerHTML = '<p class="small muted">اختر جامعتك لعرض أساتذتها.</p>'; return; }
    const ck = 'st_' + uni, cached = cacheGet(ck);
    if (cached) drawStories(cached);
    const { data, error } = await sb.rpc('university_teachers', { u: uni });
    if (!el.isConnected) return;
    if (!error) { cacheSet(ck, data || []); return drawStories(data || []); }
    if (error) { box.innerHTML = `<div class="notice small">${esc(error.message.includes('function') ? 'شغّل ملف supabase/migration_v2.sql في Supabase أولاً' : error.message)}</div>`; return; }
  }
  function drawStories(data) {
    const box = el.querySelector('#stories');
    const n = (data || []).filter((t) => t.has_new).length;
    el.querySelector('#storyHint').textContent = n ? `${n} لديهم منشورات جديدة` : '';
    box.innerHTML = data?.length ? data.map((t) => `<a class="story" href="#/prof/${t.id}">${avatarHtml(t, 62, t.posts ? !!t.has_new : null)}<span class="story-name">${esc(t.full_name)}</span></a>`).join('')
      : '<p class="small muted">لا يوجد أساتذة مسجلون في هذه الكلية بعد.</p>';
  }
  async function loadFeed() {
    const box = el.querySelector('#feed');
    if (!uni) { box.innerHTML = ''; return; }
    const ck = 'fd_' + uni + kind, cached = cacheGet(ck);
    if (cached?.length && box.querySelector('.post-sk')) box.innerHTML = cached.map(postCard).join('');
    // منشورات جامعتي + التعميمات العامة من الأدمن (بلا جامعة)
    const { data, error } = await lectureFeed((q) => { q = q.or(`university_id.eq.${uni},university_id.is.null`); return kind ? q.eq('kind', kind) : q; });
    if (!el.isConnected) return;
    if (!error) cacheSet(ck, data || []);
    box.innerHTML = error ? `<div class="notice small">${esc(error.message)}</div>`
      : data?.length ? data.map(postCard).join('') : '<div class="card empty"><div class="big">📭</div><p>لا توجد منشورات بعد.</p></div>';
  }
  async function loadSide() {
    const [due, lb, ann] = await Promise.all([
      sb.from('flashcards').select('id', { count: 'exact', head: true }).lte('due', new Date().toISOString()),
      uni ? sb.from('profiles').select('id,full_name,xp').eq('role', 'student').eq('university_id', uni).order('xp', { ascending: false }).limit(10) : Promise.resolve({ data: [] }),
      sb.from('announcements').select('body,created_at,profiles(full_name)').order('created_at', { ascending: false }).limit(5),
    ]);
    if (ann.data?.length) {
      el.querySelector('#annCard').style.display = '';
      el.querySelector('#ann').innerHTML = ann.data.map((a) => `<div class="lb-row"><span style="flex:1">${esc(a.body)}<br/><span class="small dim">${esc(a.profiles?.full_name || '')} · ${ago(a.created_at)}</span></span></div>`).join('');
    }
    if (!el.isConnected) return;
    if (due.count) el.querySelector('#due').textContent = `(${due.count})`;
    el.querySelector('#lb').innerHTML = lb.data?.length ? lb.data.map((u, i) => `<div class="lb-row" ${u.id === p.id ? 'style="background:rgba(var(--acc-rgb),.08);border-radius:10px;padding-inline:6px"' : ''}>
      <span class="rank ${i < 3 ? 'r' + (i + 1) : ''}">${i + 1}</span><span style="flex:1">${esc(u.full_name)}<br/><span class="small dim">Lv ${level(u.xp).lvl}</span></span><b class="mono">${u.xp}</b></div>`).join('') : '<p class="small muted">لا يوجد طلاب بعد.</p>';
  }
  function loadAll() { loadStories(); loadFeed(); loadSide(); }
  loadAll();
  return () => map?.destroy();
}
