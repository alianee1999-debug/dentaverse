-- =====================================================================
--  DentaVerse — التحديث 5: فصل تام بين الجامعات + محافظة كل جامعة للخارطة
--  شغّله مرة واحدة في Supabase → SQL Editor (آمن لإعادة التشغيل)
--  يعتمد على migration_v2 و v3 و v4.
-- =====================================================================

-- هل هذا المستخدم أدمن؟ (تعمل بغض النظر عن جامعة القارئ)
create or replace function public.is_admin_user(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = u and role = 'admin');
$$;

-- ---------- 1) الملفات الشخصية: كل مستخدم يرى أبناء جامعته فقط ----------
-- سابقاً: أي مستخدم كان يرى أسماء ومراحل ونقاط كل مستخدمي كل الجامعات.
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (
  id = auth.uid()
  or public.is_admin()
  or role = 'admin'                                   -- اسم الأدمن فقط يظهر على إعلاناته العامة
  or (university_id is not null and university_id = public.my_university())
);

-- ---------- 2) المنشورات: لا منشور بلا جامعة إلا من الأدمن ----------
-- سابقاً: منشور أستاذ بلا جامعة كان يظهر لطلاب كل الجامعات.
drop policy if exists "lectures read" on public.lectures;
create policy "lectures read" on public.lectures for select to authenticated using (
  public.is_admin() or teacher_id = auth.uid()
  or (public.is_active() and (
        (university_id is not null and university_id = public.my_university())
        or (university_id is null and public.is_admin_user(teacher_id))))
);
drop policy if exists "lectures insert" on public.lectures;
create policy "lectures insert" on public.lectures for insert to authenticated with check (
  public.is_teacher() and teacher_id = auth.uid()
  and (public.is_admin() or public.my_university() is not null)
);

-- الأستاذ: جامعة المنشور تُفرض دائماً من حسابه. الأدمن فقط يختار جامعة معينة أو "عام" (لكل الجامعات).
create or replace function public.set_lecture_university() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    select university_id into new.university_id from profiles where id = new.teacher_id;
  end if;
  return new;
end $$;

-- ---------- 3) الإعلانات: نفس القاعدة ----------
create or replace function public.set_announcement_university() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    select university_id into new.university_id from profiles where id = new.author_id;
  end if;
  return new;
end $$;

drop policy if exists "ann read" on public.announcements;
create policy "ann read" on public.announcements for select to authenticated using (
  public.is_admin() or author_id = auth.uid()
  or (public.is_active() and (
        (university_id is not null and university_id = public.my_university())
        or (university_id is null and public.is_admin_user(author_id))))
);
drop policy if exists "ann write" on public.announcements;
create policy "ann write" on public.announcements for insert to authenticated with check (
  public.is_teacher() and author_id = auth.uid()
  and (public.is_admin() or public.my_university() is not null)
);

-- ---------- 4) عدّاد المشاهدات: لمحاضرات جامعتك فقط ----------
create or replace function public.bump_lecture_view(lid uuid) returns void
language sql security definer set search_path = public as $$
  update lectures set views = views + 1
   where id = lid and (public.is_admin() or university_id = public.my_university()
                       or (university_id is null and public.is_admin_user(teacher_id)));
$$;

-- ---------- 5) الصور الشخصية: لا يمكن سرد صور كل المستخدمين ----------
-- الصور تبقى تُعرض عبر روابطها، لكن قائمة الملفات لم تعد مكشوفة.
drop policy if exists "avatars read" on storage.objects;
create policy "avatars read" on storage.objects for select to authenticated using (
  bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
);

-- ---------- 6) الجامعة إلزامية عند إنشاء أي حساب ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m        jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  req_code text  := nullif(trim(m->>'invite_code'), '');
  uni      uuid  := nullif(m->>'university_id', '')::uuid;
  v_role   text  := 'student';
  v_status text  := 'active';
  c        invite_codes;
begin
  if req_code is not null then
    select * into c from invite_codes where upper(code) = upper(req_code) and used_by is null and not revoked for update;
    if not found then raise exception 'INVALID_INVITE_CODE'; end if;
    v_role := 'teacher';
    uni := coalesce(c.university_id, uni);
  elsif m->>'role' = 'teacher' then
    v_role := 'teacher'; v_status := 'pending';
  end if;

  if uni is null or not exists (select 1 from universities where id = uni) then
    raise exception 'UNIVERSITY_REQUIRED';
  end if;

  insert into public.profiles (id, email, full_name, role, status, stage, student_no, department, phone, university_id)
  values (
    new.id,
    coalesce(nullif(m->>'contact_email', ''), new.email),
    coalesce(m->>'full_name', ''),
    v_role, v_status,
    nullif(m->>'stage', '')::int,
    m->>'student_no',
    m->>'department',
    nullif(m->>'phone', ''),
    uni
  );
  if req_code is not null then
    update invite_codes set used_by = new.id, used_at = now() where code = c.code;
  end if;
  return new;
end $$;

-- ---------- 7) محافظة كل جامعة (للخارطة) ----------
alter table public.universities add column if not exists gov text;
alter table public.universities drop constraint if exists universities_gov_check;
alter table public.universities add constraint universities_gov_check check (gov is null or gov in (
  'IQ-BG','IQ-BA','IQ-NI','IQ-AR','IQ-SU','IQ-DA','IQ-TS','IQ-SD','IQ-DI','IQ-AN',
  'IQ-BB','IQ-KA','IQ-NA','IQ-QA','IQ-WA','IQ-MA','IQ-DQ','IQ-MU'));
update public.universities set gov = case city
  when 'بغداد' then 'IQ-BG' when 'الكوت' then 'IQ-WA' when 'البصرة' then 'IQ-BA' when 'الموصل' then 'IQ-NI'
  when 'النجف' then 'IQ-NA' when 'الكوفة' then 'IQ-NA' when 'الحلة' then 'IQ-BB' when 'الديوانية' then 'IQ-QA'
  when 'الناصرية' then 'IQ-DQ' when 'كربلاء' then 'IQ-KA' when 'الرمادي' then 'IQ-AN' when 'الفلوجة' then 'IQ-AN'
  when 'تكريت' then 'IQ-SD' when 'سامراء' then 'IQ-SD' when 'كركوك' then 'IQ-TS' when 'بعقوبة' then 'IQ-DI'
  when 'العمارة' then 'IQ-MA' when 'أربيل' then 'IQ-AR' when 'السليمانية' then 'IQ-SU' when 'دهوك' then 'IQ-DA'
  when 'السماوة' then 'IQ-MU' else gov end
where gov is null;

-- ---------- 8) فحص: حسابات بلا جامعة (تحتاج اختيار جامعتها مرة واحدة من الرئيسية) ----------
select count(*) as accounts_without_university from public.profiles where university_id is null and role <> 'admin';
