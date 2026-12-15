-- =====================================================================
--  DentaVerse — migration_v8: الامتحان المباشر (Quiz Live)
--  شغّل هذا الملف مرة واحدة في Supabase → SQL Editor (آمن للتكرار)
--
--  الفكرة: الجدول الزمني يُحسب في الخادم من وقت البدء (started_at):
--    عدّ تنازلي 4 ث ← [سؤال لمدة seconds ← فاصل 5 ث] × عدد الأسئلة ← النهاية
--  فلا يتوقف الامتحان لو أُغلقت شاشة الأستاذ، ولا يمكن الغش بتغيير ساعة الجهاز.
--  الطلاب لا يقرؤون الجدول مباشرة (الإجابات الصحيحة مخفية) — فقط عبر الدوال أدناه.
-- =====================================================================

create table if not exists public.live_sessions (
  id            uuid primary key default gen_random_uuid(),
  code          text not null,
  teacher_id    uuid not null references public.profiles(id) on delete cascade,
  university_id uuid references public.universities(id) on delete set null,
  title         text not null default 'Quiz Live',
  questions     jsonb not null,            -- [{q, options:[..], answer, explain}]
  seconds       int  not null default 30 check (seconds between 5 and 300),
  status        text not null default 'lobby' check (status in ('lobby','running','ended')),
  started_at    timestamptz,               -- لحظة بداية السؤال الأول
  ended_at      timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists live_sessions_code_idx on public.live_sessions(code, created_at desc);
create index if not exists live_sessions_teacher_idx on public.live_sessions(teacher_id, created_at desc);

create table if not exists public.live_participants (
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  name       text not null,
  score      int  not null default 0,
  correct    int  not null default 0,
  joined_at  timestamptz not null default now(),
  primary key (session_id, student_id)
);

create table if not exists public.live_answers (
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  qi         int  not null,
  choice     int  not null,
  correct    boolean not null,
  ms         int  not null,
  points     int  not null,
  created_at timestamptz not null default now(),
  primary key (session_id, student_id, qi)
);

alter table public.live_sessions     enable row level security;
alter table public.live_participants enable row level security;
alter table public.live_answers      enable row level security;

-- الأستاذ صاحب الجلسة (والأدمن) فقط يقرأ الجداول مباشرة؛ الطالب عبر الدوال
drop policy if exists "live sessions owner" on public.live_sessions;
create policy "live sessions owner" on public.live_sessions for select to authenticated
  using (teacher_id = auth.uid() or public.is_admin());
drop policy if exists "live sessions delete" on public.live_sessions;
create policy "live sessions delete" on public.live_sessions for delete to authenticated
  using (teacher_id = auth.uid() or public.is_admin());

drop policy if exists "live participants read" on public.live_participants;
create policy "live participants read" on public.live_participants for select to authenticated
  using (student_id = auth.uid() or exists (select 1 from public.live_sessions s
         where s.id = session_id and (s.teacher_id = auth.uid() or public.is_admin())));

drop policy if exists "live answers read" on public.live_answers;
create policy "live answers read" on public.live_answers for select to authenticated
  using (student_id = auth.uid() or exists (select 1 from public.live_sessions s
         where s.id = session_id and (s.teacher_id = auth.uid() or public.is_admin())));

-- ---------- الطور الحالي (يُحسب من الوقت) ----------
create or replace function public.live_phase(s public.live_sessions,
  out phase text, out qi int, out within double precision)
language plpgsql stable as $$
declare
  n int := jsonb_array_length(s.questions);
  blk double precision := s.seconds + 5;          -- مدة السؤال + فاصل 5 ثوانٍ
  el double precision;
begin
  qi := 0; within := 0;
  if s.status = 'lobby' or s.started_at is null then phase := 'lobby'; return; end if;
  if s.status = 'ended' or (s.ended_at is not null and s.ended_at <= now()) then phase := 'ended'; qi := n; return; end if;
  el := extract(epoch from (now() - s.started_at));
  if el < 0 then phase := 'countdown'; within := el; return; end if;
  qi := floor(el / blk)::int;
  if qi >= n then phase := 'ended'; qi := n; return; end if;
  within := el - qi * blk;
  phase := case when within < s.seconds then 'question' else 'gap' end;
end $$;

-- ---------- إنشاء جلسة (للأستاذ) ----------
create or replace function public.live_create(p_title text, p_questions jsonb, p_seconds int)
returns json language plpgsql security definer set search_path = public as $$
declare c text; sid uuid; tries int := 0; n int;
begin
  if not public.is_teacher() then raise exception 'للأساتذة فقط'; end if;
  if jsonb_typeof(p_questions) <> 'array' then raise exception 'أسئلة غير صالحة'; end if;
  n := jsonb_array_length(p_questions);
  if n < 1 or n > 100 then raise exception 'عدد الأسئلة يجب أن يكون بين 1 و100'; end if;
  if exists (select 1 from jsonb_array_elements(p_questions) q
             where jsonb_typeof(q->'options') <> 'array' or jsonb_array_length(q->'options') < 2
                or (q->>'answer')::int < 0 or (q->>'answer')::int >= jsonb_array_length(q->'options')) then
    raise exception 'سؤال بلا خيارات أو بإجابة غير صحيحة';
  end if;
  loop
    c := lpad((floor(random() * 1000000))::int::text, 6, '0');
    exit when not exists (select 1 from live_sessions where code = c and created_at > now() - interval '1 day');
    tries := tries + 1; if tries > 30 then raise exception 'تعذر توليد رمز'; end if;
  end loop;
  insert into live_sessions (code, teacher_id, university_id, title, questions, seconds)
  values (c, auth.uid(), public.my_university(), left(coalesce(nullif(trim(p_title), ''), 'Quiz Live'), 120),
          p_questions, greatest(5, least(300, coalesce(p_seconds, 30))))
  returning id into sid;
  return json_build_object('id', sid, 'code', c);
end $$;

-- ---------- تحكم الأستاذ: بدء / تخطي / إنهاء ----------
create or replace function public.live_control(p_sid uuid, p_action text)
returns json language plpgsql security definer set search_path = public as $$
declare s live_sessions; ph record; shift double precision;
begin
  select * into s from live_sessions where id = p_sid for update;
  if not found then raise exception 'الجلسة غير موجودة'; end if;
  if s.teacher_id <> auth.uid() and not public.is_admin() then raise exception 'ليست جلستك'; end if;
  select * into ph from public.live_phase(s);
  if p_action = 'start' then
    if s.status <> 'lobby' then raise exception 'بدأت الجلسة مسبقاً'; end if;
    update live_sessions set status = 'running', started_at = now() + interval '4 seconds' where id = p_sid;
  elsif p_action = 'skip' then
    if ph.phase = 'countdown' then shift := -ph.within;                  -- ابدأ السؤال الأول الآن
    elsif ph.phase = 'question' then shift := s.seconds - ph.within;     -- انتقل إلى الفاصل
    elsif ph.phase = 'gap' then shift := s.seconds + 5 - ph.within;      -- انتقل للسؤال التالي
    else shift := 0; end if;
    update live_sessions set started_at = started_at - make_interval(secs => shift) where id = p_sid;
  elsif p_action = 'end' then
    update live_sessions set status = 'ended', ended_at = now() where id = p_sid;
  else raise exception 'إجراء غير معروف'; end if;
  return json_build_object('ok', true);
end $$;

-- ---------- انضمام الطالب بالرمز ----------
create or replace function public.live_join(p_code text)
returns json language plpgsql security definer set search_path = public as $$
declare s live_sessions; nm text; ph record;
begin
  if not public.is_active() then raise exception 'سجّل الدخول بحساب مفعّل أولاً'; end if;
  select * into s from live_sessions where code = trim(p_code) and created_at > now() - interval '1 day'
   order by created_at desc limit 1;
  if not found then raise exception 'رمز غير صحيح أو منتهي'; end if;
  select * into ph from public.live_phase(s);
  if ph.phase = 'ended' then raise exception 'انتهى هذا الامتحان'; end if;
  if s.university_id is not null and s.university_id is distinct from public.my_university()
     and not public.is_admin() and s.teacher_id <> auth.uid() then
    raise exception 'هذا الامتحان لطلاب جامعة أخرى';
  end if;
  if s.teacher_id <> auth.uid() then
    select coalesce(nullif(trim(full_name), ''), 'طالب') into nm from profiles where id = auth.uid();
    insert into live_participants (session_id, student_id, name) values (s.id, auth.uid(), left(nm, 60))
    on conflict do nothing;
  end if;
  return json_build_object('id', s.id, 'title', s.title);
end $$;

-- ---------- تسجيل إجابة (النقاط تُحسب في الخادم) ----------
create or replace function public.live_answer(p_sid uuid, p_qi int, p_choice int)
returns json language plpgsql security definer set search_path = public as $$
declare s live_sessions; ph record; ok boolean; pts int; el double precision; blk double precision; w double precision; n int;
begin
  select * into s from live_sessions where id = p_sid;
  if not found then raise exception 'الجلسة غير موجودة'; end if;
  if not exists (select 1 from live_participants where session_id = p_sid and student_id = auth.uid()) then
    raise exception 'انضم إلى الامتحان أولاً';
  end if;
  if s.status <> 'running' or s.started_at is null then raise exception 'الامتحان غير جارٍ'; end if;
  n := jsonb_array_length(s.questions);
  blk := s.seconds + 5;
  el := extract(epoch from (now() - s.started_at));
  w := el - p_qi * blk;
  -- سماحية 1.5 ث لتأخر الشبكة
  if p_qi < 0 or p_qi >= n or w < 0 or w > s.seconds + 1.5 or (s.ended_at is not null and s.ended_at <= now()) then
    raise exception 'انتهى وقت هذا السؤال';
  end if;
  ok := (s.questions -> p_qi ->> 'answer')::int = p_choice;
  pts := case when ok then greatest(500, round(1000 - 500 * least(w, s.seconds) / s.seconds))::int else 0 end;
  insert into live_answers (session_id, student_id, qi, choice, correct, ms, points)
  values (p_sid, auth.uid(), p_qi, p_choice, ok, (least(w, s.seconds) * 1000)::int, pts)
  on conflict do nothing;
  if found then
    update live_participants set score = score + pts, correct = correct + (case when ok then 1 else 0 end)
     where session_id = p_sid and student_id = auth.uid();
  end if;
  return json_build_object('ok', true);
end $$;

-- ---------- حالة الجلسة (للطالب والأستاذ) ----------
create or replace function public.live_state(p_sid uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  s live_sessions; ph record; n int; is_owner boolean; me live_participants;
  q jsonb; res json; my_choice int; final json; rnk int; tot int;
begin
  select * into s from live_sessions where id = p_sid;
  if not found then raise exception 'الجلسة غير موجودة'; end if;
  is_owner := s.teacher_id = auth.uid() or public.is_admin();
  select * into me from live_participants where session_id = p_sid and student_id = auth.uid();
  if not is_owner and me.student_id is null then raise exception 'انضم إلى الامتحان أولاً'; end if;

  select * into ph from public.live_phase(s);
  n := jsonb_array_length(s.questions);
  -- إغلاق تلقائي عند انتهاء الوقت
  if ph.phase = 'ended' and s.status <> 'ended' then
    update live_sessions set status = 'ended', ended_at = coalesce(ended_at, now()) where id = p_sid;
  end if;

  if ph.phase in ('question', 'gap') then
    q := jsonb_build_object('q', s.questions -> ph.qi -> 'q', 'options', s.questions -> ph.qi -> 'options');
    select choice into my_choice from live_answers where session_id = p_sid and student_id = auth.uid() and qi = ph.qi;
  end if;

  if ph.phase = 'ended' then
    select count(*) into tot from live_participants where session_id = p_sid;
    if me.student_id is not null then
      select count(*) + 1 into rnk from live_participants where session_id = p_sid and score > me.score;
    end if;
    final := json_build_object(
      'rank', rnk, 'players', tot, 'score', me.score, 'correct', me.correct,
      'top', (select coalesce(json_agg(t order by t.score desc, t.joined_at), '[]'::json) from (select name, score, correct, joined_at from live_participants
               where session_id = p_sid order by score desc, joined_at limit 10) t),
      'review', (select coalesce(json_agg(json_build_object(
                    'q', e.v -> 'q', 'options', e.v -> 'options', 'answer', (e.v ->> 'answer')::int,
                    'explain', e.v -> 'explain',
                    'mine', (select a.choice from live_answers a where a.session_id = p_sid and a.student_id = auth.uid() and a.qi = e.i - 1),
                    'pct', (select round(100.0 * count(*) filter (where a.correct) / nullif(count(*), 0))
                              from live_answers a where a.session_id = p_sid and a.qi = e.i - 1))
                  order by e.i), '[]'::json)
                 from jsonb_array_elements(s.questions) with ordinality e(v, i)));
  end if;

  return json_build_object(
    'id', s.id, 'code', s.code, 'title', s.title, 'seconds', s.seconds, 'gap', 5, 'n', n,
    'phase', ph.phase, 'qi', ph.qi, 'within', ph.within, 'now', now(), 'started_at', s.started_at,
    'players', (select count(*) from live_participants where session_id = p_sid),
    'answered', case when ph.phase in ('question', 'gap') then
                  (select count(*) from live_answers where session_id = p_sid and qi = ph.qi) else 0 end,
    'question', q, 'my_choice', my_choice, 'my_score', me.score,
    'final', final);
end $$;

revoke all on function public.live_create(text, jsonb, int) from public, anon;
revoke all on function public.live_control(uuid, text) from public, anon;
revoke all on function public.live_join(text) from public, anon;
revoke all on function public.live_answer(uuid, int, int) from public, anon;
revoke all on function public.live_state(uuid) from public, anon;
grant execute on function public.live_create(text, jsonb, int) to authenticated;
grant execute on function public.live_control(uuid, text) to authenticated;
grant execute on function public.live_join(text) to authenticated;
grant execute on function public.live_answer(uuid, int, int) to authenticated;
grant execute on function public.live_state(uuid) to authenticated;

select 'migration_v8 (Quiz Live) ✓' as result;
