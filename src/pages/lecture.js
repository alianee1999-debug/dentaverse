import { sb } from '../supabase.js';
import { state, addXP } from '../state.js';
import { ai, pdfText } from '../ai.js';
import { esc, md, toast, fmtDate, loading, go } from '../ui.js';

export function ytEmbed(url) {
  const m = /(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/.exec(url || '');
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null;
}

export async function render(el, { params }) {
  el.innerHTML = loading();
  const { data: L, error } = await sb.from('lectures').select('*, profiles(full_name)').eq('id', params[0]).single();
  if (error || !L) { el.innerHTML = '<div class="notice">المحاضرة غير موجودة.</div>'; return; }
  sb.rpc('bump_lecture_view', { lid: L.id }).then(() => {});
  let fileUrl = null;
  if (L.file_path) { const { data } = await sb.storage.from('lectures').createSignedUrl(L.file_path, 3600); fileUrl = data?.signedUrl; }
  const yt = ytEmbed(L.video_url);
  const { data: quizzes } = await sb.from('quizzes').select('id,title,questions').eq('lecture_id', L.id);
  let lectureText = null, chat = [];

  el.innerHTML = `
  <div class="page-head">
    <div><a href="#/lectures" class="small">← المحاضرات</a><h1 style="margin-top:6px">${esc(L.title)}</h1>
    <p>${esc(L.subject)}${L.stage ? ` · المرحلة ${L.stage}` : ''} · 👨‍🏫 ${esc(L.profiles?.full_name || '')} · ${fmtDate(L.created_at)}</p></div>
    ${fileUrl ? `<a class="btn" href="${fileUrl}" target="_blank" rel="noopener">⬇️ تحميل الملف</a>` : ''}
  </div>
  <div class="grid" style="grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);align-items:start" id="lg">
    <div class="stack">
      ${yt ? `<iframe class="video-frame" src="${yt}" allowfullscreen></iframe>` : L.video_url ? `<video class="video-frame" src="${esc(L.video_url)}" controls></video>` : ''}
      ${fileUrl && L.file_type === 'pdf' ? `<iframe class="doc-frame" src="${fileUrl}#view=FitH"></iframe>` : ''}
      ${fileUrl && L.file_type === 'image' ? `<img src="${fileUrl}" style="width:100%;border-radius:16px"/>` : ''}
      ${fileUrl && L.file_type === 'video' ? `<video class="video-frame" src="${fileUrl}" controls></video>` : ''}
      ${fileUrl && !['pdf', 'image', 'video'].includes(L.file_type) ? `<div class="card">📎 الملف من نوع <b>${esc(L.file_type)}</b> — استخدم زر التحميل لفتحه.</div>` : ''}
      ${L.description ? `<div class="card"><h3>📝 وصف المحاضرة</h3><p style="white-space:pre-wrap;margin:0">${esc(L.description)}</p></div>` : ''}
    </div>
    <div class="stack">
      ${quizzes?.length ? `<div class="card"><h3>🧪 اختبارات المحاضرة</h3>${quizzes.map((q) => `<a href="#/quiz/${q.id}" class="lb-row" style="color:inherit"><span style="flex:1">${esc(q.title)}</span><span class="badge acc">${q.questions.length} سؤال</span></a>`).join('')}</div>` : ''}
      <div class="card">
        <h3>✨ مساعد المحاضرة الذكي</h3>
        <div class="row"><button class="btn sm" id="sum">📋 لخّص</button><button class="btn sm" id="cards">🃏 بطاقات</button></div>
        <div class="chat-log" id="log" style="max-height:420px;margin-top:12px"></div>
        <div class="composer"><textarea class="input" id="inp" rows="1" placeholder="اسأل عن المحاضرة…"></textarea><button class="btn primary" id="send">↵</button></div>
      </div>
    </div>
  </div>`;
  if (innerWidth < 1000) el.querySelector('#lg').style.gridTemplateColumns = '1fr';
  const log = el.querySelector('#log');

  async function getText() {
    if (lectureText !== null) return lectureText;
    lectureText = `العنوان: ${L.title}\nالمادة: ${L.subject}\nالوصف: ${L.description || ''}`;
    if (fileUrl && L.file_type === 'pdf') {
      toast('جارٍ قراءة ملف PDF…');
      try { lectureText += '\n\n' + (await pdfText(fileUrl)); } catch (e) { console.warn(e); toast('تعذر استخراج نص PDF، سنعتمد على الوصف', 'err'); }
    }
    return lectureText;
  }
  const draw = () => { log.innerHTML = chat.map((m) => `<div class="msg ${m.role === 'user' ? 'user' : 'ai'}">${m.role === 'user' ? esc(m.content) : md(m.content)}</div>`).join(''); log.scrollTop = log.scrollHeight; };
  async function ask(mode, content) {
    chat.push({ role: 'user', content }); draw();
    log.insertAdjacentHTML('beforeend', '<div class="msg ai"><span class="spinner"></span></div>');
    try {
      const context = await getText();
      const r = await ai(mode, { context, messages: mode === 'lecture' ? chat : [{ role: 'user', content }] });
      chat.push({ role: 'assistant', content: r.text }); addXP(1);
    } catch (e) { toast(e.message, 'err'); chat.pop(); }
    draw();
  }
  el.querySelector('#sum').onclick = () => ask('summarize', 'لخّص هذه المحاضرة');
  el.querySelector('#send').onclick = () => { const v = el.querySelector('#inp').value.trim(); if (v) { el.querySelector('#inp').value = ''; ask('lecture', v); } };
  el.querySelector('#inp').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); el.querySelector('#send').click(); } });
  el.querySelector('#cards').onclick = async (e) => {
    e.target.disabled = true; e.target.innerHTML = '<span class="spinner"></span>';
    try {
      const r = await ai('flashcards', { context: await getText(), messages: [{ role: 'user', content: 'أنشئ 12 بطاقة من هذه المحاضرة' }] });
      const rows = (r.json.cards || []).map((c) => ({ user_id: state.session.user.id, deck: L.title.slice(0, 50), front: c.front, back: c.back }));
      const { error } = await sb.from('flashcards').insert(rows);
      if (error) throw error;
      toast(`أُضيفت ${rows.length} بطاقة إلى مجموعة "${L.title}"`, 'ok'); addXP(3);
      setTimeout(() => go('flashcards'), 800);
    } catch (err) { toast(err.message, 'err'); }
    e.target.disabled = false; e.target.textContent = '🃏 بطاقات';
  };
}
