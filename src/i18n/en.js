// English UI dictionary — keys are the exact Arabic UI strings
import { DISEASES } from '../data/diseases.js';
import { TEETH, PARTS } from '../data/teeth.js';
import { EXTRA, EXTRA_PATTERNS } from './en_extra.js';

const UI = {
  // ---------- Shell / navigation ----------
  'الرئيسية': 'Home', 'لوحتي': 'My dashboard', 'المحاضرات': 'Lectures', 'المختبر الافتراضي': 'Virtual lab',
  'التشريح ثلاثي الأبعاد': '3D Anatomy', 'المجسّمات الواقعية': 'Realistic models', 'جديد': 'New',
  'أطلس الأمراض': 'Disease atlas', 'مخطط اللثة الذكي': 'Smart perio chart', 'الذكاء الاصطناعي': 'Artificial intelligence',
  'المريض الافتراضي': 'Virtual patient', 'المعلّم الذكي': 'AI tutor', 'البطاقات الذكية': 'Smart flashcards',
  'الإدارة': 'Administration', 'لوحة الأستاذ': 'Teacher panel', 'لوحة الأدمن': 'Admin panel',
  'اللثة': 'Gums', 'التشريح': 'Anatomy', 'الأطلس': 'Atlas', 'المزيد': 'More',
  'طالب': 'Student', 'أستاذ': 'Teacher', 'أدمن': 'Admin', 'زائر': 'Guest',
  'تسجيل الخروج': 'Sign out', 'تسجيل الدخول': 'Sign in', 'دخول': 'Sign in', 'كلية طب الأسنان': 'College of Dentistry',
  'المظهر واللغة': 'Appearance & language', 'المظهر': 'Appearance',
  'لم يُعثر على ملفك الشخصي': 'Your profile was not found',
  'حسابك بانتظار موافقة الإدارة': 'Your account is awaiting admin approval',
  'تم تسجيلك كأستاذ. سيتم تفعيل حسابك بعد مراجعة الأدمن. يمكنك حالياً استخدام المختبر ثلاثي الأبعاد والأطلس.': 'You registered as a teacher. Your account will be activated after admin review. Meanwhile you can use the 3D lab and the atlas.',
  'افتح المختبر ثلاثي الأبعاد': 'Open the 3D lab',
  'تعذر تحميل الصفحة. تحقق من اتصال الإنترنت.': 'Could not load the page. Check your internet connection.',
  'ليست لديك صلاحية لهذه الصفحة': 'You do not have access to this page',

  // ---------- Landing ----------
  'ثبّت التطبيق': 'Install app', 'إنشاء حساب': 'Sign up',
  'مريض افتراضي يتكلم + أطلس ثلاثي الأبعاد': 'Talking virtual patient + 3D atlas',
  'في عالم ثلاثي الأبعاد': 'in a 3D universe',
  'محاضرات، تشريح تفاعلي، أطلس لكل أمراض الأسنان واللثة، وذكاء اصطناعي يدرّبك كما لو كنت في العيادة.': 'Lectures, interactive anatomy, an atlas of every dental and periodontal disease, and AI that trains you as if you were in the clinic.',
  'ادخل إلى لوحتك': 'Go to your dashboard', 'ابدأ مجاناً': 'Start free', 'المختبر ثلاثي الأبعاد': '3D lab',
  'سناً تشريحياً': 'anatomical teeth', 'حالة مرضية': 'conditions', 'اسحب للتدوير': 'Drag to rotate', 'الميزات': 'Features',
  'أفكار لم تُطرق من قبل في تعليم طب الأسنان': 'Ideas never tried before in dental education',
  'تشريح ثلاثي الأبعاد طبقة بطبقة': '3D anatomy, layer by layer',
  'كل سن من الـ 32 بطبقاتها الحقيقية: مينا، عاج، لب، ملاط، رباط، لثة وعظم — مع مِشرط افتراضي لمقاطع عرضية حية.': 'All 32 teeth with their real layers — enamel, dentin, pulp, cementum, PDL, gingiva and bone — with a virtual scalpel for live cross-sections.',
  'كل مرض لثوي وسني ولبي وتطوري على سن ثلاثية الأبعاد، مع شريط زمني يُريك تطور المرض من بدايته حتى نهايته.': 'Every periodontal, dental, pulpal and developmental condition on a 3D tooth, with a timeline showing the disease from onset to end stage.',
  'المريض الافتراضي (OSCE)': 'Virtual patient (OSCE)',
  'مريض يتكلم ويشتكي بلهجته، تأخذ منه القصة وتطلب الفحوص والأشعة، ثم يقيّمك ممتحن ذكي بالدرجات.': 'A patient who talks and complains in their own words. Take the history, order tests and X-rays, then an AI examiner grades you.',
  'أدخل قياسات السبر، فيحسب التطبيق المرحلة والدرجة وفق تصنيف 2017 فوراً مع خريطة حرارية.': 'Enter probing depths and the app instantly computes stage and grade per the 2017 classification, with a heat map.',
  'معلّم ذكي يرى الصور': 'An AI tutor that sees images',
  'ارفع صورة شعاعية أو سريرية واسأل — يشرح الموجودات والتشخيص التفريقي بالعربية.': 'Upload a radiograph or clinical photo and ask — it explains the findings and differential diagnosis.',
  'محاضرات تتحول لاختبارات': 'Lectures that become quizzes',
  'الأستاذ يرفع المحاضرة، والذكاء الاصطناعي يولّد منها اختباراً وبطاقات وملخصاً بنقرة.': 'The teacher uploads a lecture; AI turns it into a quiz, flashcards and a summary in one click.',
  'تكرار متباعد ذكي': 'Smart spaced repetition',
  'خوارزمية SM-2 تجدول مراجعتك في اللحظة التي توشك فيها على النسيان.': 'The SM-2 algorithm schedules each review right before you would forget.',
  'نقاط ومستويات وصدارة': 'XP, levels and leaderboard',
  'كل حالة تحلها وكل اختبار تنجزه يرفع مستواك حتى "أسطورة DentaVerse".': 'Every case you solve and quiz you finish levels you up — all the way to “DentaVerse Legend”.',
  'للأغراض التعليمية': 'For educational purposes', 'حسناً': 'OK',

  // ---------- Auth ----------
  'إنشاء حساب جديد': 'Create a new account', 'مرحباً بعودتك': 'Welcome back',
  'اختر نوع حسابك. حسابات الأساتذة تُفعَّل بعد موافقة الإدارة.': 'Choose your account type. Teacher accounts are activated after admin approval.',
  'سجّل الدخول لمتابعة دراستك.': 'Sign in to continue studying.',
  'الاسم الكامل': 'Full name', 'المرحلة': 'Year', 'الرقم الجامعي': 'Student ID', 'القسم / الفرع': 'Department',
  'البريد الإلكتروني': 'Email', 'كلمة المرور': 'Password', 'إنشاء الحساب': 'Create account', 'نسيت كلمة المرور؟': 'Forgot password?',
  'لديك حساب؟': 'Have an account?', 'سجّل الدخول': 'Sign in', 'ليس لديك حساب؟': 'No account yet?', 'أنشئ حساباً': 'Create one',
  'تعلّم طب الأسنان كما لم تتعلمه من قبل': 'Learn dentistry like never before',
  'تشريح ثلاثي الأبعاد · أطلس أمراض تفاعلي · مريض افتراضي بالذكاء الاصطناعي · محاضرات واختبارات ذكية': '3D anatomy · interactive disease atlas · AI virtual patient · smart lectures & quizzes',
  'اكتب بريدك الإلكتروني أولاً': 'Enter your email first', 'أرسلنا رابط إعادة التعيين إلى بريدك': 'We sent a reset link to your email',
  'تم إنشاء الحساب! تحقق من بريدك لتأكيده ثم سجّل الدخول.': 'Account created! Check your email to confirm it, then sign in.',
  'البريد أو كلمة المرور غير صحيحة': 'Wrong email or password', 'هذا البريد مسجل مسبقاً': 'This email is already registered',

  // ---------- Dashboard ----------
  'بطاقات مستحقة': 'Cards due', 'راجع الآن': 'Review now', 'حالات سريرية منجزة': 'Clinical cases done', 'حالة جديدة': 'New case',
  'اختبارات منجزة': 'Quizzes done', 'أحدث المحاضرات': 'Latest lectures', 'الكل': 'All', 'الإعلانات': 'Announcements',
  'مرض اليوم': 'Disease of the day', 'معلومة سريرية': 'Clinical pearl', 'لوحة الصدارة': 'Leaderboard',
  'لا محاضرات بعد.': 'No lectures yet.', 'لا إعلانات.': 'No announcements.',
  'قاعدة SLOB: الجسم الذي يتحرك بنفس اتجاه الأنبوب يكون لسانياً (Same Lingual, Opposite Buccal).': 'SLOB rule: an object that moves with the tube is lingual (Same Lingual, Opposite Buccal).',
  'الرحى الأولى العلوية لديها قناة MB2 في نحو 60% من الحالات — ابحث عنها دائماً.': 'The maxillary first molar has an MB2 canal in about 60% of cases — always look for it.',
  'اختبار البرد الذي يستمر ألمه أكثر من 30 ثانية يشير لالتهاب لب غير عكوس.': 'Cold-test pain lingering over 30 seconds suggests irreversible pulpitis.',
  'نسبة التاج إلى الجذر المثالية للدعامة 1:2، والحد الأدنى المقبول 1:1.': 'Ideal crown-to-root ratio for an abutment is 1:2; minimum acceptable is 1:1.',

  // ---------- Lectures / quiz ----------
  'محاضرات أساتذتك مع أدوات ذكية: تلخيص، سؤال المحاضرة، بطاقات واختبارات.': 'Your teachers’ lectures with smart tools: summaries, ask-the-lecture, flashcards and quizzes.',
  'ابحث في العناوين…': 'Search titles…', 'كل المراحل': 'All years', 'كل المواد': 'All subjects', 'لا توجد محاضرات مطابقة.': 'No matching lectures.',
  'المحاضرة غير موجودة.': 'Lecture not found.', 'تحميل الملف': 'Download file', 'وصف المحاضرة': 'Lecture description',
  'اختبارات المحاضرة': 'Lecture quizzes', 'مساعد المحاضرة الذكي': 'AI lecture assistant', 'لخّص': 'Summarise', 'بطاقات': 'Flashcards',
  'اسأل عن المحاضرة…': 'Ask about the lecture…', 'الاختبار غير موجود.': 'Quiz not found.', 'المحاضرة': 'Lecture',
  'السابق': 'Previous', 'التالي': 'Next', 'انتهى': 'Done', 'تسليم': 'Submit', 'مراجعة الإجابات': 'Review answers',

  // ---------- Anatomy ----------
  'مختبر التشريح ثلاثي الأبعاد': '3D Anatomy Lab',
  'أسنان حقيقية من أشعة CBCT بطبقاتها الداخلية: دوّر، قصّ، فكّك، وانقر على أي نسيج.': 'Real CBCT teeth with their internal layers: rotate, section, explode, and tap any tissue.',
  'سن مفردة': 'Single tooth', 'الفكّان': 'Both jaws', 'واقعي CBCT': 'Real CBCT', 'مبسّط': 'Simplified', 'اختر السن': 'Choose a tooth',
  'العلوية': 'Upper', 'السفلية': 'Lower', 'الطبقات': 'Layers', 'شفافية المينا': 'Enamel opacity',
  'المِشرط الافتراضي (مقطع عرضي)': 'Virtual scalpel (cross-section)', 'بدون': 'Off', 'إنسي-وحشي': 'Mesiodistal', 'دهليزي-لساني': 'Buccolingual', 'أفقي': 'Axial',
  'تفكيك الطبقات (Explode)': 'Explode layers', 'التسميات': 'Labels', 'دوران تلقائي': 'Auto-rotate', 'تحدي التشريح': 'Anatomy challenge',
  'الفكّان الكاملان': 'Complete jaws', 'انقر على أي سن لمعرفة رقمها وجذورها وقنواتها، ثم افتحها بطبقاتها.': 'Tap any tooth to see its number, roots and canals, then open its layers.',
  'فتح الفم': 'Mouth opening', 'اعثر على السن': 'Find the tooth', 'جارٍ التحميل…': 'Loading…',
  'النموذج المبسّط إجرائي (يُبنى برمجياً) ويُستخدم في أطلس الأمراض.': 'The simplified model is procedural (built in code) and is used by the disease atlas.',
  'جارٍ تحميل السن الحقيقية…': 'Loading the real tooth…', 'انقر على أي طبقة لمعرفتها': 'Tap any layer to identify it',
  'لم تختر سناً بعد.': 'No tooth selected yet.', 'الأسنان': 'Teeth', 'العظم (الفكّان)': 'Bone (jaws)', 'الجيوب الفكية': 'Maxillary sinuses',
  'الفك العلوي': 'Upper jaw', 'الفك السفلي': 'Lower jaw', 'جارٍ تحميل الفكّين (6 ميغابايت)…': 'Loading the jaws (6 MB)…',
  'الجذور:': 'Roots:', 'القنوات:': 'Canals:', 'البزوغ:': 'Eruption:', 'الجذور': 'Roots', 'القنوات': 'Canals', 'البزوغ': 'Eruption',
  'افتح طبقاتها الداخلية ←': 'Open its internal layers →', 'شاهد طبقاتها الداخلية ←': 'See its internal layers →', 'انقر على:': 'Tap:',
  'انتهى التحدي 🏁': 'Challenge complete 🏁', 'انتهى التحدي': 'Challenge complete', 'انقر على السن': 'Tap tooth', 'النتيجة': 'Score',
  '✅ صحيح!': '✅ Correct!', 'صحيح!': 'Correct!', 'أسنان حقيقية (واقعي)': 'Real teeth (realistic)', 'لقطة': 'Snapshot',

  // ---------- Atlas / disease ----------
  'أطلس أمراض الأسنان واللثة': 'Atlas of Dental & Periodontal Diseases', 'لا نتائج': 'No results',
  'سن حقيقية CBCT': 'Real CBCT tooth', 'مقارنة بالسليم': 'Compare with healthy', 'مقطع عرضي': 'Cross-section', 'شفافية': 'X-ray view',
  'خط تطور المرض': 'Disease timeline', 'عينة حقيقية (micro-CT)': 'Real specimen (micro-CT)', 'اعرضها': 'Show it',
  'التعريف': 'Definition', 'السبب وعوامل الخطورة': 'Cause & risk factors', 'العلامات والأعراض': 'Signs & symptoms', 'التشخيص': 'Diagnosis', 'العلاج': 'Treatment',
  'اشرحه لي بالذكاء الاصطناعي': 'Explain it with AI', 'حالة مريض عن هذا المرض': 'Patient case on this disease',
  '⚠️ النموذج ثلاثي الأبعاد توضيحي تعليمي مبسّط، وليس بديلاً عن الصور السريرية والشعاعية الحقيقية.': '⚠️ The 3D model is a simplified teaching illustration, not a substitute for real clinical and radiographic images.',
  'ℹ️ هذه الحالة تغيّر شكل السن نفسه (كسر، تآكل، شذوذ تطوري…) لذا تُعرض على النموذج المبسّط القابل للتشكيل.': 'ℹ️ This condition changes the tooth’s own shape (fracture, wear, developmental anomaly…), so it is shown on the deformable simplified model.',
  'الآلية المرضية': 'Pathogenesis',

  // ---------- Perio ----------
  'حالة تجريبية': 'Demo case', 'تفريغ': 'Clear', 'المخططات المحفوظة': 'Saved charts', 'حفظ': 'Save', 'اسم/رمز المريض': 'Patient name/code',
  'العمر': 'Age', 'سجائر/يوم': 'Cigarettes/day', 'أقصى فقد عظمي شعاعي %': 'Worst radiographic bone loss %', 'اختياري': 'optional',
  'أسنان مفقودة بسبب اللثة': 'Teeth lost to periodontitis', 'فقد عظمي عمودي ≥ 3 ملم': 'Vertical bone loss ≥ 3 mm', 'حاجة لتأهيل معقد': 'Needs complex rehabilitation',
  'خريطة حرارية': 'Heat map', 'اشرح التشخيص واقترح خطة علاج': 'Explain the diagnosis & suggest a treatment plan',
  'مفقود': 'Missing', 'حركة': 'Mobility', 'تشعب': 'Furcation', 'التشخيص المحسوب': 'Computed diagnosis', 'الأسنان الموجودة': 'Teeth present',
  'متوسط PD': 'Mean PD', 'متوسط CAL': 'Mean CAL', 'سليم': 'Healthy', 'نزف': 'Bleeding', 'تم تحميل حالة تجريبية': 'Demo case loaded', 'تم الحفظ ✓': 'Saved ✓',
  'صحة لثوية سريرية': 'Clinical gingival health',

  // ---------- Virtual patient ----------
  'محطة OSCE ذكية: خذ القصة المرضية، اطلب الفحوص، ثم ضع تشخيصك وخطتك ليقيّمك الممتحن.': 'A smart OSCE station: take the history, order tests, then give your diagnosis and plan to be graded.',
  'اختر نوع الحالة': 'Choose the case type', 'التخصص': 'Specialty', 'المستوى': 'Level', 'سهل': 'Easy', 'متوسط': 'Medium', 'صعب': 'Hard',
  'أدخل المريض': 'Call the patient in', 'الحالة ستكون عن:': 'The case will be about:', 'يجهّز الحالة…': 'Preparing the case…',
  'الشكوى الرئيسية:': 'Chief complaint:', 'طلب فحوص': 'Order tests', 'قدّم التشخيص والخطة': 'Submit diagnosis & plan', 'إرسال': 'Send',
  'تحدث مع المريض…': 'Talk to the patient…', 'أنت (الطبيب)': 'You (dentist)', 'الممتحن': 'Examiner', 'تشخيصك': 'Your diagnosis',
  'التشخيص النهائي': 'Final diagnosis', 'التشخيص التفريقي': 'Differential diagnosis', 'خطة العلاج': 'Treatment plan',
  'إرسال للتقييم': 'Submit for grading', 'رجوع': 'Back', 'اكتب التشخيص': 'Enter a diagnosis', 'الممتحن يقيّم…': 'The examiner is grading…',
  'نتيجة المحطة': 'Station result', 'التشخيص الصحيح': 'Correct diagnosis', 'حكم الممتحن': 'Examiner’s verdict', 'نقاط القوة': 'Strengths',
  'ما فاتك': 'What you missed', 'ملاحظة الممتحن': 'Examiner’s note', 'الخطة المثالية': 'Ideal plan', 'عرض ملف الحالة الكامل': 'Show the full case file',
  'حالة جديدة 🔁': 'New case 🔁',
  'أطلب فحصاً سريرياً داخل الفم': 'Request an intraoral exam', 'اختبار البرد': 'Cold test', 'اختبار القرع والجس': 'Percussion & palpation',
  'السبر اللثوي': 'Periodontal probing', 'صورة شعاعية ذروية': 'Periapical radiograph', 'صورة بانورامية': 'Panoramic radiograph',
  'اختبار الحيوية الكهربائي': 'Electric pulp test', 'فحص خارج الفم والعقد اللمفية': 'Extraoral & lymph node exam',
  'أمراض اللب وما حول الذروة': 'Pulpal & periapical disease', 'أمراض اللثة': 'Periodontology', 'جراحة الفم': 'Oral surgery',
  'طب الفم والآفات المخاطية': 'Oral medicine & mucosal lesions', 'طب أسنان الأطفال': 'Paediatric dentistry', 'الرضوض السنية': 'Dental trauma',
  'آلام الوجه والمفصل الصدغي الفكي': 'Orofacial pain & TMJ', 'التعويضات': 'Prosthodontics',

  // ---------- Tutor / flashcards ----------
  'اسأل أي سؤال في طب الأسنان، أو ارفع صورة شعاعية/سريرية لتحليلها.': 'Ask any dentistry question, or upload a radiograph/clinical photo for analysis.',
  'محادثة جديدة': 'New chat', 'اكتب سؤالك… (Enter للإرسال، Shift+Enter لسطر جديد)': 'Type your question… (Enter to send, Shift+Enter for a new line)',
  'مرحباً! أنا دنتا، معلّمك الذكي. جرّب أحد هذه الأسئلة:': 'Hi! I’m Denta, your AI tutor. Try one of these:',
  'صورة مرفقة': 'Image attached', 'إرفاق صورة': 'Attach image',
  'يولّدها الذكاء الاصطناعي من أي موضوع أو محاضرة، وتُجدول مراجعتها بخوارزمية SM-2.': 'AI generates them from any topic or lecture, and SM-2 schedules your reviews.',
  'توليد بطاقات جديدة': 'Generate new cards', 'توليد': 'Generate', 'مجموعاتي': 'My decks', 'كل المجموعات': 'All decks',
  'لا توجد مجموعات بعد.': 'No decks yet.', 'انقر البطاقة لقلبها (أو مسطرة المسافة)': 'Tap the card to flip it (or press Space)',
  'نسيت 😵': 'Forgot 😵', 'صعبة 🤔': 'Hard 🤔', 'جيدة 🙂': 'Good 🙂', 'سهلة 😎': 'Easy 😎',
  'لا بطاقات مستحقة الآن. ولّد مجموعة جديدة أو عد لاحقاً!': 'No cards due right now. Generate a new deck or come back later!',

  // ---------- Teacher / admin ----------
  'انشر محاضراتك، وولّد اختبارات بالذكاء الاصطناعي، وتابع أداء طلابك.': 'Publish lectures, generate AI quizzes, and follow your students’ progress.',
  'نشر محاضرة': 'Publish lecture', 'محاضراتي': 'My lectures', 'مولّد الاختبارات': 'Quiz generator', 'النتائج': 'Results',
  'عنوان المحاضرة *': 'Lecture title *', 'المادة *': 'Subject *', 'المرحلة *': 'Year *', 'رابط فيديو (يوتيوب أو مباشر)': 'Video link (YouTube or direct)',
  'الوصف / النقاط الرئيسية (يستخدمه الذكاء الاصطناعي أيضاً)': 'Description / key points (also used by the AI)',
  'الملف (PDF، PowerPoint، صورة، فيديو — حتى 100 ميغابايت)': 'File (PDF, PowerPoint, image, video — up to 100 MB)',
  'اسحب الملف هنا أو انقر للاختيار': 'Drag a file here or tap to choose', 'نشر المحاضرة للطلبة': 'Publish to students',
  'العنوان': 'Title', 'المادة': 'Subject', 'المشاهدات': 'Views', 'التاريخ': 'Date', 'اختبار': 'Quiz', 'حذف': 'Delete',
  'لم تنشر أي محاضرة بعد.': 'You haven’t published any lectures yet.', 'توليد اختبار بالذكاء الاصطناعي': 'Generate a quiz with AI',
  'من محاضرة': 'From a lecture', '— نص حر —': '— free text —', 'أو اكتب الموضوع/النص': 'Or type the topic/text',
  'عدد الأسئلة': 'Questions', 'الصعوبة': 'Difficulty', 'عنوان الاختبار': 'Quiz title', 'نشر الاختبار للطلبة': 'Publish quiz to students',
  'ستظهر الأسئلة هنا للمراجعة والتعديل قبل النشر.': 'Questions appear here for review and editing before publishing.',
  'لا اختبارات منشورة بعد.': 'No published quizzes yet.', 'معاينة': 'Preview', 'الطالب': 'Student', 'الدرجة': 'Score',
  'إعلان جديد': 'New announcement', 'نشر': 'Publish', 'إدارة المستخدمين والأدوار والمحتوى.': 'Manage users, roles and content.',
  'طلبات الأساتذة بانتظار الموافقة': 'Teacher requests awaiting approval', 'لا طلبات معلقة 🎉': 'No pending requests 🎉',
  'قبول': 'Approve', 'رفض': 'Reject', 'المستخدمون': 'Users', 'بحث بالاسم أو البريد…': 'Search by name or email…', 'كل الأدوار': 'All roles',
  'طلاب': 'Students', 'أساتذة': 'Teachers', 'الاسم': 'Name', 'البريد': 'Email', 'الدور': 'Role', 'الحالة': 'Status',
  'نشط': 'Active', 'معلق': 'Pending', 'موقوف': 'Suspended', 'إيقاف': 'Suspend', 'تفعيل': 'Activate', 'كل المحاضرات': 'All lectures',
  'الطلاب': 'Students', 'الأساتذة': 'Teachers', 'بانتظار الموافقة': 'Pending approval', 'الاختبارات': 'Quizzes', 'محاولات الاختبار': 'Quiz attempts',
  'حالات المريض الافتراضي': 'Virtual patient cases', 'لا محاضرات.': 'No lectures.', 'تم التحديث ✓': 'Updated ✓', 'تم الحذف': 'Deleted',

  // ---------- Realistic gallery ----------
  'عينات أسنان بشرية حقيقية ممسوحة ضوئياً وبالأشعة المقطعية الدقيقة (micro-CT). دوّر بإصبعك وكبّر بإصبعين.': 'Real human tooth specimens, surface- and micro-CT-scanned. Rotate with one finger, zoom with two.',
  'النموذج التفاعلي بالطبقات': 'Interactive layered model', 'تشريح': 'Anatomy', 'حالات مرضية': 'Pathology', 'مرضي': 'Pathology',
  'سريع ⚡': 'Fast ⚡', 'ثقيل': 'Heavy', 'افتح الفكّين': 'Open the jaws', 'انقر على أي سن': 'Tap any tooth',
  'اقرأ عن هذه الحالة في الأطلس': 'Read about this condition in the atlas',


  // ---------- Universities / phone auth / teachers ----------
  'الطلاب يسجلون مباشرة. الأساتذة يُدخلون الكود الذي أرسلته الإدارة.': 'Students sign up directly. Teachers enter the code sent by the admin.',
  'سجّل الدخول برقم موبايلك وكلمة المرور.': 'Sign in with your mobile number and password.',
  'رقم الموبايل': 'Mobile number', 'الجامعة / الكلية': 'University / college', '— اختر جامعتك —': '— choose your university —',
  'تأكيد كلمة المرور': 'Confirm password', 'كود الأستاذ': 'Teacher code', '(للأساتذة فقط — اتركه فارغاً إن كنت طالباً)': '(teachers only — leave empty if you are a student)',
  'نسيت كلمة المرور؟ تواصل مع إدارة التطبيق لإعادة تعيينها.': 'Forgot your password? Contact the app admin to reset it.',
  'رقم الموبايل غير صحيح': 'Invalid mobile number', 'البريد الإلكتروني غير صحيح': 'Invalid email', 'اختر جامعتك': 'Choose your university',
  'كلمة المرور 8 أحرف على الأقل': 'Password must be at least 8 characters', 'كلمتا المرور غير متطابقتين': 'Passwords do not match',
  'كود الأستاذ غير صحيح أو مستخدم مسبقاً': 'Invalid or already used teacher code', 'رقم الموبايل أو كلمة المرور غير صحيحة': 'Wrong mobile number or password',
  'هذا الرقم مسجل مسبقاً — سجّل الدخول': 'This number is already registered — sign in',
  'أساتذة الكلية': 'College teachers', 'آخر المنشورات': 'Latest posts', 'محاضرات': 'Lectures', 'ملخصات': 'Summaries', 'البرنامج': 'Schedule',
  'محاضرة': 'Lecture', 'ملخص': 'Summary', 'المريض الافتراضي': 'Virtual patient', 'البطاقات': 'Flashcards', 'مخطط اللثة': 'Perio chart',
  'صدارة طلاب الكلية': 'College leaderboard', 'لا توجد منشورات بعد.': 'No posts yet.', 'لا يوجد طلاب بعد.': 'No students yet.',
  'اختر جامعتك لتظهر لك محاضرات أساتذتها': 'Choose your university to see its teachers’ lectures', 'اختر جامعتك لعرض أساتذتها.': 'Choose your university to see its teachers.',
  'لا يوجد أساتذة مسجلون في هذه الكلية بعد.': 'No teachers registered in this college yet.', '— اختر جامعة للعرض —': '— choose a university —',
  'نشر جديد': 'New post', 'منشوراتي': 'My posts', 'صورتي': 'My photo', 'نوع المنشور *': 'Post type *', 'العنوان *': 'Title *', 'كل المراحل': 'All years',
  'ملخص محاضرة': 'Lecture summary', 'البرنامج (جدول المحاضرات)': 'Schedule (timetable)', 'نشر للطلبة': 'Publish to students', 'النوع': 'Type',
  'مولّد الأكواد': 'Code generator', 'الجامعات': 'Universities', 'المنشورات': 'Posts', 'إنشاء كود لأستاذ': 'Create a teacher code',
  'اسم الدكتور (للتذكير)': 'Doctor’s name (reminder)', 'العدد': 'Count', 'توليد': 'Generate', 'الأكواد': 'Codes', 'غير مستخدمة': 'Unused', 'مستخدمة': 'Used',
  'الكود': 'Code', 'للدكتور': 'For', 'الجامعة': 'University', 'بانتظار الاستخدام': 'Waiting', 'ملغى': 'Revoked', 'نسخ': 'Copy', 'واتساب': 'WhatsApp',
  'الموبايل': 'Mobile', 'كل الجامعات': 'All universities', 'إضافة': 'Add', 'تمت الإضافة ✓': 'Added ✓', 'تم النسخ ✓': 'Copied ✓', 'الأستاذ': 'Teacher',
  'أكواد غير مستخدمة': 'Unused codes', 'الأستاذ غير موجود.': 'Teacher not found.',
  'إعلانات الكلية': 'College announcements', 'تم إيقاف حسابك': 'Your account has been suspended',
  'تواصل مع إدارة التطبيق لمعرفة السبب أو لإعادة التفعيل.': 'Contact the app admin to learn why or to reactivate it.',
  // ---------- Common ----------
  'جارٍ تحميل DentaVerse…': 'Loading DentaVerse…', 'جارٍ التحميل': 'Loading', 'إلغاء': 'Cancel', 'إغلاق': 'Close',
  'العربية': 'العربية',
};

