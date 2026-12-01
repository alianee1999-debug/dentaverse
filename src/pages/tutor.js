import { ai } from '../ai.js';
import { esc, md, toast, fileToDataURL } from '../ui.js';
import { addXP } from '../state.js';

const SUGGEST = [
  'ما الفرق بين التهاب اللب العكوس وغير العكوس؟ مع اختبارات التشخيص',
  'اشرح تصنيف 2017 لأمراض اللثة بجدول',
  'كيف أحدد طول العمل في علاج الجذور؟',
  'قارن بين الأملغم والكومبوزيت والزجاج الشاردي',
  'ما خطوات قلع الرحى الثالثة السفلية المنطمرة؟',
  'اعطني 5 أسئلة امتحانية عن تشريح الرحى الأولى العلوية',
];

export async function render(el, { query }) {
  const history = JSON.parse(sessionStorage.getItem('dv_tutor') || '[]');
  let image = null;
  el.innerHTML = `
  <div class="page-head">
    <div><h1>✨ المعلّم الذكي</h1><p>اسأل أي سؤال في طب الأسنان، أو ارفع صورة شعاعية/سريرية لتحليلها.</p></div>
    <button class="btn sm" id="clear">🗑️ محادثة جديدة</button>
  </div>
  <div class="card chat">
    <div class="chat-log" id="log"></div>
    <div id="imgPrev" class="small"></div>
    <div class="composer">
      <label class="btn" title="إرفاق صورة">📎<input type="file" accept="image/*" id="file" hidden/></label>
      <textarea class="input" id="inp" rows="1" placeholder="اكتب سؤالك… (Enter للإرسال، Shift+Enter لسطر جديد)"></textarea>
      <button class="btn primary" id="send">إرسال</button>
    </div>
  </div>`;
  const log = el.querySelector('#log'), inp = el.querySelector('#inp');

  const drawLog = () => {
    log.innerHTML = history.length ? history.map((m) => `<div class="msg ${m.role === 'user' ? 'user' : 'ai'}">
      ${m.role !== 'user' ? '<div class="who">✨ دنتا</div>' : ''}${m.image ? `<img src="${m.image}"/>` : ''}${m.role === 'user' ? esc(m.content).replace(/\n/g, '<br>') : md(m.content)}</div>`).join('')
      : `<div class="empty"><div class="big">🦷</div><p>مرحباً! أنا دنتا، معلّمك الذكي. جرّب أحد هذه الأسئلة:</p>
         <div class="suggests" style="justify-content:center">${SUGGEST.map((s) => `<span class="chip" data-s="${esc(s)}">${esc(s)}</span>`).join('')}</div></div>`;
    log.querySelectorAll('[data-s]').forEach((c) => c.addEventListener('click', () => { inp.value = c.dataset.s; send(); }));
    log.scrollTop = log.scrollHeight;
  };

  async function send() {
    const text = inp.value.trim();
    if (!text && !image) return;
    history.push({ role: 'user', content: text || 'حلّل هذه الصورة سريرياً', image });
    inp.value = ''; image = null; el.querySelector('#imgPrev').innerHTML = '';
    drawLog();
    log.insertAdjacentHTML('beforeend', '<div class="msg ai" id="typing"><span class="spinner"></span></div>');
    log.scrollTop = log.scrollHeight;
    const btn = el.querySelector('#send'); btn.disabled = true;
    try {
      // نرسل الصورة فقط مع آخر رسالة لتوفير الحجم
      const msgs = history.map((m, i) => ({ role: m.role, content: m.content, image: i === history.length - 1 ? m.image : undefined }));
      const r = await ai('tutor', { messages: msgs });
      history.push({ role: 'assistant', content: r.text });
      sessionStorage.setItem('dv_tutor', JSON.stringify(history.map((m) => ({ ...m, image: undefined }))));
      addXP(1);
    } catch (e) { toast(e.message, 'err'); history.pop(); }
    btn.disabled = false;
    drawLog();
  }

  el.querySelector('#send').onclick = send;
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
  el.querySelector('#file').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    image = await fileToDataURL(f);
    el.querySelector('#imgPrev').innerHTML = `<div class="row" style="padding:8px 0"><img src="${image}" style="height:54px;border-radius:8px"/> <span class="muted">صورة مرفقة</span> <button class="btn ghost sm" id="rmImg">✕</button></div>`;
    el.querySelector('#rmImg').onclick = () => { image = null; el.querySelector('#imgPrev').innerHTML = ''; };
  };
  el.querySelector('#clear').onclick = () => { history.length = 0; sessionStorage.removeItem('dv_tutor'); drawLog(); };
  drawLog();
  if (query.q) { window.history.replaceState(null, '', '#/tutor'); inp.value = query.q; send(); }
}
