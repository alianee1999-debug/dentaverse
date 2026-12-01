import { UPPER_FDI, LOWER_FDI, TEETH, fdiToKey } from '../data/teeth.js';
import { esc, toast, md, $$ } from '../ui.js';
import { sb } from '../supabase.js';
import { state as S, isLogged, addXP } from '../state.js';
import { ai } from '../ai.js';

const ALL = [...UPPER_FDI, ...LOWER_FDI];
const blank = () => Object.fromEntries(ALL.map((f) => [f, { missing: false, mob: 0, fur: 0, B: { pd: [0, 0, 0], gm: [0, 0, 0], bop: [0, 0, 0] }, L: { pd: [0, 0, 0], gm: [0, 0, 0], bop: [0, 0, 0] } }]));

// =====================================================================
//  محرك التشخيص — تصنيف AAP/EFP 2017
// =====================================================================
export function diagnose(chart, pt) {
  const present = ALL.filter((f) => !chart[f].missing);
  let sites = 0, bop = 0, pdSum = 0, calSum = 0, pd4 = 0, pd6 = 0, maxPD = 0, maxIntCAL = 0;
  const toothInt = {}; // أقصى CAL بين سني لكل سن
  for (const f of present) {
    const t = chart[f]; let mi = 0;
    for (const side of ['B', 'L']) for (let i = 0; i < 3; i++) {
      const pd = +t[side].pd[i] || 0, gm = +t[side].gm[i] || 0, cal = Math.max(0, pd + gm);
      sites++; pdSum += pd; calSum += cal; bop += t[side].bop[i] ? 1 : 0;
      if (pd >= 4) pd4++; if (pd >= 6) pd6++; maxPD = Math.max(maxPD, pd);
      if (i !== 1) mi = Math.max(mi, cal); // النقاط الإنسية والوحشية = بين سنية
    }
    toothInt[f] = mi; maxIntCAL = Math.max(maxIntCAL, mi);
  }
  const bopPct = sites ? (bop / sites) * 100 : 0;
  const m = { present: present.length, bopPct, meanPD: sites ? pdSum / sites : 0, meanCAL: sites ? calSum / sites : 0, pd4, pd6, maxPD, maxIntCAL };

  // تعريف حالة التهاب دواعم السن
  const order = [...UPPER_FDI, ...LOWER_FDI];
  const affected = present.filter((f) => toothInt[f] >= 2);
  const isUp = (f) => Math.floor(f / 10) <= 2;
  const nonAdj = affected.some((a) => affected.some((b) => a !== b && (isUp(a) !== isUp(b) || Math.abs(order.indexOf(a) - order.indexOf(b)) > 1)));
  const facialCase = present.filter((f) => ['B', 'L'].some((s) => { const t = chart[f][s]; const c = +t.pd[1] + +t.gm[1]; return c >= 3 && +t.pd[1] >= 3; })).length >= 2;
  const isPerio = (affected.length >= 2 && nonAdj) || facialCase;

  const why = [];
  if (!isPerio) {
    if (bopPct >= 10) {
      const ext = bopPct > 30 ? 'معمم' : 'موضعي';
      return { m, dx: `التهاب لثة مُحرَّض باللويحة — ${ext}`, en: `Plaque-induced gingivitis, ${bopPct > 30 ? 'generalized' : 'localized'}`, level: 'warn',
        why: [`BOP = ${bopPct.toFixed(0)}% (≥ 10%)`, 'لا يحقق تعريف حالة التهاب دواعم السن (CAL بين سني ≥ 2 ملم في سنّين غير متجاورين)', maxIntCAL > 0 ? 'يوجد فقد ارتباط محدود: قد تكون لثة ملتهبة على نسج داعمة منقوصة' : 'نسج داعمة سليمة'], toothInt };
    }
    return { m, dx: 'صحة لثوية سريرية', en: 'Clinical gingival health' + (maxIntCAL > 0 ? ' on a reduced periodontium' : ''), level: 'ok', why: [`BOP = ${bopPct.toFixed(0)}% (< 10%)`, `أقصى عمق سبر ${maxPD} ملم`], toothInt };
  }

  // المرحلة (Stage)
  let stage = maxIntCAL >= 5 ? 3 : maxIntCAL >= 3 ? 2 : 1;
  why.push(`أقصى CAL بين سني = ${maxIntCAL} ملم ← المرحلة ${roman(stage)} بالشدة`);
  const rbl = pt.rbl === '' || pt.rbl == null ? null : +pt.rbl;
  if (rbl != null) { const sR = rbl > 33 ? 3 : rbl >= 15 ? 2 : 1; if (sR > stage) { stage = sR; why.push(`فقد العظم الشعاعي ${rbl}% ← يرفع إلى المرحلة ${roman(stage)}`); } }
  const lost = +pt.lost || 0;
  if (lost >= 1 && lost <= 4 && stage < 3 && maxIntCAL >= 5) stage = 3;
  // عوامل التعقيد
  if (maxPD >= 6 && stage < 3) { stage = 3; why.push(`عمق سبر ${maxPD} ملم ≥ 6 ← تعقيد المرحلة III`); }
  else if (maxPD === 5 && stage < 2) { stage = 2; why.push('عمق سبر 5 ملم ← المرحلة II'); }
  const fur = present.some((f) => chart[f].fur >= 2);
  if (fur && stage < 3) { stage = 3; why.push('إصابة تشعب درجة II أو III ← المرحلة III'); }
  if (pt.vertical && stage < 3) { stage = 3; why.push('فقد عظمي عمودي ≥ 3 ملم ← المرحلة III'); }
  if (stage >= 3 && (lost >= 5 || pt.complex || present.length < 20)) {
    stage = 4;
    why.push(lost >= 5 ? `فقد ${lost} أسنان بسبب اللثة (≥ 5) ← المرحلة IV` : present.length < 20 ? `بقي ${present.length} سناً (< 20) ← المرحلة IV` : 'حاجة لتأهيل معقد (خلل مضغ/انهيار إطباق/هجرة) ← المرحلة IV');
  }

  // الامتداد
  const extPct = (affected.length / Math.max(1, present.length)) * 100;
  const mi = affected.length && affected.every((f) => [6, 1, 2].includes(f % 10));
  const extent = mi ? 'بنمط الأرحاء-القواطع' : extPct < 30 ? 'موضعي' : 'معمم';
  why.push(`الأسنان المصابة ${affected.length}/${present.length} (${extPct.toFixed(0)}%) ← ${extent}`);

  // الدرجة (Grade)
  let grade = 'B'; let gWhy = 'الدرجة B افتراضياً';
  const age = +pt.age || 0;
  const rblForGrade = rbl != null ? rbl : Math.min(100, Math.max(0, ((maxIntCAL - 1) / 13) * 100));
  if (age > 0) {
    const ratio = rblForGrade / age;
    grade = ratio < 0.25 ? 'A' : ratio > 1 ? 'C' : 'B';
    gWhy = `%RBL/العمر = ${rblForGrade.toFixed(0)}/${age} = ${ratio.toFixed(2)} ${rbl == null ? '(RBL مُقدَّر من CAL)' : ''} ← الدرجة ${grade}`;
  }
  why.push(gWhy);
  const cig = +pt.cig || 0, a1c = pt.a1c === '' || pt.a1c == null ? null : +pt.a1c;
  if (cig >= 10 && grade !== 'C') { grade = 'C'; why.push(`التدخين ${cig} سيجارة/يوم (≥ 10) ← الدرجة C`); }
  else if (cig > 0 && grade === 'A') { grade = 'B'; why.push('مدخن (< 10/يوم) ← الدرجة B على الأقل'); }
  if (a1c != null && a1c >= 7 && grade !== 'C') { grade = 'C'; why.push(`HbA1c = ${a1c}% (≥ 7) ← الدرجة C`); }
  else if (a1c != null && a1c > 0 && grade === 'A' && pt.diabetic) { grade = 'B'; why.push('سكري مضبوط ← الدرجة B على الأقل'); }

  const extEn = mi ? 'molar/incisor pattern' : extPct < 30 ? 'localized' : 'generalized';
  return { m, isPerio: true, stage, grade, extent, toothInt, level: stage >= 3 ? 'danger' : 'warn',
    dx: `التهاب دواعم السن — المرحلة ${roman(stage)}، الدرجة ${grade}، ${extent}`,
    en: `Periodontitis, Stage ${roman(stage)}, Grade ${grade}, ${extEn}`, why };
}
const roman = (n) => ['', 'I', 'II', 'III', 'IV'][n];

