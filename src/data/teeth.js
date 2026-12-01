// بيانات الأسنان الدائمة (أبعاد تقريبية بالمليمتر — Wheeler's Dental Anatomy)
// cusps: مواقع الحدبات في إحداثيات وحدة (x = إنسي/وحشي، z = دهليزي/لساني)
export const TEETH = {
  U1: { arch: 'upper', pos: 1, kind: 'incisor', ar: 'القاطع المركزي العلوي', en: 'Maxillary Central Incisor', crownH: 10.5, rootH: 13, md: 8.5, bl: 7, roots: 1, canals: '1', erupt: '7–8 سنوات', note: 'أعرض الأسنان الأمامية تاجاً. قناة واحدة واسعة. فتحة الدخول مثلثية على السطح الحنكي.' },
  U2: { arch: 'upper', pos: 2, kind: 'lateral', ar: 'القاطع الجانبي العلوي', en: 'Maxillary Lateral Incisor', crownH: 9, rootH: 13, md: 6.5, bl: 6, roots: 1, canals: '1', erupt: '8–9 سنوات', note: 'أكثر الأسنان تبايناً في الشكل: قد يكون وتدياً (Peg lateral) أو غائباً خلقياً. شائع فيه Dens invaginatus.' },
  U3: { arch: 'upper', pos: 3, kind: 'canine', ar: 'الناب العلوي', en: 'Maxillary Canine', crownH: 10, rootH: 17, md: 7.5, bl: 8, roots: 1, canals: '1', erupt: '11–12 سنة', note: 'أطول جذر في الفم ("حجر الزاوية"). شائع الانطمار الحنكي. مهم في التوجيه الجانبي للإطباق (Canine guidance).' },
  U4: { arch: 'upper', pos: 4, kind: 'premolar', ar: 'الضاحك الأول العلوي', en: 'Maxillary First Premolar', crownH: 8.5, rootH: 14, md: 7, bl: 9, roots: 2, canals: '2 (دهليزية وحنكية)', erupt: '10–11 سنة', cusps: [[0, 0.5, 1], [0, -0.5, 0.85]], note: 'الضاحك الوحيد غالباً بجذرين. الحدبة الدهليزية أطول بـ 1 ملم تقريباً.' },
  U5: { arch: 'upper', pos: 5, kind: 'premolar', ar: 'الضاحك الثاني العلوي', en: 'Maxillary Second Premolar', crownH: 8.5, rootH: 14, md: 7, bl: 9, roots: 1, canals: '1–2', erupt: '10–12 سنة', cusps: [[0, 0.5, 1], [0, -0.5, 0.95]], note: 'حدبتان متساويتان تقريباً، جذر واحد غالباً.' },
  U6: { arch: 'upper', pos: 6, kind: 'molar', ar: 'الرحى الأولى العلوية', en: 'Maxillary First Molar', crownH: 7.5, rootH: 13, md: 10, bl: 11, roots: 3, canals: '3–4 (MB2 في ~60%)', erupt: '6–7 سنوات', cusps: [[0.45, 0.45, 1], [-0.45, 0.45, 0.9], [0.45, -0.45, 1.05], [-0.45, -0.5, 0.75]], note: 'حدبة كارابيلي على الحدبة الإنسية الحنكية. ابحث دائماً عن قناة MB2.' },
  U7: { arch: 'upper', pos: 7, kind: 'molar', ar: 'الرحى الثانية العلوية', en: 'Maxillary Second Molar', crownH: 7, rootH: 12, md: 9, bl: 11, roots: 3, canals: '3', erupt: '12–13 سنة', cusps: [[0.45, 0.45, 1], [-0.4, 0.45, 0.8], [0.4, -0.45, 1], [-0.4, -0.45, 0.55]], note: 'جذور متقاربة وقد تلتحم.' },
  U8: { arch: 'upper', pos: 8, kind: 'molar', ar: 'الرحى الثالثة العلوية (ضرس العقل)', en: 'Maxillary Third Molar', crownH: 6.5, rootH: 11, md: 8.5, bl: 10, roots: 3, canals: 'متغيرة', erupt: '17–21 سنة', cusps: [[0.4, 0.45, 1], [-0.4, 0.4, 0.7], [0.3, -0.45, 0.9]], note: 'شكل متغير جداً، جذور ملتحمة غالباً.' },
  L1: { arch: 'lower', pos: 1, kind: 'incisor', ar: 'القاطع المركزي السفلي', en: 'Mandibular Central Incisor', crownH: 9, rootH: 12.5, md: 5, bl: 6, roots: 1, canals: '1 (قناتان في ~40%)', erupt: '6–7 سنوات', note: 'أصغر سن دائمة. الجذر مسطح إنسياً-وحشياً مع احتمال قناة لسانية ثانية.' },
  L2: { arch: 'lower', pos: 2, kind: 'incisor', ar: 'القاطع الجانبي السفلي', en: 'Mandibular Lateral Incisor', crownH: 9.5, rootH: 14, md: 5.5, bl: 6.5, roots: 1, canals: '1–2', erupt: '7–8 سنوات', note: 'أكبر قليلاً من المركزي.' },
  L3: { arch: 'lower', pos: 3, kind: 'canine', ar: 'الناب السفلي', en: 'Mandibular Canine', crownH: 11, rootH: 16, md: 7, bl: 7.5, roots: 1, canals: '1', erupt: '9–10 سنوات', note: 'قد يكون له جذران (دهليزي ولساني) نادراً.' },
  L4: { arch: 'lower', pos: 4, kind: 'premolar', ar: 'الضاحك الأول السفلي', en: 'Mandibular First Premolar', crownH: 8.5, rootH: 14, md: 7, bl: 7.5, roots: 1, canals: '1 (تشعب في ~25%)', erupt: '10–12 سنة', cusps: [[0, 0.45, 1], [0, -0.5, 0.35]], note: 'حدبة لسانية صغيرة جداً غير وظيفية.' },
  L5: { arch: 'lower', pos: 5, kind: 'premolar', ar: 'الضاحك الثاني السفلي', en: 'Mandibular Second Premolar', crownH: 8, rootH: 14.5, md: 7, bl: 8, roots: 1, canals: '1', erupt: '11–12 سنة', cusps: [[0, 0.5, 1], [0.4, -0.5, 0.75], [-0.4, -0.5, 0.6]], note: 'شكل ثلاثي الحدبات (Y) شائع.' },
  L6: { arch: 'lower', pos: 6, kind: 'molar', ar: 'الرحى الأولى السفلية', en: 'Mandibular First Molar', crownH: 7.5, rootH: 14, md: 11, bl: 10.5, roots: 2, canals: '3 (MB, ML, D) وأحياناً 4', erupt: '6–7 سنوات', cusps: [[0.55, 0.45, 1], [0, 0.5, 0.95], [-0.6, 0.3, 0.7], [0.45, -0.45, 1.1], [-0.4, -0.45, 1.05]], note: 'أول سن دائمة تبزغ، وأكثرها تعرضاً للتسوس. خمس حدبات.' },
  L7: { arch: 'lower', pos: 7, kind: 'molar', ar: 'الرحى الثانية السفلية', en: 'Mandibular Second Molar', crownH: 7, rootH: 13, md: 10.5, bl: 10, roots: 2, canals: '3', erupt: '11–13 سنة', cusps: [[0.45, 0.45, 1], [-0.45, 0.45, 0.9], [0.45, -0.45, 1.05], [-0.45, -0.45, 1]], note: 'أربع حدبات بنمط (+). قد تكون جذورها على شكل C.' },
  L8: { arch: 'lower', pos: 8, kind: 'molar', ar: 'الرحى الثالثة السفلية (ضرس العقل)', en: 'Mandibular Third Molar', crownH: 7, rootH: 11, md: 10, bl: 9.5, roots: 2, canals: 'متغيرة', erupt: '17–21 سنة', cusps: [[0.45, 0.45, 1], [-0.45, 0.45, 0.85], [0.45, -0.45, 1], [-0.45, -0.45, 0.9]], note: 'الأكثر انطماراً. علاقة الجذور بالقناة السنية السفلية مهمة جراحياً.' },
};

