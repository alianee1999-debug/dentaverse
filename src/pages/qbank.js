// =====================================================================
//  بنك الأسئلة: حالات سريرية + MCQ لكل أمراض الأسنان، مع مراجعة الأخطاء
// =====================================================================
import { makeExam, questionsFor, stats, CATEGORIES, DISEASES, byId, BANK, loadQX, QX_CATS } from '../data/qbank.js';
import { QX_COUNT } from '../data/qx_count.js';
import { esc, go } from '../ui.js';
import { addXP, isLogged } from '../state.js';
import { enOn } from '../i18n/content.js';

const LS = 'dv_wrong', LS_BEST = 'dv_qb_stats';
const getWrong = () => { try { return JSON.parse(localStorage.getItem(LS) || '[]'); } catch { return []; } };
const setWrong = (a) => { try { localStorage.setItem(LS, JSON.stringify([...new Set(a)].slice(-300))); } catch {} };
const getStats = () => { try { return JSON.parse(localStorage.getItem(LS_BEST) || '{"done":0,"right":0}'); } catch { return { done: 0, right: 0 }; } };
const setStats = (s) => { try { localStorage.setItem(LS_BEST, JSON.stringify(s)); } catch {} };
const LET_AR = ['أ', 'ب', 'ج', 'د'], LET_EN = ['A', 'B', 'C', 'D'];

