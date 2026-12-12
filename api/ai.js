// =====================================================================
//  DentaVerse — Vercel Serverless Function: /api/ai
//  يتحقق من جلسة Supabase للمستخدم ثم يستدعي نموذج Claude.
//  متغيرات البيئة المطلوبة في Vercel:
//    SUPABASE_URL, SUPABASE_ANON_KEY
//    + مفتاح واحد على الأقل (يمكن وضعها كلها):
//      GEMINI_API_KEY    (Google — مجاني، يدعم الصور)   → اختياري GEMINI_MODEL (افتراضي gemini-2.5-flash)
//      GROQ_API_KEY      (Groq — مجاني وسريع جداً)      → اختياري GROQ_MODEL (افتراضي openai/gpt-oss-120b)
//      ANTHROPIC_API_KEY (Claude — مدفوع)               → اختياري AI_MODEL
//    الترتيب الافتراضي: Gemini ← Groq ← Claude. إذا فشل مزوّد (حد مجاني/عطل) ينتقل تلقائياً للتالي.
//    لتغيير الترتيب: AI_PROVIDER=groq,gemini,anthropic
//  اختياري: AI_MODEL (افتراضي claude-sonnet-5-5)
// =====================================================================

const MODEL = process.env.AI_MODEL || 'claude-sonnet-5-5';
// قيم Supabase العامة (نفسها الموجودة في src/config.js) — تُستخدم إن لم تُضبط في Vercel
const DEFAULT_SB_URL = 'https://lhboetdkvuexhfullrdg.supabase.co';
const DEFAULT_SB_KEY = 'sb_publishable_s0-WuWv6zglLBGNJjvALUg_g4iTIPou';
const BASE = `أنت "دنتا"، مساعد أكاديمي ذكي لكلية طب الأسنان. تكتب بالعربية الفصحى الواضحة مع ذكر المصطلحات الإنجليزية العلمية بين قوسين.
معلوماتك مبنية على المراجع المعتمدة (Carranza, Newman, Sturdevant, Cohen's Pathways of the Pulp, Neville Oral Pathology, تصنيف AAP/EFP 2017).
هذا للتعليم فقط وليس بديلاً عن التشخيص السريري.`;

