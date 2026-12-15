// =====================================================================
//  الامتحان المباشر (Quiz Live)
//  #/live            → الطالب: إدخال الرمز / الأستاذ: لوحة الامتحانات المباشرة
//  #/live/123456     → انضمام مباشر (رابط الـ QR)
//  #/live/new        → الأستاذ: بناء امتحان (بنك الأسئلة / الذكاء الاصطناعي / اختباراتي)
//  #/live/host/<id>  → شاشة العرض للأستاذ (للعرض على الشاشة الكبيرة)
//  #/live/play/<id>  → شاشة الطالب
//  الجدول الزمني يُحسب في الخادم (supabase/migration_v8.sql)
// =====================================================================
import { sb } from '../supabase.js';
import { state, isTeacher, addXP } from '../state.js';
import { esc, toast, go, fmtDate } from '../ui.js';
import { tr, isEn } from '../prefs.js';
import { qrSvg } from '../qr.js';
import { ai } from '../ai.js';

const L = tr;
const GAP = 5;
const COLORS = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'];
const SHAPES = ['▲', '◆', '●', '■', '★', '⬟'];
const SECS = [10, 15, 20, 30, 45, 60, 90, 120];
const fmtCode = (c) => `${String(c).slice(0, 3)} ${String(c).slice(3)}`;
const joinUrl = (c) => `${location.origin}${location.pathname}#/live/${c}`;
const rpc = async (fn, args) => { const { data, error } = await sb.rpc(fn, args); if (error) throw new Error(error.message); return data; };
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const missing = (e) => /live_|function|schema cache/i.test(e.message)
  ? L('ميزة الامتحان المباشر تحتاج تشغيل ملف supabase/migration_v8.sql في Supabase أولاً.', 'Quiz Live needs supabase/migration_v8.sql to be run in Supabase first.') : e.message;

export async function render(el, { params }) {
  const [a, b] = params;
  if (a === 'new') return isTeacher() ? builder(el) : go('live');
  if (a === 'host' && b) return host(el, b);
  if (a === 'play' && b) return play(el, b);
  if (/^\d{6}$/.test(a || '')) return joinCode(el, a);
  return isTeacher() ? hub(el) : joinPage(el);
}

// =====================================================================
//  الطالب: إدخال الرمز
// =====================================================================
function joinPage(el, err = '') {
  el.innerHTML = `
  <div class="lv-join">
    <div class="lv-join-card card">
      <div class="lv-badge"><span class="lv-dot"></span> LIVE</div>
      <h1>${L('الامتحان المباشر', 'Quiz Live')}</h1>
      <p class="muted">${L('صوّر رمز الـ QR على شاشة الأستاذ بكاميرا جوالك، أو اكتب رمز الامتحان المكوّن من 6 أرقام.', 'Scan the QR code on the teacher’s screen with your phone camera, or type the 6-digit code.')}</p>
      <input id="code" class="lv-code-in" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="000 000" aria-label="${L('رمز الامتحان', 'Quiz code')}"/>
      ${err ? `<div class="lv-err">${esc(err)}</div>` : ''}
      <button class="btn primary lg" id="go" style="width:100%">${L('دخول الامتحان', 'Join quiz')} ←</button>
      ${'BarcodeDetector' in window ? `<button class="btn ghost" id="scan" style="width:100%;margin-top:8px">📷 ${L('مسح رمز QR', 'Scan QR code')}</button>` : ''}
      <div id="cam"></div>
    </div>
  </div>`;
  const inp = el.querySelector('#code');
  const val = () => inp.value.replace(/\D/g, '').slice(0, 6);
  inp.oninput = () => { const v = val(); inp.value = v.length > 3 ? `${v.slice(0, 3)} ${v.slice(3)}` : v; if (v.length === 6) submit(); };
  const submit = () => { const v = val(); if (v.length !== 6) { inp.classList.add('shake'); setTimeout(() => inp.classList.remove('shake'), 500); return; } joinCode(el, v); };
  el.querySelector('#go').onclick = submit;
  inp.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
  setTimeout(() => inp.focus(), 50);
  el.querySelector('#scan')?.addEventListener('click', () => scanQR(el.querySelector('#cam'), (c) => joinCode(el, c)));
}

async function scanQR(box, onCode) {
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
  catch { return toast(L('تعذر فتح الكاميرا', 'Could not open the camera'), 'err'); }
  box.innerHTML = `<div class="lv-cam"><video playsinline muted></video><i></i><button class="btn sm">✕</button></div>`;
  const v = box.querySelector('video'); v.srcObject = stream; await v.play().catch(() => {});
  const det = new window.BarcodeDetector({ formats: ['qr_code'] });
  let on = true;
  const stop = () => { on = false; stream.getTracks().forEach((t) => t.stop()); box.innerHTML = ''; };
  box.querySelector('button').onclick = stop;
  const loop = async () => {
    if (!on || !box.isConnected) return stop();
    try {
      const r = await det.detect(v);
      const m = r[0]?.rawValue?.match(/live\/(\d{6})/) || r[0]?.rawValue?.match(/^(\d{6})$/);
      if (m) { stop(); return onCode(m[1]); }
    } catch { /* */ }
    setTimeout(loop, 250);
  };
  loop();
}

async function joinCode(el, code) {
  el.innerHTML = `<div class="lv-join"><div class="card lv-join-card"><span class="spinner"></span> ${L('جارٍ الدخول…', 'Joining…')}</div></div>`;
  try {
    const r = await rpc('live_join', { p_code: code });
    history.replaceState(null, '', `#/live/play/${r.id}`);
    play(el, r.id);
  } catch (e) { joinPage(el, missing(e)); }
}

// =====================================================================
//  محرك الحالة المشترك (مزامنة الساعة مع الخادم + الطور المحلي)
// =====================================================================
function engine(sid, { onChange, onPoll, pollMs }) {
  let S = null, off = 0, shown = '', alive = true, busy = false, retry = 0, chan = null;
  const fetchState = async () => {
    if (busy || !alive) return; busy = true;
    try {
      const t0 = Date.now(); const st = await rpc('live_state', { p_sid: sid }); const t1 = Date.now();
      off = Date.parse(st.now) - (t0 + t1) / 2; S = st;
      const k = `${st.phase}:${st.qi}`;
      if (k !== shown) { shown = k; onChange(S); } else onPoll?.(S);
    } catch (e) { if (alive) onChange(null, e); }
    busy = false;
  };
  const local = () => {
    if (!S) return null;
    if (S.phase === 'lobby' || S.phase === 'ended' || !S.started_at) return { phase: S.phase, qi: S.qi, within: 0 };
    const el = (Date.now() + off - Date.parse(S.started_at)) / 1000, blk = S.seconds + GAP;
    if (el < 0) return { phase: 'countdown', qi: 0, within: el };
    const qi = Math.floor(el / blk);
    if (qi >= S.n) return { phase: 'ended', qi: S.n, within: 0 };
    const w = el - qi * blk;
    return { phase: w < S.seconds ? 'question' : 'gap', qi, within: w };
  };
  const tick = setInterval(() => {
    const l = local(); if (!l) return;
    if (`${l.phase}:${l.qi}` !== shown && Date.now() > retry) { retry = Date.now() + 400; fetchState(); }
  }, 120);
  const poll = setInterval(fetchState, pollMs);
  try {
    chan = sb.channel?.(`live-${sid}`)?.on('broadcast', { event: 'sync' }, () => fetchState());
    chan?.subscribe?.();
  } catch { chan = null; }
  fetchState();
  return {
    local, get S() { return S; }, refresh: fetchState,
    ping: () => { try { chan?.send?.({ type: 'broadcast', event: 'sync', payload: {} }); } catch { /* */ } },
    stop: () => { alive = false; clearInterval(tick); clearInterval(poll); try { chan && sb.removeChannel?.(chan); } catch { /* */ } },
  };
}

