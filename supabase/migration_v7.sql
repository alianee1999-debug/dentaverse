-- =====================================================================
--  DentaVerse — التحديث 7: إشعار الملخص الجديد + بريد بعد إنشاء الحساب
--  شغّله مرة واحدة في Supabase → SQL Editor (آمن لإعادة التشغيل)
-- =====================================================================

-- ---------- 1) نشاط المحاضرة: النشر أو إضافة ملخص لأول مرة ----------
alter table public.lectures add column if not exists summary     text;          -- (من التحديث 6، للاحتياط)
alter table public.lectures add column if not exists summary_at  timestamptz;   -- متى أُضيف الملخص أول مرة
alter table public.lectures add column if not exists activity_at timestamptz;   -- آخر نشاط يستحق الإشعار
update public.lectures set activity_at = created_at where activity_at is null;
alter table public.lectures alter column activity_at set default now();
create index if not exists lectures_activity_idx on public.lectures(university_id, activity_at desc);

-- يُحسب في الخادم فقط (لا يستطيع أحد التلاعب به من التطبيق):
--   • نشر جديد ← activity_at = الآن
--   • إضافة ملخص لمحاضرة لم يكن لها ملخص ← summary_at و activity_at = الآن (إشعار)
--   • تعديل ملخص موجود أو أي حقل آخر ← لا إشعار
create or replace function public.lectures_activity() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.activity_at := now();
    new.summary_at := case when coalesce(btrim(new.summary), '') <> '' then now() end;
  else
    if coalesce(btrim(old.summary), '') = '' and coalesce(btrim(new.summary), '') <> '' then
      new.summary_at := now(); new.activity_at := now();
    else
      new.summary_at := old.summary_at; new.activity_at := old.activity_at;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists lectures_activity_trg on public.lectures;
create trigger lectures_activity_trg before insert or update on public.lectures
  for each row execute function public.lectures_activity();

-- الحلقة الحمراء حول صورة الأستاذ: تعتمد على آخر نشاط (نشر أو ملخص جديد)
create or replace function public.university_teachers(u uuid default null)
returns table (id uuid, full_name text, department text, avatar_url text, last_post timestamptz, posts int, has_new boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.department, p.avatar_url,
         max(coalesce(l.activity_at, l.created_at)) as last_post, count(l.id)::int as posts,
         coalesce(max(coalesce(l.activity_at, l.created_at)) > coalesce(s.seen_at, 'epoch'::timestamptz), false) as has_new
  from profiles p
  left join lectures l on l.teacher_id = p.id
  left join teacher_seen s on s.teacher_id = p.id and s.user_id = auth.uid()
  where p.role = 'teacher' and p.status = 'active'
    and p.university_id = coalesce(u, public.my_university())
    and (public.is_admin() or coalesce(u, public.my_university()) = public.my_university())
  group by p.id, s.seen_at
  order by has_new desc, last_post desc nulls last, p.full_name;
$$;

-- ---------- 2) بريد إلكتروني بعد إنشاء الحساب ----------
-- عند إنشاء أي حساب، ترسل قاعدة البيانات طلباً إلى /api/notify على Vercel،
-- فيرسل بريد ترحيب للمستخدم (وتنبيهاً للأدمن إن أردت).
-- الإرسال غير متزامن: لا يؤخر التسجيل، وفشله لا يمنع إنشاء الحساب أبداً.
do $$ begin
  create extension if not exists pg_net with schema extensions;
exception when others then raise notice 'pg_net غير متاح: %', sqlerrm;
end $$;

-- إعدادات خاصة (هذا المخطط غير مكشوف لواجهة التطبيق)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.settings (key text primary key, value text not null);
insert into private.settings(key, value) values
  ('notify_url', 'https://dentaverse-college.vercel.app/api/notify'),
  ('notify_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

create or replace function public.notify_signup() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  url text; secret text; uni text;
begin
  select value into url from private.settings where key = 'notify_url';
  select value into secret from private.settings where key = 'notify_secret';
  if url is null or secret is null or coalesce(new.email, '') = '' then return new; end if;
  select name into uni from universities where id = new.university_id;
  begin
    perform net.http_post(
      url := url,
      body := jsonb_build_object('type', 'signup', 'id', new.id, 'name', new.full_name, 'email', new.email,
                                 'phone', new.phone, 'role', new.role, 'status', new.status, 'university', uni),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', secret),
      timeout_milliseconds := 5000);
  exception when others then
    raise warning 'notify_signup: %', sqlerrm;   -- لا نمنع التسجيل إذا تعذر الإرسال
  end;
  return new;
end $$;
drop trigger if exists profiles_notify_signup on public.profiles;
create trigger profiles_notify_signup after insert on public.profiles
  for each row execute function public.notify_signup();

-- ---------- 3) المفتاح السري: انسخه إلى Vercel باسم NOTIFY_SECRET ----------
select value as "انسخ هذا إلى Vercel باسم NOTIFY_SECRET" from private.settings where key = 'notify_secret';
