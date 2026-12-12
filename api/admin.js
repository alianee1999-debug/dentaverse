// =====================================================================
//  DentaVerse — /api/admin : عمليات تحتاج صلاحية الخادم (للأدمن فقط)
//  حالياً: إعادة تعيين كلمة مرور مستخدم نسيها
//  يحتاج في Vercel: SUPABASE_SERVICE_ROLE_KEY  (Supabase → Settings → API Keys → Secret key)
//  ⚠️ هذا المفتاح سري جداً: يوضع في Vercel فقط، ولا يُكتب في أي ملف بالمستودع
// =====================================================================
const DEFAULT_SB_URL = 'https://lhboetdkvuexhfullrdg.supabase.co';
const DEFAULT_SB_KEY = 'sb_publishable_s0-WuWv6zglLBGNJjvALUg_g4iTIPou';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const envUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const URL_ = /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(envUrl) ? envUrl : DEFAULT_SB_URL;
  const ANON = (process.env.SUPABASE_ANON_KEY || '').trim() || DEFAULT_SB_KEY;
  const SECRET = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!SECRET) return res.status(500).json({ error: 'أضف SUPABASE_SERVICE_ROLE_KEY في إعدادات Vercel لتفعيل هذه الميزة' });

  // 1) من يطلب؟
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
  let who;
  try { who = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${token}` } }); }
  catch { return res.status(502).json({ error: 'تعذر الاتصال بالخادم' }); }
  if (!who.ok) return res.status(401).json({ error: 'جلسة غير صالحة' });
  const me = await who.json();

  const S = { apikey: SECRET, Authorization: `Bearer ${SECRET}`, 'content-type': 'application/json' };
  // 2) هل هو أدمن؟ (نقرأ الدور بصلاحية الخادم، لا نثق بالمتصفح)
  const pr = await fetch(`${URL_}/rest/v1/profiles?id=eq.${encodeURIComponent(me.id)}&select=role,status`, { headers: S });
  const rows = pr.ok ? await pr.json() : [];
  if (!(rows[0]?.role === 'admin' && rows[0]?.status === 'active')) return res.status(403).json({ error: 'للأدمن فقط' });

  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}; }
  catch { return res.status(400).json({ error: 'طلب غير صالح' }); }
  if (body.action === 'reset_password') {
    const uid = String(body.user_id || '');
    const pw = String(body.password || '');
    if (!/^[0-9a-f-]{36}$/i.test(uid)) return res.status(400).json({ error: 'مستخدم غير صالح' });
    if (uid === me.id) return res.status(400).json({ error: 'غيّر كلمة مرورك من الإعدادات' });
    if (pw.length < 8 || pw.length > 72) return res.status(400).json({ error: 'كلمة المرور 8 أحرف على الأقل' });
    const r = await fetch(`${URL_}/auth/v1/admin/users/${uid}`, { method: 'PUT', headers: S, body: JSON.stringify({ password: pw }) });
    if (!r.ok) { const e = await r.json().catch(() => ({})); return res.status(502).json({ error: e.msg || e.message || 'تعذر تغيير كلمة المرور' }); }
    return res.status(200).json({ ok: true });
  }
  return res.status(400).json({ error: 'عملية غير معروفة' });
}
