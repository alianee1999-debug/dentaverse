import { sb } from '../supabase.js';
import { state } from '../state.js';
import { ai, pdfText } from '../ai.js';
import { esc, toast, fmtDate, loading, empty } from '../ui.js';
import { CONFIG } from '../config.js';
import { loadProfile } from '../state.js';
import { avatarHtml } from './dashboard.js';

// قصّ الصورة مربعاً وتصغيرها قبل الرفع
function squareImage(file, size) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(img.width, img.height), c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url); c.toBlob((b) => (b ? res(b) : rej(new Error('تعذر معالجة الصورة'))), 'image/jpeg', 0.88);
    };
    img.onerror = rej; img.src = url;
  });
}

const KIND_OPTS = [['lecture', '📚 محاضرة'], ['summary', '📝 ملخص محاضرة'], ['schedule', '🗓️ البرنامج (جدول المحاضرات)']];
const TABS = [['upload', '⬆️ نشر جديد'], ['mine', '📚 منشوراتي'], ['me', '👤 صورتي'], ['quiz', '🧪 مولّد الاختبارات'], ['results', '📈 النتائج'], ['ann', '📢 الإعلانات']];

function typeOf(file) {
  const n = file.name.toLowerCase();
  if (n.endsWith('.pdf')) return 'pdf';
  if (/\.(png|jpe?g|webp|gif)$/.test(n)) return 'image';
  if (/\.(mp4|webm|mov)$/.test(n)) return 'video';
  if (/\.(pptx?|key)$/.test(n)) return 'pptx';
  if (/\.(docx?)$/.test(n)) return 'docx';
  return n.split('.').pop();
}

