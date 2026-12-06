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

// استخراج نص PDF في المتصفح (للمحاضرات)
export async function pdfText(url, maxPages = 60) {
  const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/build/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/build/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument(url).promise;
  let text = '';
  for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
    const p = await doc.getPage(i);
    const c = await p.getTextContent();
    text += `\n--- صفحة ${i} ---\n` + c.items.map((it) => it.str).join(' ');
    if (text.length > 60000) break;
  }
  return text;
}
