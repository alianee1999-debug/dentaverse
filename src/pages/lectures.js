import { sb } from '../supabase.js';
import { state } from '../state.js';
import { esc, fmtDate, loading, empty, go } from '../ui.js';
import { CONFIG } from '../config.js';

export async function render(el) {
  const p = state.profile;
  let stage = p.role === 'student' && p.stage ? String(p.stage) : '', subject = '', q = '';
  el.innerHTML = `
  <div class="page-head"><div><h1>📚 المحاضرات</h1><p>محاضرات أساتذتك مع أدوات ذكية: تلخيص، سؤال المحاضرة، بطاقات واختبارات.</p></div></div>
  <div class="card row" style="margin-bottom:16px">
    <input class="input" id="q" placeholder="ابحث في العناوين…" style="flex:2;min-width:200px"/>
    <select id="stage" style="flex:1;min-width:140px"><option value="">كل المراحل</option>${Array.from({ length: CONFIG.STAGES }, (_, i) => `<option value="${i + 1}" ${stage === String(i + 1) ? 'selected' : ''}>المرحلة ${i + 1}</option>`).join('')}</select>
    <select id="subj" style="flex:1;min-width:160px"><option value="">كل المواد</option>${CONFIG.SUBJECTS.map((s) => `<option>${esc(s)}</option>`).join('')}</select>
  </div>
  <div class="grid auto" id="list">${loading()}</div>`;

  async function load() {
    let qy = sb.from('lectures').select('id,title,subject,stage,kind,description,file_type,video_url,views,created_at,profiles(full_name)').order('created_at', { ascending: false }).limit(60);
    if (stage) qy = qy.eq('stage', +stage);
    if (subject) qy = qy.eq('subject', subject);
    if (q) qy = qy.ilike('title', `%${q}%`);
    const { data, error } = await qy;
    if (!el.isConnected) return;
    const list = el.querySelector('#list');
    if (error) { list.innerHTML = `<div class="notice">${esc(error.message)}</div>`; return; }
    list.innerHTML = data.length ? data.map((l) => `
      <div class="card lec-card" data-id="${l.id}">
        <div class="lec-thumb">${l.video_url ? '🎬' : l.file_type === 'pdf' ? '📕' : l.file_type === 'image' ? '🖼️' : '📄'}</div>
        <div class="row between"><span class="badge acc">${esc(l.subject)}</span><span class="badge">${l.stage ? `المرحلة ${l.stage}` : ({ summary: '📝 ملخص', schedule: '🗓️ برنامج' }[l.kind] || 'كل المراحل')}</span></div>
        <h3 style="margin:0">${esc(l.title)}</h3>
        <p class="small muted" style="margin:0">${esc((l.description || '').slice(0, 100))}</p>
        <div class="row between small dim"><span>👨‍🏫 ${esc(l.profiles?.full_name || '')}</span><span>👁️ ${l.views ?? 0} · ${fmtDate(l.created_at)}</span></div>
      </div>`).join('') : empty('📭', 'لا توجد محاضرات مطابقة.');
    list.querySelectorAll('.lec-card').forEach((c) => c.onclick = () => go('lecture/' + c.dataset.id));
  }
  let t;
  el.querySelector('#q').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { q = e.target.value.trim(); load(); }, 300); };
  el.querySelector('#stage').onchange = (e) => { stage = e.target.value; load(); };
  el.querySelector('#subj').onchange = (e) => { subject = e.target.value; load(); };
  load();
}
