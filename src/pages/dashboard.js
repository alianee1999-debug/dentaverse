import { sb } from '../supabase.js';
import { state, level, isTeacher } from '../state.js';
import { esc, fmtDate, seededPick, loading } from '../ui.js';
import { DISEASES } from '../data/diseases.js';

const TIPS = [
  'قاعدة SLOB: الجسم الذي يتحرك بنفس اتجاه الأنبوب يكون لسانياً (Same Lingual, Opposite Buccal).',
  'الرحى الأولى العلوية لديها قناة MB2 في نحو 60% من الحالات — ابحث عنها دائماً.',
  'عمق الميزاب اللثوي الطبيعي 1–3 ملم، والعرض البيولوجي ≈ 2.04 ملم.',
  'اختبار البرد الذي يستمر ألمه أكثر من 30 ثانية يشير لالتهاب لب غير عكوس.',
  'نسبة التاج إلى الجذر المثالية للدعامة 1:2، والحد الأدنى المقبول 1:1.',
  'الكلورهيكسيدين 0.12% يرتبط بالأسطح (Substantivity) لمدة تصل إلى 12 ساعة.',
  'جرعة الليدوكائين القصوى مع الأدرينالين: 7 ملغ/كغ (بحد أقصى 500 ملغ).',
];

export async function render(el) {
  const p = state.profile;
  const lv = level(p.xp);
  const today = new Date().toISOString().slice(0, 10);
  const dod = seededPick(DISEASES, today);
  const hour = new Date().getHours();
  el.innerHTML = `
  <div class="page-head">
    <div><h1>${hour < 12 ? 'صباح الخير' : 'مساء الخير'}، ${esc(p.full_name.split(' ')[0])} 👋</h1>
    <p>${p.role === 'student' ? `المرحلة ${p.stage || '—'} · ` : ''}${lv.title}</p></div>
    ${isTeacher() ? '<a class="btn primary" href="#/teacher">🎓 لوحة الأستاذ</a>' : ''}
  </div>
  <div class="grid g4" style="margin-bottom:16px">
    <div class="card stat"><div class="l">المستوى ${lv.lvl}</div><div class="v">${p.xp} <span class="small muted">XP</span></div><div class="progress"><i style="width:${lv.pct}%"></i></div><div class="small dim" style="margin-top:4px">${lv.next - p.xp} XP للمستوى التالي</div></div>
    <div class="card stat"><div class="l">بطاقات مستحقة</div><div class="v" id="sDue">…</div><a class="small" href="#/flashcards">راجع الآن ←</a></div>
    <div class="card stat"><div class="l">حالات سريرية منجزة</div><div class="v" id="sCases">…</div><a class="small" href="#/patient">حالة جديدة ←</a></div>
    <div class="card stat"><div class="l">اختبارات منجزة</div><div class="v" id="sQuiz">…</div><a class="small" href="#/lectures">المحاضرات ←</a></div>
  </div>
  <div class="grid" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)" id="dg">
    <div class="stack">
      <div class="card"><div class="row between"><h3>📚 أحدث المحاضرات${p.stage ? ` للمرحلة ${p.stage}` : ''}</h3><a href="#/lectures" class="small">الكل ←</a></div><div id="lecs">${loading()}</div></div>
      <div class="card"><h3>📢 الإعلانات</h3><div id="ann">${loading()}</div></div>
    </div>
    <div class="stack">
      <a class="card" href="#/disease/${dod.id}" style="display:block;color:inherit">
        <div class="small muted">🧬 مرض اليوم</div>
        <h3 style="margin:6px 0">${dod.icon} ${esc(dod.ar)}</h3>
        <p class="small muted" style="margin:0">${esc(dod.def.slice(0, 140))}…</p>
      </a>
      <div class="card"><div class="small muted">💡 معلومة سريرية</div><p style="margin:6px 0 0">${esc(seededPick(TIPS, today + 'x'))}</p></div>
      <div class="card"><h3>🏆 لوحة الصدارة</h3><div id="lb">${loading()}</div></div>
    </div>
  </div>`;
  if (innerWidth < 1000) el.querySelector('#dg').style.gridTemplateColumns = '1fr';

  const uid = state.session.user.id;
  const [due, cases, quizzes, lecs, ann, lb] = await Promise.all([
    sb.from('flashcards').select('id', { count: 'exact', head: true }).lte('due', new Date().toISOString()),
    sb.from('case_sessions').select('id', { count: 'exact', head: true }).eq('user_id', uid),
    sb.from('quiz_attempts').select('id', { count: 'exact', head: true }).eq('student_id', uid),
    (() => { let q = sb.from('lectures').select('id,title,subject,stage,created_at,file_type,video_url').order('created_at', { ascending: false }).limit(5); if (p.role === 'student' && p.stage) q = q.eq('stage', p.stage); return q; })(),
    sb.from('announcements').select('body,created_at,stage,profiles(full_name)').order('created_at', { ascending: false }).limit(5),
    sb.from('profiles').select('id,full_name,xp,stage').eq('role', 'student').order('xp', { ascending: false }).limit(10),
  ]);
  if (!el.isConnected) return;
  el.querySelector('#sDue').textContent = due.count ?? 0;
  el.querySelector('#sCases').textContent = cases.count ?? 0;
  el.querySelector('#sQuiz').textContent = quizzes.count ?? 0;
  el.querySelector('#lecs').innerHTML = lecs.data?.length ? lecs.data.map((l) => `<a href="#/lecture/${l.id}" class="lb-row" style="color:inherit">
      <span style="font-size:22px">${l.video_url ? '🎬' : l.file_type === 'pdf' ? '📕' : '📄'}</span>
      <span style="flex:1"><b>${esc(l.title)}</b><br/><span class="small muted">${esc(l.subject)} · ${fmtDate(l.created_at)}</span></span></a>`).join('') : '<p class="muted small">لا محاضرات بعد.</p>';
  el.querySelector('#ann').innerHTML = ann.data?.filter((a) => !a.stage || p.role !== 'student' || a.stage === p.stage).map((a) => `<div class="lb-row"><span style="flex:1">${esc(a.body)}<br/><span class="small dim">${esc(a.profiles?.full_name || '')} · ${fmtDate(a.created_at)}</span></span></div>`).join('') || '<p class="muted small">لا إعلانات.</p>';
  el.querySelector('#lb').innerHTML = lb.data?.map((u, i) => `<div class="lb-row" ${u.id === uid ? 'style="background:rgba(62,224,201,.08);border-radius:10px;padding-inline:6px"' : ''}>
      <span class="rank ${i < 3 ? 'r' + (i + 1) : ''}">${i + 1}</span><span style="flex:1">${esc(u.full_name)}<br/><span class="small dim">المرحلة ${u.stage || '—'} · Lv ${level(u.xp).lvl}</span></span><b class="mono">${u.xp}</b></div>`).join('') || '';
}
