// =====================================================================
//  /api/notify — بريد إلكتروني بعد إنشاء حساب جديد
//  تستدعيه قاعدة البيانات نفسها (migration_v7) — لا يستطيع أي شخص آخر استدعاءه
//  لأنه يتحقق من المفتاح السري NOTIFY_SECRET.
//
//  متغيرات Vercel:
//    NOTIFY_SECRET      (إلزامي) نفس القيمة الموجودة في Supabase → private.settings
//    BREVO_API_KEY      (إلزامي) مفتاح Brevo المجاني (300 رسالة يومياً)
//    MAIL_FROM          (إلزامي) البريد المُرسِل بعد توثيقه في Brevo
//    MAIL_FROM_NAME     (اختياري) اسم المرسل — الافتراضي DentaVerse
//    ADMIN_NOTIFY_EMAIL (اختياري) بريد الأدمن لتنبيهه بكل تسجيل جديد
//    APP_URL            (اختياري) رابط التطبيق
// =====================================================================
import { timingSafeEqual } from 'node:crypto';

const APP_URL = process.env.APP_URL || 'https://dentaverse-college.vercel.app';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const validEmail = (e) => typeof e === 'string' && e.length <= 200 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(e) && !/@phone\.dentaverse\.app$/i.test(e);
const maskPhone = (p) => (p ? String(p).replace(/^(\d{4})\d+(\d{3})$/, '$1•••$2') : '');

function sameSecret(a, b) {
  if (!a || !b) return false;
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

async function send({ to, name, subject, html }) {
  const key = process.env.BREVO_API_KEY, from = process.env.MAIL_FROM;
  if (!key || !from) throw new Error('BREVO_API_KEY / MAIL_FROM غير مضبوطين في Vercel');
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { email: from, name: process.env.MAIL_FROM_NAME || 'DentaVerse' }, to: [{ email: to, name: name || undefined }], subject, htmlContent: html }),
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
