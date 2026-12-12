// =====================================================================
//  /api/notify — بريد إلكتروني بعد إنشاء حساب جديد
//  تستدعيه قاعدة البيانات نفسها (migration_v7) — لا يستطيع أي شخص آخر استدعاءه
//  لأنه يتحقق من المفتاح السري NOTIFY_SECRET.
//
//  متغيرات Vercel:
//    NOTIFY_SECRET      (إلزامي) نفس القيمة الموجودة في Supabase → private.settings
//  الطريقة الأسهل — Gmail (بدون أي حساب إضافي):
//    GMAIL_USER         بريد Gmail المُرسِل
//    GMAIL_APP_PASSWORD كلمة مرور التطبيق (16 حرفاً) من myaccount.google.com/apppasswords
//  أو Brevo (إن لم يُضبط Gmail):
//    BREVO_API_KEY      مفتاح Brevo المجاني (300 رسالة يومياً)
//    MAIL_FROM          البريد المُرسِل بعد توثيقه في Brevo
//    MAIL_FROM_NAME     (اختياري) اسم المرسل — الافتراضي DentaVerse
//    ADMIN_NOTIFY_EMAIL (اختياري) بريد الأدمن لتنبيهه بكل تسجيل جديد
//    APP_URL            (اختياري) رابط التطبيق
// =====================================================================
import { timingSafeEqual, randomUUID } from 'node:crypto';
import tls from 'node:tls';

const APP_URL = process.env.APP_URL || 'https://dentaverse-college.vercel.app';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const validEmail = (e) => typeof e === 'string' && e.length <= 200 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(e) && !/@phone\.dentaverse\.app$/i.test(e);
const maskPhone = (p) => (p ? String(p).replace(/^(\d{4})\d+(\d{3})$/, '$1•••$2') : '');

function sameSecret(a, b) {
  if (!a || !b) return false;
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

// ---------- Gmail SMTP بدون مكتبات (TLS على المنفذ 465) ----------
const b64 = (t) => Buffer.from(String(t), 'utf8').toString('base64');
const word = (t) => `=?UTF-8?B?${b64(t)}?=`;
const clean = (e) => String(e).replace(/[\r\n<>]/g, '');

function smtpSend({ user, pass, fromName, to, toName, subject, html }) {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com', port = +(process.env.SMTP_PORT || 465);
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host, port, servername: host });
    let buf = '', waiter = null, done = false;
    const fail = (e) => { if (!done) { done = true; sock.destroy(); reject(e); } };
    sock.setTimeout(12000, () => fail(new Error('SMTP timeout')));
    sock.on('error', fail);
    sock.on('data', (d) => {
      buf += d.toString('utf8');
      // رد كامل = سطر رمزه متبوع بمسافة (وليس "-")
      const m = buf.match(/(^|\r\n)(\d{3}) [^\r\n]*\r\n$/);
      if (m && waiter) { const w = waiter, text = buf; waiter = null; buf = ''; w(+m[2], text); }
    });
    const step = (cmd, ok) => new Promise((res, rej) => {
      waiter = (code, text) => (ok.includes(code) ? res() : rej(new Error(`SMTP ${code}: ${text.trim().slice(0, 160)}`)));
      if (cmd != null) sock.write(cmd + '\r\n');
    });
    const body = b64(html).replace(/.{1,76}/g, '$&\r\n');
    const msg = [
      `From: ${word(fromName)} <${clean(user)}>`,
      `To: ${toName ? word(toName) + ' ' : ''}<${clean(to)}>`,
      `Subject: ${word(subject)}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${randomUUID()}@dentaverse.app>`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '', body + '.',
    ].join('\r\n');
    (async () => {
      await step(null, [220]);
      await step('EHLO dentaverse.app', [250]);
      await step('AUTH PLAIN ' + b64(`\0${user}\0${pass}`), [235]);
      await step(`MAIL FROM:<${clean(user)}>`, [250]);
      await step(`RCPT TO:<${clean(to)}>`, [250, 251]);
      await step('DATA', [354]);
      await step(msg, [250]);
      done = true; sock.end('QUIT\r\n'); resolve();
    })().catch(fail);
  });
}