// Subjects & categories
const SUBJECTS = {
  'التشريح الفموي': 'Oral anatomy', 'علم الأنسجة الفموية': 'Oral histology', 'المداواة الترميمية': 'Operative dentistry', 'علاج الجذور': 'Endodontics',
  'التعويضات الثابتة': 'Fixed prosthodontics', 'التعويضات المتحركة': 'Removable prosthodontics', 'جراحة الفم والوجه والفكين': 'Oral & maxillofacial surgery',
  'تقويم الأسنان': 'Orthodontics', 'أمراض الفم': 'Oral pathology', 'الأشعة الفموية': 'Oral radiology', 'مواد طب الأسنان': 'Dental materials',
  'طب الفم': 'Oral medicine', 'الصحة الفموية الوقائية': 'Preventive dentistry',
};
const CATS = {
  'أمراض اللثة وما حول السن': 'Gingival & periodontal diseases', 'التسوس وأمراض الأنسجة الصلبة': 'Caries & hard-tissue disorders',
  'الشذوذات التطورية': 'Developmental anomalies', 'آفات الغشاء المخاطي اللثوي': 'Gingival mucosal lesions', 'أمراض ما حول الغرسات': 'Peri-implant diseases',
};

export const EN = { ...UI, ...SUBJECTS, ...CATS, ...EXTRA };
DISEASES.forEach((d) => { EN[d.ar] = d.en; });
Object.values(TEETH).forEach((t) => { EN[t.ar] = t.en; });
Object.values(PARTS).forEach((p) => { EN[p.ar] = p.en; });

