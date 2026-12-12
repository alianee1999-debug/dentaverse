import { sb } from '../supabase.js';
import { state, addXP } from '../state.js';
import { ai } from '../ai.js';
import { esc, toast, loading, empty } from '../ui.js';

// خوارزمية SM-2 للتكرار المتباعد
function sm2(card, q) {
  let { ease, interval, reps } = card;
  if (q < 3) { reps = 0; interval = 1; }
  else { reps += 1; interval = reps === 1 ? 1 : reps === 2 ? 6 : Math.round(interval * ease); }
  ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  const due = new Date(Date.now() + (q < 3 ? 10 * 60 * 1000 : interval * 86400000)).toISOString();
  return { ease, interval, reps, due };
}

export async function render(el, { query }) {
  el.innerHTML = `
  <div class="page-head">
    <div><h1>🃏 البطاقات الذكية</h1><p>يولّدها الذكاء الاصطناعي من أي موضوع أو محاضرة، وتُجدول مراجعتها بخوارزمية SM-2.</p></div>
    <a class="btn ghost" href="#/decks">🗂️ بطاقات جاهزة لكل مرض</a>
  </div>
  <div class="grid" style="grid-template-columns:minmax(0,1fr) 340px;align-items:start" id="fg">
    <div id="review"></div>
    <div class="stack">
      <div class="card">
        <h3>✨ توليد بطاقات جديدة</h3>
        <textarea class="input" id="topic" rows="3" placeholder="موضوع أو نص (مثلاً: مواد التبطين اللبي، تصنيف Kennedy، أعصاب الفك السفلي)">${esc(query.topic || '')}</textarea>
        <div class="row" style="margin-top:10px"><select id="n" style="width:auto"><option>10</option><option>15</option><option>20</option></select><button class="btn primary" id="gen">توليد</button></div>
      </div>
      <div class="card" id="decks"></div>
    </div>
  </div>`;
  if (innerWidth < 900) el.querySelector('#fg').style.gridTemplateColumns = '1fr';
  const uid = state.session.user.id;
  let queue = [], deckFilter = '';

  async function loadDue() {
    el.querySelector('#review').innerHTML = loading();
    let q = sb.from('flashcards').select('*').lte('due', new Date().toISOString()).order('due').limit(50);
    if (deckFilter) q = q.eq('deck', deckFilter);
    const { data, error } = await q;
    if (error) { el.querySelector('#review').innerHTML = `<div class="notice">${esc(error.message)}</div>`; return; }
    queue = data || [];
    show();
    const { data: all } = await sb.from('flashcards').select('deck,due');
    const decks = {};
    (all || []).forEach((c) => { decks[c.deck] ||= { total: 0, due: 0 }; decks[c.deck].total++; if (new Date(c.due) <= new Date()) decks[c.deck].due++; });
    el.querySelector('#decks').innerHTML = `<h3>📦 مجموعاتي</h3>` + (Object.keys(decks).length ? Object.entries(decks).map(([d, v]) =>
      `<div class="lb-row" style="cursor:pointer" data-d="${esc(d)}"><span style="flex:1">${esc(d)}</span><span class="badge ${v.due ? 'acc' : ''}">${v.due} مستحقة</span><span class="small dim">${v.total}</span></div>`).join('') + `<button class="btn ghost sm" id="allD" style="margin-top:8px">كل المجموعات</button>` : '<p class="small muted">لا توجد مجموعات بعد.</p>');
    el.querySelectorAll('[data-d]').forEach((r) => r.onclick = () => { deckFilter = r.dataset.d; loadDue(); });
    el.querySelector('#allD')?.addEventListener('click', () => { deckFilter = ''; loadDue(); });
  }

  function show() {
    const box = el.querySelector('#review');
    if (!queue.length) { box.innerHTML = `<div class="card">${empty('🎉', 'لا بطاقات مستحقة الآن. ولّد مجموعة جديدة أو عد لاحقاً!')}</div>`; return; }
    const c = queue[0];
    box.innerHTML = `<div class="card pad-lg">
      <div class="row between small muted"><span>📦 ${esc(c.deck)}</span><span>متبقٍ ${queue.length}</span></div>
      <div class="flash" id="flash" style="margin:16px 0"><div class="flash-inner">
        <div class="flash-face">${esc(c.front)}</div><div class="flash-face back">${esc(c.back)}</div></div></div>
      <p class="small dim" style="text-align:center" id="hint">انقر البطاقة لقلبها (أو مسطرة المسافة)</p>
      <div class="row hidden" id="grade" style="justify-content:center">
        <button class="btn danger" data-q="1">نسيت 😵</button><button class="btn" data-q="3">صعبة 🤔</button><button class="btn" data-q="4">جيدة 🙂</button><button class="btn primary" data-q="5">سهلة 😎</button>
      </div></div>`;
    const flip = () => { box.querySelector('#flash').classList.add('flipped'); box.querySelector('#grade').classList.remove('hidden'); box.querySelector('#hint').classList.add('hidden'); };
    box.querySelector('#flash').onclick = flip;
    document.onkeydown = (e) => { if (e.code === 'Space' && el.isConnected) { e.preventDefault(); flip(); } };
    box.querySelectorAll('[data-q]').forEach((b) => b.onclick = async () => {
      const upd = sm2(c, +b.dataset.q);
      queue.shift();
      if (+b.dataset.q < 3) queue.push({ ...c, ...upd });
      show();
      await sb.from('flashcards').update(upd).eq('id', c.id);
      if (+b.dataset.q >= 3) addXP(1);
    });
  }

  el.querySelector('#gen').onclick = async (e) => {
    const topic = el.querySelector('#topic').value.trim(); if (!topic) return toast('اكتب موضوعاً', 'err');
    e.target.disabled = true; e.target.innerHTML = '<span class="spinner"></span>';
    try {
      const r = await ai('flashcards', { messages: [{ role: 'user', content: `أنشئ ${el.querySelector('#n').value} بطاقة عن:\n${topic}` }] });
      const rows = (r.json.cards || []).map((c) => ({ user_id: uid, deck: r.json.deck || topic.slice(0, 40), front: c.front, back: c.back }));
      const { error } = await sb.from('flashcards').insert(rows);
      if (error) throw error;
      toast(`تمت إضافة ${rows.length} بطاقة ✓`, 'ok'); addXP(3);
      deckFilter = rows[0]?.deck || ''; loadDue();
    } catch (err) { toast(err.message, 'err'); }
    e.target.disabled = false; e.target.textContent = 'توليد';
  };

  loadDue();
  return () => { document.onkeydown = null; };
}
