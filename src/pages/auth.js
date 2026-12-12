import { sb, configured } from '../supabase.js';
import { loadProfile, state } from '../state.js';
import { esc, toast, go } from '../ui.js';
import { CONFIG } from '../config.js';

// ---------- رقم الموبايل ----------
// نوحّد الصيغ العراقية: 07xx… / 7xx… / +9647xx… / 009647xx… → 9647xxxxxxxxx
export function normalizePhone(v) {
  let d = String(v || '').replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = '964' + d.slice(1);
  else if (d.length === 10 && d.startsWith('7')) d = '964' + d;
  return d;
}
const validPhone = (d) => /^\d{10,15}$/.test(d);
// هوية الدخول الداخلية مبنية على رقم الموبايل (البريد الحقيقي يُحفظ في الملف الشخصي)
export const phoneLogin = (d) => `${d}@phone.dentaverse.app`;

export async function render(el, { mode }) {
  const isReg = mode === 'register';
  let universities = [];
  if (isReg && sb) {
    const { data } = await sb.from('universities').select('id,name').order('name');
    universities = data || [];
  }

  el.innerHTML = `
  <div class="auth-wrap">
    <div class="auth-form">
      <div class="card pad-lg">
        <a href="#/" class="brand" style="padding:0 0 10px"><img class="logo-img" src="/icon-192.png" alt=""/><span>${CONFIG.APP_NAME}<small>${esc(CONFIG.COLLEGE_NAME)}</small></span></a>
        <h2>${isReg ? 'إنشاء حساب جديد' : 'مرحباً بعودتك'}</h2>
        <p class="muted small">${isReg ? 'الطلاب يسجلون مباشرة. الأساتذة يُدخلون الكود الذي أرسلته الإدارة.' : 'سجّل الدخول برقم موبايلك وكلمة المرور.'}</p>
        ${!configured ? `<div class="notice" style="margin:12px 0">⚙️ لم يتم ربط Supabase بعد. عدّل الملف <span class="mono">src/config.js</span>.</div>` : ''}
        <form id="f" class="stack" style="margin-top:16px" novalidate>
          ${isReg ? `
          <div><label class="f">الاسم الكامل</label><input class="input" name="full_name" required minlength="3" autocomplete="name"/></div>` : ''}
          <div><label class="f">رقم الموبايل</label><input class="input mono" name="phone" type="tel" inputmode="tel" required placeholder="07xxxxxxxxx" autocomplete="tel"/></div>
          ${isReg ? `
          <div><label class="f">البريد الإلكتروني</label><input class="input mono" type="email" name="email" required autocomplete="email"/></div>
          <div><label class="f">الجامعة / الكلية</label>
            <select name="university_id" required><option value="">— اختر جامعتك —</option>${universities.map((u) => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select></div>` : ''}
          <div><label class="f">كلمة المرور</label><input class="input" type="password" name="password" required minlength="8" autocomplete="${isReg ? 'new-password' : 'current-password'}"/></div>
          ${isReg ? `
          <div><label class="f">تأكيد كلمة المرور</label><input class="input" type="password" name="password2" required minlength="8" autocomplete="new-password"/></div>
          <div><label class="f">كود الأستاذ <span class="dim">(للأساتذة فقط — اتركه فارغاً إن كنت طالباً)</span></label>
            <input class="input mono" name="invite_code" placeholder="DV-XXXX-XXXX" autocomplete="off" style="text-transform:uppercase"/></div>` : ''}
          <button class="btn primary lg" style="width:100%" ${configured ? '' : 'disabled'}>${isReg ? 'إنشاء الحساب' : 'دخول'}</button>
          ${!isReg ? '<p class="small dim" style="text-align:center;margin:0">نسيت كلمة المرور؟ تواصل مع إدارة التطبيق لإعادة تعيينها.</p>' : ''}
        </form>
        <p class="small muted" style="text-align:center;margin-top:16px">${isReg ? 'لديك حساب؟ <a href="#/login">سجّل الدخول</a>' : 'ليس لديك حساب؟ <a href="#/register">أنشئ حساباً</a>'}</p>
      </div>
    </div>
    <div class="auth-art">
      <div style="max-width:420px;text-align:center">
        <img src="/icon-512.png" alt="" style="width:140px;border-radius:32px;box-shadow:0 20px 60px -20px rgba(var(--acc-rgb),.6)"/>
        <h2 style="margin-top:20px">تعلّم طب الأسنان كما لم تتعلمه من قبل</h2>
        <p class="muted">محاضرات أساتذة كليتك · تشريح ثلاثي الأبعاد · أطلس أمراض تفاعلي · مريض افتراضي بالذكاء الاصطناعي</p>
      </div>
    </div>
  </div>`;

  el.querySelector('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const raw = String(fd.phone || '').trim();
    const phone = normalizePhone(raw);
    const btn = e.target.querySelector('button.primary');
    const fail = (m) => { toast(m, 'err'); btn.disabled = false; btn.textContent = isReg ? 'إنشاء الحساب' : 'دخول'; };
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
    try {
      if (isReg) {
        if ((fd.full_name || '').trim().length < 3) return fail('اكتب اسمك الكامل');
        if (!validPhone(phone)) return fail('رقم الموبايل غير صحيح');
        if (!/^\S+@\S+\.\S+$/.test(fd.email || '')) return fail('البريد الإلكتروني غير صحيح');
        if (!fd.university_id) return fail('اختر جامعتك');
        if ((fd.password || '').length < 8) return fail('كلمة المرور 8 أحرف على الأقل');
        if (fd.password !== fd.password2) return fail('كلمتا المرور غير متطابقتين');
        const code = (fd.invite_code || '').trim().toUpperCase();
        if (code) {
          const { data: ok } = await sb.rpc('check_invite_code', { c: code });
          if (!ok) return fail('كود الأستاذ غير صحيح أو مستخدم مسبقاً');
        }
        const { data, error } = await sb.auth.signUp({
          email: phoneLogin(phone),
          password: fd.password,
          options: { data: { full_name: fd.full_name.trim(), phone, contact_email: fd.email.trim(), university_id: fd.university_id, invite_code: code || null } },
        });
        if (error) throw error;
        if (!data.session) { toast('تم إنشاء الحساب. سجّل الدخول الآن.', 'ok'); return go('login'); }
        state.session = data.session;
      } else {
        // يقبل رقم الموبايل، أو البريد للحسابات القديمة
        const loginEmail = raw.includes('@') ? raw : phoneLogin(phone);
        if (!raw.includes('@') && !validPhone(phone)) return fail('رقم الموبايل غير صحيح');
        const { data, error } = await sb.auth.signInWithPassword({ email: loginEmail, password: fd.password });
        if (error) throw error;
        state.session = data.session;
      }
      await loadProfile();
      toast(`أهلاً ${state.profile?.full_name || ''} 👋`, 'ok');
      const back = sessionStorage.getItem('after_login'); sessionStorage.removeItem('after_login');
      if (back) location.hash = back; else go(state.profile?.role === 'admin' ? 'admin' : 'dashboard');
    } catch (err) {
      const m = err.message || '';
      fail(m.includes('Invalid login') ? 'رقم الموبايل أو كلمة المرور غير صحيحة'
        : m.includes('registered') ? 'هذا الرقم مسجل مسبقاً — سجّل الدخول'
        : m.includes('UNIVERSITY_REQUIRED') ? 'اختر جامعتك من القائمة'
        : m.includes('INVALID_INVITE_CODE') || m.includes('Database error') ? 'تعذر إنشاء الحساب: الكود غير صالح أو الرقم مستخدم'
        : m);
    }
  });
}
