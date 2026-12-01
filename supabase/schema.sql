-- =====================================================================
--  DentaVerse — مخطط قاعدة البيانات (Supabase / PostgreSQL)
--  شغّل هذا الملف كاملاً مرة واحدة من: Supabase → SQL Editor → New query
-- =====================================================================

-- ---------- 1) الملفات الشخصية والأدوار ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  full_name   text not null default '',
  role        text not null default 'student' check (role in ('student','teacher','admin')),
  status      text not null default 'active'  check (status in ('active','pending','suspended')),
  stage       int  check (stage between 1 and 6),
  student_no  text,
  department  text,
  xp          int  not null default 0,
  avatar_url  text,
  created_at  timestamptz not null default now()
);

-- دوال مساعدة (security definer لتجنّب الاستدعاء الدائري في RLS)
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and role = 'admin' and status = 'active');
$$;

create or replace function public.is_teacher() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and role in ('teacher','admin') and status = 'active');
$$;

create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from profiles where id = auth.uid() and status = 'active');
$$;

-- إنشاء الملف الشخصي تلقائياً عند التسجيل
-- (لا يمكن لأحد أن يسجّل نفسه كـ admin؛ الأستاذ يُنشأ بحالة pending حتى يوافق الأدمن)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  req_role text := coalesce(new.raw_user_meta_data->>'role', 'student');
begin
  insert into public.profiles (id, email, full_name, role, status, stage, student_no, department)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    case when req_role = 'teacher' then 'teacher' else 'student' end,
    case when req_role = 'teacher' then 'pending' else 'active' end,
    nullif(new.raw_user_meta_data->>'stage','')::int,
    new.raw_user_meta_data->>'student_no',
    new.raw_user_meta_data->>'department'
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- منع المستخدم من ترقية نفسه أو تعديل نقاطه
create or replace function public.protect_profile_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() فارغ عند التشغيل من SQL Editor أو service role → مسموح
  if auth.uid() is not null and not public.is_admin() and current_setting('dentaverse.allow_xp', true) is distinct from 'on' then
    new.role   := old.role;
    new.status := old.status;
    new.xp     := old.xp;
  end if;
  return new;
end $$;

drop trigger if exists protect_profile on public.profiles;
create trigger protect_profile before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- إضافة نقاط الخبرة (محدودة لكل استدعاء)
create or replace function public.add_xp(amount int) returns int
language plpgsql security definer set search_path = public as $$
declare new_xp int;
begin
  perform set_config('dentaverse.allow_xp', 'on', true);
  update profiles set xp = xp + greatest(1, least(amount, 50))
   where id = auth.uid() returning xp into new_xp;
  return new_xp;
end $$;

alter table public.profiles enable row level security;
drop policy if exists "profiles read"   on public.profiles;
drop policy if exists "profiles update" on public.profiles;
drop policy if exists "profiles admin delete" on public.profiles;
create policy "profiles read"   on public.profiles for select to authenticated using (true);
create policy "profiles update" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
create policy "profiles admin delete" on public.profiles for delete to authenticated using (public.is_admin());

-- ---------- 2) المحاضرات ----------
create table if not exists public.lectures (
  id           uuid primary key default gen_random_uuid(),
  teacher_id   uuid not null references public.profiles(id) on delete cascade,
  title        text not null,
  subject      text not null,
  stage        int  not null check (stage between 1 and 6),
  description  text default '',
  file_path    text,          -- مسار الملف داخل حاوية التخزين lectures
  file_type    text,          -- pdf / pptx / image / video ...
  video_url    text,          -- رابط يوتيوب أو فيديو خارجي
  views        int not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists lectures_stage_idx on public.lectures(stage, created_at desc);

alter table public.lectures enable row level security;
drop policy if exists "lectures read"   on public.lectures;
drop policy if exists "lectures insert" on public.lectures;
drop policy if exists "lectures modify" on public.lectures;
drop policy if exists "lectures delete" on public.lectures;
create policy "lectures read"   on public.lectures for select to authenticated using (public.is_active());
create policy "lectures insert" on public.lectures for insert to authenticated
  with check (public.is_teacher() and teacher_id = auth.uid());
create policy "lectures modify" on public.lectures for update to authenticated
  using ((teacher_id = auth.uid() and public.is_teacher()) or public.is_admin());
create policy "lectures delete" on public.lectures for delete to authenticated
  using ((teacher_id = auth.uid() and public.is_teacher()) or public.is_admin());

create or replace function public.bump_lecture_view(lid uuid) returns void
language sql security definer set search_path = public as $$
  update lectures set views = views + 1 where id = lid;
$$;

-- ---------- 3) الاختبارات ----------
create table if not exists public.quizzes (
  id          uuid primary key default gen_random_uuid(),
  lecture_id  uuid references public.lectures(id) on delete cascade,
  teacher_id  uuid not null references public.profiles(id) on delete cascade,
  title       text not null,
  stage       int,
  questions   jsonb not null,   -- [{q, options:[..], answer:index, explain}]
  created_at  timestamptz not null default now()
);
alter table public.quizzes enable row level security;
drop policy if exists "quizzes read"   on public.quizzes;
drop policy if exists "quizzes write"  on public.quizzes;
drop policy if exists "quizzes delete" on public.quizzes;
create policy "quizzes read"   on public.quizzes for select to authenticated using (public.is_active());
create policy "quizzes write"  on public.quizzes for insert to authenticated
  with check (public.is_teacher() and teacher_id = auth.uid());