function ring(frac, label, size = 120) {
  const r = 52, c = 2 * Math.PI * r;
  return `<div class="lv-ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 120 120"><circle class="bg" cx="60" cy="60" r="${r}"/>
    <circle class="fg" cx="60" cy="60" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - frac)}"/></svg><b>${label}</b></div>`;
}
function setRing(root, frac, label) {
  const fg = root?.querySelector('.lv-ring .fg'); if (!fg) return;
  const c = 2 * Math.PI * 52; fg.setAttribute('stroke-dashoffset', c * (1 - Math.max(0, Math.min(1, frac))));
  fg.classList.toggle('warn', frac < 0.34);
  root.querySelector('.lv-ring b').textContent = label;
}
const optsHtml = (opts, cls = '', extra = () => '') => `<div class="lv-opts n${opts.length} ${cls}">${opts.map((o, i) =>
  `<button class="lv-opt ${COLORS[i]}" data-i="${i}" ${extra(i)}><span class="sh">${SHAPES[i]}</span><span class="tx">${esc(o)}</span></button>`).join('')}</div>`;

// ---------- قصاصات احتفال ----------
function confetti(root = document.body) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas'); c.className = 'lv-confetti'; root.appendChild(c);
  const x = c.getContext('2d'), W = (c.width = innerWidth), H = (c.height = innerHeight);
  const cols = ['#2dd4bf', '#60a5fa', '#f472b6', '#facc15', '#a78bfa', '#fb923c'];
  const P = Array.from({ length: 160 }, () => ({ x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35, vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 16 - 6,
    s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: cols[(Math.random() * cols.length) | 0] }));
  let t = 0;
  const f = () => {
    x.clearRect(0, 0, W, H);
    P.forEach((p) => { p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); });
    if (++t < 220) requestAnimationFrame(f); else c.remove();
  };
  f();
}

// ---------- أصوات بسيطة (شاشة الأستاذ) ----------
let actx = null, muted = false;
try { muted = localStorage.getItem('dv_live_mute') === '1'; } catch { /* */ }
function beep(freq = 660, dur = 0.08, type = 'sine', vol = 0.06) {
  if (muted) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.value = vol;
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
    o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
  } catch { /* */ }
}
const chime = () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'triangle', 0.07), i * 110));

// =====================================================================
//  الطالب: شاشة اللعب
// =====================================================================
function play(el, sid) {
  let myChoice = null, curQi = -1, timerT = 0, sending = false;
  el.innerHTML = `<div class="lv-play" id="lp"><div class="lv-center"><span class="spinner"></span></div></div>`;
  const root = el.querySelector('#lp');
  const E = engine(sid, { onChange, onPoll, pollMs: 3000 });

  function head(S, extra = '') {
    return `<div class="lv-top"><span class="lv-badge"><span class="lv-dot"></span> LIVE</span><b class="lv-title">${esc(S.title)}</b>${extra}</div>`;
  }
  function onChange(S, err) {
    if (!S) { root.innerHTML = `<div class="lv-center"><div class="card lv-msg">⚠️ ${esc(missing(err))}<br/><a class="btn" href="#/live" style="margin-top:12px">${L('رجوع', 'Back')}</a></div></div>`; return; }
    if (S.phase === 'lobby') {
      root.innerHTML = `${head(S)}<div class="lv-center"><div class="lv-wait">
        <div class="lv-pulse"><span>✓</span></div>
        <h2>${L('أنت في الامتحان!', 'You’re in!')}</h2>
        <p class="muted">${esc(state.profile?.full_name || '')}</p>
        <p>${L('انتظر حتى يبدأ الأستاذ…', 'Waiting for the teacher to start…')}</p>
        <div class="lv-pill" id="pc">👥 ${S.players}</div></div></div>`;
    } else if (S.phase === 'countdown') {
      root.innerHTML = `${head(S)}<div class="lv-center"><div class="lv-count" id="cd">3</div><p class="muted">${L('استعد!', 'Get ready!')}</p></div>`;
    } else if (S.phase === 'question') {
      if (S.qi !== curQi) { curQi = S.qi; myChoice = S.my_choice ?? null; }
      if (S.my_choice != null) myChoice = S.my_choice;
      const q = S.question || {};
      root.innerHTML = `${head(S, `<span class="lv-pill" dir="ltr">${S.qi + 1} / ${S.n}</span>`)}
        <div class="lv-bar"><i id="tb"></i></div>
        <div class="lv-qwrap"><div class="lv-tleft" id="tl">${S.seconds}</div><h2 class="lv-q">${esc(q.q)}</h2></div>
        ${optsHtml(q.options || [], myChoice != null ? 'locked' : '', (i) => (myChoice === i ? 'aria-pressed="true"' : ''))}
        <div class="lv-sent" id="sent" ${myChoice == null ? 'hidden' : ''}>✓ ${L('تم تسجيل إجابتك — بانتظار انتهاء الوقت', 'Answer locked — waiting for time to end')}</div>`;
      root.querySelectorAll('.lv-opt').forEach((b) => (b.onclick = () => answer(+b.dataset.i, S.qi)));
    } else if (S.phase === 'gap') {
      const ans = S.my_choice ?? myChoice;
      root.innerHTML = `${head(S, `<span class="lv-pill" dir="ltr">${S.qi + 1} / ${S.n}</span>`)}<div class="lv-center"><div class="lv-wait">
        <div class="lv-pulse ${ans == null ? 'miss' : ''}"><span>${ans == null ? '⏱' : '✓'}</span></div>
        <h2>${ans == null ? L('انتهى الوقت', 'Time’s up') : L('تم تسجيل إجابتك', 'Answer recorded')}</h2>
        <p class="muted">${S.qi + 1 < S.n ? L('السؤال التالي خلال', 'Next question in') + ' <b id="gl">5</b>' : L('جارٍ حساب النتائج…', 'Calculating results…')}</p>
        <p class="small dim">${L('ستظهر النتيجة وشرح كل سؤال في نهاية الامتحان', 'Results and explanations appear at the end')}</p></div></div>`;
    } else if (S.phase === 'ended') {
      E.stop(); result(S);
    }
  }
  function onPoll(S) { const pc = root.querySelector('#pc'); if (pc) pc.textContent = `👥 ${S.players}`; }

  async function answer(i, qi) {
    if (myChoice != null || sending) return;
    sending = true; myChoice = i;
    root.querySelectorAll('.lv-opt').forEach((b) => { b.classList.toggle('picked', +b.dataset.i === i); });
    root.querySelector('.lv-opts')?.classList.add('locked');
    navigator.vibrate?.(30);
    try { await rpc('live_answer', { p_sid: sid, p_qi: qi, p_choice: i }); root.querySelector('#sent')?.removeAttribute('hidden'); }
    catch (e) { toast(e.message, 'err'); myChoice = null; root.querySelector('.lv-opts')?.classList.remove('locked'); root.querySelectorAll('.lv-opt').forEach((b) => b.classList.remove('picked')); }
    sending = false;
  }

  timerT = setInterval(() => {
    if (!root.isConnected) { clearInterval(timerT); E.stop(); return; }
    const l = E.local(), S = E.S; if (!l || !S) return;
    if (l.phase === 'countdown') { const cd = root.querySelector('#cd'); if (cd) { const n = Math.max(1, Math.ceil(-l.within)); if (cd.textContent !== String(n)) { cd.textContent = n; cd.classList.remove('pop'); void cd.offsetWidth; cd.classList.add('pop'); } } }
    if (l.phase === 'question' && l.qi === S.qi) {
      const left = Math.max(0, S.seconds - l.within);
      const tb = root.querySelector('#tb'); if (tb) { tb.style.width = `${(left / S.seconds) * 100}%`; tb.classList.toggle('warn', left < S.seconds / 3); }
      const tl = root.querySelector('#tl'); if (tl) tl.textContent = Math.ceil(left);
    }
    if (l.phase === 'gap') { const g = root.querySelector('#gl'); if (g) g.textContent = Math.max(1, Math.ceil(S.seconds + GAP - l.within)); }
  }, 100);

  function result(S) {
    const F = S.final || {}, n = S.n, pct = n ? Math.round(((F.correct || 0) / n) * 100) : 0;
    const medal = F.rank === 1 ? '🥇' : F.rank === 2 ? '🥈' : F.rank === 3 ? '🥉' : '🎯';
    root.innerHTML = `${head(S)}
      <div class="lv-res card">
        <div class="lv-medal">${medal}</div>
        <h2>${F.rank ? L(`المركز ${F.rank} من ${F.players}`, `Rank ${F.rank} of ${F.players}`) : L('انتهى الامتحان', 'Quiz ended')}</h2>
        <div class="lv-stats">
          <div><b>${(F.score || 0).toLocaleString()}</b><small>${L('نقطة', 'points')}</small></div>
          <div><b>${F.correct || 0}/${n}</b><small>${L('إجابة صحيحة', 'correct')}</small></div>
          <div><b>${pct}%</b><small>${L('الدقة', 'accuracy')}</small></div>
        </div>
      </div>
      <div class="lv-split">
        <div class="card"><h3>🏆 ${L('الصدارة', 'Leaderboard')}</h3>${board(F.top || [], state.profile?.full_name)}</div>
        <div class="stack" style="gap:10px"><h3 style="margin:4px 2px">📝 ${L('مراجعة الأسئلة والشرح', 'Review & explanations')}</h3>${review(F.review || [])}</div>
      </div>
      <div class="row" style="justify-content:center;margin:18px 0"><a class="btn primary" href="#/live">${L('امتحان آخر', 'Another quiz')}</a><a class="btn" href="#/dashboard">${L('الرئيسية', 'Home')}</a></div>`;
    if (F.rank && F.rank <= 3) confetti();
    if (F.correct) addXP(Math.min(F.correct * 3, 40));
  }
  return () => { clearInterval(timerT); E.stop(); };
}

