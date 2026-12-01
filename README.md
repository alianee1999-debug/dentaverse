# 🦷 DentaVerse — منصة كلية طب الأسنان

منصة تعليمية متكاملة لكلية طب الأسنان: تسجيل **طلاب وأساتذة وأدمن**، نشر المحاضرات، **تشريح ثلاثي الأبعاد**، **أطلس 70+ مرضاً سنياً ولثوياً بمجسّمات تفاعلية**، و**ذكاء اصطناعي** (Claude) يدرّب الطالب كما في العيادة.

> بدون أي خطوة بناء (No build step): HTML + ES Modules + Three.js + Supabase. تُرفع إلى GitHub وتُنشر على Vercel مباشرة.

---

## ✨ الميزات

| القسم | ما الجديد فيه |
|---|---|
| 🦷 **مختبر التشريح 3D** | 32 سناً دائمة تُبنى **إجرائياً** بطبقاتها الحقيقية (مينا، عاج، لب، ملاط، رباط حول سني، لثة، عظم سنخي) · **مِشرط افتراضي** لمقاطع إنسية-وحشية/دهليزية-لسانية/أفقية · تفكيك الطبقات (Explode) · الفكّان كاملان بترقيم FDI والعالمي · **تحدي التشريح** (انقر على النسيج المطلوب) |
| 🧬 **أطلس الأمراض 3D** | 70+ حالة: كل أمراض اللثة (تصنيف 2017)، التسوس، التآكل، الكسور، أمراض اللب وما حول الذروة، الشذوذات التطورية، آفات المخاطية، أمراض الغرسات · **شريط زمني لتطور المرض** (مثلاً: بقعة بيضاء ← تسوس عميق ← آفة ذروية / التهاب دواعم المرحلة I ← IV) · **مقارنة جنباً إلى جنب مع السليم** · وضع الشفافية والمقطع |
| 📊 **مخطط اللثة الذكي** | 6 نقاط × 32 سناً، BOP، حركة، تشعب ← **يحسب المرحلة والدرجة والامتداد وفق AAP/EFP 2017 تلقائياً** مع شرح كل خطوة · خريطة حرارية · حفظ الحالات · خطة علاج بالذكاء الاصطناعي |
| 🧑‍⚕️ **المريض الافتراضي (OSCE)** | الذكاء الاصطناعي يولّد مريضاً بتشخيص مخفي، يتكلم بلهجة المريض، و"ممتحن" يعطي نتائج الفحوص والأشعة عند طلبها، ثم **يقيّم تشخيصك وخطتك بالدرجات** |
| ✨ **المعلّم الذكي** | محادثة تعليمية + **تحليل صور شعاعية وسريرية** |
| 📚 **المحاضرات** | الأستاذ يرفع PDF/PowerPoint/فيديو/يوتيوب · الطالب يلخّص المحاضرة، يسألها، ويحوّلها لبطاقات بنقرة |
| 🧪 **مولّد الاختبارات** | الذكاء الاصطناعي يقرأ PDF المحاضرة ويولّد أسئلة MCQ قابلة للتعديل قبل النشر · نتائج الطلاب ومعدلاتها |
| 🃏 **البطاقات الذكية** | توليد آلي + تكرار متباعد بخوارزمية SM-2 |
| 🏆 **التلعيب** | نقاط XP، مستويات، لوحة صدارة، "مرض اليوم" |
| 🛡️ **الأدمن** | إحصاءات، **موافقة على حسابات الأساتذة**، تغيير الأدوار، إيقاف المستخدمين، إدارة المحاضرات |

**الأمان:** كل الجداول محمية بـ Row Level Security · لا يمكن لأي مستخدم ترقية نفسه · الأستاذ يُفعَّل فقط بعد موافقة الأدمن · ملفات المحاضرات في حاوية خاصة بروابط موقّعة · مفتاح الذكاء الاصطناعي على الخادم فقط ويُتحقق من جلسة المستخدم قبل كل طلب.

---

## 🚀 النشر خطوة بخطوة (≈ 15 دقيقة)