const MODES = {
  tutor: {
    max: 1800,
    system: `${BASE}
دورك: مُعلّم خصوصي. اشرح بأسلوب منظّم (عناوين قصيرة، نقاط)، واذكر النقاط السريرية المهمة للامتحان، وأنهِ بسؤال قصير يختبر الفهم عند الملاءمة.
إذا أرفق الطالب صورة سريرية أو شعاعية: صِف الملاحظات المرئية بدقة، واذكر التشخيصات التفريقية المحتملة مرتّبة، والفحوص المطلوبة للتأكيد، مع التنبيه أن التشخيص النهائي سريري.`,
  },
  lecture: {
    max: 2000,
    system: `${BASE}
دورك: مساعد المحاضرة. ستُعطى نص محاضرة. أجب اعتماداً على نص المحاضرة أولاً، وإن احتجت معلومات من خارجها فوضّح ذلك.`,
  },
  summarize: {
    max: 2000,
    system: `${BASE}
لخّص المحاضرة المعطاة في: (1) الفكرة العامة في سطرين، (2) أهم النقاط مرتبة، (3) جدول مصطلحات (عربي/إنجليزي)، (4) خمس نقاط يُرجّح أن تأتي في الامتحان.`,
  },
  doctor_summary: {
    max: 3800,
    system: `${BASE}
دورك: مساعد أستاذ جامعي في كلية طب الأسنان. ستُعطى نص محاضرة مستخرجاً من ملف الأستاذ. اكتب ملخصاً دراسياً سينشره الأستاذ لطلابه بعد مراجعته.
القواعد:
- اعتمد على نص المحاضرة فقط ولا تضف معلومات غير موجودة فيها. إن كان النص ناقصاً فلخّص المتاح دون اختلاق.
- التزم بلغة الملخص وطوله كما يطلبهما الأستاذ في رسالته (هذا يتقدم على لغة واجهة التطبيق).
- اكتب بصيغة Markdown: عناوين ## قصيرة، ونقاط مختصرة، وجدول عند المقارنة.
- البنية: ## الفكرة العامة (سطران) ← ## النقاط الأساسية (بتسلسل المحاضرة) ← ## المصطلحات المهمة (جدول: المصطلح | المعنى) ← ## نقاط مرجّحة في الامتحان (5 نقاط).
- اكتب المصطلحات الطبية بالإنجليزية بجانب العربية عند الكتابة بالعربية.
- لا تكتب مقدمة ولا خاتمة ولا عبارات مثل "إليك الملخص".`,
  },
  quiz: {
    max: 3500, json: true,
    system: `${BASE}
أنشئ أسئلة اختيار من متعدد عالية الجودة (مستوى امتحانات كليات طب الأسنان) من المحتوى المعطى.
أعد JSON فقط بدون أي نص آخر وبهذا الشكل بالضبط:
{"title":"...","questions":[{"q":"...","options":["...","...","...","..."],"answer":0,"explain":"..."}]}
answer هو رقم الخيار الصحيح بدءاً من 0. نوّع موضع الإجابة الصحيحة. اجعل المشتتات معقولة.`,
  },
  flashcards: {
    max: 3000, json: true,
    system: `${BASE}
أنشئ بطاقات تعليمية للتكرار المتباعد من المحتوى المعطى. كل بطاقة: سؤال قصير محدد في الوجه، وإجابة مختصرة دقيقة في الظهر.
أعد JSON فقط: {"deck":"اسم المجموعة","cards":[{"front":"...","back":"..."}]}`,
  },
  case_new: {
    max: 1500, json: true,
    system: `${BASE}
أنشئ حالة مريض افتراضية واقعية لتدريب طالب طب أسنان. اختر تشخيصاً من الفئة والمستوى المطلوبين.
أعد JSON فقط:
{"title":"عنوان مبهم لا يكشف التشخيص","patient":{"name":"اسم عربي","age":0,"sex":"ذكر/أنثى","occupation":"..."},
"chief_complaint":"الشكوى الرئيسية بكلام المريض العامي","hidden":{"diagnosis":"التشخيص الصحيح","differentials":["..."],
"history":"القصة المرضية الكاملة المخفية","medical_history":"...","clinical_findings":"نتائج الفحص السريري المفصلة (لا تُعطى إلا إذا طلبها الطالب)",
"radiographic_findings":"...","special_tests":"نتائج اختبارات الحيوية/القرع/الجس/السبر","ideal_plan":"خطة العلاج المثالية"},
"tooth":"رقم السن بنظام FDI إن وُجد"}`,
  },
  case_chat: {
    max: 700,
    system: `${BASE}
أنت تؤدي دور مريض في محطة امتحان سريري (OSCE) لطالب طب أسنان، ومعك "ممتحن" يعطي نتائج الفحوص.
القواعد:
- أجب كمريض بلهجة عربية بسيطة وعاطفية واقعية، بإجابات قصيرة، ولا تذكر أي مصطلح طبي ولا التشخيص أبداً.
- لا تتطوع بمعلومات لم يُسأل عنها.
- إذا طلب الطالب فحصاً أو اختباراً أو صورة شعاعية، أجب بصيغة: "🩺 الممتحن: ..." واذكر النتيجة الموضوعية فقط من بيانات الحالة.
- إذا طلب فحصاً غير مناسب أو خطيراً، يذكر الممتحن ذلك بلطف.
بيانات الحالة السرية (لا تكشفها إلا حسب القواعد):
`,
  },
  case_eval: {
    max: 1800, json: true,
    system: `${BASE}
أنت ممتحن سريري. قيّم أداء الطالب في الحالة: جودة أخذ القصة، الفحوص المطلوبة، التشخيص، التشخيص التفريقي، وخطة العلاج.
أعد JSON فقط:
{"score":0,"verdict":"صحيح/صحيح جزئياً/خطأ","correct_diagnosis":"...","strengths":["..."],"missed":["..."],"feedback":"ملاحظة تعليمية مختصرة","ideal_plan":"..."}
score من 0 إلى 100.`,
  },
  perio: {
    max: 1800,
    system: `${BASE}
ستُعطى ملخص مخطط لثوي مع التشخيص المحسوب وفق تصنيف 2017. اشرح التشخيص للطالب، وتحقق من منطقيته، ثم اقترح خطة علاج مرحلية (Phase I-IV) وفق إرشادات EFP S3، مع جدول إعادة التقييم والصيانة.`,
  },
};