function board(top, meName) {
  if (!top.length) return `<p class="small muted">${L('لا مشاركين', 'No players')}</p>`;
  return `<div class="lv-board">${top.map((t, i) => `<div class="lv-brow ${t.name === meName ? 'me' : ''}" style="--i:${i}">
    <span class="rk r${i + 1}">${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</span><span class="nm">${esc(t.name)}</span><small>${t.correct} ✓</small><b>${Number(t.score).toLocaleString()}</b></div>`).join('')}</div>`;
}
function review(items, teacher = false) {
  return items.map((r, i) => {
    const ok = r.mine === r.answer;
    const tag = teacher ? `<span class="lv-pct" style="--p:${r.pct ?? 0}">${r.pct ?? 0}% ${L('صحيح', 'correct')}</span>`
      : r.mine == null ? `<span class="lv-tag miss">⏱ ${L('لم تُجب', 'No answer')}</span>` : ok ? `<span class="lv-tag ok">✓ ${L('صحيح', 'Correct')}</span>` : `<span class="lv-tag no">✗ ${L('خطأ', 'Wrong')}</span>`;
    return `<div class="card lv-rv ${teacher ? '' : ok ? 'ok' : 'no'}">
      <div class="row between" style="gap:8px;align-items:flex-start"><b class="lv-rq"><span>${i + 1}.</span> ${esc(r.q)}</b>${tag}</div>
      <div class="lv-ropts">${(r.options || []).map((o, j) => `<div class="${j === r.answer ? 'right' : j === r.mine ? 'wrong' : ''}"><span class="sh ${COLORS[j]}">${SHAPES[j]}</span>${esc(o)}${j === r.answer ? ' ✓' : j === r.mine ? ' ✗' : ''}</div>`).join('')}</div>
      ${!teacher && r.pct != null ? `<div class="small dim" style="margin-top:6px">👥 ${r.pct}% ${L('من الطلاب أجابوا صحيحاً', 'of students answered correctly')}</div>` : ''}
      ${r.explain ? `<div class="lv-exp">💡 ${esc(r.explain)}</div>` : ''}</div>`;
  }).join('');
}

// =====================================================================
//  الأستاذ: لوحة الامتحانات المباشرة
// =====================================================================
async function hub(el) {
  el.innerHTML = `
  <div class="page-head"><div><h1><span class="lv-badge"><span class="lv-dot"></span> LIVE</span> ${L('الامتحان المباشر', 'Quiz Live')}</h1>
    <p>${L('أنشئ امتحاناً، اعرض رمز QR على الشاشة، والطلاب يدخلون بكاميرا جوالاتهم ويجيبون معاً في الوقت نفسه.', 'Build a quiz, show the QR code, and students join with their phone cameras and answer together in real time.')}</p></div>
    <a class="btn primary lg" href="#/live/new">✨ ${L('امتحان مباشر جديد', 'New live quiz')}</a></div>
  <div class="lv-steps">
    <div class="card"><b>1</b><span>📚 ${L('اختر الأسئلة من بنك الأسئلة أو ولّدها بالذكاء الاصطناعي', 'Pick questions from the bank or generate them with AI')}</span></div>
    <div class="card"><b>2</b><span>⏱️ ${L('حدد وقت كل سؤال واعرض الـ QR', 'Set time per question and show the QR')}</span></div>
    <div class="card"><b>3</b><span>📱 ${L('الطلاب يصوّرون الرمز ويدخلون', 'Students scan and join')}</span></div>
    <div class="card"><b>4</b><span>🏆 ${L('النتائج والشرح لكل سؤال في النهاية', 'Results and explanations at the end')}</span></div>
  </div>
  <h3 style="margin:22px 2px 10px">🗂️ ${L('امتحاناتي المباشرة', 'My live quizzes')}</h3>
  <div id="hist"><span class="spinner"></span></div>`;
  const { data, error } = await sb.from('live_sessions').select('id,code,title,status,seconds,questions,created_at').eq('teacher_id', state.session.user.id).order('created_at', { ascending: false }).limit(30);
  const box = el.querySelector('#hist'); if (!box) return;
  if (error) { box.innerHTML = `<div class="notice small">${esc(missing(error))}</div>`; return; }
  if (!data?.length) { box.innerHTML = `<div class="card empty"><div class="big">🎯</div><p>${L('لم تنشئ امتحاناً مباشراً بعد.', 'No live quizzes yet.')}</p></div>`; return; }
  const ids = data.map((s) => s.id);
  const { data: parts } = await sb.from('live_participants').select('session_id').in('session_id', ids);
  const cnt = {}; (parts || []).forEach((p) => (cnt[p.session_id] = (cnt[p.session_id] || 0) + 1));
  const ST = { lobby: ['🟡', L('بانتظار البدء', 'Waiting')], running: ['🔴', L('جارٍ', 'Running')], ended: ['✅', L('منتهٍ', 'Ended')] };
  box.innerHTML = `<div class="stack">${data.map((s) => `<div class="card lv-hrow">
    <div style="min-width:0"><b>${esc(s.title)}</b><div class="small muted">${ST[s.status]?.[0] || ''} ${ST[s.status]?.[1] || ''} · ${(s.questions || []).length} ${L('سؤال', 'questions')} · ${s.seconds} ${L('ث', 's')} · 👥 ${cnt[s.id] || 0} · ${fmtDate(s.created_at)}</div></div>
    <div class="row" style="gap:6px"><a class="btn sm ${s.status === 'ended' ? '' : 'primary'}" href="#/live/host/${s.id}">${s.status === 'ended' ? `📊 ${L('النتائج', 'Results')}` : `▶️ ${L('فتح', 'Open')}`}</a>
      <button class="btn sm ghost" data-dup="${s.id}" title="${L('إعادة استخدام الأسئلة', 'Reuse questions')}">⧉</button>
      <button class="btn sm danger" data-del="${s.id}">✕</button></div></div>`).join('')}</div>`;
  box.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!confirm(L('حذف هذا الامتحان ونتائجه؟', 'Delete this quiz and its results?'))) return;
    await sb.from('live_sessions').delete().eq('id', b.dataset.del); hub(el);
  }));
  box.querySelectorAll('[data-dup]').forEach((b) => (b.onclick = () => {
    const s = data.find((x) => x.id === b.dataset.dup);
    sessionStorage.setItem('dv_live_draft', JSON.stringify({ title: s.title, seconds: s.seconds, questions: s.questions }));
    go('live/new');
  }));
}