export async function render(el, { query }) {
  const st = stats();
  let mode = 'mix', cat = query.cat || 'all', n = 10, level = 0;
  const LV = { 1: ['🟢', 'سهل'], 2: ['🟡', 'متوسط'], 3: ['🔴', 'صعب (بورد)'] };

  if (query.d && byId(query.d)) {
    el.innerHTML = '<div class="card"><span class="spinner"></span></div>';
    await loadQX([byId(query.d).cat]);
    return run(questionsFor(byId(query.d)), byId(query.d).ar);
  }

  function setup() {
    const wrong = getWrong(), my = getStats();
    const pct = my.done ? Math.round((my.right / my.done) * 100) : 0;
    el.innerHTML = `
    <section class="qb-hero card">
      <div>
        <span class="eyebrow">🧠 بنك الأسئلة</span>
        <h1>اختبر نفسك في كل أمراض الأسنان</h1>
        <p class="muted">حالات سريرية وأسئلة اختيار من متعدد مع شرح فوري لكل إجابة.</p>
      </div>
      <div class="qb-nums">
        <div><b>${st.diseases}</b><span>مرضاً</span></div>
        <div><b>${st.cases + QX_COUNT.cases}</b><span>حالة سريرية</span></div>
        <div><b>${st.mcq + QX_COUNT.mcq}</b><span>سؤال MCQ</span></div>
      </div>
    </section>

    ${my.done ? `<div class="card qb-me"><div><b>${my.done}</b> سؤالاً أجبتَ عنه</div><div><b>${pct}%</b> نسبة الصواب</div><div><b>${wrong.length}</b> للمراجعة</div></div>` : ''}

    <div class="card stack" style="gap:16px">
      <div>
        <label class="lbl">نوع الاختبار</label>
        <div class="qb-modes" id="modes">
          ${[['mix', '🔀', 'مختلط', 'حالات + أسئلة'], ['case', '🧑‍⚕️', 'حالات سريرية', 'سيناريو مريض'], ['mcq', '✅', 'MCQ', 'أسئلة مباشرة'], ['wrong', '🔁', 'أخطائي', wrong.length ? `${wrong.length} مرض` : 'لا يوجد بعد']]
            .map(([k, ic, t, s]) => `<button data-m="${k}" class="${mode === k ? 'on' : ''}" ${k === 'wrong' && !wrong.length ? 'disabled' : ''}><span class="kp-ic">${ic}</span><b>${t}</b><small>${s}</small></button>`).join('')}
        </div>
      </div>
      <div>
        <label class="lbl">المستوى</label>
        <div class="seg-tabs" id="lvl">${[[0, '🎯', 'الكل'], [1, ...LV[1]], [2, ...LV[2]], [3, ...LV[3]]].map(([k, ic, t]) => `<button data-l="${k}" class="${level === k ? 'on' : ''}">${ic} ${t}</button>`).join('')}</div>
      </div>
      <div class="grid" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:12px">
        <div><label class="lbl">القسم</label>
          <select id="cat"><option value="all">كل الأقسام (${DISEASES.length})</option>${CATEGORIES.map((c) => `<option value="${c.id}" ${cat === c.id ? 'selected' : ''}>${c.icon} ${c.ar} (${DISEASES.filter((d) => d.cat === c.id).length})</option>`).join('')}</select></div>
        <div><label class="lbl">عدد الأسئلة</label>
          <select id="n">${[10, 20, 40].map((x) => `<option ${x === n ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      </div>
      <button class="btn primary lg" id="start" style="width:100%">ابدأ الاختبار ←</button>
    </div>

    <h2 class="sec-title">📚 تدرّب حسب المرض</h2>
    <input class="input" id="q" placeholder="ابحث عن مرض… (مثلاً: OKC، السنخ الجاف)" style="margin-bottom:12px"/>
    <div class="qb-list" id="list"></div>`;

    el.querySelectorAll('#modes button').forEach((b) => b.onclick = () => { mode = b.dataset.m; el.querySelectorAll('#modes button').forEach((x) => x.classList.toggle('on', x === b)); });
    el.querySelectorAll('#lvl button').forEach((b) => b.onclick = () => { level = +b.dataset.l; el.querySelectorAll('#lvl button').forEach((x) => x.classList.toggle('on', x === b)); });
    el.querySelector('#cat').onchange = (e) => { cat = e.target.value; drawList(); };
    el.querySelector('#n').onchange = (e) => { n = +e.target.value; };
    el.querySelector('#q').oninput = drawList;
    el.querySelector('#start').onclick = async (e) => {
      e.currentTarget.disabled = true;
      const cats = mode === 'wrong' ? [...new Set(getWrong().map((id) => byId(id)?.cat))] : cat === 'all' ? QX_CATS : [cat];
      await loadQX(cats);
      const qs = mode === 'wrong' ? makeExam({ mode: 'mix', ids: getWrong(), n }) : makeExam({ mode, cat, n, level });
      e.target.disabled = false;
      if (!qs.length) { e.target.textContent = 'لا توجد أسئلة بهذه الإعدادات'; return; }
      run(qs, mode === 'wrong' ? 'مراجعة أخطائي' : null);
    };
    function drawList() {
      const q = el.querySelector('#q').value.trim().toLowerCase();
      const items = DISEASES.filter((d) => (cat === 'all' || d.cat === cat) && (!q || `${d.ar} ${d.en}`.toLowerCase().includes(q)));
      el.querySelector('#list').innerHTML = items.map((d) => `<a href="#/qbank?d=${d.id}" class="qb-item"><span class="ic">${d.icon}</span><span><b>${esc(d.ar)}</b><small class="mono">${esc(d.en)}</small></span><span class="badge">${(QX_COUNT.per[d.id] || 0) + (BANK[d.id] ? 2 : 3)} أسئلة</span></a>`).join('') || '<div class="empty">لا نتائج</div>';
    }
    drawList();
  }

  function run(qs, title) {
    let i = 0, right = 0; const picked = new Array(qs.length).fill(null);
    const wrongIds = new Set(getWrong());

    function draw() {
      const q = qs[i], d = byId(q.did), done = picked[i] !== null;
      el.innerHTML = `
      <div class="qb-top">
        <button class="btn sm ghost" id="quit">✕ إنهاء</button>
        <div class="progress"><i style="width:${(i / qs.length) * 100}%"></i></div>
        <span class="badge acc mono">${i + 1}/${qs.length}</span>
      </div>
      ${title ? `<p class="small muted" style="margin:0 2px 10px">${esc(title)}</p>` : ''}
      <div class="card qb-card">
        <div class="qb-kind row between"><span>${q.kind === 'case' ? '🧑‍⚕️ حالة سريرية' : q.kind === 'mcq' ? '✅ MCQ' : '🧩 سؤال مراجعة'}</span>${q.level && LV[q.level] ? `<span class="badge lv${q.level}">${LV[q.level][0]} ${LV[q.level][1]}</span>` : ''}</div>
        ${q.stem ? `<div class="qb-stem">${esc(q.stem)}</div>` : ''}
        <h3 class="qb-q">${esc(q.q).replace(/\n/g, '<br/>')}</h3>
        <div>${q.options.map((o, j) => {
          let c = '';
          if (done) c = j === q.answer ? 'right' : picked[i] === j ? 'wrong' : 'dim';
          return `<button class="opt ${c}" data-j="${j}" ${done ? 'disabled' : ''}><span class="opt-l">${(enOn() ? LET_EN : LET_AR)[j]}</span><span>${esc(o)}</span></button>`;
        }).join('')}</div>
        ${done ? `<div class="qb-exp ${picked[i] === q.answer ? 'ok' : 'no'}">
          <b>${picked[i] === q.answer ? '✓ إجابة صحيحة' : '✗ الإجابة الصحيحة: ' + esc(q.options[q.answer])}</b>
          <p>${esc(q.explain)}</p>
          <a href="#/disease/${d.id}" class="small">📖 راجع «${esc(d.ar)}» في الأطلس</a>
        </div>
        <button class="btn primary lg" id="next" style="width:100%;margin-top:14px">${i < qs.length - 1 ? 'التالي ←' : 'عرض النتيجة'}</button>` : ''}
      </div>`;
      el.querySelector('#quit').onclick = () => (query.d ? go('qbank') : setup());
      el.querySelectorAll('.opt').forEach((b) => b.onclick = () => {
        picked[i] = +b.dataset.j;
        if (picked[i] === q.answer) { right++; wrongIds.delete(q.did); } else wrongIds.add(q.did);
        if (navigator.vibrate) navigator.vibrate(picked[i] === q.answer ? 15 : [30, 40, 30]);
        draw();
        el.querySelector('.qb-exp')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
      el.querySelector('#next')?.addEventListener('click', () => { if (i < qs.length - 1) { i++; draw(); scrollTo({ top: 0 }); } else finish(); });
    }

    function finish() {
      setWrong([...wrongIds]);
      const s = getStats(); s.done += qs.length; s.right += right; setStats(s);
      if (isLogged() && right) addXP(Math.min(right * 2, 50));
      const pct = Math.round((right / qs.length) * 100);
      const missed = qs.filter((q, k) => picked[k] !== q.answer);
      el.innerHTML = `
      <div class="card qb-result">
        <div class="qb-score" style="--p:${pct}"><b>${pct}%</b><span>${right} من ${qs.length}</span></div>
        <h2>${pct >= 85 ? '🏆 ممتاز!' : pct >= 65 ? '👏 جيد جداً' : pct >= 50 ? '💪 جيد — استمر' : '📚 تحتاج مراجعة'}</h2>
        ${isLogged() && right ? `<p class="muted"><span dir="ltr">+${Math.min(right * 2, 50)} XP</span></p>` : ''}
        <div class="row" style="justify-content:center">
          <button class="btn primary" id="again">🔁 اختبار جديد</button>
          ${missed.length ? '<button class="btn" id="redo">↩️ أعد الأسئلة الخاطئة</button>' : ''}
        </div>
      </div>
      ${missed.length ? `<h2 class="sec-title">راجع هذه الأمراض</h2><div class="qb-list">${[...new Set(missed.map((q) => q.did))].map((id) => { const d = byId(id); return `<a href="#/disease/${id}" class="qb-item"><span class="ic">${d.icon}</span><span><b>${esc(d.ar)}</b><small class="mono">${esc(d.en)}</small></span><span class="badge">الأطلس ←</span></a>`; }).join('')}</div>` : ''}`;
      el.querySelector('#again').onclick = () => (query.d ? go('qbank') : setup());
      el.querySelector('#redo')?.addEventListener('click', () => run(missed.map((q) => ({ ...q })), 'إعادة الأسئلة الخاطئة'));
      scrollTo({ top: 0 });
    }
    draw();
  }

  setup();
}
