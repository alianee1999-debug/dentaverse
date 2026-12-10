-- =====================================================================
--  DentaVerse — التحديث 2: الجامعات، التسجيل برقم الموبايل، أكواد الأساتذة،
--  منشورات الأساتذة (محاضرة/ملخص/برنامج) والحلقة الحمراء للمنشورات الجديدة
--  شغّله مرة واحدة في Supabase → SQL Editor بعد schema.sql (آمن لإعادة التشغيل)
-- =====================================================================

-- ---------- 1) الجامعات / الكليات ----------
create table if not exists public.universities (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  city       text,
  created_at timestamptz not null default now()
);
alter table public.universities enable row level security;
drop policy if exists "univ read"  on public.universities;
drop policy if exists "univ admin" on public.universities;
create policy "univ read"  on public.universities for select to anon, authenticated using (true);
create policy "univ admin" on public.universities for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into public.universities (name, city) values
  ('جامعة بغداد — كلية طب الأسنان', 'بغداد'),
  ('الجامعة المستنصرية — كلية طب الأسنان', 'بغداد'),
  ('جامعة واسط — كلية طب الأسنان', 'الكوت'),
  ('جامعة البصرة — كلية طب الأسنان', 'البصرة'),
  ('جامعة الموصل — كلية طب الأسنان', 'الموصل'),
  ('جامعة الكوفة — كلية طب الأسنان', 'النجف'),
  ('جامعة بابل — كلية طب الأسنان', 'الحلة'),
  ('جامعة القادسية — كلية طب الأسنان', 'الديوانية'),
  ('جامعة ذي قار — كلية طب الأسنان', 'الناصرية'),
  ('جامعة كربلاء — كلية طب الأسنان', 'كربلاء'),
  ('جامعة الأنبار — كلية طب الأسنان', 'الرمادي'),
  ('جامعة تكريت — كلية طب الأسنان', 'تكريت'),
  ('جامعة كركوك — كلية طب الأسنان', 'كركوك'),
  ('جامعة ديالى — كلية طب الأسنان', 'بعقوبة'),
  ('جامعة ميسان — كلية طب الأسنان', 'العمارة')
on conflict (name) do nothing;

-- ---------- 2) حقول جديدة في الملف الشخصي ----------
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists university_id uuid references public.universities(id) on delete set null;
create unique index if not exists profiles_phone_key on public.profiles(phone) where phone is not null;

create or replace function public.my_university() returns uuid
language sql stable security definer set search_path = public as $$
  select university_id from profiles where id = auth.uid();
$$;

-- خصوصية: الطلاب لا يرون أرقام موبايل وبريد غيرهم
revoke select on public.profiles from anon, authenticated;
grant select (id, full_name, role, status, stage, department, xp, avatar_url, university_id, created_at) on public.profiles to authenticated;

-- ملفي الشخصي كاملاً (مع الموبايل والبريد)
create or replace function public.get_my_profile() returns setof public.profiles
language sql stable security definer set search_path = public as $$
  select * from profiles where id = auth.uid();
$$;

-- قائمة المستخدمين الكاملة للأدمن فقط
create or replace function public.admin_list_users(q text default null, r text default null, u uuid default null)
returns table (id uuid, full_name text, email text, phone text, role text, status text, xp int, university_id uuid, university text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
    select p.id, p.full_name, p.email, p.phone, p.role, p.status, p.xp, p.university_id, un.name, p.created_at
    from profiles p left join universities un on un.id = p.university_id
    where (q is null or p.full_name ilike '%'||q||'%' or p.phone ilike '%'||q||'%' or p.email ilike '%'||q||'%')
      and (r is null or p.role = r) and (u is null or p.university_id = u)
    order by p.created_at desc limit 300;
end $$;

-- ---------- 3) أكواد تسجيل الأساتذة ----------
create table if not exists public.invite_codes (
  code          text primary key,
  university_id uuid references public.universities(id) on delete set null,
  note          text,                      -- اسم الدكتور المرسل إليه
  created_by    uuid references public.profiles(id) on delete set null,
  used_by       uuid references public.profiles(id) on delete set null,
  used_at       timestamptz,
  revoked       boolean not null default false,
  created_at    timestamptz not null default now()
);
alter table public.invite_codes enable row level security;
drop policy if exists "codes admin" on public.invite_codes;
create policy "codes admin" on public.invite_codes for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- فحص الكود قبل التسجيل (يُرجع صالح/غير صالح فقط)
create or replace function public.check_invite_code(c text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from invite_codes where upper(code) = upper(trim(c)) and used_by is null and not revoked);
$$;
grant execute on function public.check_invite_code(text) to anon, authenticated;

