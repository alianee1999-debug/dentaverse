import { sb } from '../supabase.js';
import { state } from '../state.js';
import { esc, toast, fmtDate, loading } from '../ui.js';

export async function render(el) {
  el.innerHTML = `
  <div class="page-head"><div><h1>🛡️ لوحة الأدمن</h1><p>إدارة المستخدمين والأدوار والمحتوى.</p></div></div>
  <div class="grid g4" id="stats" style="margin-bottom:16px">${loading()}</div>
  <div class="card" style="margin-bottom:16px"><h3>⏳ طلبات الأساتذة بانتظار الموافقة</h3><div id="pending">${loading()}</div></div>
  <div class="card" style="margin-bottom:16px">
    <div class="row between"><h3 style="margin:0">👥 المستخدمون</h3>
      <div class="row"><input class="input" id="q" placeholder="بحث بالاسم أو البريد…" style="width:240px"/>
      <select id="rf" style="width:auto"><option value="">كل الأدوار</option><option value="student">طلاب</option><option value="teacher">أساتذة</option><option value="admin">أدمن</option></select></div></div>
    <div id="users" style="overflow-x:auto;margin-top:12px">${loading()}</div>
  </div>
  <div class="card"><h3>📚 كل المحاضرات</h3><div id="lecs" style="overflow-x:auto">${loading()}</div></div>`;

  const me = state.session.user.id;
  async function stats() {
    const c = (t, f) => { let q = sb.from(t).select('id', { count: 'exact', head: true }); if (f) q = f(q); return q; };
    const [s, t, p, l, q, a, cs] = await Promise.all([
      c('profiles', (q) => q.eq('role', 'student')), c('profiles', (q) => q.eq('role', 'teacher').eq('status', 'active')),
      c('profiles', (q) => q.eq('status', 'pending')), c('lectures'), c('quizzes'), c('quiz_attempts'), c('case_sessions'),
    ]);
    el.querySelector('#stats').innerHTML = [['🎓 الطلاب', s.count], ['👨‍🏫 الأساتذة', t.count], ['⏳ بانتظار الموافقة', p.count], ['📚 المحاضرات', l.count], ['🧪 الاختبارات', q.count], ['✍️ محاولات الاختبار', a.count], ['🧑‍⚕️ حالات المريض الافتراضي', cs.count]]
      .map(([k, v]) => `<div class="card stat"><div class="l">${k}</div><div class="v">${v ?? 0}</div></div>`).join('');
  }

  async function pending() {
    const { data } = await sb.from('profiles').select('*').eq('status', 'pending').order('created_at');
    el.querySelector('#pending').innerHTML = data?.length ? data.map((u) => `<div class="lb-row">
      <span style="flex:1"><b>${esc(u.full_name)}</b> <span class="mono small dim">${esc(u.email)}</span><br/><span class="small muted">${esc(u.department || '')} · ${fmtDate(u.created_at)}</span></span>
      <button class="btn sm primary" data-ok="${u.id}">✓ قبول</button><button class="btn sm danger" data-no="${u.id}">✕ رفض</button></div>`).join('')
      : '<p class="muted small">لا طلبات معلقة 🎉</p>';
    el.querySelectorAll('[data-ok]').forEach((b) => b.onclick = () => upd(b.dataset.ok, { status: 'active' }));
    el.querySelectorAll('[data-no]').forEach((b) => b.onclick = () => upd(b.dataset.no, { status: 'suspended', role: 'student' }));
  }

  let q = '', rf = '';
  async function users() {
    let qy = sb.from('profiles').select('*').order('created_at', { ascending: false }).limit(200);
    if (rf) qy = qy.eq('role', rf);
    if (q) qy = qy.or(`full_name.ilike.%${q.replace(/[,()]/g, '')}%,email.ilike.%${q.replace(/[,()]/g, '')}%`);
    const { data, error } = await qy;
    if (error) { el.querySelector('#users').innerHTML = `<div class="notice">${esc(error.message)}</div>`; return; }
    el.querySelector('#users').innerHTML = `<table class="table"><thead><tr><th>الاسم</th><th>البريد</th><th>الدور</th><th>الحالة</th><th>المرحلة</th><th>XP</th><th></th></tr></thead><tbody>
      ${data.map((u) => `<tr><td>${esc(u.full_name)}</td><td class="mono small">${esc(u.email)}</td>
        <td><select data-role="${u.id}" ${u.id === me ? 'disabled' : ''} style="padding:6px 8px">${['student', 'teacher', 'admin'].map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${{ student: 'طالب', teacher: 'أستاذ', admin: 'أدمن' }[r]}</option>`).join('')}</select></td>
        <td><span class="badge ${u.status === 'active' ? 'ok' : u.status === 'pending' ? 'warn' : 'danger'}">${{ active: 'نشط', pending: 'معلق', suspended: 'موقوف' }[u.status]}</span></td>
        <td>${u.stage || '—'}</td><td class="mono">${u.xp}</td>
        <td class="row">${u.id !== me ? (u.status === 'suspended' ? `<button class="btn sm" data-act="${u.id}">تفعيل</button>` : `<button class="btn sm danger" data-sus="${u.id}">إيقاف</button>`) : ''}</td></tr>`).join('')}</tbody></table>`;
    el.querySelectorAll('[data-role]').forEach((s) => s.onchange = () => upd(s.dataset.role, { role: s.value, status: 'active' }));
    el.querySelectorAll('[data-sus]').forEach((b) => b.onclick = () => confirm('إيقاف هذا المستخدم؟') && upd(b.dataset.sus, { status: 'suspended' }));
    el.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => upd(b.dataset.act, { status: 'active' }));
  }

  async function lecs() {
    const { data } = await sb.from('lectures').select('id,title,subject,stage,views,created_at,file_path,profiles(full_name)').order('created_at', { ascending: false }).limit(100);
    el.querySelector('#lecs').innerHTML = data?.length ? `<table class="table"><tr><th>العنوان</th><th>الأستاذ</th><th>المادة</th><th>المرحلة</th><th>المشاهدات</th><th></th></tr>
      ${data.map((l) => `<tr><td><a href="#/lecture/${l.id}">${esc(l.title)}</a></td><td>${esc(l.profiles?.full_name)}</td><td>${esc(l.subject)}</td><td>${l.stage}</td><td>${l.views}</td>
      <td><button class="btn sm danger" data-dl="${l.id}" data-p="${esc(l.file_path || '')}">حذف</button></td></tr>`).join('')}</table>` : '<p class="muted small">لا محاضرات.</p>';
    el.querySelectorAll('[data-dl]').forEach((b) => b.onclick = async () => {
      if (!confirm('حذف المحاضرة؟')) return;
      if (b.dataset.p) await sb.storage.from('lectures').remove([b.dataset.p]);
      await sb.from('lectures').delete().eq('id', b.dataset.dl); lecs(); stats();
    });
  }

  async function upd(id, patch) {
    const { error } = await sb.from('profiles').update(patch).eq('id', id);
    toast(error ? error.message : 'تم التحديث ✓', error ? 'err' : 'ok');
    pending(); users(); stats();
  }

  let t;
  el.querySelector('#q').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { q = e.target.value.trim(); users(); }, 300); };
  el.querySelector('#rf').onchange = (e) => { rf = e.target.value; users(); };
  stats(); pending(); users(); lecs();
}
