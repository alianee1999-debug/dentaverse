// صفحة الأستاذ: منشوراته (محاضرات، ملخصات، البرنامج). فتحها يُطفئ الحلقة الحمراء.
import { sb } from '../supabase.js';
import { state } from '../state.js';
import { esc, loading, go } from '../ui.js';
import { avatarHtml, postCard, KINDS } from './dashboard.js';

export async function render(el, { params }) {
  const id = params[0];
  el.innerHTML = loading();
  const [{ data: t }, { data: posts, error }] = await Promise.all([
    sb.from('profiles').select('id,full_name,department,avatar_url,role,university_id').eq('id', id).maybeSingle(),
    sb.from('lectures').select('id,title,description,subject,stage,kind,file_type,video_url,created_at,profiles(full_name,avatar_url)').eq('teacher_id', id).order('created_at', { ascending: false }).limit(100),
  ]);
  if (!t || t.role !== 'teacher') { el.innerHTML = '<div class="notice">الأستاذ غير موجود.</div>'; return; }
  // تسجيل المشاهدة: تختفي الحلقة الحمراء حتى ينشر الأستاذ شيئاً جديداً
  if (state.session) sb.from('teacher_seen').upsert({ user_id: state.session.user.id, teacher_id: id, seen_at: new Date().toISOString() }).then(() => {});

  const count = (k) => (posts || []).filter((p) => p.kind === k).length;
  let kind = '';
  el.innerHTML = `
  <a href="#/dashboard" class="small">← الرئيسية</a>
  <div class="prof-head card">
    ${avatarHtml(t, 92)}
    <div style="min-width:0">
      <h1 style="margin:0;font-size:1.4rem">${esc(t.full_name)}</h1>
      <p class="muted" style="margin:2px 0 8px">${esc(t.department || 'أستاذ')}</p>
      <div class="row small" style="gap:14px">
        <span><b>${count('lecture')}</b> محاضرة</span><span><b>${count('summary')}</b> ملخص</span><span><b>${count('schedule')}</b> برنامج</span>
      </div>
    </div>
  </div>
  <div class="seg" id="kindSeg" style="margin:14px 0">
    <button class="on" data-k="">الكل</button>
    ${Object.entries(KINDS).map(([k, v]) => `<button data-k="${k}">${v.ic} ${v.ar}</button>`).join('')}
  </div>
  <div id="list" class="stack" style="max-width:820px"></div>`;

  const draw = () => {
    const items = (posts || []).filter((p) => !kind || p.kind === kind);
    el.querySelector('#list').innerHTML = error ? `<div class="notice">${esc(error.message)}</div>`
      : items.length ? items.map(postCard).join('') : '<div class="card empty"><div class="big">📭</div><p>لا توجد منشورات بعد.</p></div>';
  };
  el.querySelectorAll('#kindSeg button').forEach((b) => (b.onclick = () => { kind = b.dataset.k; el.querySelectorAll('#kindSeg button').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
  draw();
}