export async function render(el, { query }) {
  let tab = query.tab || 'upload';
  const uid = state.session.user.id;
  el.innerHTML = `
  <div class="page-head"><div><h1>🎓 لوحة الأستاذ</h1><p>انشر محاضراتك وملخصاتها والبرنامج لطلاب كليتك، وولّد اختبارات بالذكاء الاصطناعي.</p></div></div>
  <div class="tabs-scroll" id="tabs">${TABS.map(([k, t]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div>
  <div id="body"></div>`;
  const body = el.querySelector('#body');
  el.querySelectorAll('#tabs button').forEach((b) => b.onclick = () => { tab = b.dataset.t; el.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x === b)); show(); });

  const stageOpts = (sel) => Array.from({ length: CONFIG.STAGES }, (_, i) => `<option value="${i + 1}" ${sel == i + 1 ? 'selected' : ''}>المرحلة ${i + 1}</option>`).join('');
  const myLectures = async () => (await sb.from('lectures').select('*').eq('teacher_id', uid).order('created_at', { ascending: false })).data || [];

  async function show() {
    body.innerHTML = loading();
    if (tab === 'upload') return upload();
    if (tab === 'mine') return mine();
    if (tab === 'me') return me();
    if (tab === 'quiz') return quizGen();
    if (tab === 'results') return results();
    if (tab === 'ann') return announcements();
  }

  // ---------- رفع محاضرة ----------
  function upload() {
    body.innerHTML = `<form class="card pad-lg" id="f" style="max-width:820px">
      <div class="grid g2">
        <div class="field" style="grid-column:1/-1"><label class="f">نوع المنشور *</label>
          <div class="kind-pick" id="kindSeg">${KIND_OPTS.map(([k, t], i) => `<button type="button" data-k="${k}" class="${i ? '' : 'on'}"><span class="kp-ic">${t.split(' ')[0]}</span><span>${t.split(' ').slice(1).join(' ').replace(/ \(.*\)/, '')}</span></button>`).join('')}</div></div>
        <div class="field"><label class="f">العنوان *</label><input class="input" name="title" required/></div>
        <div class="field"><label class="f">المادة</label><select name="subject"><option value="عام">— عام —</option>${CONFIG.SUBJECTS.map((s) => `<option ${s === state.profile.department ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
        <div class="field"><label class="f">المرحلة</label><select name="stage"><option value="">كل المراحل</option>${stageOpts()}</select></div>
        <div class="field"><label class="f">رابط فيديو (يوتيوب أو مباشر)</label><input class="input mono" name="video_url" placeholder="https://youtube.com/…"/></div>
      </div>
      <div class="field"><label class="f">الوصف / النقاط الرئيسية (يستخدمه الذكاء الاصطناعي أيضاً)</label><textarea name="description" class="input" rows="4"></textarea></div>
      <div class="field"><label class="f">الملف (PDF، PowerPoint، صورة، فيديو — حتى 100 ميغابايت)</label>
        <label class="card" style="display:block;text-align:center;border-style:dashed;cursor:pointer;padding:30px" id="drop">
          <div style="font-size:36px">📤</div><div id="fname" class="muted">اسحب الملف هنا أو انقر للاختيار</div>
          <input type="file" name="file" hidden accept=".pdf,.ppt,.pptx,.doc,.docx,image/*,video/*"/></label></div>
      <div class="progress hidden" id="prog" style="margin-bottom:12px"><i style="width:0"></i></div>
      <button class="btn primary lg">🚀 نشر للطلبة</button>
    </form>`;
    const f = body.querySelector('#f'), fileInput = f.querySelector('[name=file]');
    let kind = 'lecture';
    f.querySelectorAll('#kindSeg button').forEach((b) => (b.onclick = () => { kind = b.dataset.k; f.querySelectorAll('#kindSeg button').forEach((x) => x.classList.toggle('on', x === b)); }));
    const drop = body.querySelector('#drop');
    fileInput.onchange = () => { body.querySelector('#fname').textContent = fileInput.files[0]?.name || ''; };
    drop.ondragover = (e) => { e.preventDefault(); drop.style.borderColor = 'var(--accent)'; };
    drop.ondrop = (e) => { e.preventDefault(); fileInput.files = e.dataTransfer.files; fileInput.onchange(); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(f); const file = fileInput.files[0];
      if (!file && !fd.get('video_url') && !fd.get('description')) return toast('أضف ملفاً أو فيديو أو وصفاً', 'err');
      const btn = f.querySelector('button.primary'); btn.disabled = true;
      const prog = body.querySelector('#prog'); prog.classList.remove('hidden');
      try {
        let file_path = null, file_type = null;
        if (file) {
          prog.firstElementChild.style.width = '30%';
          const safe = file.name.replace(/[^\w.\-]+/g, '_').slice(-80);
          file_path = `${uid}/${Date.now()}_${safe}`;
          file_type = typeOf(file);
          const { error } = await sb.storage.from('lectures').upload(file_path, file, { contentType: file.type || undefined });
          if (error) throw error;
        }
        prog.firstElementChild.style.width = '80%';
        const { error } = await sb.from('lectures').insert({
          teacher_id: uid, kind, title: fd.get('title'), subject: fd.get('subject') || 'عام', stage: fd.get('stage') ? +fd.get('stage') : null,
          description: fd.get('description'), video_url: fd.get('video_url') || null, file_path, file_type,
        });
        if (error) throw error;
        prog.firstElementChild.style.width = '100%';
        toast('تم النشر ✓ — ستظهر حلقة حمراء حول صورتك عند طلابك', 'ok');
        tab = 'mine'; el.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x.dataset.t === 'mine')); show();
      } catch (err) { toast(err.message, 'err'); btn.disabled = false; prog.classList.add('hidden'); }
    };
  }

  // ---------- صورتي ----------
  async function me() {
    const p = state.profile;
    body.innerHTML = `<div class="card pad-lg" style="max-width:560px">
      <div class="row" style="gap:16px">${avatarHtml(p, 84)}<div><h3 style="margin:0">${esc(p.full_name)}</h3><p class="small muted" style="margin:4px 0 0">تظهر صورتك في دائرة على الصفحة الرئيسية لطلاب كليتك، وتتحول إلى حلقة حمراء عندما تنشر شيئاً جديداً.</p></div></div>
      <div class="field" style="margin-top:16px"><label class="f">صورة شخصية (مربعة يفضّل، حتى 2 ميغابايت)</label><input type="file" id="av" accept="image/*" class="input"/></div>
      <div class="field"><label class="f">القسم / التخصص (يظهر تحت اسمك)</label><select id="dep"><option value="">—</option>${CONFIG.SUBJECTS.map((s) => `<option ${s === p.department ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
      <button class="btn primary" id="saveMe">حفظ</button></div>`;
    body.querySelector('#saveMe').onclick = async (e) => {
      e.target.disabled = true;
      try {
        const patch = { department: body.querySelector('#dep').value || null };
        const file = body.querySelector('#av').files[0];
        if (file) {
          const blob = await squareImage(file, 400);
          const path = `${uid}/avatar-${Date.now()}.jpg`;
          const { error } = await sb.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: true });
          if (error) throw error;
          patch.avatar_url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;
        }
        const { error } = await sb.from('profiles').update(patch).eq('id', uid);
        if (error) throw error;
        await loadProfile(); toast('تم الحفظ ✓', 'ok'); me();
      } catch (err) { toast(err.message, 'err'); e.target.disabled = false; }
    };
  }

  // ---------- محاضراتي ----------
  async function mine() {
    const list = await myLectures();
    body.innerHTML = list.length ? `<div class="card"><table class="table"><thead><tr><th>النوع</th><th>العنوان</th><th>المرحلة</th><th>المشاهدات</th><th>التاريخ</th><th></th></tr></thead><tbody>
      ${list.map((l) => `<tr><td>${(KIND_OPTS.find(([k]) => k === l.kind) || KIND_OPTS[0])[1]}</td><td><a href="#/lecture/${l.id}">${esc(l.title)}</a></td><td>${l.stage || 'الكل'}</td><td>${l.views}</td><td class="small">${fmtDate(l.created_at)}</td>
      <td class="row"><button class="btn sm" data-q="${l.id}">🧪 اختبار</button><button class="btn sm danger" data-del="${l.id}" data-path="${esc(l.file_path || '')}">حذف</button></td></tr>`).join('')}</tbody></table></div>`
      : `<div class="card">${empty('📭', 'لم تنشر أي محاضرة بعد.')}</div>`;
    body.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => {
      if (!confirm('حذف المحاضرة نهائياً مع اختباراتها؟')) return;
      if (b.dataset.path) await sb.storage.from('lectures').remove([b.dataset.path]);
      const { error } = await sb.from('lectures').delete().eq('id', b.dataset.del);
      toast(error ? error.message : 'تم الحذف', error ? 'err' : 'ok'); mine();
    });
    body.querySelectorAll('[data-q]').forEach((b) => b.onclick = () => { tab = 'quiz'; el.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x.dataset.t === 'quiz')); quizGen(b.dataset.q); });
  }

  // ---------- مولّد الاختبارات ----------
  async function quizGen(preselect) {
    const list = await myLectures();
    body.innerHTML = `<div class="grid" style="grid-template-columns:360px minmax(0,1fr);align-items:start" id="qg">
      <div class="card">
        <h3>✨ توليد اختبار بالذكاء الاصطناعي</h3>
        <div class="field"><label class="f">من محاضرة</label><select id="lec"><option value="">— نص حر —</option>${list.map((l) => `<option value="${l.id}" ${l.id === preselect ? 'selected' : ''}>${esc(l.title)}</option>`).join('')}</select></div>
        <div class="field"><label class="f">أو اكتب الموضوع/النص</label><textarea class="input" id="txt" rows="4" placeholder="مثلاً: تصنيف كسور الأسنان وعلاجها"></textarea></div>
        <div class="grid g2"><div class="field"><label class="f">عدد الأسئلة</label><select id="n"><option>5</option><option selected>10</option><option>15</option><option>20</option></select></div>
        <div class="field"><label class="f">الصعوبة</label><select id="diff"><option>سهل</option><option selected>متوسط</option><option>صعب (سريري تطبيقي)</option></select></div></div>
        <button class="btn primary" id="gen" style="width:100%">توليد</button>
      </div>
      <div id="preview">${empty('🧪', 'ستظهر الأسئلة هنا للمراجعة والتعديل قبل النشر.')}</div></div>`;
    if (innerWidth < 1000) body.querySelector('#qg').style.gridTemplateColumns = '1fr';
    body.querySelector('#gen').onclick = async (e) => {
      const lecId = body.querySelector('#lec').value; const lec = list.find((l) => l.id === lecId);
      let context = body.querySelector('#txt').value.trim();
      if (!lec && !context) return toast('اختر محاضرة أو اكتب موضوعاً', 'err');
      e.target.disabled = true; e.target.innerHTML = '<span class="spinner"></span> يقرأ ويولّد…';
      try {
        if (lec) {
          context = `العنوان: ${lec.title}\nالمادة: ${lec.subject}\n${lec.description || ''}\n${context}`;
          if (lec.file_path && lec.file_type === 'pdf') {
            const { data } = await sb.storage.from('lectures').createSignedUrl(lec.file_path, 600);
            try { context += '\n' + (await pdfText(data.signedUrl)); } catch { toast('تعذر قراءة PDF، سيُستخدم الوصف', 'err'); }
          }
        }
        const r = await ai('quiz', { context, messages: [{ role: 'user', content: `أنشئ ${body.querySelector('#n').value} سؤال اختيار من متعدد بمستوى ${body.querySelector('#diff').value}.` }] });
        preview(r.json, lec);
      } catch (err) { toast(err.message, 'err'); }
      e.target.disabled = false; e.target.textContent = 'توليد';
    };
  }

  function preview(qz, lec) {
    const box = body.querySelector('#preview');
    box.innerHTML = `<div class="card">
      <div class="field"><label class="f">عنوان الاختبار</label><input class="input" id="qt" value="${esc(qz.title || (lec ? 'اختبار: ' + lec.title : 'اختبار'))}"/></div>
      <div id="qs">${qz.questions.map((q, i) => `<div class="card" style="margin-bottom:10px" data-i="${i}">
        <div class="row between"><b>س${i + 1}</b><button class="btn ghost sm" data-rm="${i}">✕</button></div>
        <textarea class="input qq" rows="2">${esc(q.q)}</textarea>
        ${q.options.map((o, j) => `<div class="row" style="margin-top:6px"><input type="radio" name="a${i}" value="${j}" ${j === q.answer ? 'checked' : ''}/><input class="input qo" value="${esc(o)}"/></div>`).join('')}
        <input class="input qe small" style="margin-top:6px" value="${esc(q.explain || '')}" placeholder="التفسير"/></div>`).join('')}</div>
      <button class="btn primary" id="pub">📢 نشر الاختبار للطلبة</button></div>`;
    box.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => b.closest('[data-i]').remove());
    box.querySelector('#pub').onclick = async () => {
      const questions = [...box.querySelectorAll('[data-i]')].map((c) => ({
        q: c.querySelector('.qq').value, options: [...c.querySelectorAll('.qo')].map((i) => i.value),
        answer: +(c.querySelector('input[type=radio]:checked')?.value ?? 0), explain: c.querySelector('.qe').value,
      }));
      const { error } = await sb.from('quizzes').insert({ teacher_id: uid, lecture_id: lec?.id || null, stage: lec?.stage || null, title: box.querySelector('#qt').value, questions });
      toast(error ? error.message : 'تم نشر الاختبار ✓', error ? 'err' : 'ok');
      if (!error) { tab = 'results'; el.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x.dataset.t === 'results')); show(); }
    };
  }

  // ---------- النتائج ----------
  async function results() {
    const { data: qz } = await sb.from('quizzes').select('id,title,created_at,questions').eq('teacher_id', uid).order('created_at', { ascending: false });
    if (!qz?.length) { body.innerHTML = `<div class="card">${empty('📈', 'لا اختبارات منشورة بعد.')}</div>`; return; }
    const { data: at } = await sb.from('quiz_attempts').select('quiz_id,score,total,created_at,profiles(full_name,stage)').in('quiz_id', qz.map((q) => q.id)).order('created_at', { ascending: false });
    body.innerHTML = qz.map((q) => {
      const a = (at || []).filter((x) => x.quiz_id === q.id);
      const avg = a.length ? Math.round(a.reduce((s, x) => s + x.score / x.total, 0) / a.length * 100) : 0;
      return `<div class="card" style="margin-bottom:12px"><div class="row between"><h3 style="margin:0">${esc(q.title)}</h3>
        <div class="row"><span class="badge">${a.length} محاولة</span><span class="badge ${avg >= 70 ? 'ok' : avg >= 50 ? 'warn' : 'danger'}">المعدل ${avg}%</span>
        <a class="btn sm" href="#/quiz/${q.id}">معاينة</a><button class="btn sm danger" data-dq="${q.id}">حذف</button></div></div>
        ${a.length ? `<table class="table" style="margin-top:10px"><tr><th>الطالب</th><th>المرحلة</th><th>الدرجة</th><th>التاريخ</th></tr>${a.slice(0, 50).map((x) => `<tr><td>${esc(x.profiles?.full_name)}</td><td>${x.profiles?.stage || '—'}</td><td class="mono">${x.score}/${x.total}</td><td class="small">${fmtDate(x.created_at)}</td></tr>`).join('')}</table>` : ''}</div>`;
    }).join('');
    body.querySelectorAll('[data-dq]').forEach((b) => b.onclick = async () => { if (!confirm('حذف الاختبار؟')) return; await sb.from('quizzes').delete().eq('id', b.dataset.dq); results(); });
  }

  // ---------- الإعلانات ----------
  async function announcements() {
    const { data } = await sb.from('announcements').select('*').eq('author_id', uid).order('created_at', { ascending: false });
    body.innerHTML = `<div class="card" style="max-width:720px"><h3>إعلان جديد</h3>
      <textarea class="input" id="ab" rows="3" placeholder="مثلاً: امتحان التشريح الفموي يوم الأحد القادم"></textarea>
      <div class="row" style="margin-top:10px"><select id="as" style="width:auto"><option value="">كل المراحل</option>${stageOpts()}</select><button class="btn primary" id="ap">نشر</button></div></div>
      <div style="margin-top:14px;max-width:720px">${(data || []).map((a) => `<div class="card" style="margin-bottom:8px"><div class="row between"><span>${esc(a.body)}</span><button class="btn ghost sm" data-da="${a.id}">✕</button></div><div class="small dim">${a.stage ? 'المرحلة ' + a.stage : 'الكل'} · ${fmtDate(a.created_at)}</div></div>`).join('')}</div>`;
    body.querySelector('#ap').onclick = async () => {
      const b = body.querySelector('#ab').value.trim(); if (!b) return;
      const st = body.querySelector('#as').value;
      const { error } = await sb.from('announcements').insert({ author_id: uid, body: b, stage: st ? +st : null });
      toast(error ? error.message : 'تم النشر', error ? 'err' : 'ok'); announcements();
    };
    body.querySelectorAll('[data-da]').forEach((b) => b.onclick = async () => { await sb.from('announcements').delete().eq('id', b.dataset.da); announcements(); });
  }

  show();
}
