// =====================================================================
//  DentaVerse — Vercel Serverless Function: /api/ai
//  يتحقق من جلسة Supabase للمستخدم ثم يستدعي نموذج Claude.
//  متغيرات البيئة المطلوبة في Vercel:
//    ANTHROPIC_API_KEY, SUPABASE_URL, SUPABASE_ANON_KEY
//  اختياري: AI_MODEL (افتراضي claude-sonnet-5-5)
// =====================================================================

const MODEL = process.env.AI_MODEL || 'claude-sonnet-5-5';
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

  const { ANTHROPIC_API_KEY, SUPABASE_URL, SUPABASE_ANON_KEY } = process.env;
  if (!ANTHROPIC_API_KEY) return res.status(500).json({ error: 'ANTHROPIC_API_KEY غير مضبوط في Vercel' });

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
  } catch {
    return res.status(500).json({ error: 'تعذر التحقق من الجلسة' });
  }
  if (rateLimited(user.id)) return res.status(429).json({ error: 'طلبات كثيرة، انتظر دقيقة' });

  // 2) بناء الطلب
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const mode = MODES[body.mode];
  if (!mode) return res.status(400).json({ error: 'mode غير معروف' });

  let system = mode.system;
  if (body.mode === 'case_chat' && body.caseData) system += JSON.stringify(body.caseData).slice(0, 8000);
  if (body.context) system += `\n\n=== المحتوى المرجعي ===\n${String(body.context).slice(0, 60000)}`;

  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .slice(-30)
    .map((m) => {
      const role = m.role === 'assistant' ? 'assistant' : 'user';
      if (m.image && role === 'user') {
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

  // 3) استدعاء Claude
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ model: MODEL, max_tokens: mode.max, system, messages }),
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: data?.error?.message || 'AI error' });
    const text = (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
    if (mode.json) {
      try { return res.status(200).json({ json: extractJson(text) }); }
      catch { return res.status(502).json({ error: 'تعذر قراءة رد الذكاء الاصطناعي، أعد المحاولة', raw: text }); }
    }
    return res.status(200).json({ text });
  } catch (e) {
    return res.status(500).json({ error: 'فشل الاتصال بخدمة الذكاء الاصطناعي' });
  }
}
