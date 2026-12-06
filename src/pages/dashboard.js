import { sb } from '../supabase.js';
import { state, level, isTeacher, isAdmin, loadProfile } from '../state.js';
import { esc, seededPick, loading, toast } from '../ui.js';
import { DISEASES } from '../data/diseases.js';
import { icon } from '../icons.js';

export const KINDS = {
  lecture:  { ar: 'محاضرة', ic: '📚', cls: 'acc' },
  summary:  { ar: 'ملخص', ic: '📝', cls: 'blue' },
  schedule: { ar: 'البرنامج', ic: '🗓️', cls: 'warn' },
};

export function avatarHtml(p, size = 64, ring = null) {
  const name = (p?.full_name || '?').trim();
  const initials = name.replace(/^(د\.|الدكتور|دكتور|أ\.د\.|م\.د\.)\s*/, '').split(/\s+/).slice(0, 2).map((w) => w[0]).join('');
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = h % 360;
  const inner = p?.avatar_url
    ? `<img src="${esc(p.avatar_url)}" alt="" loading="lazy"/>`
    : `<span style="background:linear-gradient(135deg,hsl(${hue} 55% 42%),hsl(${(hue + 40) % 360} 60% 32%))">${esc(initials)}</span>`;
  return `<span class="av ${ring === true ? 'ring-new' : ring === false ? 'ring-seen' : ''}" style="--s:${size}px">${inner}</span>`;
}

export function ago(d) {
  const s = (Date.now() - new Date(d)) / 1000;
  const rtf = new Intl.RelativeTimeFormat(document.documentElement.lang === 'en' ? 'en' : 'ar', { numeric: 'auto' });
  if (s < 60) return rtf.format(-Math.round(s), 'second');
  if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
  if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
  if (s < 604800) return rtf.format(-Math.round(s / 86400), 'day');
  return new Intl.DateTimeFormat(document.documentElement.lang === 'en' ? 'en' : 'ar-IQ', { dateStyle: 'medium' }).format(new Date(d));
}