export const PARTS = {
  enamel:   { ar: 'المينا', en: 'Enamel', color: '#f3eee0', d: 'أصلب نسيج في الجسم (96% هيدروكسي أباتيت). خالية من الخلايا ولا تتجدد. سمكها ~2.5 ملم فوق الحدبات.' },
  dentin:   { ar: 'العاج', en: 'Dentin', color: '#e8cf9c', d: 'نسيج حي 70% معدني يحتوي أنابيب عاجية تنقل الإحساس (نظرية برانستروم الهيدروديناميكية). يتكوّن طوال الحياة (عاج ثانوي وثالثي).' },
  pulp:     { ar: 'اللب', en: 'Dental Pulp', color: '#e0525a', d: 'نسيج ضام رخو غني بالأوعية والأعصاب وخلايا مصورات العاج (Odontoblasts). يتكوّن من الحجرة اللبية والقنوات الجذرية.' },
  cementum: { ar: 'الملاط', en: 'Cementum', color: '#e9d7a6', d: 'يغطي سطح الجذر ويثبّت ألياف شاربي (Sharpey fibers) للرباط حول السني. خلوي في الثلث الذروي ولا خلوي في الثلث العنقي.' },
  pdl:      { ar: 'الرباط حول السني', en: 'Periodontal Ligament', color: '#7fe3c4', d: 'نسيج ضام بسمك 0.15–0.38 ملم يربط الملاط بالعظم السنخي، يمتص قوى المضغ ويحتوي مستقبلات حسية.' },
  gingiva:  { ar: 'اللثة', en: 'Gingiva', color: '#e7a1a0', d: 'اللثة السليمة وردية مرجانية، متماسكة، ذات تنقيط (Stippling). عمق الميزاب الطبيعي 1–3 ملم.' },
  bone:     { ar: 'العظم السنخي', en: 'Alveolar Bone', color: '#e9dcc0', d: 'العظم الحامل للأسنان. القمة العظمية تقع طبيعياً على بعد 1.5–2 ملم ذروياً من الملتقى المينائي الملاطي (CEJ).' },
  calculus: { ar: 'القلح (الجير)', en: 'Calculus', color: '#c9a95a', d: 'لويحة متمعدنة. القلح فوق اللثوي أصفر-أبيض، وتحت اللثوي داكن (بني/أخضر) بسبب منتجات الدم.' },
  lesion:   { ar: 'الآفة المرضية', en: 'Lesion', color: '#6b3b22', d: 'المنطقة المصابة بالمرض. استخدم المقطع العرضي لرؤية عمقها.' },
  periapical:{ ar: 'آفة حول الذروة', en: 'Periapical lesion', color: '#8b2f2f', d: 'منطقة شفافة شعاعياً حول ذروة الجذر نتيجة امتداد الالتهاب من اللب المتموّت.' },
  implant:  { ar: 'الغرسة السنية', en: 'Dental Implant', color: '#9aa7b5', d: 'غرسة تيتانيوم ملولبة تندمج مع العظم (Osseointegration) وتحمل دعامة وتاجاً.' },
  crown:    { ar: 'التاج الاصطناعي', en: 'Prosthetic Crown', color: '#f6f2ea', d: 'تاج خزفي محمول على الدعامة.' },
};

// ترقيم FDI ← مفتاح نوع السن
export function fdiToKey(fdi) {
  const q = Math.floor(fdi / 10), p = fdi % 10;
  return (q === 1 || q === 2 || q === 5 || q === 6 ? 'U' : 'L') + p;
}
export function fdiToUniversal(fdi) {
  const q = Math.floor(fdi / 10), p = fdi % 10;
  if (q === 1) return 9 - p; if (q === 2) return 8 + p; if (q === 3) return 25 - p; return 24 + p;
}
export const UPPER_FDI = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
export const LOWER_FDI = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
