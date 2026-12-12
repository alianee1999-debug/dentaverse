-- =====================================================================
--  DentaVerse — التحديث 4: إصلاحات أمان من الفحص الشامل
--  شغّله مرة واحدة في Supabase → SQL Editor (آمن لإعادة التشغيل)
-- =====================================================================

-- ---------- 1) ملفات المحاضرات: كل طالب يرى ملفات جامعته فقط ----------
-- سابقاً: أي مستخدم نشط كان يستطيع سرد وتحميل ملفات كل الجامعات.
-- الآن: الملف يُقرأ فقط إذا كانت المحاضرة المرتبطة به مرئية له (حسب قواعد جدول المحاضرات)،
-- أو كان صاحب الملف، أو أدمن.
drop policy if exists "lectures files read" on storage.objects;
create policy "lectures files read" on storage.objects for select to authenticated using (
  bucket_id = 'lectures' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_admin()
    or exists (select 1 from public.lectures l where l.file_path = storage.objects.name)
  )
);

-- ---------- 2) الصور الشخصية: صور فقط (يمنع رفع ملفات HTML/SVG) ----------
update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'],
       file_size_limit = 2097152
 where id = 'avatars';

-- ---------- 3) الاختبارات: كل طالب يرى اختبارات أساتذة جامعته فقط ----------
drop policy if exists "quizzes read" on public.quizzes;
create policy "quizzes read" on public.quizzes for select to authenticated using (
  public.is_admin() or teacher_id = auth.uid()
  or (public.is_active() and exists (
        select 1 from public.profiles p
         where p.id = quizzes.teacher_id and p.university_id = public.my_university()))
);

-- محاولة اختبار: فقط لاختبار يستطيع الطالب رؤيته، وبنتيجة منطقية
drop policy if exists "attempts insert" on public.quiz_attempts;
create policy "attempts insert" on public.quiz_attempts for insert to authenticated with check (
  student_id = auth.uid()
  and score >= 0 and total > 0 and score <= total and total <= 200
  and exists (select 1 from public.quizzes q where q.id = quiz_id)
);

-- ---------- 4) حالة الحساب لخادم الذكاء الاصطناعي ----------
-- يُستدعى من api/ai.js للتأكد أن الحساب نشط (الحسابات الموقوفة لا تستهلك الذكاء الاصطناعي)
create or replace function public.my_status() returns text
language sql stable security definer set search_path = public as $$
  select status from profiles where id = auth.uid();
$$;
grant execute on function public.my_status() to authenticated;