export function postCard(l) {
  const k = KINDS[l.kind] || KINDS.lecture;
  const t = l.profiles || {};
  return `<a class="post card" href="#/lecture/${l.id}">
    <div class="post-head">${avatarHtml({ full_name: t.full_name, avatar_url: t.avatar_url }, 40)}
      <div style="min-width:0;flex:1"><b class="ellip">${esc(t.full_name || '')}</b><div class="small dim">${ago(l.created_at)}</div></div>
      <span class="badge ${k.cls}">${k.ic} ${k.ar}</span></div>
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

  const { data: unis } = await sb.from('universities').select('id,name').order('name');
  const uniName = (id) => (unis || []).find((u) => u.id === id)?.name || '';

  el.innerHTML = `
  <div class="page-head">
    <div><h1>${hour < 12 ? 'صباح الخير' : 'مساء الخير'}، ${esc((p.full_name || '').split(' ')[0])} 👋</h1>
    <p id="uniLine">${uni ? `🏛️ ${esc(uniName(uni))}` : ''}</p></div>
    <div class="row">
      ${isAdmin() ? `<select id="uniPick" style="width:auto;max-width:260px"><option value="">— اختر جامعة للعرض —</option>${(unis || []).map((u) => `<option value="${u.id}" ${u.id === uni ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>` : ''}
      ${isTeacher() ? `<a class="btn primary" href="#/teacher">${icon('cap', 18)} لوحة الأستاذ</a>` : ''}
    </div>
  </div>

  ${!uni && !isAdmin() ? `<div class="card" style="margin-bottom:16px;border-color:rgba(var(--acc-rgb),.5)">
    <h3>🏛️ اختر جامعتك لتظهر لك محاضرات أساتذتها</h3>
    <div class="row"><select id="setUni" style="flex:1;min-width:200px"><option value="">— اختر —</option>${(unis || []).map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select>
    <button class="btn primary" id="saveUni">حفظ</button></div></div>` : ''}

  <section class="stories-wrap">
    <div class="row between" style="margin-bottom:8px"><h3 style="margin:0">أساتذة الكلية</h3><span class="small dim" id="storyHint"></span></div>
    <div class="stories" id="stories">${loading()}</div>
  </section>

  <div class="grid" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);margin-top:6px" id="dg">
    <div class="stack">
      <div class="row between"><h3 style="margin:0">آخر المنشورات</h3>
        <div class="seg" id="kindSeg"><button class="on" data-k="">الكل</button><button data-k="lecture">محاضرات</button><button data-k="summary">ملخصات</button><button data-k="schedule">البرنامج</button></div></div>
      <div id="feed" class="stack">${loading()}</div>
    </div>
    <div class="stack">
      <div class="card stat"><div class="row between"><div class="l">المستوى ${lv.lvl} · ${lv.title}</div><b class="mono">${p.xp} XP</b></div><div class="progress" style="margin-top:8px"><i style="width:${lv.pct}%"></i></div></div>
      <div class="tools">
        <a href="#/anatomy" class="tool">${icon('tooth', 22)}<span>التشريح</span></a>
        <a href="#/atlas" class="tool">${icon('layers', 22)}<span>الأطلس</span></a>
        <a href="#/patient" class="tool">${icon('steth', 22)}<span>المريض الافتراضي</span></a>
        <a href="#/tutor" class="tool">${icon('sparkles', 22)}<span>المعلّم الذكي</span></a>
        <a href="#/flashcards" class="tool">${icon('cards', 22)}<span>البطاقات <b id="due"></b></span></a>
        <a href="#/perio" class="tool">${icon('chart', 22)}<span>مخطط اللثة</span></a>
      </div>
      <a class="card" href="#/disease/${dod.id}" style="display:block;color:inherit">
        <div class="small muted">🧬 مرض اليوم</div>
        <h3 style="margin:6px 0">${dod.icon} ${esc(dod.ar)}</h3>
        <p class="small muted clamp2" style="margin:0">${esc(dod.def)}</p>
      </a>
      <div class="card"><h3>🏆 صدارة طلاب الكلية</h3><div id="lb">${loading()}</div></div>
    </div>
  </div>`;
  if (innerWidth < 1000) el.querySelector('#dg').style.gridTemplateColumns = '1fr';

  el.querySelector('#saveUni')?.addEventListener('click', async () => {
    const v = el.querySelector('#setUni').value; if (!v) return;
    const { error } = await sb.from('profiles').update({ university_id: v }).eq('id', p.id);
    if (error) return toast(error.message, 'err');
    await loadProfile(); toast('تم الحفظ ✓', 'ok'); render(el);
  });
  el.querySelector('#uniPick')?.addEventListener('change', (e) => { uni = e.target.value || null; el.querySelector('#uniLine').textContent = uni ? `🏛️ ${uniName(uni)}` : ''; loadAll(); });

  let kind = '';
  el.querySelectorAll('#kindSeg button').forEach((b) => (b.onclick = () => { kind = b.dataset.k; el.querySelectorAll('#kindSeg button').forEach((x) => x.classList.toggle('on', x === b)); loadFeed(); }));

  async function loadStories() {
    const box = el.querySelector('#stories');
    if (!uni) { box.innerHTML = '<p class="small muted">اختر جامعتك لعرض أساتذتها.</p>'; return; }
    const { data, error } = await sb.rpc('university_teachers', { u: uni });
    if (!el.isConnected) return;
    if (error) { box.innerHTML = `<div class="notice small">${esc(error.message.includes('function') ? 'شغّل ملف supabase/migration_v2.sql في Supabase أولاً' : error.message)}</div>`; return; }
    const n = (data || []).filter((t) => t.has_new).length;
    el.querySelector('#storyHint').textContent = n ? `${n} لديهم منشورات جديدة` : '';
    box.innerHTML = data?.length ? data.map((t) => `<a class="story" href="#/prof/${t.id}">${avatarHtml(t, 66, t.posts ? !!t.has_new : null)}<span class="ellip">${esc(t.full_name)}</span></a>`).join('')
      : '<p class="small muted">لا يوجد أساتذة مسجلون في هذه الكلية بعد.</p>';
  }
  async function loadFeed() {
    const box = el.querySelector('#feed');
    if (!uni) { box.innerHTML = ''; return; }
    let q = sb.from('lectures').select('id,title,description,subject,stage,kind,file_type,video_url,created_at,profiles(full_name,avatar_url)').eq('university_id', uni).order('created_at', { ascending: false }).limit(25);
    if (kind) q = q.eq('kind', kind);
    const { data, error } = await q;
    if (!el.isConnected) return;
    box.innerHTML = error ? `<div class="notice small">${esc(error.message)}</div>`
      : data?.length ? data.map(postCard).join('') : '<div class="card empty"><div class="big">📭</div><p>لا توجد منشورات بعد.</p></div>';
  }
  async function loadSide() {
    const [due, lb] = await Promise.all([
      sb.from('flashcards').select('id', { count: 'exact', head: true }).lte('due', new Date().toISOString()),
      uni ? sb.from('profiles').select('id,full_name,xp').eq('role', 'student').eq('university_id', uni).order('xp', { ascending: false }).limit(10) : Promise.resolve({ data: [] }),
    ]);
    if (!el.isConnected) return;
    if (due.count) el.querySelector('#due').textContent = `(${due.count})`;
    el.querySelector('#lb').innerHTML = lb.data?.length ? lb.data.map((u, i) => `<div class="lb-row" ${u.id === p.id ? 'style="background:rgba(var(--acc-rgb),.08);border-radius:10px;padding-inline:6px"' : ''}>
      <span class="rank ${i < 3 ? 'r' + (i + 1) : ''}">${i + 1}</span><span style="flex:1">${esc(u.full_name)}<br/><span class="small dim">Lv ${level(u.xp).lvl}</span></span><b class="mono">${u.xp}</b></div>`).join('') : '<p class="small muted">لا يوجد طلاب بعد.</p>';
  }
  function loadAll() { loadStories(); loadFeed(); loadSide(); }
  loadAll();
}