### 1) Supabase
1. أنشئ مشروعاً على [supabase.com](https://supabase.com).
2. **SQL Editor → New query** ← الصق محتوى `supabase/schema.sql` كاملاً ← **Run**.
3. من **Project Settings → API** انسخ: `Project URL` و `anon public key`.
4. افتح `src/config.js` وضعهما:
   ```js
   SUPABASE_URL: 'https://xxxx.supabase.co',
   SUPABASE_ANON_KEY: 'eyJhbGci...',
   ```
   (مفتاح anon آمن للنشر العلني لأنه محكوم بسياسات RLS.)

### 2) GitHub
```bash
cd dentaverse
git init && git add . && git commit -m "DentaVerse v1"
git branch -M main
git remote add origin https://github.com/USERNAME/dentaverse.git
git push -u origin main
```

### 3) Vercel
1. [vercel.com](https://vercel.com) ← **Add New Project** ← اختر المستودع.
2. **Framework Preset: Other** — لا حاجة لأي أمر بناء.
3. **Environment Variables**:

   | المتغير | القيمة |
   |---|---|
   | `ANTHROPIC_API_KEY` | مفتاحك من [console.anthropic.com](https://console.anthropic.com) |
   | `SUPABASE_URL` | نفس رابط المشروع |
   | `SUPABASE_ANON_KEY` | نفس مفتاح anon |
   | `AI_MODEL` | (اختياري) الافتراضي `claude-sonnet-5-5` — للتوفير استخدم `claude-haiku-5-5` |
4. **Deploy**.

### 4) ربط النطاق بـ Supabase
في Supabase: **Authentication → URL Configuration**:
- **Site URL**: `https://your-app.vercel.app`
- أضفه أيضاً في **Redirect URLs**.

### 5) إنشاء حساب الأدمن
سجّل حساباً عادياً من التطبيق، ثم نفّذ في SQL Editor:
```sql
update public.profiles set role = 'admin', status = 'active' where email = 'you@example.com';
```
سجّل الخروج والدخول — ستظهر **لوحة الأدمن**.

> 💡 للتجربة السريعة دون تأكيد البريد: Supabase → Authentication → Providers → Email → عطّل **Confirm email**.

---

## 🧑‍💻 التشغيل محلياً
```bash
npm i -g vercel
vercel dev          # يشغّل الواجهة + دالة /api/ai مع متغيرات .env
```
أو للواجهة فقط (بدون ذكاء اصطناعي): `npx serve .`

---

## 🗂️ هيكل المشروع
```
dentaverse/
├── index.html              # نقطة الدخول + importmap (Three.js, Supabase)
├── styles.css              # التصميم الكامل (RTL، داكن)
├── vercel.json
├── api/ai.js               # دالة Vercel: تتحقق من المستخدم وتستدعي Claude
├── supabase/schema.sql     # الجداول + RLS + التخزين + الدوال
└── src/
    ├── config.js           # ← ضع مفاتيح Supabase هنا
    ├── main.js             # الموجّه (Router) والقائمة الجانبية
    ├── state.js  ui.js  ai.js  supabase.js
    ├── three/
    │   ├── tooth.js        # محرك الأسنان والأمراض الإجرائي
    │   └── viewer.js       # عارض Three.js (إضاءة PBR، مقطع، اختيار)
    ├── data/
    │   ├── teeth.js        # تشريح الأسنان الـ 32 + الأنسجة
    │   └── diseases.js     # الأطلس: 70+ مرضاً مع إعدادات العرض 3D
    └── pages/              # كل صفحة وحدة مستقلة تُحمّل عند الطلب
```

## ➕ إضافة مرض جديد للأطلس
أضف عنصراً في `src/data/diseases.js`:
```js
{ id: 'my-disease', cat: 'perio', icon: '🔴', ar: '...', en: '...',
  def: '...', cause: '...', signs: '...', dx: '...', tx: '...',
  tooth: 'L6',                       // U1..U8 أو L1..L8
  viz: { boneLoss: 4, recession: 2, calculus: 2, bleeding: true,
         gingiva: { color: '#d64545', swell: 0.2 } },
  stages: [ { label: 'مبكر', viz: {...} }, { label: 'متقدم', viz: {...} } ] }
```
مفاتيح `viz` المتاحة: `caries (0–5)`, `cariesSite`, `pulp (inflamed|hyperemic|necrotic|enlarged|obliterated)`, `periapical (pdl|granuloma|abscess|cyst|osteitis)`, `parulis`, `boneLoss`, `recession`, `calculus (1–2)`, `bleeding`, `mobility (1–3)`, `pdlWide`, `wear {type: attrition|erosion|abrasion|abfraction}`, `fracture (enamel|dentin|pulp|crack)`, `enamel {mottle, bands, tint, hypoplasia, mih, ai, di}`, `root {external, apical, hypercementosis}`, `dev (micro|macro|gemination|fusion|concrescence|mesiodens|missing|impacted|partial|dilaceration|taurodont|invaginatus|evaginatus)`, `gingiva {color, swell, marginUp, papilla, texture: necrotic|desquamative|lichen|leuko|candida|herpes|aphthous|scc|lobulated}`, `perioAbscess`, `operculum`, `implant`.

## ⚖️ ملاحظة
المحتوى والمجسّمات لأغراض تعليمية، وليست بديلاً عن المراجع المعتمدة أو التشخيص السريري.
