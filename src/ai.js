import { sb } from './supabase.js';
import { lang } from './prefs.js';

// استدعاء دالة الذكاء الاصطناعي على Vercel
export async function ai(mode, { messages = [], context, caseData } = {}) {
  if (!sb) throw new Error('اربط Supabase أولاً');
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('سجّل الدخول لاستخدام الذكاء الاصطناعي');
  const r = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ mode, messages, context, caseData, lang: lang() }),
  });
  let j = {};
  try { j = await r.json(); } catch { /* ignore */ }
  if (!r.ok) throw new Error(j.error || `خطأ ${r.status}`);
  return j;
}

// استخراج نص PDF (للتوافق مع الصفحات القديمة) — يعيد النص فقط
export async function pdfText(url) {
  const { extractText } = await import('./lectureText.js');
  return (await extractText(url, 'pdf')).text;
}
