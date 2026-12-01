import { ai } from '../ai.js';
import { esc, md, toast } from '../ui.js';
import { sb } from '../supabase.js';
import { state, addXP } from '../state.js';

const CATS = ['أمراض اللب وما حول الذروة', 'أمراض اللثة', 'جراحة الفم', 'طب الفم والآفات المخاطية', 'طب أسنان الأطفال', 'الرضوض السنية', 'آلام الوجه والمفصل الصدغي الفكي', 'التعويضات'];
const QUICK = ['🩺 أطلب فحصاً سريرياً داخل الفم', '❄️ اختبار البرد', '🔨 اختبار القرع والجس', '📏 السبر اللثوي', '🩻 صورة شعاعية ذروية', '🩻 صورة بانورامية', '⚡ اختبار الحيوية الكهربائي', '🩺 فحص خارج الفم والعقد اللمفية'];

export async function render(el, { query }) {
  let kase = null, chat = [];
  el.innerHTML = `
  <div class="page-head">
    <div><h1>🧑‍⚕️ المريض الافتراضي</h1><p>محطة OSCE ذكية: خذ القصة المرضية، اطلب الفحوص، ثم ضع تشخيصك وخطتك ليقيّمك الممتحن.</p></div>
  </div>
  <div id="stage"></div>`;
  const stage = el.querySelector('#stage');

  function setup() {
    stage.innerHTML = `<div class="card pad-lg" style="max-width:720px">
      <h3>اختر نوع الحالة</h3>
      <div class="field"><label class="f">التخصص</label><select id="cat">${CATS.map((c) => `<option>${c}</option>`).join('')}</select></div>
      <div class="field"><label class="f">المستوى</label>
        <div class="seg" id="lvl"><button class="on" data-v="سهل (مرحلة ثالثة)">سهل</button><button data-v="متوسط (مرحلة رابعة)">متوسط</button><button data-v="صعب (مرحلة خامسة/امتياز) مع تشخيص تفريقي مضلل">صعب</button></div></div>
      ${query.topic ? `<div class="notice info" style="margin-bottom:12px">الحالة ستكون عن: <b class="mono">${esc(query.topic)}</b></div>` : ''}
      <button class="btn primary lg" id="go">🚪 أدخل المريض</button>
      <p class="small dim" style="margin-top:14px">💡 تلميح: اسأل كما تسأل مريضاً حقيقياً (متى بدأ الألم؟ ما الذي يزيده؟ هل يوقظك ليلاً؟). استخدم أزرار الفحص لطلب نتائج موضوعية.</p>
    </div>`;
    let lvl = 'سهل (مرحلة ثالثة)';
    stage.querySelectorAll('#lvl button').forEach((b) => b.onclick = () => { stage.querySelectorAll('#lvl button').forEach((x) => x.classList.toggle('on', x === b)); lvl = b.dataset.v; });
    stage.querySelector('#go').onclick = async (e) => {
      e.target.disabled = true; e.target.innerHTML = '<span class="spinner"></span> يجهّز الحالة…';
      try {
        const topic = query.topic ? ` التشخيص يجب أن يكون: ${query.topic}.` : '';
        const r = await ai('case_new', { messages: [{ role: 'user', content: `الفئة: ${stage.querySelector('#cat').value}. المستوى: ${lvl}.${topic} اجعل الحالة فريدة وغير نمطية.` }] });
        kase = r.json; chat = [];
        room();
      } catch (err) { toast(err.message, 'err'); e.target.disabled = false; e.target.textContent = '🚪 أدخل المريض'; }
    };
  }

  function room() {
    const p = kase.patient || {};
    stage.innerHTML = `
    <div class="grid" style="grid-template-columns:300px minmax(0,1fr);align-items:start" id="rg">
      <div class="stack">
        <div class="card">
          <div style="font-size:52px;text-align:center">${p.sex === 'أنثى' ? '👩' : '👨'}</div>
          <h3 style="text-align:center;margin:0">${esc(p.name)}</h3>
          <p class="small muted" style="text-align:center">${esc(p.age)} سنة · ${esc(p.occupation || '')}</p>
          <div class="divider"></div>
          <div class="small"><b>الشكوى الرئيسية:</b><br/>"${esc(kase.chief_complaint)}"</div>
        </div>
        <div class="card"><h4 style="margin-bottom:8px">طلب فحوص</h4><div class="stack" id="quick">${QUICK.map((q) => `<button class="btn sm" style="width:100%;justify-content:flex-start">${q}</button>`).join('')}</div></div>
        <button class="btn primary" id="finish">📝 قدّم التشخيص والخطة</button>
        <button class="btn ghost sm" id="newCase">حالة جديدة</button>
      </div>
      <div class="card chat">
        <div class="chat-log" id="log"></div>
        <div class="composer"><textarea class="input" id="inp" rows="1" placeholder="تحدث مع المريض…"></textarea><button class="btn primary" id="send">إرسال</button></div>
      </div>
    </div>`;
    if (innerWidth < 900) stage.querySelector('#rg').style.gridTemplateColumns = '1fr';
    const log = stage.querySelector('#log'), inp = stage.querySelector('#inp');
    const draw = () => {
      log.innerHTML = `<div class="msg ai"><div class="who">${esc(p.name)}</div>${esc(kase.chief_complaint)}</div>` + chat.map((m) => {
        const exam = m.role === 'assistant' && m.content.includes('الممتحن');
        return `<div class="msg ${m.role === 'user' ? 'user' : 'ai'} ${exam ? 'examiner' : ''}">${m.role === 'user' ? '<div class="who">أنت (الطبيب)</div>' + esc(m.content) : `<div class="who">${exam ? '🩺 الممتحن' : esc(p.name)}</div>` + md(m.content)}</div>`;
      }).join('');
      log.scrollTop = log.scrollHeight;
    };
    const send = async (text) => {
      text = (text ?? inp.value).trim(); if (!text) return;
      inp.value = ''; chat.push({ role: 'user', content: text }); draw();
      log.insertAdjacentHTML('beforeend', '<div class="msg ai"><span class="spinner"></span></div>'); log.scrollTop = log.scrollHeight;
      try {
        const r = await ai('case_chat', { caseData: kase, messages: [{ role: 'user', content: `الشكوى: ${kase.chief_complaint}` }, { role: 'assistant', content: kase.chief_complaint }, ...chat] });
        chat.push({ role: 'assistant', content: r.text });
      } catch (e) { toast(e.message, 'err'); chat.pop(); }
      draw();
    };
    stage.querySelector('#send').onclick = () => send();
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    stage.querySelectorAll('#quick button').forEach((b) => b.onclick = () => send(`[طلب فحص] ${b.textContent.replace(/^\S+\s/, '')}`));
    stage.querySelector('#newCase').onclick = setup;
    stage.querySelector('#finish').onclick = finish;
    draw();
  }

  function finish() {
    stage.insertAdjacentHTML('beforeend', `<div class="modal-bg" id="fm"><div class="card modal pad-lg">
      <h3>📝 تشخيصك</h3>
      <div class="field"><label class="f">التشخيص النهائي</label><input class="input" id="dx"/></div>
      <div class="field"><label class="f">التشخيص التفريقي</label><textarea class="input" id="ddx" rows="2"></textarea></div>
      <div class="field"><label class="f">خطة العلاج</label><textarea class="input" id="plan" rows="3"></textarea></div>
      <div class="row"><button class="btn primary" id="sub">إرسال للتقييم</button><button class="btn ghost" id="cancel">رجوع</button></div></div></div>`);
    const fm = stage.querySelector('#fm');
    fm.querySelector('#cancel').onclick = () => fm.remove();
    fm.querySelector('#sub').onclick = async (e) => {
      const dx = fm.querySelector('#dx').value.trim(); if (!dx) return toast('اكتب التشخيص', 'err');
      e.target.disabled = true; e.target.innerHTML = '<span class="spinner"></span> الممتحن يقيّم…';
      const transcript = chat.map((m) => `${m.role === 'user' ? 'الطالب' : 'المريض/الممتحن'}: ${m.content}`).join('\n');
      try {
        const r = await ai('case_eval', { messages: [{ role: 'user', content: `بيانات الحالة: ${JSON.stringify(kase)}\n\nالمحادثة:\n${transcript}\n\nتشخيص الطالب: ${dx}\nالتشخيص التفريقي: ${fm.querySelector('#ddx').value}\nالخطة: ${fm.querySelector('#plan').value}` }] });
        const ev = r.json; fm.remove();
        const xp = Math.round((ev.score || 0) / 4);
        addXP(xp);
        sb?.from('case_sessions').insert({ user_id: state.session.user.id, title: kase.title, diagnosis: kase.hidden?.diagnosis, student_dx: dx, score: ev.score, feedback: ev.feedback }).then(() => {});
        result(ev, xp);
      } catch (err) { toast(err.message, 'err'); e.target.disabled = false; e.target.textContent = 'إرسال للتقييم'; }
    };
  }

  function result(ev, xp) {
    const col = ev.score >= 75 ? 'ok' : ev.score >= 50 ? 'warn' : 'danger';
    stage.innerHTML = `<div class="card pad-lg" style="max-width:820px">
      <div class="row between"><h2 style="margin:0">نتيجة المحطة</h2><span class="badge ${col}" style="font-size:1.1rem;padding:6px 16px">${ev.score}/100</span></div>
      <p class="small" style="color:var(--accent)">+${xp} XP</p>
      <div class="grid g2" style="margin:16px 0">
        <div class="card"><div class="small muted">التشخيص الصحيح</div><b>${esc(ev.correct_diagnosis || kase.hidden?.diagnosis)}</b></div>
        <div class="card"><div class="small muted">حكم الممتحن</div><b>${esc(ev.verdict)}</b></div>
      </div>
      <div class="grid g2">
        <div><h4>✅ نقاط القوة</h4><ul>${(ev.strengths || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
        <div><h4>⚠️ ما فاتك</h4><ul>${(ev.missed || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
      </div>
      <h4>💬 ملاحظة الممتحن</h4><p>${esc(ev.feedback)}</p>
      <h4>📋 الخطة المثالية</h4><p>${esc(ev.ideal_plan || kase.hidden?.ideal_plan)}</p>
      <details style="margin:12px 0"><summary class="muted">عرض ملف الحالة الكامل</summary><div class="small" style="margin-top:10px">${md(Object.entries(kase.hidden || {}).map(([k, v]) => `**${k}**: ${Array.isArray(v) ? v.join('، ') : v}`).join('\n\n'))}</div></details>
      <button class="btn primary" id="again">حالة جديدة 🔁</button></div>`;
    stage.querySelector('#again').onclick = setup;
  }

  setup();
}