create policy "quizzes delete" on public.quizzes for delete to authenticated
  using (teacher_id = auth.uid() or public.is_admin());

create table if not exists public.quiz_attempts (
  id          uuid primary key default gen_random_uuid(),
  quiz_id     uuid not null references public.quizzes(id) on delete cascade,
  student_id  uuid not null references public.profiles(id) on delete cascade,
  score       int not null,
  total       int not null,
  answers     jsonb,
  created_at  timestamptz not null default now()
);
alter table public.quiz_attempts enable row level security;
drop policy if exists "attempts insert" on public.quiz_attempts;
drop policy if exists "attempts read"   on public.quiz_attempts;
create policy "attempts insert" on public.quiz_attempts for insert to authenticated
  with check (student_id = auth.uid());
create policy "attempts read" on public.quiz_attempts for select to authenticated using (
  student_id = auth.uid() or public.is_admin()
  or exists(select 1 from quizzes q where q.id = quiz_id and q.teacher_id = auth.uid())
);

-- ---------- 4) مخططات اللثة (Perio charts) ----------
create table if not exists public.perio_charts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  patient_label text not null default 'حالة',
  data        jsonb not null,
  diagnosis   jsonb,
  created_at  timestamptz not null default now()
);
alter table public.perio_charts enable row level security;
drop policy if exists "perio own" on public.perio_charts;
create policy "perio own" on public.perio_charts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- 5) البطاقات التعليمية (تكرار متباعد) ----------
create table if not exists public.flashcards (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  deck       text not null default 'عام',
  front      text not null,
  back       text not null,
  ease       real not null default 2.5,
  interval   int  not null default 0,
  reps       int  not null default 0,
  due        timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists flashcards_due_idx on public.flashcards(user_id, due);
alter table public.flashcards enable row level security;
drop policy if exists "cards own" on public.flashcards;
create policy "cards own" on public.flashcards for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- 6) سجل حالات المريض الافتراضي ----------
create table if not exists public.case_sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  title       text,
  diagnosis   text,
  student_dx  text,
  score       int,
  feedback    text,
  created_at  timestamptz not null default now()
);
alter table public.case_sessions enable row level security;
drop policy if exists "cases own" on public.case_sessions;
create policy "cases own" on public.case_sessions for all to authenticated
  using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid());

-- ---------- 7) الإعلانات ----------
create table if not exists public.announcements (
  id         uuid primary key default gen_random_uuid(),
  author_id  uuid references public.profiles(id) on delete set null,
  body       text not null,
  stage      int,
  created_at timestamptz not null default now()
);
alter table public.announcements enable row level security;
drop policy if exists "ann read"  on public.announcements;
drop policy if exists "ann write" on public.announcements;
drop policy if exists "ann del"   on public.announcements;
create policy "ann read"  on public.announcements for select to authenticated using (public.is_active());
create policy "ann write" on public.announcements for insert to authenticated
  with check (public.is_teacher() and author_id = auth.uid());
create policy "ann del"   on public.announcements for delete to authenticated
  using (author_id = auth.uid() or public.is_admin());

-- ---------- 8) التخزين: حاوية المحاضرات (خاصة) ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('lectures', 'lectures', false, 104857600)
on conflict (id) do nothing;

drop policy if exists "lectures files read"   on storage.objects;
drop policy if exists "lectures files upload" on storage.objects;
drop policy if exists "lectures files delete" on storage.objects;
create policy "lectures files read" on storage.objects for select to authenticated
  using (bucket_id = 'lectures' and public.is_active());
create policy "lectures files upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'lectures' and public.is_teacher()
              and (storage.foldername(name))[1] = auth.uid()::text);
create policy "lectures files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'lectures' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- =====================================================================
--  بعد إنشاء حسابك الأول من التطبيق، اجعله أدمن بهذا الأمر:
--  update public.profiles set role = 'admin', status = 'active' where email = 'you@example.com';
-- =====================================================================
