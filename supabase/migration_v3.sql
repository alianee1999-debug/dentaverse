-- =====================================================================
--  DentaVerse — التحديث 3: إصلاحات أمان بعد مراجعة الكود
--  شغّله مرة واحدة في Supabase → SQL Editor بعد migration_v2.sql (آمن لإعادة التشغيل)
-- =====================================================================

-- ---------- 1) المنشور دائماً في جامعة الأستاذ (لا يمكن النشر في جامعة أخرى) ----------
create or replace function public.set_lecture_university() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() or new.university_id is null then
    select university_id into new.university_id from profiles where id = new.teacher_id;
  end if;
  return new;
end $$;
drop trigger if exists lectures_set_univ on public.lectures;
create trigger lectures_set_univ before insert or update of university_id, teacher_id on public.lectures
  for each row execute function public.set_lecture_university();

-- ---------- 2) حدّ نقاط الخبرة: 300 نقطة في الساعة كحد أقصى ----------
alter table public.profiles add column if not exists xp_hour_start timestamptz;
alter table public.profiles add column if not exists xp_hour_amount int not null default 0;

create or replace function public.add_xp(amount int) returns int
language plpgsql security definer set search_path = public as $$
declare
  a int := greatest(1, least(coalesce(amount, 1), 50));
  p profiles;
  new_xp int;
begin
  perform set_config('dentaverse.allow_xp', 'on', true);
  select * into p from profiles where id = auth.uid() for update;
  if not found then return null; end if;
  if p.xp_hour_start is null or p.xp_hour_start < now() - interval '1 hour' then
    p.xp_hour_start := now(); p.xp_hour_amount := 0;
  end if;
  a := least(a, 300 - p.xp_hour_amount);
  if a <= 0 then return p.xp; end if;
  update profiles set xp = xp + a, xp_hour_start = p.xp_hour_start, xp_hour_amount = p.xp_hour_amount + a
   where id = auth.uid() returning xp into new_xp;
  return new_xp;
end $$;

-- ---------- 3) حماية الحقول الحساسة في الملف الشخصي ----------
-- غير الأدمن لا يغيّر: الدور، الحالة، النقاط، رقم الموبايل، البريد،
-- ولا الجامعة بعد تحديدها أول مرة (تغييرها عبر الأدمن فقط)
create or replace function public.protect_profile_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.role   := old.role;
    new.status := old.status;
    new.phone  := old.phone;
    new.email  := old.email;
    if old.university_id is not null then new.university_id := old.university_id; end if;
    if current_setting('dentaverse.allow_xp', true) is distinct from 'on' then
      new.xp := old.xp;
      new.xp_hour_start := old.xp_hour_start;
      new.xp_hour_amount := old.xp_hour_amount;
    end if;
  end if;
  return new;
end $$;

-- ---------- 4) الإعلانات لجامعة الأستاذ فقط ----------
alter table public.announcements add column if not exists university_id uuid references public.universities(id) on delete set null;
create or replace function public.set_announcement_university() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() or new.university_id is null then
    select university_id into new.university_id from profiles where id = new.author_id;
  end if;
  return new;
end $$;
drop trigger if exists ann_set_univ on public.announcements;
create trigger ann_set_univ before insert on public.announcements for each row execute function public.set_announcement_university();
update public.announcements a set university_id = p.university_id from public.profiles p where p.id = a.author_id and a.university_id is null;

drop policy if exists "ann read" on public.announcements;
create policy "ann read" on public.announcements for select to authenticated using (
  public.is_admin() or author_id = auth.uid()
  or (public.is_active() and (university_id is null or university_id = public.my_university()))
);