const hits = new Map(); // تحديد معدل بسيط لكل مستخدم (لكل نسخة من الدالة)
function rateLimited(uid) {
  const now = Date.now();
  const arr = (hits.get(uid) || []).filter((t) => now - t < 60_000);
  arr.push(now);
  hits.set(uid, arr);
  return arr.length > 20;
}

function extractJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < 0) throw new Error('no json');
  return JSON.parse(text.slice(start, end + 1));
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { ANTHROPIC_API_KEY, GEMINI_API_KEY, GROQ_API_KEY, AI_PROVIDER } = process.env;
  // نتجاهل القيم المكتوبة خطأً (مثلاً بدون https أو بمسافة) ونرجع للقيم الافتراضية
  const envUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const SUPABASE_URL = /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(envUrl) ? envUrl : DEFAULT_SB_URL;
  const envKey = (process.env.SUPABASE_ANON_KEY || '').trim();
  const SUPABASE_ANON_KEY = envKey.length > 30 && !/\s/.test(envKey) ? envKey : DEFAULT_SB_KEY;
  const KEYS = { gemini: GEMINI_API_KEY, groq: GROQ_API_KEY, anthropic: ANTHROPIC_API_KEY };
  const order = (AI_PROVIDER || 'gemini,groq,anthropic').split(',').map((x) => x.trim()).filter((x) => KEYS[x]);
  if (!order.length) return res.status(500).json({ error: 'لم يُضبط أي مفتاح ذكاء اصطناعي في Vercel (GEMINI_API_KEY أو GROQ_API_KEY أو ANTHROPIC_API_KEY)' });

  // 1) التحقق من المستخدم عبر Supabase
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'يجب تسجيل الدخول' });
  let user;
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
    });
    if (!r.ok) return res.status(401).json({ error: 'جلسة غير صالحة' });
    user = await r.json();
  } catch (e) {
    return res.status(500).json({ error: `تعذر التحقق من الجلسة (${e.message}) — تحقق من SUPABASE_URL في Vercel` });
  }
  if (rateLimited(user.id)) return res.status(429).json({ error: 'طلبات كثيرة، انتظر دقيقة' });

  // الحسابات الموقوفة أو المعلقة لا تستخدم الذكاء الاصطناعي (يحتاج migration_v4.sql؛ بدونه يُتجاوز الفحص)
  try {
    const st = await fetch(`${SUPABASE_URL}/rest/v1/rpc/my_status`, {
      method: 'POST', headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{}',
    });
    if (st.ok) { const v = await st.json(); if (v !== 'active') return res.status(403).json({ error: 'حسابك غير مفعّل' }); }
  } catch { /* فحص اختياري */ }

  // 2) بناء الطلب
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}; }
  catch { return res.status(400).json({ error: 'طلب غير صالح' }); }
  const mode = MODES[body.mode];
  if (!mode) return res.status(400).json({ error: 'mode غير معروف' });

  let system = mode.system;
  if (body.lang === 'en' && body.mode !== 'doctor_summary') system += '\n\nIMPORTANT: The user interface is in English. Write your entire response in clear English (keep any JSON keys unchanged). As a patient, speak natural everyday English.';
  if (body.mode === 'case_chat' && body.caseData) system += JSON.stringify(body.caseData).slice(0, 8000);
  if (body.context) system += `\n\n=== المحتوى المرجعي ===\n${String(body.context).slice(0, 60000)}`;

  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => m && typeof m === 'object')
    .slice(-30)
    .map((m) => {
      const role = m.role === 'assistant' ? 'assistant' : 'user';
      if (m.image && role === 'user' && String(m.image).length < 6_000_000) {
        const match = /^data:(image\/(png|jpeg|webp|gif));base64,(.+)$/.exec(m.image);
        if (match) {
          return { role, content: [
            { type: 'image', source: { type: 'base64', media_type: match[1], data: match[3] } },
            { type: 'text', text: String(m.content || 'حلّل هذه الصورة').slice(0, 8000) },
          ] };
        }
      }
      return { role, content: String(m.content || '').slice(0, 20000) };
    });
  if (!messages.length || messages[0].role !== 'user') messages.unshift({ role: 'user', content: 'ابدأ.' });

  // 3) استدعاء نموذج الذكاء الاصطناعي
  // الطلبات التي فيها صورة تذهب أولاً لمزوّد يرى الصور (Gemini أو Claude)
  const hasImage = messages.some((m) => Array.isArray(m.content) && m.content.some((c) => c.type === 'image'));
  const chain = hasImage ? [...order.filter((p) => p !== 'groq'), ...order.filter((p) => p === 'groq')] : order;
  const CALL = { gemini: callGemini, groq: callGroq, anthropic: callClaude };
  let lastErr;
  for (const p of chain) {
    try {
      const text = await CALL[p](KEYS[p], system, messages, mode);
      if (mode.json) {
        try { return res.status(200).json({ json: extractJson(text), provider: p }); }
        catch (e) { lastErr = new Error('تعذر قراءة رد الذكاء الاصطناعي، أعد المحاولة'); continue; }
      }
      return res.status(200).json({ text, provider: p });
    } catch (e) { lastErr = e; console.warn(`[ai] ${p} failed:`, e.message); }
  }
  return res.status(502).json({ error: lastErr?.message || 'فشل الاتصال بخدمة الذكاء الاصطناعي' });
}

