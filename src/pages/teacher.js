import { sb } from '../supabase.js';
import { state } from '../state.js';
import { ai } from '../ai.js';
import { extractText, canRead } from '../lectureText.js';
import { uploadFile, storagePath, kindOfFile, sizeText, MAX_MB } from '../upload.js';
import { esc, toast, fmtDate, loading, empty, md } from '../ui.js';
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

export async function render(el, { query }) {
  let tab = query.tab || 'upload';
  const uid = state.session.user.id;
  el.innerHTML = `
  <div class="page-head"><div><h1>🎓 لوحة الأستاذ</h1><p>انشر محاضراتك وملخصاتها والبرنامج لطلاب كليتك، وولّد اختبارات بالذكاء الاصطناعي.</p></div></div>
  <div class="tabs-scroll" id="tabs">${TABS.map(([k, t]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div>
  <div id="body"></div>`;
  const body = el.querySelector('#body');
  const switchTab = (t, run = true) => { tab = t; el.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x.dataset.t === t)); if (run) show(); };
  el.querySelectorAll('#tabs button').forEach((b) => (b.onclick = () => switchTab(b.dataset.t)));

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

  // =================================================================
  //  نشر جديد: ملف ← تفاصيل ← ملخص (اختياري) ← نشر بتقدّم حقيقي
  // =================================================================
  const DRAFT = `dv_up_draft_${uid}`, LAST = 'dv_up_last';
  const readLS = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const writeLS = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } };
  const FILE_IC = { pdf: '📕', pptx: '📊', ppt: '📊', docx: '📘', doc: '📘', image: '🖼️', video: '🎬' };
  const isVideoUrl = (u) => !u || /^https?:\/\/\S+$/i.test(u);

  // محرر الملخص المشترك (نشر جديد + تعديل): توليد بالذكاء الاصطناعي، تعديل، معاينة
  function summaryEditor(box, { initial = '', source }) {
    const saved = readLS(LAST) || {};
    box.innerHTML = `
      <div class="sum-opts">
        <select id="sLang"><option value="mix">عربي + المصطلحات بالإنجليزية</option><option value="en">English</option><option value="ar">عربي فقط</option></select>
        <select id="sLen"><option value="short">ملخص مختصر</option><option value="long">ملخص مفصّل</option></select>
        <button type="button" class="btn" id="sGen">✨ لخّص بالذكاء الاصطناعي</button>
      </div>
      <div class="sum-status small" id="sStat" hidden></div>
      <div class="sum-ed">
        <div class="seg chips sum-tabs"><button type="button" data-v="edit" class="on">✏️ تعديل</button><button type="button" data-v="view">👁️ كما يراه الطالب</button></div>
        <textarea class="input mono-soft" id="sTxt" rows="9" placeholder="اكتب ملخصك هنا، أو اضغط «لخّص بالذكاء الاصطناعي» ثم راجعه وعدّله.&#10;يمكنك استخدام: ## عنوان  ·  - نقطة  ·  **نص عريض**"></textarea>
        <div class="sum-view md" id="sView" dir="auto" hidden></div>
        <div class="row between small dim" style="margin-top:6px"><span id="sCount"></span><button type="button" class="btn ghost sm" id="sClear" hidden>مسح الملخص</button></div>
      </div>`;
    const t = box.querySelector('#sTxt'), view = box.querySelector('#sView'), stat = box.querySelector('#sStat');
    const lang = box.querySelector('#sLang'), len = box.querySelector('#sLen'), gen = box.querySelector('#sGen');
    if (saved.sumLang) lang.value = saved.sumLang;
    if (saved.sumLen) len.value = saved.sumLen;
    t.value = initial || '';
    const count = () => {
      const w = t.value.trim() ? t.value.trim().split(/\s+/).length : 0;
      box.querySelector('#sCount').textContent = w ? `${w} كلمة` : 'لا يوجد ملخص — سيُنشر بدونه';
      box.querySelector('#sClear').hidden = !w;
    };
    const tab = (v) => {
      box.querySelectorAll('.sum-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
      t.hidden = v === 'view'; view.hidden = v !== 'view';
      if (v === 'view') view.innerHTML = t.value.trim() ? md(t.value) : '<p class="muted">لا يوجد ملخص بعد.</p>';
    };
    box.querySelectorAll('.sum-tabs button').forEach((b) => (b.onclick = () => tab(b.dataset.v)));
    t.addEventListener('input', () => { count(); box.dispatchEvent(new Event('change')); });
    box.querySelector('#sClear').onclick = () => { if (confirm('مسح الملخص؟')) { t.value = ''; count(); tab('edit'); box.dispatchEvent(new Event('change')); } };
    const say = (msg, type = '') => { stat.hidden = !msg; stat.className = `sum-status small ${type}`; stat.innerHTML = msg; };
    gen.onclick = async () => {
      if (t.value.trim() && !confirm('سيُستبدل الملخص الحالي بملخص جديد. متابعة؟')) return;
      gen.disabled = true; const old = gen.innerHTML;
      writeLS(LAST, { ...(readLS(LAST) || {}), sumLang: lang.value, sumLen: len.value });
      try {
        gen.innerHTML = '<span class="spinner"></span> يقرأ الملف…';
        const src = await source((m) => say(m));
        if (!src.text || src.text.length < 40) {
          say(src.scanned ? '⚠️ الملف عبارة عن صور ممسوحة ولا يحتوي نصاً يمكن قراءته. اكتب النقاط الرئيسية في «الوصف» ثم اضغط «لخّص» مرة أخرى، أو اكتب الملخص بنفسك.' : '⚠️ لا يوجد محتوى كافٍ للتلخيص. أضف ملف PDF أو PowerPoint أو Word، أو اكتب الوصف.', 'warn');
          return;
        }
        gen.innerHTML = '<span class="spinner"></span> يكتب الملخص…';
        say(`📄 قُرئ ${src.pages ? `${src.pages} ${src.unit} و` : ''}${Math.round(src.text.length / 1000)} ألف حرف — جارٍ التلخيص…`);
        const langTxt = { mix: 'اكتب الملخص بالعربية مع كتابة المصطلحات الطبية بالإنجليزية بين قوسين.', en: 'Write the summary entirely in English.', ar: 'اكتب الملخص بالعربية فقط.' }[lang.value];
        const lenTxt = len.value === 'long' ? 'ملخص مفصّل يغطي كل أجزاء المحاضرة (600–900 كلمة تقريباً).' : 'ملخص مختصر ومركّز (250–400 كلمة تقريباً).';
        const r = await ai('doctor_summary', { context: src.text, messages: [{ role: 'user', content: `${langTxt}\n${lenTxt}` }] });
        t.value = String(r.text || '').trim(); count(); tab('view'); box.dispatchEvent(new Event('change'));
        say(`✓ تم التلخيص${src.scanned ? ' (من الوصف فقط، لأن الملف صور)' : ''}. راجعه — يمكنك تعديله من «✏️ تعديل» قبل النشر.`, 'ok');
      } catch (e) { say(`⚠️ ${esc(e.message)}`, 'err'); }
      finally { gen.disabled = false; gen.innerHTML = old; }
    };
    count();
    return { get value() { return t.value.trim(); }, set value(v) { t.value = v || ''; count(); tab('edit'); } };
  }

  // نص المحاضرة للتلخيص: من الملف (محلياً أو من التخزين) + العنوان والوصف
  function lectureSource(getMeta, getFile) {
    let cache = null;
    return async (progress) => {
      const meta = getMeta(), f = getFile();
      let text = '', pages = 0, scanned = false, unit = 'صفحة';
      const key = f ? `${f.name}|${f.size}|${f.path || ''}` : '';
      if (f && canRead(f.kind)) {
        if (cache?.key === key) ({ text, pages, scanned } = cache);
        else {
          progress?.(f.kind === 'pdf' ? '📖 يقرأ صفحات الـ PDF…' : '📖 يقرأ الشرائح…');
          const src = f.file || (await sb.storage.from('lectures').createSignedUrl(f.path, 600)).data?.signedUrl;
          ({ text, pages, scanned } = await extractText(src, f.kind));
          cache = { key, text, pages, scanned };
        }
        unit = f.kind === 'pptx' ? 'شريحة' : 'صفحة';
      } else if (f && ['ppt', 'doc'].includes(f.kind)) {
        throw new Error('الصيغة القديمة (.ppt / .doc) لا يمكن قراءتها. احفظ الملف بصيغة PDF أو PPTX أو DOCX، أو اكتب الوصف.');
      }
      const head = `العنوان: ${meta.title}\nالمادة: ${meta.subject}\n${meta.description ? `وصف الأستاذ: ${meta.description}\n` : ''}`;
      return { text: (text || meta.description ? `${head}\n${text}` : ''), pages, scanned, unit };
    };
  }

  function upload() {
    const last = readLS(LAST) || {}, draft = readLS(DRAFT);
    const touch = matchMedia('(pointer: coarse)').matches;
    body.innerHTML = `<form class="card pad-lg up-form" id="f" novalidate>
      ${draft ? `<div class="notice info small row between" id="dn"><span>📝 استعدنا مسودتك غير المنشورة.</span><button type="button" class="btn ghost sm" id="dClear">بدء جديد</button></div>` : ''}
      <section class="up-sec">
        <h3><span class="up-n">1</span> الملف</h3>
        <label class="up-drop" id="drop">
          <input type="file" name="file" hidden accept=".pdf,.ppt,.pptx,.doc,.docx,image/*,video/*"/>
          <div class="up-drop-ic">📤</div>
          <b>${touch ? 'اضغط لاختيار ملف المحاضرة' : 'اسحب ملف المحاضرة هنا أو انقر للاختيار'}</b>
          <span class="small muted">PDF · PowerPoint · Word · صور · فيديو — حتى ${MAX_MB} ميغابايت</span>
        </label>
        <div class="up-file" id="fileCard" hidden></div>
        <details class="up-more" ${draft?.video_url ? 'open' : ''}><summary>🎬 إضافة رابط فيديو (يوتيوب) — اختياري</summary>
          <input class="input mono" name="video_url" inputmode="url" placeholder="https://youtube.com/watch?v=…" dir="ltr"/></details>
      </section>
      <section class="up-sec">
        <h3><span class="up-n">2</span> التفاصيل</h3>
        <div class="field"><label class="f">نوع المنشور</label>
          <div class="kind-pick" id="kindSeg">${KIND_OPTS.map(([k, t]) => `<button type="button" data-k="${k}"><span class="kp-ic">${t.split(' ')[0]}</span><span>${t.split(' ').slice(1).join(' ').replace(/ \(.*\)/, '')}</span></button>`).join('')}</div></div>
        <div class="field"><label class="f">العنوان *</label><input class="input" name="title" maxlength="160" placeholder="يُملأ تلقائياً من اسم الملف — عدّله إن شئت"/></div>
        <div class="grid g2">
          <div class="field"><label class="f">المادة</label><select name="subject"><option value="عام">— عام —</option>${CONFIG.SUBJECTS.map((s) => `<option>${esc(s)}</option>`).join('')}</select></div>
          <div class="field"><label class="f">المرحلة</label><select name="stage"><option value="">كل المراحل</option>${stageOpts()}</select></div>
        </div>
        <div class="field"><label class="f">وصف أو ملاحظات للطلاب <span class="dim">(اختياري)</span></label><textarea name="description" class="input" rows="3" maxlength="4000" placeholder="مثلاً: المحاضرة الثالثة — يرجى قراءة الشرائح 10–20 قبل العملي"></textarea></div>
      </section>
      <section class="up-sec">
        <h3><span class="up-n">3</span> ملخص للطلاب <span class="badge">اختياري</span></h3>
        <p class="small muted" style="margin:-4px 0 10px">يقرأ الذكاء الاصطناعي ملفك ويكتب ملخصاً، تراجعه وتعدّله ثم يُنشر مع المحاضرة ويظهر لكل طلابك فوراً.</p>
        <div id="sumBox"></div>
      </section>
      <div class="up-go">
        <div class="up-prog" id="prog" hidden>
          <div class="row between small"><b id="pTxt">جارٍ الرفع…</b><span id="pPct" class="mono">0%</span></div>
          <div class="progress"><i id="pBar" style="width:0"></i></div>
          <div class="row between small dim"><span id="pSize"></span><button type="button" class="btn ghost sm" id="pCancel">إلغاء</button></div>
        </div>
        <button class="btn primary lg" id="pub" style="width:100%">🚀 نشر للطلبة</button>
      </div>
    </form>`;

    const f = body.querySelector('#f'), fileInput = f.querySelector('[name=file]'), drop = body.querySelector('#drop'), card = body.querySelector('#fileCard');
    let kind = draft?.kind || 'lecture', picked = null, titleAuto = false;
    const pickKind = (k) => { kind = k; f.querySelectorAll('#kindSeg button').forEach((x) => x.classList.toggle('on', x.dataset.k === k)); };
    pickKind(kind);
    f.querySelectorAll('#kindSeg button').forEach((b) => (b.onclick = () => { pickKind(b.dataset.k); saveDraft(); }));
    f.subject.value = draft?.subject || last.subject || state.profile.department || 'عام';
    if (!f.subject.value) f.subject.value = 'عام';
    f.stage.value = draft?.stage ?? last.stage ?? '';
    if (draft) { f.title.value = draft.title || ''; f.description.value = draft.description || ''; f.video_url.value = draft.video_url || ''; }

    const meta = () => ({ title: f.title.value.trim(), subject: f.subject.value, description: f.description.value.trim() });
    const sum = summaryEditor(body.querySelector('#sumBox'), { initial: draft?.summary || '', source: lectureSource(meta, () => picked) });

    function saveDraft() {
      const d = { kind, ...meta(), stage: f.stage.value, video_url: f.video_url.value.trim(), summary: sum.value };
      writeLS(DRAFT, d.title || d.description || d.summary || d.video_url ? d : null);
    }
    f.addEventListener('input', saveDraft); f.addEventListener('change', saveDraft); body.querySelector('#sumBox').addEventListener('change', saveDraft);
    body.querySelector('#dClear')?.addEventListener('click', () => { writeLS(DRAFT, null); upload(); });

    function setFile(file) {
      if (!file) return;
      if (file.size > MAX_MB * 1048576) {
        toast(`الملف ${sizeText(file.size)} أكبر من ${MAX_MB} ميغابايت. اضغطه (مثلاً احفظ الـ PowerPoint بصيغة PDF)، أو ارفع الفيديو على يوتيوب وضع رابطه.`, 'err');
        fileInput.value = ''; return;
      }
      const k = kindOfFile(file);
      picked = { file, kind: k, name: file.name, size: file.size };
      card.hidden = false; drop.hidden = true;
      card.innerHTML = `<span class="up-file-ic">${FILE_IC[k] || '📎'}</span>
        <span class="up-file-t"><b dir="auto">${esc(file.name)}</b><span class="small muted">${sizeText(file.size)} · ${esc(k.toUpperCase())}${canRead(k) ? ' · ✨ يمكن تلخيصه' : ['ppt', 'doc'].includes(k) ? ' · ⚠️ صيغة قديمة لا تُلخّص' : ''}</span></span>
        <button type="button" class="btn ghost sm" id="fChange">تغيير</button><button type="button" class="btn ghost sm" id="fRm" aria-label="إزالة">✕</button>`;
      card.querySelector('#fChange').onclick = () => fileInput.click();
      card.querySelector('#fRm').onclick = () => { picked = null; fileInput.value = ''; card.hidden = true; drop.hidden = false; if (titleAuto) { f.title.value = ''; titleAuto = false; } };
      if (!f.title.value.trim() || titleAuto) {
        f.title.value = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
        titleAuto = true; saveDraft();
      }
      if (k === 'image' && kind === 'lecture' && /جدول|برنامج|schedule|timetable/i.test(file.name)) pickKind('schedule');
    }
    f.title.addEventListener('input', () => { titleAuto = false; });
    fileInput.onchange = () => setFile(fileInput.files[0]);
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));
    drop.addEventListener('drop', (e) => { e.preventDefault(); setFile(e.dataTransfer.files[0]); });

    // ---- النشر ----
    let ctrl = null;
    const prog = body.querySelector('#prog'), pub = body.querySelector('#pub');
    body.querySelector('#pCancel').onclick = () => ctrl?.abort();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const m = meta(), video = f.video_url.value.trim();
      if (!m.title) { f.title.focus(); return toast('اكتب عنوان المنشور', 'err'); }
      if (!isVideoUrl(video)) { f.video_url.focus(); return toast('رابط الفيديو غير صحيح — يجب أن يبدأ بـ https://', 'err'); }
      if (!picked && !video && !m.description && !sum.value) return toast('أضف ملفاً أو رابط فيديو أو وصفاً', 'err');
      writeLS(LAST, { ...(readLS(LAST) || {}), subject: m.subject, stage: f.stage.value });
      pub.disabled = true; prog.hidden = false; ctrl = new AbortController();
      const set = (p, txt) => {
        body.querySelector('#pBar').style.width = `${Math.round(p * 100)}%`; body.querySelector('#pPct').textContent = `${Math.round(p * 100)}%`;
        if (txt) body.querySelector('#pTxt').textContent = txt;
        if (picked) body.querySelector('#pSize').textContent = `${sizeText(picked.size * Math.min(p, 1))} من ${sizeText(picked.size)}`;
      };
      let path = null;
      try {
        if (picked) {
          path = storagePath(uid, picked.file);
          set(0, `جارٍ رفع ${picked.kind.toUpperCase()}…`);
          await uploadFile('lectures', path, picked.file, { signal: ctrl.signal, onProgress: (p) => set(p * 0.95) });
        }
        set(0.97, 'جارٍ النشر…'); body.querySelector('#pCancel').hidden = true;
        const row = { teacher_id: uid, kind, title: m.title, subject: m.subject || 'عام', stage: f.stage.value ? +f.stage.value : null,
          description: m.description, video_url: video || null, file_path: path, file_type: picked?.kind || null };
        const extra = { summary: sum.value || null, file_name: picked?.name || null, file_size: picked?.size || null };
        let { data: created, error } = await sb.from('lectures').insert({ ...row, ...extra }).select('id').single();
        if (error && /summary|file_name|file_size/.test(error.message)) {
          ({ data: created, error } = await sb.from('lectures').insert(row).select('id').single());
          if (!error) toast('نُشرت المحاضرة، لكن الملخص لم يُحفظ — شغّل supabase/migration_v6.sql', 'err');
        }
        if (error) throw error;
        set(1, 'تم ✓');
        writeLS(DRAFT, null);
        done(created.id, m.title, !!sum.value);
      } catch (err) {
        if (path) sb.storage.from('lectures').remove([path]).catch(() => {});   // لا نترك ملفاً يتيماً
        prog.hidden = true; pub.disabled = false; body.querySelector('#pCancel').hidden = false;
        toast(err.name === 'AbortError' ? 'أُلغي الرفع' : err.message, err.name === 'AbortError' ? '' : 'err');
      }
    };
  }

  function done(id, title, hasSum) {
    body.innerHTML = `<div class="card pad-lg up-done">
      <div class="up-done-ic">✓</div>
      <h2>تم النشر لطلابك</h2>
      <p class="muted">«${esc(title)}»${hasSum ? ' مع الملخص' : ''}. ستظهر حلقة حمراء حول صورتك في الصفحة الرئيسية لطلاب كليتك.</p>
      <div class="up-done-act">
        <a class="btn primary" href="#/lecture/${id}">👁️ عرض كما يراه الطالب</a>
        <button class="btn" id="dQuiz">🧪 ولّد اختباراً منها</button>
        <button class="btn" id="dNew">⬆️ نشر محاضرة أخرى</button>
      </div></div>`;
    body.querySelector('#dNew').onclick = () => upload();
    body.querySelector('#dQuiz').onclick = () => { switchTab('quiz', false); quizGen(id); };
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

  // ---------- منشوراتي ----------
  async function mine() {
    const list = await myLectures();
    if (!list.length) { body.innerHTML = `<div class="card">${empty('📭', 'لم تنشر أي محاضرة بعد.')}<div style="text-align:center"><button class="btn primary" id="go1">⬆️ انشر أول محاضرة</button></div></div>`; body.querySelector('#go1').onclick = () => switchTab('upload'); return; }
    body.innerHTML = `<div class="my-list">${list.map((l) => {
      const k = (KIND_OPTS.find(([x]) => x === l.kind) || KIND_OPTS[0])[1];
      return `<div class="card my-item kind-${esc(l.kind || 'lecture')}">
        <div class="my-top"><span class="badge">${k}</span>${l.summary ? '<span class="badge ok">📝 ملخص منشور</span>' : ''}</div>
        <a class="my-title" href="#/lecture/${l.id}">${esc(l.title)}</a>
        <div class="small muted">${esc(l.subject)} · ${l.stage ? 'المرحلة ' + l.stage : 'كل المراحل'} · ${fmtDate(l.created_at)} · 👁️ ${l.views ?? 0}${l.file_type ? ` · ${FILE_IC[l.file_type] || '📎'} ${esc(l.file_type.toUpperCase())}${l.file_size ? ' ' + sizeText(l.file_size) : ''}` : ''}</div>
        <div class="my-act">
          <button class="btn sm" data-ed="${l.id}">✏️ تعديل${l.summary ? '' : ' / ✨ ملخص'}</button>
          <button class="btn sm" data-q="${l.id}">🧪 اختبار</button>
          <button class="btn sm danger" data-del="${l.id}">حذف</button>
        </div></div>`;
    }).join('')}</div>`;
    body.querySelectorAll('[data-ed]').forEach((b) => (b.onclick = () => edit(list.find((l) => l.id === b.dataset.ed))));
    body.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
      const l = list.find((x) => x.id === b.dataset.del);
      if (!confirm('حذف المحاضرة نهائياً مع اختباراتها؟')) return;
      const { error } = await sb.from('lectures').delete().eq('id', l.id);      // السجل أولاً، ثم الملف
      if (error) return toast(error.message, 'err');
      if (l.file_path) await sb.storage.from('lectures').remove([l.file_path]);
      toast('تم الحذف', 'ok'); mine();
    }));
    body.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => { switchTab('quiz', false); quizGen(b.dataset.q); }));
  }

  // ---------- تعديل منشور ----------
  function edit(l) {
    body.innerHTML = `<form class="card pad-lg up-form" id="ef" novalidate>
      <button type="button" class="btn ghost sm" id="back">→ منشوراتي</button>
      <h2 style="margin:10px 0 14px">✏️ تعديل المنشور</h2>
      ${l.file_path ? `<div class="up-file"><span class="up-file-ic">${FILE_IC[l.file_type] || '📎'}</span><span class="up-file-t"><b dir="auto">${esc(l.file_name || l.file_path.split('/').pop())}</b><span class="small muted">${esc((l.file_type || '').toUpperCase())}${l.file_size ? ' · ' + sizeText(l.file_size) : ''}</span></span></div>` : ''}
      <div class="field"><label class="f">العنوان *</label><input class="input" name="title" maxlength="160" value="${esc(l.title)}"/></div>
      <div class="grid g2">
        <div class="field"><label class="f">المادة</label><select name="subject"><option value="عام">— عام —</option>${CONFIG.SUBJECTS.map((s) => `<option ${s === l.subject ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
        <div class="field"><label class="f">المرحلة</label><select name="stage"><option value="">كل المراحل</option>${stageOpts(l.stage)}</select></div>
      </div>
      <div class="field"><label class="f">وصف أو ملاحظات للطلاب</label><textarea name="description" class="input" rows="3" maxlength="4000">${esc(l.description || '')}</textarea></div>
      <div class="field"><label class="f">رابط فيديو</label><input class="input mono" name="video_url" dir="ltr" value="${esc(l.video_url || '')}"/></div>
      <section class="up-sec"><h3>📝 الملخص للطلاب</h3><div id="sumBox"></div></section>
      <button class="btn primary lg" id="save" style="width:100%">💾 حفظ التعديلات</button>
    </form>`;
    const f = body.querySelector('#ef');
    const meta = () => ({ title: f.title.value.trim(), subject: f.subject.value, description: f.description.value.trim() });
    const file = l.file_path ? { path: l.file_path, kind: l.file_type, name: l.file_name || '', size: l.file_size || 0 } : null;
    const sum = summaryEditor(body.querySelector('#sumBox'), { initial: l.summary || '', source: lectureSource(meta, () => file) });
    body.querySelector('#back').onclick = () => mine();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const m = meta(), video = f.video_url.value.trim();
      if (!m.title) return toast('اكتب العنوان', 'err');
      if (!isVideoUrl(video)) return toast('رابط الفيديو غير صحيح', 'err');
      const btn = body.querySelector('#save'); btn.disabled = true;
      const patch = { title: m.title, subject: m.subject, stage: f.stage.value ? +f.stage.value : null, description: m.description, video_url: video || null, summary: sum.value || null };
      let { error } = await sb.from('lectures').update(patch).eq('id', l.id);
      if (error && /summary/.test(error.message)) { delete patch.summary; ({ error } = await sb.from('lectures').update(patch).eq('id', l.id)); if (!error) toast('حُفظ بدون الملخص — شغّل supabase/migration_v6.sql', 'err'); }
      btn.disabled = false;
      if (error) return toast(error.message, 'err');
      toast('تم الحفظ ✓', 'ok'); mine();
    };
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
          if (lec.summary) context += `\nملخص الأستاذ:\n${lec.summary}`;
          if (lec.file_path && canRead(lec.file_type)) {
            const { data } = await sb.storage.from('lectures').createSignedUrl(lec.file_path, 600);
            try { context += '\n' + (await extractText(data.signedUrl, lec.file_type)).text; } catch { toast('تعذر قراءة الملف، سيُستخدم الوصف', 'err'); }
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
      if (!error) switchTab('results');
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