async function send({ to, name, subject, html }) {
  const gUser = process.env.GMAIL_USER, gPass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  const fromName = process.env.MAIL_FROM_NAME || 'DentaVerse';
  if (gUser && gPass) return smtpSend({ user: gUser, pass: gPass, fromName, to, toName: name, subject, html });
  const key = process.env.BREVO_API_KEY, from = process.env.MAIL_FROM;
  if (!key || !from) throw new Error('اضبط GMAIL_USER + GMAIL_APP_PASSWORD (أو BREVO_API_KEY + MAIL_FROM) في Vercel');
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { email: from, name: fromName }, to: [{ email: to, name: name || undefined }], subject, htmlContent: html }),
  });
  if (!r.ok) throw new Error(`Brevo ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

const shell = (inner) => `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;background:#eef2f7;font-family:Tahoma,Arial,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:24px 14px">
  <div style="background:linear-gradient(135deg,#0f766e,#2563eb);border-radius:16px 16px 0 0;padding:22px;color:#fff;text-align:center">
    <div style="font-size:30px">🦷</div><div style="font-size:20px;font-weight:bold;margin-top:4px">DentaVerse</div>
    <div style="font-size:13px;opacity:.85">منصة كلية طب الأسنان</div></div>
  <div style="background:#fff;border-radius:0 0 16px 16px;padding:24px;color:#1e293b;line-height:1.9;font-size:15px">${inner}</div>
  <p style="text-align:center;color:#94a3b8;font-size:12px;margin-top:14px">رسالة تلقائية — لا ترد عليها</p></div></body></html>`;

function welcome(p) {
  const role = p.role === 'teacher' ? (p.status === 'pending' ? 'أستاذ (بانتظار موافقة الإدارة)' : 'أستاذ') : 'طالب';
  return shell(`
    <h2 style="margin:0 0 8px;font-size:20px">أهلاً ${esc(p.name || '')} 👋</h2>
    <p style="margin:0 0 14px">تم إنشاء حسابك في DentaVerse بنجاح.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:16px">
      <tr><td style="padding:8px;background:#f1f5f9;border-radius:8px 0 0 0;width:38%">الجامعة</td><td style="padding:8px;border-bottom:1px solid #e2e8f0">${esc(p.university || '—')}</td></tr>
      <tr><td style="padding:8px;background:#f1f5f9">نوع الحساب</td><td style="padding:8px;border-bottom:1px solid #e2e8f0">${esc(role)}</td></tr>
      <tr><td style="padding:8px;background:#f1f5f9">رقم الدخول</td><td style="padding:8px" dir="ltr">${esc(maskPhone(p.phone))}</td></tr>
    </table>
    <p style="margin:0 0 18px">سجّل الدخول دائماً برقم موبايلك وكلمة المرور التي اخترتها.</p>
    <div style="text-align:center;margin:20px 0"><a href="${APP_URL}" style="background:#0f766e;color:#fff;text-decoration:none;padding:12px 28px;border-radius:10px;font-weight:bold;display:inline-block">افتح التطبيق</a></div>
    <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:10px 12px;font-size:13px;color:#9a3412">
      ⚠️ إذا لم تُنشئ هذا الحساب بنفسك، فقد استخدم أحدهم بريدك. تواصل مع إدارة كليتك.</div>
    <hr style="border:0;border-top:1px solid #e2e8f0;margin:20px 0"/>
    <p dir="ltr" style="text-align:left;font-size:13px;color:#64748b;margin:0">Your DentaVerse account has been created. Sign in with your mobile number and password at <a href="${APP_URL}">${APP_URL.replace(/^https?:\/\//, '')}</a>. If you did not create this account, please contact your college.</p>`);
}

function adminAlert(p) {
  return shell(`
    <h2 style="margin:0 0 10px;font-size:18px">🆕 تسجيل جديد</h2>
    <table style="width:100%;border-collapse:collapse;font-size:14px">
      ${[['الاسم', p.name], ['النوع', p.role === 'teacher' ? 'أستاذ' : 'طالب'], ['الحالة', p.status === 'active' ? 'نشط' : p.status === 'pending' ? 'بانتظار الموافقة' : p.status], ['الجامعة', p.university], ['الموبايل', p.phone], ['البريد', p.email]]
        .map(([k, v]) => `<tr><td style="padding:7px;background:#f1f5f9;width:30%">${k}</td><td style="padding:7px;border-bottom:1px solid #e2e8f0" dir="auto">${esc(v || '—')}</td></tr>`).join('')}
    </table>
    <div style="text-align:center;margin-top:18px"><a href="${APP_URL}/#/admin?tab=users" style="background:#2563eb;color:#fff;text-decoration:none;padding:10px 22px;border-radius:10px;display:inline-block">إدارة المستخدمين</a></div>`);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!process.env.NOTIFY_SECRET) return res.status(503).json({ error: 'NOTIFY_SECRET غير مضبوط' });
  if (!sameSecret(req.headers['x-notify-secret'], process.env.NOTIFY_SECRET)) return res.status(401).json({ error: 'unauthorized' });
  let p;
  try { p = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}; }
  catch { return res.status(400).json({ error: 'bad json' }); }
  if (p.type !== 'signup') return res.status(400).json({ error: 'unknown type' });

  const out = { user: 'skipped', admin: 'skipped' };
  try {
    if (validEmail(p.email)) { await send({ to: p.email, name: p.name, subject: 'مرحباً بك في DentaVerse 🦷 — تم إنشاء حسابك', html: welcome(p) }); out.user = 'sent'; }
  } catch (e) { out.user = String(e.message); }
  try {
    const admin = process.env.ADMIN_NOTIFY_EMAIL;
    if (validEmail(admin)) { await send({ to: admin, subject: `🆕 تسجيل جديد: ${String(p.name || '').slice(0, 60)} (${p.role === 'teacher' ? 'أستاذ' : 'طالب'})`, html: adminAlert(p) }); out.admin = 'sent'; }
  } catch (e) { out.admin = String(e.message); }
  console.log('notify', p.id, out);
  return res.status(out.user === 'sent' || out.admin === 'sent' || (out.user === 'skipped' && out.admin === 'skipped') ? 200 : 502).json(out);
}