// =====================================================================
export async function render(el) {
  let chart = blank();
  const pt = { label: 'مريض 1', age: 40, cig: 0, a1c: '', rbl: '', lost: 0, vertical: false, complex: false, diabetic: false };

  el.innerHTML = `
  <div class="page-head">
    <div><h1>📊 مخطط اللثة الذكي</h1><p>أدخل عمق السبر (PD) وموقع حافة اللثة بالنسبة لـ CEJ (GM: موجب = انحسار، سالب = الحافة تاجية عن CEJ) لست نقاط حول كل سن. يحسب التطبيق CAL والتشخيص وفق تصنيف 2017 فوراً.</p></div>
    <div class="row">
      <button class="btn sm" id="demo">🧪 حالة تجريبية</button>
      <button class="btn sm" id="reset">↺ تفريغ</button>
      ${isLogged() ? '<select id="saved" style="width:auto"><option value="">📂 المخططات المحفوظة</option></select><button class="btn sm primary" id="save">💾 حفظ</button>' : ''}
    </div>
  </div>
  <div class="grid" style="grid-template-columns:minmax(0,1fr) 360px;align-items:start" id="pg">
    <div class="stack">
      <div class="card">
        <div class="grid g4">
          <div><label class="f">اسم/رمز المريض</label><input class="input" data-p="label"/></div>
          <div><label class="f">العمر</label><input class="input" type="number" data-p="age"/></div>
          <div><label class="f">سجائر/يوم</label><input class="input" type="number" data-p="cig"/></div>
          <div><label class="f">HbA1c % (إن وجد)</label><input class="input" type="number" step="0.1" data-p="a1c"/></div>
          <div><label class="f">أقصى فقد عظمي شعاعي %</label><input class="input" type="number" data-p="rbl" placeholder="اختياري"/></div>
          <div><label class="f">أسنان مفقودة بسبب اللثة</label><input class="input" type="number" data-p="lost"/></div>
          <label class="row small" style="align-self:end"><input type="checkbox" data-p="vertical"/> فقد عظمي عمودي ≥ 3 ملم</label>
          <label class="row small" style="align-self:end"><input type="checkbox" data-p="complex"/> حاجة لتأهيل معقد</label>
        </div>
      </div>
      <div class="card"><div class="perio-wrap" id="upT"></div></div>
      <div class="card"><div class="perio-wrap" id="loT"></div></div>
      <p class="small dim">💡 انقر على النقاط الصغيرة لتسجيل النزف عند السبر (BOP). الخلايا تتلون: أصفر ≥ 4 ملم، أحمر ≥ 6 ملم. المواقع: وحشي · وسط · إنسي.</p>
    </div>
    <div class="stack" style="position:sticky;top:20px">
      <div class="dx-box" id="dx"></div>
      <div class="card"><h3>خريطة حرارية</h3><div id="heat"></div></div>
      <div class="card" id="metrics"></div>
      <button class="btn primary" id="aiBtn">✨ اشرح التشخيص واقترح خطة علاج</button>
      <div class="card hidden" id="aiOut"></div>
    </div>
  </div>`;
  if (innerWidth < 1100) el.querySelector('#pg').style.gridTemplateColumns = '1fr';

  // ---- حقول المريض ----
  const bindPt = () => $$('[data-p]', el).forEach((i) => {
    const k = i.dataset.p;
    if (i.type === 'checkbox') i.checked = !!pt[k]; else i.value = pt[k];
    i.oninput = () => { pt[k] = i.type === 'checkbox' ? i.checked : i.value; if (k === 'a1c') pt.diabetic = i.value !== ''; update(); };
  });

  // ---- جدول المخطط ----
  function table(list, upper) {
    const cell = (f, side, kind, i) => {
      const t = chart[f];
      if (kind === 'bop') return `<span class="bop ${t[side].bop[i] ? 'on' : ''}" data-f="${f}" data-s="${side}" data-i="${i}"></span>`;
      return `<input class="pi" data-f="${f}" data-s="${side}" data-k="${kind}" data-i="${i}" value="${t[side][kind][i]}" inputmode="numeric"/>`;
    };
    const row = (label, fn) => `<tr><th>${label}</th>${list.map((f, j) => `<td class="${chart[f].missing ? 'missing' : ''}" ${j === 7 ? 'style="padding-left:10px"' : ''}><div class="tooth-cell">${fn(f)}</div></td>`).join('')}</tr>`;
    const tri = (side, kind) => (f) => [0, 1, 2].map((i) => cell(f, side, kind, i)).join('');
    const sides = upper ? [['B', 'دهليزي'], ['L', 'حنكي']] : [['L', 'لساني'], ['B', 'دهليزي']];
    const block = ([s, n]) => row(`${n} PD`, tri(s, 'pd')) + row(`${n} GM`, tri(s, 'gm')) + row('BOP', tri(s, 'bop'));
    return `<table class="perio">
      ${upper ? block(sides[0]) : ''}
      ${row('مفقود', (f) => `<input type="checkbox" data-miss="${f}" ${chart[f].missing ? 'checked' : ''}/>`)}
      ${row('حركة', (f) => `<input class="pi" data-mob="${f}" value="${chart[f].mob}"/>`)}
      ${row('تشعب', (f) => [6, 7, 8, 4].includes(f % 10) ? `<input class="pi" data-fur="${f}" value="${chart[f].fur}"/>` : '<span class="dim">—</span>')}
      <tr><th></th>${list.map((f) => `<td class="tn mono">${f}</td>`).join('')}</tr>
      ${upper ? block(sides[1]) : block(sides[0]) + block(sides[1])}
    </table>`;
  }

  function draw() {
    el.querySelector('#upT').innerHTML = table(UPPER_FDI, true);
    el.querySelector('#loT').innerHTML = table(LOWER_FDI, false);
    $$('input.pi[data-k]', el).forEach((i) => {
      color(i);
      i.addEventListener('input', () => {
        const v = parseInt(String(i.value).replace('−', '-'), 10);
        chart[i.dataset.f][i.dataset.s][i.dataset.k][+i.dataset.i] = isNaN(v) ? 0 : v;
        color(i); update();
      });
      i.addEventListener('focus', () => i.select());
    });
    $$('.bop', el).forEach((b) => b.addEventListener('click', () => {
      const a = chart[b.dataset.f][b.dataset.s].bop; a[+b.dataset.i] = a[+b.dataset.i] ? 0 : 1; b.classList.toggle('on'); update();
    }));
    $$('[data-miss]', el).forEach((c) => c.addEventListener('change', () => { chart[c.dataset.miss].missing = c.checked; draw(); update(); }));
    $$('[data-mob]', el).forEach((c) => c.addEventListener('input', () => { chart[c.dataset.mob].mob = +c.value || 0; update(); }));
    $$('[data-fur]', el).forEach((c) => c.addEventListener('input', () => { chart[c.dataset.fur].fur = +c.value || 0; update(); }));
  }
  const color = (i) => { if (i.dataset.k !== 'pd') return; const v = +i.value; i.classList.toggle('hi', v >= 6); i.classList.toggle('mid', v >= 4 && v < 6); };

  let last;
  function update() {
    last = diagnose(chart, pt);
    const r = last;
    el.querySelector('#dx').innerHTML = `<div class="small muted">التشخيص المحسوب</div>
      <div class="dx" style="color:var(--${r.level === 'ok' ? 'ok' : r.level === 'danger' ? 'danger' : 'warn'})">${esc(r.dx)}</div>
      <div class="mono small dim" style="margin:4px 0 10px">${esc(r.en)}</div>
      <ul class="small" style="margin:0;padding-inline-start:18px">${r.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>`;
    const m = r.m;
    el.querySelector('#metrics').innerHTML = `<div class="grid g2">
      ${[['الأسنان الموجودة', m.present], ['BOP', m.bopPct.toFixed(0) + '%'], ['متوسط PD', m.meanPD.toFixed(1)], ['متوسط CAL', m.meanCAL.toFixed(1)], ['مواقع PD ≥ 4', m.pd4], ['مواقع PD ≥ 6', m.pd6]]
        .map(([l, v]) => `<div><div class="small muted">${l}</div><b style="font-size:1.3rem">${v}</b></div>`).join('')}</div>`;
    heat(r);
  }

  function heat(r) {
    const W = 340, cw = W / 16;
    const colorOf = (f) => {
      if (chart[f].missing) return '#1a2338';
      const t = chart[f]; const pd = Math.max(...t.B.pd, ...t.L.pd);
      return pd >= 6 ? '#ff5d73' : pd >= 4 ? '#ffb547' : (t.B.bop.some(Boolean) || t.L.bop.some(Boolean)) ? '#e48f8f' : '#43d17a';
    };
    const rowSvg = (list, y) => list.map((f, i) => `<g><rect x="${i * cw + 1}" y="${y}" width="${cw - 2}" height="34" rx="6" fill="${colorOf(f)}" opacity=".9"/>
      <text x="${i * cw + cw / 2}" y="${y + 22}" font-size="9" text-anchor="middle" fill="#0b1222" font-family="JetBrains Mono">${f}</text></g>`).join('');
    el.querySelector('#heat').innerHTML = `<svg viewBox="0 0 ${W} 84" width="100%">${rowSvg(UPPER_FDI, 2)}${rowSvg(LOWER_FDI, 46)}</svg>
      <div class="row small muted" style="gap:12px;margin-top:6px"><span>🟩 سليم</span><span>🟥 PD ≥ 6</span><span>🟧 PD 4–5</span><span style="color:#e48f8f">■ نزف</span></div>`;
  }

  // ---- حالة تجريبية: التهاب دواعم مرحلة III ----
  el.querySelector('#demo').onclick = () => {
    chart = blank();
    const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    for (const f of ALL) {
      const p = f % 10; const severe = [6, 7, 1].includes(p);
      if (f === 18 || f === 38) { chart[f].missing = true; continue; }
      for (const s of ['B', 'L']) for (let i = 0; i < 3; i++) {
        const inter = i !== 1;
        chart[f][s].pd[i] = severe ? rnd(inter ? 5 : 3, inter ? 7 : 5) : rnd(2, inter ? 5 : 3);
        chart[f][s].gm[i] = severe ? rnd(0, 2) : rnd(-1, 0);
        chart[f][s].bop[i] = Math.random() < (severe ? 0.7 : 0.3) ? 1 : 0;
      }
      if (p === 6) chart[f].fur = 2;
      if (p === 1 && f < 30) chart[f].mob = 1;
    }
    Object.assign(pt, { label: 'حالة تجريبية', age: 38, cig: 15, a1c: '', rbl: 40, lost: 1, vertical: true });
    bindPt(); draw(); update();
    toast('تم تحميل حالة تجريبية', 'ok');
  };
  el.querySelector('#reset').onclick = () => { chart = blank(); draw(); update(); };

  // ---- حفظ وتحميل ----
  if (isLogged()) {
    const sel = el.querySelector('#saved');
    const loadList = async () => {
      const { data } = await sb.from('perio_charts').select('id,patient_label,created_at,diagnosis').order('created_at', { ascending: false }).limit(30);
      sel.innerHTML = '<option value="">📂 المخططات المحفوظة</option>' + (data || []).map((c) => `<option value="${c.id}">${esc(c.patient_label)} — ${esc(c.diagnosis?.en || '')}</option>`).join('');
    };
    loadList();
    sel.onchange = async () => {
      if (!sel.value) return;
      const { data } = await sb.from('perio_charts').select('*').eq('id', sel.value).single();
      if (data) { chart = data.data.chart; Object.assign(pt, data.data.pt); bindPt(); draw(); update(); }
    };
    el.querySelector('#save').onclick = async () => {
      const { error } = await sb.from('perio_charts').insert({ user_id: S.session.user.id, patient_label: pt.label || 'حالة', data: { chart, pt }, diagnosis: { dx: last.dx, en: last.en } });
      if (error) return toast(error.message, 'err');
      toast('تم الحفظ ✓', 'ok'); addXP(5); loadList();
    };
  }

  // ---- شرح بالذكاء الاصطناعي ----
  el.querySelector('#aiBtn').onclick = async () => {
    const out = el.querySelector('#aiOut'); out.classList.remove('hidden'); out.innerHTML = '<span class="spinner"></span> يفكّر…';
    const worst = Object.entries(last.toothInt).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([f, c]) => `${f}: CAL ${c}`).join('، ');
    const summary = `العمر ${pt.age}، تدخين ${pt.cig}/يوم، HbA1c ${pt.a1c || 'غير معروف'}، RBL ${pt.rbl || 'غير معروف'}%، أسنان مفقودة بسبب اللثة ${pt.lost}.
المؤشرات: الأسنان ${last.m.present}، BOP ${last.m.bopPct.toFixed(0)}%، متوسط PD ${last.m.meanPD.toFixed(1)}، أقصى PD ${last.m.maxPD}، مواقع PD≥6: ${last.m.pd6}، أقصى CAL بين سني ${last.m.maxIntCAL}.
أسوأ الأسنان: ${worst}. تشعبات: ${ALL.filter((f) => chart[f].fur).map((f) => `${f}(${chart[f].fur})`).join('، ') || 'لا'}.
التشخيص المحسوب: ${last.en} — ${last.dx}. المبررات: ${last.why.join(' | ')}`;
    try { const r = await ai('perio', { messages: [{ role: 'user', content: summary }] }); out.innerHTML = `<div class="msg ai" style="max-width:100%">${md(r.text)}</div>`; }
    catch (e) { out.innerHTML = `<div class="notice">${esc(e.message)}</div>`; }
  };

  bindPt(); draw(); update();
}