// Dynamic strings
export const PATTERNS = [
  [/^المرحلة (\d)$/, (_, n) => `Year ${n}`],
  [/^المرحلة (\d) · (.+)$/, (_, n, r) => `Year ${n} · ${EN[r] || r}`],
  [/^(.+) · المرحلة (\d+) · Lv (\d+)$/, (_, r, n, l) => `${EN[r] || r} · Year ${n} · Lv ${l}`],
  [/^المرحلة ([IV]+)$/, (_, n) => `Stage ${n}`],
  [/^صباح الخير، (.+)$/, (_, n) => `Good morning, ${n}`],
  [/^مساء الخير، (.+)$/, (_, n) => `Good evening, ${n}`],
  [/^(\d+) XP للمستوى التالي$/, (_, n) => `${n} XP to next level`],
  [/^المستوى (\d+)$/, (_, n) => `Level ${n}`],
  [/^أحدث المحاضرات للمرحلة (\d)$/, (_, n) => `Latest lectures for year ${n}`],
  [/^(\d+) سؤال$/, (_, n) => `${n} questions`],
  [/^(\d+) مراحل$/, (_, n) => `${n} stages`],
  [/^الكل · (\d+)$/, (_, n) => `All · ${n}`],
  [/^(.+) · (\d+)$/, (_, a, n) => (EN[a] ? `${EN[a]} · ${n}` : null)],
  [/^أطلس (\d+) مرضاً بالمجسّم$/, (_, n) => `An atlas of ${n} conditions in 3D`],
  [/^(\d+) حالة، كل منها بمجسّم ثلاثي الأبعاد تفاعلي، ومراحل تطور، وتشخيص وعلاج\.$/, (_, n) => `${n} conditions, each with an interactive 3D model, progression stages, diagnosis and treatment.`],
  [/^الجولة (\d)\/5$/, (_, n) => `Round ${n}/5`],
  [/^نتيجتك (\d)\/5(.*)$/, (_, n, r) => `Your score ${n}/5${r}`],
  [/^النتيجة:? (\d+)$/, (_, n) => `Score: ${n}`],
  [/^هذا (.+)$/, (_, p) => `That’s ${EN[p] || p}`],
  [/^هذه السن (\d+)$/, (_, n) => `That’s tooth ${n}`],
  [/^متبقٍ (\d+)$/, (_, n) => `${n} left`],
  [/^(\d+) مستحقة$/, (_, n) => `${n} due`],
  [/^(\d+) محاولة$/, (_, n) => `${n} attempts`],
  [/^المعدل (\d+)%$/, (_, n) => `Average ${n}%`],
  [/^(\d+) سنة · (.*)$/, (_, a, o) => `${a} y · ${o}`],
  [/^(\d+) لديهم منشورات جديدة$/, (_, n) => `${n} have new posts`],
  [/^(\d+) مستخدم$/, (_, n) => `${n} users`],
  [/^الرحى|^القاطع|^الناب|^الضاحك/, null],
];
PATTERNS.splice(PATTERNS.length - 1, 0, ...EXTRA_PATTERNS(EN));
// remove no-op guard entries
for (let i = PATTERNS.length - 1; i >= 0; i--) if (!PATTERNS[i][1]) PATTERNS.splice(i, 1);
