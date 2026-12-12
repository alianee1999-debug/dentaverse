import { sb } from '../supabase.js';
import { state } from '../state.js';
import { MAP } from '../data/iraqMap.js';
import { esc, toast, fmtDate, loading } from '../ui.js';

const TABS = [['codes', '🔑 مولّد الأكواد'], ['users', '👥 المستخدمون'], ['unis', '🏛️ الجامعات'], ['posts', '📚 المنشورات']];

// كود قصير سهل القراءة (بدون O/0/I/1 لتجنب الالتباس)
function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = new Uint32Array(8);
  crypto.getRandomValues(r);
  const s = [...r].map((x) => A[x % A.length]).join('');
  return `DV-${s.slice(0, 4)}-${s.slice(4)}`;
}

export async function render(el, { query }) {
  let tab = query.tab || 'codes';
  const me = state.session.user.id;
  const { data: unis0 } = await sb.from('universities').select('id,name').order('name');
  let unis = unis0 || [];
  const uniName = (id) => unis.find((u) => u.id === id)?.name || '—';
  const uniOpts = (sel, all = '— الكل —') => `<option value="">${all}</option>` + unis.map((u) => `<option value="${u.id}" ${u.id === sel ? 'selected' : ''}>${esc(u.name)}</option>`).join('');

  el.innerHTML = `
  <div class="page-head"><div><h1>🛡️ لوحة الأدمن</h1><p>تحكم كامل: أكواد الأساتذة، المستخدمون، الجامعات، والمنشورات.</p></div></div>
  <div class="grid g4" id="stats" style="margin-bottom:16px">${loading()}</div>
  <div class="tabs-scroll" id="tabs">${TABS.map(([k, t]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div>
  <div id="body"></div>`;
  const body = el.querySelector('#body');
  el.querySelectorAll('#tabs button').forEach((b) => (b.onclick = () => { tab = b.dataset.t; el.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x === b)); show(); }));

  async function stats() {
    const c = (t, f) => { let q = sb.from(t).select(t === 'invite_codes' ? 'code' : 'id', { count: 'exact', head: true }); if (f) q = f(q); return q; };
    const [s, t, l, k] = await Promise.all([
      c('profiles', (q) => q.eq('role', 'student')), c('profiles', (q) => q.eq('role', 'teacher')),
      c('lectures'), c('invite_codes', (q) => q.is('used_by', null).eq('revoked', false)),
    ]);
    el.querySelector('#stats').innerHTML = [['🎓 الطلاب', s.count], ['👨‍🏫 الأساتذة', t.count], ['📚 المنشورات', l.count], ['🔑 أكواد غير مستخدمة', k.count]]
      .map(([a, b]) => `<div class="card stat"><div class="l">${a}</div><div class="v">${b ?? 0}</div></div>`).join('');
  }

  function show() {
    body.innerHTML = loading();
    ({ codes, users, unis: unisTab, posts })[tab]();
  }

  // ---------------- مولّد الأكواد ----------------
  async function codes() {
    body.innerHTML = `
    <div class="card" style="max-width:760px">
      <h3>إنشاء كود لأستاذ</h3>
      <p class="small muted">أرسل الكود للدكتور. عندما يدخله في صفحة التسجيل يصبح حسابه "أستاذ" مباشرة في جامعته. كل كود يُستخدم مرة واحدة.</p>
      <div class="grid g2">
        <div class="field"><label class="f">اسم الدكتور (للتذكير)</label><input class="input" id="note" placeholder="د. أحمد علي"/></div>
        <div class="field"><label class="f">الجامعة</label><select id="cu">${uniOpts('', '— يختارها الأستاذ عند التسجيل —')}</select></div>
        <div class="field"><label class="f">العدد</label><select id="cn"><option>1</option><option>3</option><option>5</option><option>10</option></select></div>
        <div class="field" style="align-self:end"><button class="btn primary" id="gen" style="width:100%">🔑 توليد</button></div>
      </div>
      <div id="newCodes"></div>
    </div>
    <div class="card" style="margin-top:14px">
      <div class="row between"><h3 style="margin:0">الأكواد</h3>
        <div class="seg" id="cf"><button class="on" data-f="free">غير مستخدمة</button><button data-f="used">مستخدمة</button><button data-f="all">الكل</button></div></div>
      <div id="clist" style="overflow-x:auto;margin-top:10px">${loading()}</div>
    </div>`;
    const shareText = (code, uniId) => `مرحباً دكتور 👋\nهذا كود التسجيل كأستاذ في تطبيق DentaVerse${uniId ? ` (${uniName(uniId)})` : ''}:\n\n${code}\n\n1) افتح: ${location.origin}/#/register\n2) أكمل بياناتك وأدخل الكود في خانة "كود الأستاذ".`;
    const codeCard = (c) => `<div class="code-card"><b class="mono">${c.code}</b>
      <div class="row"><button class="btn sm" data-copy="${c.code}">📋 نسخ</button>
      <a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareText(c.code, c.university_id))}">واتساب</a></div></div>`;
    body.querySelector('#gen').onclick = async (e) => {
      const n = +body.querySelector('#cn').value, note = body.querySelector('#note').value.trim() || null, u = body.querySelector('#cu').value || null;
      const rows = Array.from({ length: n }, () => ({ code: makeCode(), note, university_id: u, created_by: me }));
      e.target.disabled = true;
      const { error } = await sb.from('invite_codes').insert(rows);
      e.target.disabled = false;
      if (error) return toast(error.message, 'err');
      body.querySelector('#newCodes').innerHTML = `<div class="notice info" style="margin-top:10px">✅ تم إنشاء ${n} كود — أرسله للدكتور:</div>` + rows.map(codeCard).join('');
      bindCopy(); list(); stats();
    };
    let f = 'free';
    body.querySelectorAll('#cf button').forEach((b) => (b.onclick = () => { f = b.dataset.f; body.querySelectorAll('#cf button').forEach((x) => x.classList.toggle('on', x === b)); list(); }));
    async function list() {
      let q = sb.from('invite_codes').select('code,note,university_id,used_by,used_at,revoked,created_at').order('created_at', { ascending: false }).limit(200);
      if (f === 'free') q = q.is('used_by', null).eq('revoked', false);
      if (f === 'used') q = q.not('used_by', 'is', null);
      const { data, error } = await q;
      const box = body.querySelector('#clist');
      if (error) { box.innerHTML = `<div class="notice small">${esc(error.message.includes('invite_codes') ? 'شغّل ملف supabase/migration_v2.sql أولاً' : error.message)}</div>`; return; }
      const ids = [...new Set((data || []).map((c) => c.used_by).filter(Boolean))];
      const names = {};
      if (ids.length) { const { data: ps } = await sb.from('profiles').select('id,full_name').in('id', ids); (ps || []).forEach((p) => (names[p.id] = p.full_name)); }
      box.innerHTML = data?.length ? `<table class="table"><tr><th>الكود</th><th>للدكتور</th><th>الجامعة</th><th>الحالة</th><th></th></tr>
        ${data.map((c) => `<tr><td class="mono">${c.code}</td><td>${esc(c.note || '—')}</td><td class="small">${esc(uniName(c.university_id))}</td>
        <td>${c.revoked ? '<span class="badge danger">ملغى</span>' : c.used_by ? `<span class="badge ok">استخدمه ${esc(names[c.used_by] || '')}</span><div class="small dim">${fmtDate(c.used_at)}</div>` : '<span class="badge warn">بانتظار الاستخدام</span>'}</td>
        <td class="row">${!c.used_by && !c.revoked ? `<button class="btn sm" data-copy="${c.code}">📋</button><a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(shareText(c.code, c.university_id))}">واتساب</a><button class="btn sm danger" data-rev="${c.code}">إلغاء</button>` : ''}</td></tr>`).join('')}</table>`
        : '<p class="small muted">لا توجد أكواد.</p>';
      bindCopy();
      box.querySelectorAll('[data-rev]').forEach((b) => (b.onclick = async () => {
        if (!confirm('إلغاء هذا الكود؟')) return;
        await sb.from('invite_codes').update({ revoked: true }).eq('code', b.dataset.rev); list(); stats();
      }));
    }
    function bindCopy() {
      body.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = async () => {
        try { await navigator.clipboard.writeText(b.dataset.copy); toast('تم النسخ ✓', 'ok'); } catch { prompt('انسخ الكود:', b.dataset.copy); }
      }));
    }
    list();
  }

  // ---------------- المستخدمون ----------------
  async function users() {
    body.innerHTML = `<div class="card">
      <div class="row" style="margin-bottom:12px"><input class="input" id="q" placeholder="بحث بالاسم أو الموبايل أو البريد…" style="flex:2;min-width:200px"/>
      <select id="rf" style="flex:1;min-width:120px"><option value="">كل الأدوار</option><option value="student">طلاب</option><option value="teacher">أساتذة</option><option value="admin">أدمن</option></select>
      <select id="uf" style="flex:2;min-width:180px">${uniOpts('', 'كل الجامعات')}</select></div>
      <div id="ulist" style="overflow-x:auto">${loading()}</div></div>`;
    let t;
    const load = async () => {
      const q = body.querySelector('#q').value.trim().replace(/[%,()]/g, '') || null;
      const { data, error } = await sb.rpc('admin_list_users', { q, r: body.querySelector('#rf').value || null, u: body.querySelector('#uf').value || null });
      const box = body.querySelector('#ulist');
      if (error) { box.innerHTML = `<div class="notice small">${esc(error.message)}</div>`; return; }
      box.innerHTML = `<table class="table"><thead><tr><th>الاسم</th><th>الموبايل</th><th>البريد</th><th>الجامعة</th><th>الدور</th><th>الحالة</th><th></th></tr></thead><tbody>
        ${data.map((u) => `<tr><td>${esc(u.full_name)}</td><td class="mono small">${esc(u.phone || '—')}</td><td class="mono small">${esc((u.email || '').endsWith('@phone.dentaverse.app') ? '—' : u.email || '—')}</td>
        <td><select data-uni="${u.id}" style="padding:6px 8px;max-width:190px">${uniOpts(u.university_id, '—')}</select></td>
        <td><select data-role="${u.id}" ${u.id === me ? 'disabled' : ''} style="padding:6px 8px">${['student', 'teacher', 'admin'].map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${{ student: 'طالب', teacher: 'أستاذ', admin: 'أدمن' }[r]}</option>`).join('')}</select></td>
        <td><span class="badge ${u.status === 'active' ? 'ok' : u.status === 'pending' ? 'warn' : 'danger'}">${{ active: 'نشط', pending: 'معلق', suspended: 'موقوف' }[u.status]}</span></td>
        <td class="row"><button class="btn sm" data-pw="${u.id}" data-n="${esc(u.full_name)}" title="إعادة تعيين كلمة المرور">🔑</button>${u.id !== me ? (u.status === 'active' ? `<button class="btn sm danger" data-sus="${u.id}">إيقاف</button>` : `<button class="btn sm" data-act="${u.id}">تفعيل</button>`) : ''}</td></tr>`).join('')}</tbody></table>
        <p class="small dim">${data.length} مستخدم</p>`;
      box.querySelectorAll('[data-role]').forEach((s) => (s.onchange = () => upd(s.dataset.role, { role: s.value, status: 'active' })));
      box.querySelectorAll('[data-uni]').forEach((s) => (s.onchange = () => upd(s.dataset.uni, { university_id: s.value || null })));
      box.querySelectorAll('[data-sus]').forEach((b) => (b.onclick = () => confirm('إيقاف هذا المستخدم؟') && upd(b.dataset.sus, { status: 'suspended' })));
      box.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => upd(b.dataset.act, { status: 'active' })));
      box.querySelectorAll('[data-pw]').forEach((b) => (b.onclick = async () => {
        const pw = prompt(`كلمة مرور جديدة لـ ${b.dataset.n} (8 أحرف على الأقل):`);
        if (!pw) return;
        if (pw.length < 8) return toast('كلمة المرور 8 أحرف على الأقل', 'err');
        const { data: s } = await sb.auth.getSession();
        const r = await fetch('/api/admin', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${s.session?.access_token}` }, body: JSON.stringify({ action: 'reset_password', user_id: b.dataset.pw, password: pw }) });
        const j = await r.json().catch(() => ({}));
        toast(r.ok ? 'تم تغيير كلمة المرور ✓ — أرسلها للمستخدم' : j.error || 'تعذر التغيير', r.ok ? 'ok' : 'err');
      }));
    };
    async function upd(id, patch) {
      const { error } = await sb.from('profiles').update(patch).eq('id', id);
      toast(error ? error.message : 'تم التحديث ✓', error ? 'err' : 'ok'); load(); stats();
    }
    body.querySelector('#q').oninput = () => { clearTimeout(t); t = setTimeout(load, 300); };
    body.querySelector('#rf').onchange = load; body.querySelector('#uf').onchange = load;
    load();
  }

  // ---------------- الجامعات ----------------
  async function unisTab() {
    const govName = (id) => MAP.govs.find((g) => g.id === id)?.ar || id;
    const govOpts = MAP.govs.map((g) => `<option value="${g.id}">${g.ar}</option>`).join('');
    const reload = async () => { unis = (await sb.from('universities').select('*').order('name')).data || []; };
    await reload();
    const draw = () => {
      body.innerHTML = `<div class="card" style="max-width:720px">
        <div class="row"><input class="input" id="nu" placeholder="اسم الجامعة / الكلية الجديدة" style="flex:2;min-width:200px"/><input class="input" id="nc" placeholder="المدينة" style="flex:1;min-width:110px"/>
          <select id="ng" style="flex:1;min-width:130px"><option value="">— المحافظة —</option>${govOpts}</select><button class="btn primary" id="add">إضافة</button></div>
        <p class="small muted" style="margin:8px 0 0">المحافظة تحدد مكان الجامعة على خارطة الطلاب والأساتذة.</p>
        <div style="margin-top:12px">${unis.map((u) => `<div class="lb-row"><span style="flex:1">${esc(u.name)}<br/><span class="small dim">${esc(u.city || '')}${u.gov ? ' · ' + esc(govName(u.gov)) : ' · <b style="color:var(--warn)">بلا محافظة</b>'}</span></span>
          <select class="uni-gov" data-id="${u.id}" style="width:auto;max-width:140px;padding:6px 8px;font-size:.8rem"><option value="">المحافظة</option>${MAP.govs.map((g) => `<option value="${g.id}" ${g.id === u.gov ? 'selected' : ''}>${g.ar}</option>`).join('')}</select>
          <button class="btn sm danger" data-del="${u.id}">حذف</button></div>`).join('')}</div></div>`;
      body.querySelector('#add').onclick = async () => {
        const name = body.querySelector('#nu').value.trim(); if (!name) return;
        const gov = body.querySelector('#ng').value || null;
        if (!gov) return toast('اختر المحافظة لتظهر الجامعة على الخارطة', 'err');
        const { error } = await sb.from('universities').insert({ name, city: body.querySelector('#nc').value.trim() || null, gov });
        if (error) return toast(/gov/.test(error.message) ? 'شغّل supabase/migration_v5.sql أولاً' : error.message, 'err');
        await reload(); toast('تمت الإضافة ✓', 'ok'); draw();
      };
      body.querySelectorAll('.uni-gov').forEach((sel) => (sel.onchange = async () => {
        const { error } = await sb.from('universities').update({ gov: sel.value || null }).eq('id', sel.dataset.id);
        if (error) return toast(/gov/.test(error.message) ? 'شغّل supabase/migration_v5.sql أولاً' : error.message, 'err');
        await reload(); toast('تم الحفظ ✓', 'ok'); draw();
      }));
      body.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
        if (!confirm('حذف هذه الجامعة؟ سيبقى طلابها بلا جامعة.')) return;
        const { error } = await sb.from('universities').delete().eq('id', b.dataset.del);
        if (error) return toast(error.message, 'err');
        unis = unis.filter((u) => u.id !== b.dataset.del); draw();
      }));
    };
    draw();
  }

  // ---------------- المنشورات ----------------
  async function posts() {
    const { data } = await sb.from('lectures').select('id,title,kind,university_id,views,created_at,file_path,profiles(full_name)').order('created_at', { ascending: false }).limit(150);
    const K = { lecture: '📚 محاضرة', summary: '📝 ملخص', schedule: '🗓️ برنامج' };
    body.innerHTML = `<div class="card" style="overflow-x:auto">${data?.length ? `<table class="table"><tr><th>النوع</th><th>العنوان</th><th>الأستاذ</th><th>الجامعة</th><th>المشاهدات</th><th></th></tr>
      ${data.map((l) => `<tr><td>${K[l.kind] || ''}</td><td><a href="#/lecture/${l.id}">${esc(l.title)}</a></td><td>${esc(l.profiles?.full_name)}</td><td class="small">${esc(uniName(l.university_id))}</td><td>${l.views}</td>
      <td><button class="btn sm danger" data-dl="${l.id}" data-p="${esc(l.file_path || '')}">حذف</button></td></tr>`).join('')}</table>` : '<p class="muted small">لا منشورات.</p>'}</div>`;
    body.querySelectorAll('[data-dl]').forEach((b) => (b.onclick = async () => {
      if (!confirm('حذف المنشور؟')) return;
      if (b.dataset.p) await sb.storage.from('lectures').remove([b.dataset.p]);
      await sb.from('lectures').delete().eq('id', b.dataset.dl); posts(); stats();
    }));
  }

  stats(); show();
}