// ---------- Groq (مجاني وسريع جداً — نص فقط) ----------
async function callGroq(key, system, messages, mode) {
  const model = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
  const msgs = [{ role: 'system', content: system }, ...messages.map((m) => ({
    role: m.role,
    content: Array.isArray(m.content)
      ? m.content.map((c) => (c.type === 'text' ? c.text : '[أرفق المستخدم صورة لا يمكن عرضها لهذا النموذج — اطلب منه وصفها]')).join('\n')
      : String(m.content || ''),
  }))];
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages: msgs, max_tokens: Math.max(mode.max * 2, 4000), temperature: 0.6 }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(r.status === 429 ? 'تم تجاوز الحد المجاني المؤقت لـ Groq' : (data?.error?.message || 'Groq API error'));
  const text = data.choices?.[0]?.message?.content || '';
  if (!text) throw new Error('رد فارغ من Groq');
  return text;
}

// ---------- Claude (Anthropic) ----------
async function callClaude(key, system, messages, mode) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, max_tokens: mode.max, system, messages }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data?.error?.message || 'Claude API error');
  return (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
}

// ---------- Gemini (Google) — فيه طبقة مجانية ----------
async function callGemini(key, system, messages, mode) {
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const contents = messages.map((m) => {
    const parts = [];
    if (Array.isArray(m.content)) {
      for (const c of m.content) {
        if (c.type === 'image') parts.push({ inline_data: { mime_type: c.source.media_type, data: c.source.data } });
        else if (c.type === 'text') parts.push({ text: c.text });
      }
    } else parts.push({ text: String(m.content || '') });
    return { role: m.role === 'assistant' ? 'model' : 'user', parts };
  });
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: { maxOutputTokens: Math.max(mode.max * 3, 6000), temperature: 0.7, ...(mode.json ? { responseMimeType: 'application/json' } : {}) },
    }),
  });
  const data = await r.json();
  if (!r.ok) {
    const msg = data?.error?.message || 'Gemini API error';
    if (r.status === 429) throw new Error('تم تجاوز الحد المجاني المؤقت لـ Gemini، انتظر دقيقة ثم أعد المحاولة');
    throw new Error(msg);
  }
  const cand = data.candidates?.[0];
  const text = (cand?.content?.parts || []).map((p) => p.text || '').join('');
  if (!text) throw new Error(cand?.finishReason === 'SAFETY' ? 'رفض النموذج الرد على هذا الطلب' : 'رد فارغ من Gemini، أعد المحاولة');
  return text;
}
