-- =====================================================================
--  DentaVerse — التحديث 6: ملخص الدكتور + معلومات الملف للمحاضرات
--  شغّله مرة واحدة في Supabase → SQL Editor (آمن لإعادة التشغيل)
-- =====================================================================

-- ملخص يكتبه الدكتور (أو يولّده بالذكاء الاصطناعي ويراجعه) ويظهر للطلاب فوراً
alter table public.lectures add column if not exists summary   text;
-- اسم الملف الأصلي (بالعربي كما هو) وحجمه — للعرض فقط
alter table public.lectures add column if not exists file_name text;
alter table public.lectures add column if not exists file_size bigint;

alter table public.lectures drop constraint if exists lectures_summary_len;
alter table public.lectures add constraint lectures_summary_len check (summary is null or length(summary) <= 30000);

-- حد حجم ملف المحاضرة = 50 ميغابايت (حد Supabase المجاني لكل ملف)
update storage.buckets set file_size_limit = 52428800 where id = 'lectures';