-- ---------- 4) إنشاء الملف الشخصي عند التسجيل (يُستبدل) ----------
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
    v_role := 'teacher'; v_status := 'pending';   -- توافق مع التسجيل القديم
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

-- ---------- 5) منشورات الأساتذة: محاضرة / ملخص / برنامج ----------
alter table public.lectures add column if not exists kind text not null default 'lecture';
alter table public.lectures drop constraint if exists lectures_kind_check;
alter table public.lectures add constraint lectures_kind_check check (kind in ('lecture', 'summary', 'schedule'));
alter table public.lectures add column if not exists university_id uuid references public.universities(id) on delete set null;
alter table public.lectures alter column stage drop not null;
alter table public.lectures drop constraint if exists lectures_stage_check;
alter table public.lectures add constraint lectures_stage_check check (stage is null or stage between 1 and 6);
alter table public.lectures alter column subject set default 'عام';
create index if not exists lectures_univ_idx on public.lectures(university_id, created_at desc);
create index if not exists lectures_teacher_idx on public.lectures(teacher_id, created_at desc);

-- جامعة المنشور = جامعة الأستاذ تلقائياً
create or replace function public.set_lecture_university() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.university_id is null then
    select university_id into new.university_id from profiles where id = new.teacher_id;
  end if;
  return new;
end $$;
drop trigger if exists lectures_set_univ on public.lectures;
create trigger lectures_set_univ before insert on public.lectures for each row execute function public.set_lecture_university();
update public.lectures l set university_id = p.university_id from public.profiles p where p.id = l.teacher_id and l.university_id is null;

-- الطالب يرى منشورات جامعته فقط
drop policy if exists "lectures read" on public.lectures;
create policy "lectures read" on public.lectures for select to authenticated using (
  public.is_admin() or teacher_id = auth.uid()
  or (public.is_active() and (university_id is null or university_id = public.my_university()))
);

-- ---------- 6) الحلقة الحمراء: آخر مرة شاهد فيها الطالب صفحة الأستاذ ----------
create table if not exists public.teacher_seen (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  seen_at    timestamptz not null default now(),
  primary key (user_id, teacher_id)
);
alter table public.teacher_seen enable row level security;
drop policy if exists "seen own" on public.teacher_seen;
create policy "seen own" on public.teacher_seen for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- أساتذة جامعتي مع آخر منشور وهل فيه جديد لم أره
create or replace function public.university_teachers(u uuid default null)
returns table (id uuid, full_name text, department text, avatar_url text, last_post timestamptz, posts int, has_new boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.department, p.avatar_url,
         max(l.created_at) as last_post, count(l.id)::int as posts,
         coalesce(max(l.created_at) > coalesce(s.seen_at, 'epoch'::timestamptz), false) as has_new
  from profiles p
  left join lectures l on l.teacher_id = p.id
  left join teacher_seen s on s.teacher_id = p.id and s.user_id = auth.uid()
  where p.role = 'teacher' and p.status = 'active'
    and p.university_id = coalesce(u, public.my_university())
    and (public.is_admin() or coalesce(u, public.my_university()) = public.my_university())
  group by p.id, s.seen_at
  order by has_new desc, last_post desc nulls last, p.full_name;
$$;

-- ---------- 7) صور الأساتذة ----------
insert into storage.buckets (id, name, public, file_size_limit) values ('avatars', 'avatars', true, 2097152)
on conflict (id) do nothing;
drop policy if exists "avatars read"   on storage.objects;
drop policy if exists "avatars upload" on storage.objects;
drop policy if exists "avatars update" on storage.objects;
create policy "avatars read"   on storage.objects for select using (bucket_id = 'avatars');
create policy "avatars upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