// =====================================================================
//  الأستاذ: بناء الامتحان
// =====================================================================
async function builder(el) {
  let draft = { title: '', seconds: 30, shuffle: false, questions: [] };
  try { const d = JSON.parse(sessionStorage.getItem('dv_live_draft') || 'null'); if (d) draft = { ...draft, ...d }; sessionStorage.removeItem('dv_live_draft'); } catch { /* */ }
  const key = (q) => q.q + '|' + q.options.join('|');
  const has = (q) => draft.questions.some((x) => key(x) === key(q));
  let src = 'bank';

  el.innerHTML = `
  <div class="page-head"><div><a class="small" href="#/live">← ${L('الامتحان المباشر', 'Quiz Live')}</a>
    <h1 style="margin-top:6px">✨ ${L('امتحان مباشر جديد', 'New live quiz')}</h1></div></div>
  <div class="lv-build">
    <div class="stack" style="min-width:0">
      <div class="seg chips lv-src" id="src">
        <button data-s="bank" class="on">📚 ${L('بنك الأسئلة', 'Question bank')}</button>
        <button data-s="ai">✨ ${L('الذكاء الاصطناعي', 'AI')}</button>
        <button data-s="mine">🗂️ ${L('اختباراتي', 'My quizzes')}</button>
      </div>
      <div id="srcBox"></div>
    </div>
    <div class="card lv-cart" id="cart"></div>
  </div>`;
  const srcBox = el.querySelector('#srcBox'), cart = el.querySelector('#cart');
  el.querySelectorAll('#src button').forEach((b) => (b.onclick = () => { src = b.dataset.s; el.querySelectorAll('#src button').forEach((x) => x.classList.toggle('on', x === b)); drawSrc(); }));

  // ---------- السلة: الأسئلة المختارة + الإعدادات ----------
  function drawCart() {
    const n = draft.questions.length, total = n * (draft.seconds + GAP) + 4;
    cart.innerHTML = `
      <div class="field"><label class="f">${L('عنوان الامتحان', 'Quiz title')}</label><input class="input" id="ttl" maxlength="120" value="${esc(draft.title)}" placeholder="${L('مثلاً: كويز المحاضرة الخامسة', 'e.g. Lecture 5 quiz')}"/></div>
      <label class="f">⏱️ ${L('وقت كل سؤال', 'Time per question')}</label>
      <div class="lv-secs">${SECS.map((s) => `<button class="${s === draft.seconds ? 'on' : ''}" data-sec="${s}">${s}<small>${L('ث', 's')}</small></button>`).join('')}</div>
      <label class="lv-tog"><input type="checkbox" id="shf" ${draft.shuffle ? 'checked' : ''}/> 🔀 ${L('ترتيب عشوائي للأسئلة', 'Shuffle questions')}</label>
      <div class="row between" style="margin:14px 0 8px"><b>${L('الأسئلة المختارة', 'Selected questions')} <span class="badge acc">${n}</span></b>
        ${n ? `<button class="btn ghost sm" id="clr">${L('مسح الكل', 'Clear')}</button>` : ''}</div>
      <div class="lv-list">${n ? draft.questions.map((q, i) => `<div class="lv-item"><span class="no">${i + 1}</span><span class="t">${esc(q.q)}</span>
        <span class="acts"><button data-up="${i}" ${i ? '' : 'disabled'} title="↑">↑</button><button data-dn="${i}" ${i < n - 1 ? '' : 'disabled'} title="↓">↓</button><button data-rm="${i}" title="✕">✕</button></span></div>`).join('')
        : `<div class="small muted lv-emp">${L('اختر الأسئلة من بنك الأسئلة أو ولّدها بالذكاء الاصطناعي.', 'Pick questions from the bank or generate them with AI.')}</div>`}</div>
      <div class="lv-sum small muted">${n ? `${n} ${L('سؤال', 'questions')} · ≈ ${Math.ceil(total / 60)} ${L('دقيقة', 'min')}` : ''}</div>
      <button class="btn primary lg" id="create" style="width:100%" ${n ? '' : 'disabled'}>🚀 ${L('إنشاء الامتحان وعرض الـ QR', 'Create & show QR')}</button>`;
    cart.querySelector('#ttl').oninput = (e) => (draft.title = e.target.value);
    cart.querySelector('#shf').onchange = (e) => (draft.shuffle = e.target.checked);
    cart.querySelectorAll('[data-sec]').forEach((b) => (b.onclick = () => { draft.seconds = +b.dataset.sec; drawCart(); }));
    cart.querySelector('#clr')?.addEventListener('click', () => { draft.questions = []; drawCart(); drawSrc(); });
    cart.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { draft.questions.splice(+b.dataset.rm, 1); drawCart(); syncChecks(); }));
    cart.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => { const i = +b.dataset.up; [draft.questions[i - 1], draft.questions[i]] = [draft.questions[i], draft.questions[i - 1]]; drawCart(); }));
    cart.querySelectorAll('[data-dn]').forEach((b) => (b.onclick = () => { const i = +b.dataset.dn; [draft.questions[i + 1], draft.questions[i]] = [draft.questions[i], draft.questions[i + 1]]; drawCart(); }));
    cart.querySelector('#create').onclick = create;
  }
  const add = (qs) => { let k = 0; qs.forEach((q) => { if (!has(q) && draft.questions.length < 100) { draft.questions.push(q); k++; } }); drawCart(); syncChecks(); if (k) toast(`+${k}`, 'ok'); };
  const syncChecks = () => srcBox.querySelectorAll('[data-k]').forEach((c) => { const q = pool[+c.dataset.k]; if (q) c.classList.toggle('on', has(q)); });

  async function create(e) {
    if (!draft.questions.length) return;
    e.target.disabled = true; e.target.innerHTML = `<span class="spinner"></span> ${L('جارٍ الإنشاء…', 'Creating…')}`;
    const qs = (draft.shuffle ? shuffle(draft.questions) : draft.questions).map((q) => ({ q: q.q, options: q.options, answer: q.answer, explain: q.explain || '' }));
    try {
      const r = await rpc('live_create', { p_title: draft.title.trim() || L('امتحان مباشر', 'Live quiz'), p_questions: qs, p_seconds: draft.seconds });
      go(`live/host/${r.id}`);
    } catch (err) { toast(missing(err), 'err'); e.target.disabled = false; e.target.textContent = '🚀 ' + L('إنشاء الامتحان وعرض الـ QR', 'Create & show QR'); }
  }

  // ---------- المصادر ----------
  let pool = [];
  const qCard = (q, k) => `<button class="lv-qc ${has(q) ? 'on' : ''}" data-k="${k}"><span class="ck"></span><span class="b">
    ${q.stem ? `<small class="dim">${esc(q.stem.slice(0, 160))}${q.stem.length > 160 ? '…' : ''}</small>` : ''}<b>${esc(q.q)}</b>
    <small class="muted">✓ ${esc(q.options[q.answer])}</small></span>${q.lv ? `<span class="badge lv${q.lv}">${['', '🟢', '🟡', '🔴'][q.lv]}</span>` : ''}</button>`;
  const bindCards = () => srcBox.querySelectorAll('[data-k]').forEach((c) => (c.onclick = () => {
    const q = pool[+c.dataset.k]; if (!q) return;
    if (has(q)) draft.questions = draft.questions.filter((x) => key(x) !== key(q)); else if (draft.questions.length < 100) draft.questions.push(q);
    c.classList.toggle('on', has(q)); drawCart();
  }));

  async function drawSrc() {
    if (src === 'bank') return bankSrc();
    if (src === 'ai') return aiSrc();
    return mineSrc();
  }

  async function bankSrc() {
    srcBox.innerHTML = `<div class="card"><span class="spinner"></span></div>`;
    const QB = await import('../data/qbank.js');
    const cats = QB.CATEGORIES;
    let cat = cats[0].id, lvl = 0, q = '', limit = 40;
    srcBox.innerHTML = `<div class="card lv-filt">
        <div class="grid g2" style="gap:8px">
          <select id="cat">${cats.map((c) => `<option value="${c.id}">${c.icon} ${esc(isEn() ? c.en || c.ar : c.ar)}</option>`).join('')}</select>
          <input class="input" id="qs" type="search" placeholder="🔍 ${L('ابحث في الأسئلة', 'Search questions')}"/></div>
        <div class="row between" style="margin-top:10px;gap:8px;flex-wrap:wrap">
          <div class="seg-tabs" id="lv">${[[0, '🎯', 'الكل', 'All'], [1, '🟢', 'سهل', 'Easy'], [2, '🟡', 'متوسط', 'Medium'], [3, '🔴', 'صعب', 'Hard']].map(([k, ic, ar, en]) => `<button data-l="${k}" class="${k === 0 ? 'on' : ''}">${ic} ${L(ar, en)}</button>`).join('')}</div>
          <div class="row" style="gap:6px"><select id="rn" style="width:auto">${[5, 10, 15, 20].map((x) => `<option ${x === 10 ? 'selected' : ''}>${x}</option>`).join('')}</select>
            <button class="btn sm primary" id="rnd">🎲 ${L('اختيار عشوائي', 'Random pick')}</button></div></div></div>
      <div id="ql" class="lv-qlist"></div>`;
    const list = async () => {
      const box = srcBox.querySelector('#ql'); box.innerHTML = '<span class="spinner"></span>';
      await QB.loadQX([cat]);
      const all = [];
      QB.DISEASES.filter((d) => d.cat === cat).forEach((d) => QB.questionsFor(d).forEach((x) => {
        const lv = x.level || 2; if (lvl && lv !== lvl) return;
        all.push({ q: x.stem ? `${x.stem}\n${x.q}` : x.q, stem: x.stem, qq: x.q, options: x.options, answer: x.answer, explain: x.explain, lv });
      }));
      const s = q.trim().toLowerCase();
      pool = (s ? all.filter((x) => x.q.toLowerCase().includes(s) || x.options.join(' ').toLowerCase().includes(s)) : all);
      box.innerHTML = pool.length ? pool.slice(0, limit).map((x, k) => qCard({ ...x, q: x.qq, stem: x.stem }, k)).join('') +
        (pool.length > limit ? `<button class="btn ghost" id="more" style="width:100%">${L('عرض المزيد', 'Show more')} (${pool.length - limit})</button>` : '')
        : `<div class="card empty"><p>${L('لا توجد أسئلة بهذه الإعدادات', 'No questions match')}</p></div>`;
      // البطاقات تعرض q القصير لكن ما يُضاف هو السؤال كاملاً (مع الحالة السريرية)
      box.querySelectorAll('[data-k]').forEach((c) => (c.onclick = () => {
        const x = pool[+c.dataset.k]; if (!x) return;
        const item = { q: x.q, options: x.options, answer: x.answer, explain: x.explain };
        if (has(item)) draft.questions = draft.questions.filter((y) => key(y) !== key(item)); else if (draft.questions.length < 100) draft.questions.push(item);
        c.classList.toggle('on', has(item)); drawCart();
      }));
      box.querySelectorAll('[data-k]').forEach((c) => { const x = pool[+c.dataset.k]; c.classList.toggle('on', has({ q: x.q, options: x.options })); });
      box.querySelector('#more')?.addEventListener('click', () => { limit += 40; list(); });
    };
    srcBox.querySelector('#cat').onchange = (e) => { cat = e.target.value; limit = 40; list(); };
    let t = 0; srcBox.querySelector('#qs').oninput = (e) => { q = e.target.value; clearTimeout(t); t = setTimeout(list, 250); };
    srcBox.querySelectorAll('#lv button').forEach((b) => (b.onclick = () => { lvl = +b.dataset.l; srcBox.querySelectorAll('#lv button').forEach((x) => x.classList.toggle('on', x === b)); list(); }));
    srcBox.querySelector('#rnd').onclick = () => {
      const n = +srcBox.querySelector('#rn').value;
      const fresh = shuffle(pool.filter((x) => !has({ q: x.q, options: x.options }))).slice(0, n);
      add(fresh.map((x) => ({ q: x.q, options: x.options, answer: x.answer, explain: x.explain })));
      srcBox.querySelectorAll('[data-k]').forEach((c) => { const x = pool[+c.dataset.k]; c.classList.toggle('on', has({ q: x.q, options: x.options })); });
    };
    list();
  }

  async function aiSrc() {
    const { data: lecs } = await sb.from('lectures').select('id,title,subject,description,summary').eq('teacher_id', state.session.user.id).order('created_at', { ascending: false }).limit(50);
    srcBox.innerHTML = `<div class="card">
      <h3 style="margin-top:0">✨ ${L('توليد أسئلة بالذكاء الاصطناعي', 'Generate questions with AI')}</h3>
      <div class="field"><label class="f">${L('من محاضرة', 'From a lecture')}</label><select id="lec"><option value="">— ${L('موضوع حر', 'Free topic')} —</option>${(lecs || []).map((l) => `<option value="${l.id}">${esc(l.title)}</option>`).join('')}</select></div>
      <div class="field"><label class="f">${L('الموضوع أو النص', 'Topic or text')}</label><textarea class="input" id="txt" rows="4" placeholder="${L('مثلاً: تصنيف كسور الأسنان وعلاجها', 'e.g. Classification and management of tooth fractures')}"></textarea></div>
      <div class="grid g2"><div class="field"><label class="f">${L('عدد الأسئلة', 'Questions')}</label><select id="n">${[5, 10, 15, 20].map((x) => `<option ${x === 10 ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="field"><label class="f">${L('الصعوبة', 'Difficulty')}</label><select id="diff"><option value="سهل">${L('سهل', 'Easy')}</option><option value="متوسط" selected>${L('متوسط', 'Medium')}</option><option value="صعب (سريري تطبيقي)">${L('صعب (سريري)', 'Hard (clinical)')}</option></select></div></div>
      <button class="btn primary" id="gen" style="width:100%">✨ ${L('توليد', 'Generate')}</button>
      <p class="small dim" style="margin:8px 0 0">${L('راجع الأسئلة المولّدة قبل إضافتها؛ يمكنك اختيار ما تريد منها فقط.', 'Review generated questions; add only the ones you want.')}</p></div>
      <div id="ql" class="lv-qlist"></div>`;
    srcBox.querySelector('#gen').onclick = async (e) => {
      const lec = (lecs || []).find((l) => l.id === srcBox.querySelector('#lec').value);
      let context = srcBox.querySelector('#txt').value.trim();
      if (!lec && !context) return toast(L('اختر محاضرة أو اكتب موضوعاً', 'Pick a lecture or write a topic'), 'err');
      if (lec) context = `العنوان: ${lec.title}\nالمادة: ${lec.subject || ''}\n${lec.description || ''}\n${lec.summary ? 'ملخص الأستاذ:\n' + lec.summary : ''}\n${context}`;
      e.target.disabled = true; e.target.innerHTML = `<span class="spinner"></span> ${L('يولّد الأسئلة…', 'Generating…')}`;
      try {
        const r = await ai('quiz', { context, messages: [{ role: 'user', content: `أنشئ ${srcBox.querySelector('#n').value} سؤال اختيار من متعدد بمستوى ${srcBox.querySelector('#diff').value}.` }] });
        pool = (r.json?.questions || []).filter((x) => x?.q && Array.isArray(x.options) && x.options.length >= 2 && x.answer >= 0 && x.answer < x.options.length)
          .map((x) => ({ q: String(x.q), options: x.options.slice(0, 6).map(String), answer: +x.answer, explain: String(x.explain || '') }));
        if (!draft.title && r.json?.title) { draft.title = r.json.title; drawCart(); }
        const box = srcBox.querySelector('#ql');
        box.innerHTML = pool.length ? `<button class="btn sm" id="all" style="margin-bottom:8px">＋ ${L('إضافة الكل', 'Add all')} (${pool.length})</button>` + pool.map(qCard).join('') : `<div class="card empty"><p>${L('لم تُولَّد أسئلة، حاول مجدداً', 'No questions generated, try again')}</p></div>`;
        bindCards();
        box.querySelector('#all')?.addEventListener('click', () => add(pool));
      } catch (err) { toast(err.message, 'err'); }
      e.target.disabled = false; e.target.textContent = '✨ ' + L('توليد', 'Generate');
    };
  }

  async function mineSrc() {
    srcBox.innerHTML = `<div class="card"><span class="spinner"></span></div>`;
    const { data } = await sb.from('quizzes').select('id,title,questions,created_at').eq('teacher_id', state.session.user.id).order('created_at', { ascending: false }).limit(30);
    srcBox.innerHTML = data?.length ? `<div class="stack">${data.map((z) => `<div class="card row between"><span><b>${esc(z.title)}</b><br/><small class="muted">${(z.questions || []).length} ${L('سؤال', 'questions')} · ${fmtDate(z.created_at)}</small></span><button class="btn sm primary" data-z="${z.id}">＋ ${L('إضافة', 'Add')}</button></div>`).join('')}</div>`
      : `<div class="card empty"><div class="big">🗂️</div><p>${L('لا توجد اختبارات محفوظة. أنشئها من لوحة الأستاذ ← مولّد الاختبارات.', 'No saved quizzes. Create them in Teacher panel → Quiz generator.')}</p></div>`;
    srcBox.querySelectorAll('[data-z]').forEach((b) => (b.onclick = () => {
      const z = data.find((x) => x.id === b.dataset.z);
      add((z.questions || []).filter((x) => x.options?.length >= 2).map((x) => ({ q: x.q, options: x.options, answer: x.answer, explain: x.explain || '' })));
      if (!draft.title) { draft.title = z.title; drawCart(); }
    }));
  }

  drawCart(); drawSrc();
}

// =====================================================================
//  الأستاذ: شاشة العرض
// =====================================================================
async function host(el, sid) {
  const { data: sess, error } = await sb.from('live_sessions').select('*').eq('id', sid).maybeSingle();
  if (error || !sess) { el.innerHTML = `<div class="card">${esc(error ? missing(error) : L('الجلسة غير موجودة', 'Session not found'))}</div>`; return; }
  const Q = sess.questions || [];
  let names = [], skippedQi = -1, lastBeep = -1, timerT = 0;
  el.innerHTML = `<div class="lv-host" id="lh"><div class="lv-center"><span class="spinner"></span></div></div>`;
  const root = el.querySelector('#lh');
  const E = engine(sid, { onChange, onPoll, pollMs: 1500 });

  const toolbar = (S, extra = '') => `<div class="lv-htop">
      <span class="lv-badge"><span class="lv-dot"></span> LIVE</span><b class="lv-title">${esc(sess.title)}</b>${extra}
      <span class="sp"></span>
      <span class="lv-pill">👥 <b id="np">${S.players}</b></span>
      <button class="btn sm ghost" id="snd" title="${L('الصوت', 'Sound')}">${muted ? '🔇' : '🔊'}</button>
      <button class="btn sm ghost" id="fs" title="${L('ملء الشاشة', 'Full screen')}">⛶</button>
      ${S.phase !== 'ended' ? `<button class="btn sm danger" id="end">${L('إنهاء', 'End')}</button>` : ''}
    </div>`;
  const bindBar = () => {
    root.querySelector('#snd')?.addEventListener('click', (e) => { muted = !muted; try { localStorage.setItem('dv_live_mute', muted ? '1' : '0'); } catch { /* */ } e.target.textContent = muted ? '🔇' : '🔊'; });
    root.querySelector('#fs')?.addEventListener('click', () => { const d = document; if (d.fullscreenElement) d.exitFullscreen?.(); else root.requestFullscreen?.().catch(() => root.classList.toggle('lv-max')); });
    root.querySelector('#end')?.addEventListener('click', async () => { if (!confirm(L('إنهاء الامتحان الآن وعرض النتائج؟', 'End the quiz now and show results?'))) return; await control('end'); });
  };
  async function control(a) {
    try { await rpc('live_control', { p_sid: sid, p_action: a }); E.ping(); await E.refresh(); } catch (e) { toast(e.message, 'err'); }
  }
  async function loadNames() {
    const { data } = await sb.from('live_participants').select('name,joined_at').eq('session_id', sid).order('joined_at');
    return data || [];
  }

  async function onChange(S, err) {
    if (!S) { root.innerHTML = `<div class="card">⚠️ ${esc(missing(err))}</div>`; return; }
    if (S.phase === 'lobby') {
      const url = joinUrl(S.code);
      root.innerHTML = `${toolbar(S)}
        <div class="lv-lobby">
          <div class="lv-qrbox">
            <div class="lv-qr">${qrSvg(url, { logo: '/icon-192.png' })}</div>
            <div class="lv-codelbl">${L('رمز الامتحان', 'Quiz code')}</div>
            <div class="lv-code">${fmtCode(S.code)}</div>
            <div class="lv-url small">${esc(url.replace(/^https?:\/\//, ''))}</div>
            <button class="btn sm ghost" id="cp">📋 ${L('نسخ الرابط', 'Copy link')}</button>
          </div>
          <div class="lv-lside">
            <h2>${L('صوّروا الرمز للدخول', 'Scan to join')} 📱</h2>
            <p class="muted">${S.n} ${L('سؤال', 'questions')} · ${S.seconds} ${L('ثانية لكل سؤال', 'seconds each')}</p>
            <div class="lv-pcount"><b id="np2">${S.players}</b><span>${L('طالب دخلوا', 'students joined')}</span></div>
            <div class="lv-names" id="names">${S.players ? '' : `<div class="lv-wait-dots"><i></i><i></i><i></i></div>`}</div>
            <button class="btn primary xl" id="start" ${S.players ? '' : 'disabled'}>▶️ ${L('ابدأ الامتحان', 'Start quiz')}</button>
          </div>
        </div>`;
      bindBar();
      root.querySelector('#cp').onclick = () => navigator.clipboard?.writeText(url).then(() => toast(L('نُسخ الرابط ✓', 'Link copied ✓'), 'ok'));
      root.querySelector('#start').onclick = async (e) => { e.target.disabled = true; chime(); await control('start'); };
      names = []; drawNames(await loadNames());
    } else if (S.phase === 'countdown') {
      root.innerHTML = `${toolbar(S)}<div class="lv-center"><div class="lv-count big" id="cd">3</div><h2>${L('استعدوا!', 'Get ready!')}</h2></div>`;
      bindBar();
    } else if (S.phase === 'question') {
      const q = Q[S.qi] || {};
      root.innerHTML = `${toolbar(S, `<span class="lv-pill">${L('سؤال', 'Question')} ${S.qi + 1} / ${S.n}</span>`)}
        <div class="lv-prog"><i style="width:${(S.qi / S.n) * 100}%"></i></div>
        <div class="lv-hq">
          ${ring(1, S.seconds, 130)}
          <h1 class="lv-q big">${esc(q.q)}</h1>
          <div class="lv-ans"><b id="na">${S.answered}</b><span>${L('إجابة', 'answers')}</span></div>
        </div>
        ${optsHtml(q.options || [], 'host')}
        <div class="row" style="justify-content:center;margin-top:14px"><button class="btn ghost" id="skip">⏭ ${L('التالي', 'Next')}</button></div>`;
      bindBar();
      root.querySelector('#skip').onclick = () => control('skip');
      beep(880, 0.12, 'triangle');
    } else if (S.phase === 'gap') {
      const last = S.qi + 1 >= S.n;
      root.innerHTML = `${toolbar(S, `<span class="lv-pill">${L('سؤال', 'Question')} ${S.qi + 1} / ${S.n}</span>`)}
        <div class="lv-center"><div class="lv-wait">
          <div class="lv-pulse"><span>⏱</span></div>
          <h1>${L('انتهى الوقت!', 'Time’s up!')}</h1>
          <p class="lv-big"><b id="na">${S.answered}</b> / ${S.players} ${L('أجابوا', 'answered')}</p>
          <p class="muted">${last ? L('جارٍ إعداد النتائج…', 'Preparing results…') : `${L('السؤال التالي خلال', 'Next question in')} <b id="gl">5</b>`}</p>
          ${last ? '' : `<button class="btn ghost" id="skip">⏭ ${L('الآن', 'Now')}</button>`}</div></div>`;
      bindBar();
      root.querySelector('#skip')?.addEventListener('click', () => control('skip'));
    } else if (S.phase === 'ended') {
      E.stop(); clearInterval(timerT); final(S);
    }
  }
  async function onPoll(S) {
    ['#np', '#np2'].forEach((s) => { const n = root.querySelector(s); if (n) n.textContent = S.players; });
    const na = root.querySelector('#na'); if (na) na.textContent = S.answered;
    const st = root.querySelector('#start'); if (st && S.players) st.disabled = false;
    if (S.phase === 'lobby') drawNames(await loadNames());
    // الكل أجاب → انتقل تلقائياً
    if (S.phase === 'question' && S.players > 0 && S.answered >= S.players && skippedQi !== S.qi) {
      skippedQi = S.qi; setTimeout(() => control('skip'), 900);
    }
  }
  function drawNames(list) {
    const box = root.querySelector('#names'); if (!box) return;
    if (list.length && !names.length) box.innerHTML = '';
    list.slice(names.length).forEach((p) => {
      const s = document.createElement('span'); s.className = 'lv-name'; s.textContent = p.name; box.appendChild(s);
      if (names.length) beep(520 + Math.random() * 300, 0.06);
    });
    names = list;
  }

  timerT = setInterval(() => {
    if (!root.isConnected) { clearInterval(timerT); E.stop(); return; }
    const l = E.local(), S = E.S; if (!l || !S) return;
    if (l.phase === 'countdown') {
      const cd = root.querySelector('#cd'), n = Math.max(1, Math.ceil(-l.within));
      if (cd && cd.textContent !== String(n)) { cd.textContent = n; cd.classList.remove('pop'); void cd.offsetWidth; cd.classList.add('pop'); beep(440, 0.1); }
    }
    if (l.phase === 'question' && l.qi === S.qi) {
      const left = Math.max(0, S.seconds - l.within), sec = Math.ceil(left);
      setRing(root, left / S.seconds, sec);
      if (sec <= 5 && sec > 0 && sec !== lastBeep) { lastBeep = sec; beep(sec === 1 ? 990 : 660, 0.07); }
    }
    if (l.phase === 'gap') { const g = root.querySelector('#gl'); if (g) g.textContent = Math.max(1, Math.ceil(S.seconds + GAP - l.within)); }
  }, 100);

  async function final() {
    root.innerHTML = `<div class="lv-center"><span class="spinner"></span></div>`;
    const [{ data: parts }, { data: ans }] = await Promise.all([
      sb.from('live_participants').select('student_id,name,score,correct,joined_at').eq('session_id', sid).order('score', { ascending: false }),
      sb.from('live_answers').select('student_id,qi,choice,correct,ms').eq('session_id', sid),
    ]);
    const P = parts || [], A = ans || [];
    const stats = Q.map((q, i) => {
      const a = A.filter((x) => x.qi === i), dist = (q.options || []).map((_, j) => a.filter((x) => x.choice === j).length);
      return { ...q, n: a.length, pct: a.length ? Math.round((a.filter((x) => x.correct).length / a.length) * 100) : 0, dist };
    });
    const avg = P.length ? Math.round(P.reduce((s, p) => s + p.correct, 0) / P.length / Math.max(1, Q.length) * 100) : 0;
    const hardest = [...stats].map((s, i) => ({ ...s, i })).filter((s) => s.n).sort((a, b) => a.pct - b.pct)[0];
    const pod = [P[1], P[0], P[2]];
    root.innerHTML = `${toolbar({ players: P.length, phase: 'ended' })}
      <div class="lv-podium">${pod.map((p, k) => p ? `<div class="pd p${[2, 1, 3][k]}" style="--d:${[0.5, 1, 0][k]}s">
        <div class="pd-name">${esc(p.name)}</div><div class="pd-score">${p.score.toLocaleString()}</div>
        <div class="pd-col"><span>${['🥈', '🥇', '🥉'][k]}</span></div></div>` : '<div class="pd empty"></div>').join('')}</div>
      <div class="lv-kpis">
        <div class="card"><b>${P.length}</b><small>${L('مشارك', 'players')}</small></div>
        <div class="card"><b>${avg}%</b><small>${L('متوسط الدقة', 'avg accuracy')}</small></div>
        <div class="card"><b>${hardest ? `${L('س', 'Q')}${hardest.i + 1}` : '—'}</b><small>${L('أصعب سؤال', 'hardest question')}${hardest ? ` (${hardest.pct}%)` : ''}</small></div>
      </div>
      <div class="lv-split">
        <div class="card"><div class="row between"><h3 style="margin:0">🏆 ${L('الترتيب الكامل', 'Full ranking')}</h3><button class="btn sm" id="csv">⬇️ CSV</button></div>
          <div style="margin-top:10px">${board(P)}</div></div>
        <div class="stack" style="gap:10px"><h3 style="margin:4px 2px">📊 ${L('تحليل الأسئلة والشرح', 'Question analysis & explanations')}</h3>
          ${stats.map((s, i) => `<div class="card lv-rv">
            <div class="row between" style="gap:8px;align-items:flex-start"><b class="lv-rq"><span>${i + 1}.</span> ${esc(s.q)}</b><span class="lv-pct ${s.pct < 50 ? 'low' : ''}">${s.pct}%</span></div>
            <div class="lv-dist">${(s.options || []).map((o, j) => `<div class="${j === s.answer ? 'right' : ''}"><span class="sh ${COLORS[j]}">${SHAPES[j]}</span><span class="t">${esc(o)}${j === s.answer ? ' ✓' : ''}</span>
              <i style="--w:${s.n ? (s.dist[j] / s.n) * 100 : 0}%" class="${COLORS[j]}"></i><b>${s.dist[j]}</b></div>`).join('')}</div>
            ${s.explain ? `<div class="lv-exp">💡 ${esc(s.explain)}</div>` : ''}</div>`).join('')}
        </div>
      </div>
      <div class="row" style="justify-content:center;margin:18px 0"><a class="btn primary" href="#/live/new">✨ ${L('امتحان جديد', 'New quiz')}</a><button class="btn" id="again">⧉ ${L('إعادة بالأسئلة نفسها', 'Rerun same questions')}</button><a class="btn ghost" href="#/live">${L('كل الامتحانات', 'All quizzes')}</a></div>`;
    bindBar();
    if (P.length) { confetti(); chime(); }
    root.querySelector('#csv').onclick = () => {
      const rows = [[L('الترتيب', 'Rank'), L('الاسم', 'Name'), L('النقاط', 'Score'), L('الصحيحة', 'Correct'), ...Q.map((_, i) => `Q${i + 1}`)]];
      P.forEach((p, k) => rows.push([k + 1, p.name, p.score, p.correct, ...Q.map((q, i) => { const a = A.find((x) => x.student_id === p.student_id && x.qi === i); return a ? (a.correct ? '✓' : '✗') : '—'; })]));
      const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `quiz-live-${sess.code}.csv`; a.click();
    };
    root.querySelector('#again').onclick = () => { sessionStorage.setItem('dv_live_draft', JSON.stringify({ title: sess.title, seconds: sess.seconds, questions: Q })); go('live/new'); };
  }
  return () => { clearInterval(timerT); E.stop(); if (document.fullscreenElement) document.exitFullscreen?.(); };
}
