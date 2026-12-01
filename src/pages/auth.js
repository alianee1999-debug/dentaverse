import { sb, configured } from '../supabase.js';
import { loadProfile, state } from '../state.js';
import { esc, toast, go } from '../ui.js';
import { CONFIG } from '../config.js';

export async function render(el, { mode }) {
  const isReg = mode === 'register';
  el.innerHTML = `
  <div class="auth-wrap">
    <div class="auth-form">
      <div class="card pad-lg">
        <a href="#/" class="brand" style="padding:0 0 10px"><span class="logo">🦷</span><span>${CONFIG.APP_NAME}<small>${esc(CONFIG.COLLEGE_NAME)}</small></span></a>
        <h2>${isReg ? 'إنشاء حساب جديد' : 'مرحباً بعودتك'}</h2>
        <p class="muted small">${isReg ? 'اختر نوع حسابك. حسابات الأساتذة تُفعَّل بعد موافقة الإدارة.' : 'سجّل الدخول لمتابعة دراستك.'}</p>
        ${!configured ? `<div class="notice" style="margin:12px 0">⚙️ لم يتم ربط Supabase بعد. عدّل الملف <span class="mono">src/config.js</span> كما في دليل README.</div>` : ''}
        <form id="f" class="stack" style="margin-top:16px">
          ${isReg ? `
          <div class="seg" id="roleSeg" style="width:100%;display:flex">
            <button type="button" class="on" data-r="student" style="flex:1">🎓 طالب</button>
            <button type="button" data-r="teacher" style="flex:1">👨‍🏫 أستاذ</button>
          </div>
          <div><label class="f">الاسم الكامل</label><input class="input" name="full_name" required minlength="3"/></div>
          <div class="grid g2" id="studentFields">
            <div><label class="f">المرحلة</label><select name="stage">${Array.from({ length: CONFIG.STAGES }, (_, i) => `<option value="${i + 1}">المرحلة ${i + 1}</option>`).join('')}</select></div>
            <div><label class="f">الرقم الجامعي</label><input class="input" name="student_no"/></div>
          </div>
          <div id="teacherFields" class="hidden"><label class="f">القسم / الفرع</label><select name="department">${CONFIG.SUBJECTS.map((s) => `<option>${esc(s)}</option>`).join('')}</select></div>` : ''}
          <div><label class="f">البريد الإلكتروني</label><input class="input mono" type="email" name="email" required/></div>
          <div><label class="f">كلمة المرور</label><input class="input" type="password" name="password" required minlength="8"/></div>
          <button class="btn primary lg" style="width:100%" ${configured ? '' : 'disabled'}>${isReg ? 'إنشاء الحساب' : 'دخول'}</button>
          ${!isReg ? '<button type="button" class="btn ghost sm" id="forgot" style="width:100%">نسيت كلمة المرور؟</button>' : ''}
        </form>
        <p class="small muted" style="text-align:center;margin-top:16px">${isReg ? 'لديك حساب؟ <a href="#/login">سجّل الدخول</a>' : 'ليس لديك حساب؟ <a href="#/register">أنشئ حساباً</a>'}</p>
      </div>
    </div>
    <div class="auth-art">
      <div style="max-width:420px;text-align:center">
        <div style="font-size:90px">🦷</div>
        <h2>تعلّم طب الأسنان كما لم تتعلمه من قبل</h2>
        <p class="muted">تشريح ثلاثي الأبعاد · أطلس أمراض تفاعلي · مريض افتراضي بالذكاء الاصطناعي · محاضرات واختبارات ذكية</p>
      </div>
    </div>
  </div>`;

  let roleSel = 'student';
  el.querySelectorAll('#roleSeg button').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('#roleSeg button').forEach((x) => x.classList.toggle('on', x === b));
    roleSel = b.dataset.r;
    el.querySelector('#studentFields').classList.toggle('hidden', roleSel !== 'student');
    el.querySelector('#teacherFields').classList.toggle('hidden', roleSel !== 'teacher');
  }));

  el.querySelector('#forgot')?.addEventListener('click', async () => {
    const email = el.querySelector('[name=email]').value.trim();
    if (!email) return toast('اكتب بريدك الإلكتروني أولاً', 'err');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
    toast(error ? error.message : 'أرسلنا رابط إعادة التعيين إلى بريدك', error ? 'err' : 'ok');
  });

  el.querySelector('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const btn = e.target.querySelector('button.primary');
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
    try {
      if (isReg) {
        const meta = { full_name: fd.full_name, role: roleSel };
        if (roleSel === 'student') Object.assign(meta, { stage: fd.stage, student_no: fd.student_no });
        else meta.department = fd.department;
        const { data, error } = await sb.auth.signUp({ email: fd.email, password: fd.password, options: { data: meta, emailRedirectTo: location.origin } });
        if (error) throw error;
        if (!data.session) { toast('تم إنشاء الحساب! تحقق من بريدك لتأكيده ثم سجّل الدخول.', 'ok'); return go('login'); }
        state.session = data.session;
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email: fd.email, password: fd.password });
        if (error) throw error;
        state.session = data.session;
      }
      await loadProfile();
      toast(`أهلاً ${state.profile?.full_name || ''} 👋`, 'ok');
      const back = sessionStorage.getItem('after_login'); sessionStorage.removeItem('after_login');
      if (back) location.hash = back; else go(state.profile?.role === 'admin' ? 'admin' : state.profile?.role === 'teacher' ? 'teacher' : 'dashboard');
    } catch (err) {
      const m = err.message || '';
      toast(m.includes('Invalid login') ? 'البريد أو كلمة المرور غير صحيحة' : m.includes('registered') ? 'هذا البريد مسجل مسبقاً' : m, 'err');
    } finally { btn.disabled = false; btn.textContent = isReg ? 'إنشاء الحساب' : 'دخول'; }
  });
}
