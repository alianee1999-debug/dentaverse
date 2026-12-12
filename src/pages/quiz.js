import { sb } from '../supabase.js';
import { state, addXP } from '../state.js';
import { esc, toast, loading } from '../ui.js';
import { isEn } from '../prefs.js';

export async function render(el, { params }) {
  el.innerHTML = loading();
  const { data: Q } = await sb.from('quizzes').select('*').eq('id', params[0]).single();
  if (!Q) { el.innerHTML = '<div class="notice">الاختبار غير موجود.</div>'; return; }
  const qs = Q.questions; const answers = new Array(qs.length).fill(null);
  let i = 0, done = false;

  function draw() {
    const q = qs[i];
    el.innerHTML = `
    <div class="page-head"><div>${Q.lecture_id ? `<a href="#/lecture/${Q.lecture_id}" class="small">← المحاضرة</a>` : ''}<h1 style="margin-top:6px">🧪 ${esc(Q.title)}</h1></div>
      <span class="badge acc">${i + 1} / ${qs.length}</span></div>
    <div class="card pad-lg" style="max-width:820px">
      <div class="progress" style="margin-bottom:18px"><i style="width:${((i + 1) / qs.length) * 100}%"></i></div>
      <h3 style="font-size:1.2rem">${esc(q.q)}</h3>
      <div style="margin-top:14px">${q.options.map((o, j) => {
        let cls = answers[i] === j ? 'sel' : '';
        if (done) cls = j === q.answer ? 'right' : answers[i] === j ? 'wrong' : '';
        return `<button class="opt ${cls}" data-j="${j}" ${done ? 'disabled' : ''}>${(isEn() ? ['A', 'B', 'C', 'D', 'E', 'F'] : ['أ', 'ب', 'ج', 'د', 'هـ', 'و'])[j]}) ${esc(o)}</button>`;
      }).join('')}</div>
      ${done && q.explain ? `<div class="notice info" style="margin-top:10px">💡 ${esc(q.explain)}</div>` : ''}
      <div class="row between" style="margin-top:18px">
        <button class="btn" id="prev" ${i === 0 ? 'disabled' : ''}>→ السابق</button>
        ${i < qs.length - 1 ? '<button class="btn primary" id="next">التالي ←</button>' : done ? '<a class="btn" href="#/lectures">انتهى</a>' : '<button class="btn primary" id="submit">✓ تسليم</button>'}
      </div>
    </div>`;
    el.querySelectorAll('.opt').forEach((b) => b.onclick = () => { answers[i] = +b.dataset.j; draw(); });
    el.querySelector('#prev').onclick = () => { i--; draw(); };
    el.querySelector('#next')?.addEventListener('click', () => { i++; draw(); });
    el.querySelector('#submit')?.addEventListener('click', submit);
  }

  async function submit() {
    if (answers.includes(null) && !confirm('لم تجب على كل الأسئلة. تسليم؟')) return;
    const score = qs.reduce((s, q, k) => s + (answers[k] === q.answer ? 1 : 0), 0);
    done = true;
    const { error } = await sb.from('quiz_attempts').insert({ quiz_id: Q.id, student_id: state.session.user.id, score, total: qs.length, answers });
    if (error) toast(error.message, 'err');
    const xp = Math.min(50, score * 3); addXP(xp);
    const pct = Math.round((score / qs.length) * 100);
    el.innerHTML = `<div class="card pad-lg" style="max-width:560px;margin:30px auto;text-align:center">
      <div style="font-size:64px">${pct >= 90 ? '🏆' : pct >= 60 ? '🎉' : '📖'}</div>
      <h2>${score} / ${qs.length}</h2><p class="muted">${pct}% · +${xp} XP</p>
      <button class="btn primary" id="review">مراجعة الإجابات</button></div>`;
    el.querySelector('#review').onclick = () => { i = 0; draw(); };
  }
  draw();
}
