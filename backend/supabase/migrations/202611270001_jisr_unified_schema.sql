-- JISR Unified Platform — Schema, RLS, Indexes, and Atomic PL/pgSQL RPCs
-- Safe for BOTH a fresh Supabase database AND an existing database containing legacy JISR Frontend tables.
-- Strictly non-destructive: never drops tables or deletes existing user data.
-- All database access passes exclusively through the Express backend using service_role.

begin;

create table if not exists public.jisr_schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
);

create table if not exists public.jisr_specializations (
  id text primary key check (id ~ '^[a-z0-9_]{2,64}$'),
  name_ar text not null check (length(name_ar) between 2 and 140),
  name_en text not null check (length(name_en) between 2 and 140),
  description text not null check (length(description) between 5 and 1000),
  icon text not null default 'code' check (icon in ('code', 'layout', 'cpu', 'database', 'shield', 'layers')),
  task_format text not null check (task_format in ('code', 'design_spec', 'ai_architecture')),
  system_prompt text not null check (length(system_prompt) between 20 and 8000),
  rubric_criteria text not null check (length(rubric_criteria) between 20 and 4000),
  is_active boolean not null default true,
  sort_order smallint not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists jisr_specializations_active_order_idx
  on public.jisr_specializations (is_active, sort_order, created_at);

create table if not exists public.jisr_tasks_bank (
  id text primary key,
  specialization_id text not null references public.jisr_specializations(id) on delete cascade,
  topic_tag text not null check (length(topic_tag) between 2 and 120),
  title text not null check (length(title) between 5 and 240),
  description text not null check (length(description) between 10 and 3000),
  requirements jsonb not null default '[]' check (jsonb_typeof(requirements) = 'array'),
  starter_code text not null default '',
  difficulty text not null check (difficulty in ('Junior', 'Mid-Junior')),
  is_fallback boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists jisr_tasks_bank_spec_idx
  on public.jisr_tasks_bank (specialization_id, is_fallback);

-- Users (create if fresh; upgrade role CHECK constraint safely if legacy table exists)
create table if not exists public.jisr_users (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  email text not null unique check (email = lower(email)),
  password text not null,
  role text not null check (role in ('graduate', 'company', 'admin')),
  created_at timestamptz not null default now()
);

do $$
declare c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.jisr_users'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.jisr_users drop constraint if exists %I', c.conname);
  end loop;
  alter table public.jisr_users
    add constraint jisr_users_role_unified_check
    check (role in ('graduate', 'company', 'admin'));
end $$;

-- Profiles (create if fresh; add specializations jsonb if upgrading legacy table)
create table if not exists public.jisr_profiles (
  user_id uuid primary key references public.jisr_users(id) on delete cascade,
  major text not null default '',
  city text not null default '',
  bio text not null default '',
  specializations jsonb not null default '[]' check (jsonb_typeof(specializations) = 'array'),
  visible boolean not null default false,
  company text not null default ''
);

alter table public.jisr_profiles
  add column if not exists specializations jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.jisr_profiles'::regclass
      and conname = 'jisr_profiles_specializations_array_check'
  ) then
    alter table public.jisr_profiles
      add constraint jisr_profiles_specializations_array_check
      check (jsonb_typeof(specializations) = 'array');
  end if;
end $$;

-- Sessions
create table if not exists public.jisr_sessions (
  token text primary key,
  user_id uuid not null references public.jisr_users(id) on delete cascade,
  expires bigint not null
);

create index if not exists jisr_sessions_expiry_idx on public.jisr_sessions (expires);
create index if not exists jisr_sessions_user_idx on public.jisr_sessions (user_id);

-- Practical Attempts (create if fresh; safely relax legacy MCQ constraints and add practical columns if upgrading)
create table if not exists public.jisr_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.jisr_users(id) on delete cascade,
  specialization_id text references public.jisr_specializations(id),
  task_payload jsonb not null default '{}'::jsonb,
  topic_tag text not null default '',
  source text not null,
  status text not null default 'in_progress',

  -- Server-enforced lifecycle timestamps
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  defense_started_at timestamptz,
  defense_submitted_at timestamptz,
  created_at timestamptz not null default now(),

  -- Practical solution & integrity telemetry
  submitted_solution text not null default '',
  paste_attempts_blocked integer not null default 0,
  tab_switches_count integer not null default 0,
  integrity_level text not null default 'عالية',

  -- 60-second Code Defense & AI Rubric evaluation
  defense_question text,
  targeted_logic_hint text,
  defense_answer text,
  defense_time_used_sec integer,
  skill_score integer,
  strengths jsonb not null default '[]'::jsonb,
  gaps jsonb not null default '[]'::jsonb,
  code_review_notes text,
  defense_assessment text,
  remedial_plan jsonb,
  remedial_days integer not null default 0,
  locked_until timestamptz,
  evaluation_duration_sec integer,

  -- Company executive fit summary (cached)
  ai_fit_summary text,
  recommended_interview_focus text
);

-- Non-destructive legacy jisr_attempts upgrade: relax legacy MCQ NOT NULL & CHECK constraints, add unified columns
do $$
declare c record;
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'jisr_attempts' and column_name = 'domain'
  ) then
    alter table public.jisr_attempts alter column domain drop not null;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'jisr_attempts' and column_name = 'questions'
  ) then
    alter table public.jisr_attempts alter column questions drop not null;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'jisr_attempts' and column_name = 'answers'
  ) then
    alter table public.jisr_attempts alter column answers drop not null;
  end if;

  -- Drop legacy MCQ CHECK constraints (e.g. jsonb_array_length(questions)=10, status in ('active','submitted'), source in ('ai','bank'))
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.jisr_attempts'::regclass
      and contype = 'c'
  loop
    execute format('alter table public.jisr_attempts drop constraint if exists %I', c.conname);
  end loop;
end $$;

alter table public.jisr_attempts
  add column if not exists specialization_id text references public.jisr_specializations(id),
  add column if not exists task_payload jsonb not null default '{}'::jsonb,
  add column if not exists topic_tag text not null default '',
  add column if not exists started_at timestamptz not null default now(),
  add column if not exists defense_started_at timestamptz,
  add column if not exists defense_submitted_at timestamptz,
  add column if not exists submitted_solution text not null default '',
  add column if not exists paste_attempts_blocked integer not null default 0,
  add column if not exists tab_switches_count integer not null default 0,
  add column if not exists integrity_level text not null default 'عالية',
  add column if not exists defense_question text,
  add column if not exists targeted_logic_hint text,
  add column if not exists defense_answer text,
  add column if not exists defense_time_used_sec integer,
  add column if not exists skill_score integer,
  add column if not exists strengths jsonb not null default '[]'::jsonb,
  add column if not exists gaps jsonb not null default '[]'::jsonb,
  add column if not exists code_review_notes text,
  add column if not exists defense_assessment text,
  add column if not exists remedial_plan jsonb,
  add column if not exists remedial_days integer not null default 0,
  add column if not exists locked_until timestamptz,
  add column if not exists evaluation_duration_sec integer,
  add column if not exists ai_fit_summary text,
  add column if not exists recommended_interview_focus text;

-- Enforce unified practical constraints on all new/updated rows via NOT VALID (preserves any legacy MCQ rows untouched)
alter table public.jisr_attempts
  add constraint jisr_attempts_unified_source_check
    check (source in ('ai', 'fallback')) not valid,
  add constraint jisr_attempts_unified_status_check
    check (status in ('in_progress', 'awaiting_defense', 'passed', 'failed')) not valid,
  add constraint jisr_attempts_unified_spec_check
    check (specialization_id is not null) not valid,
  add constraint jisr_attempts_unified_payload_check
    check (jsonb_typeof(task_payload) = 'object') not valid,
  add constraint jisr_attempts_unified_telemetry_check
    check (paste_attempts_blocked >= 0 and tab_switches_count >= 0 and integrity_level in ('عالية', 'متوسطة', 'تتطلب مراجعة')) not valid,
  add constraint jisr_attempts_unified_score_state_check
    check (
      (status in ('in_progress', 'awaiting_defense') and skill_score is null)
      or (status = 'passed' and skill_score is not null and skill_score between 70 and 100 and locked_until is null)
      or (status = 'failed' and skill_score is not null and skill_score between 0 and 69)
    ) not valid,
  add constraint jisr_attempts_unified_arrays_check
    check (
      jsonb_typeof(strengths) = 'array'
      and jsonb_typeof(gaps) = 'array'
      and (remedial_plan is null or jsonb_typeof(remedial_plan) = 'array')
      and remedial_days between 0 and 14
      and (defense_time_used_sec is null or defense_time_used_sec >= 0)
      and (evaluation_duration_sec is null or evaluation_duration_sec >= 0)
    ) not valid;

-- Recreate partial unique and lookup indexes safely for practical attempts
drop index if exists public.jisr_active_attempt_idx;
create unique index jisr_active_attempt_idx
  on public.jisr_attempts (user_id, specialization_id)
  where status in ('in_progress', 'awaiting_defense') and specialization_id is not null;

create index if not exists jisr_attempts_user_idx
  on public.jisr_attempts (user_id, created_at desc);

create index if not exists jisr_attempts_user_spec_idx
  on public.jisr_attempts (user_id, specialization_id, created_at desc);

drop index if exists public.jisr_qualified_idx;
create index jisr_qualified_idx
  on public.jisr_attempts (specialization_id, skill_score desc, user_id)
  where status = 'passed' and skill_score >= 70;

-- Opportunities (create if fresh; safely upgrade legacy domain column if upgrading)
create table if not exists public.jisr_opportunities (
  id text primary key,
  company_id uuid references public.jisr_users(id) on delete cascade,
  title text not null check (length(title) between 2 and 120),
  company text not null check (length(company) between 1 and 120),
  company_en text not null default '',
  logo text not null default '',
  color text not null default 'blue',
  specialization_id text references public.jisr_specializations(id),
  type text not null check (type in ('تدريب تعاوني', 'مشروع عملي', 'تدريب مهني', 'وظيفة مبتدئة')),
  location text not null,
  mode text not null check (mode in ('حضوري', 'هجين', 'عن بُعد')),
  duration text not null,
  description text not null,
  requirements jsonb not null default '[]' check (jsonb_typeof(requirements) = 'array'),
  tags jsonb not null default '[]' check (jsonb_typeof(tags) = 'array'),
  demo boolean not null default false,
  created_at timestamptz not null default now(),
  check ((demo and company_id is null) or (not demo and company_id is not null))
);

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'jisr_opportunities' and column_name = 'domain'
  ) then
    alter table public.jisr_opportunities alter column domain drop not null;
  end if;
end $$;

alter table public.jisr_opportunities
  add column if not exists specialization_id text references public.jisr_specializations(id);

create index if not exists jisr_opportunities_company_idx on public.jisr_opportunities (company_id);
create index if not exists jisr_opportunities_spec_idx on public.jisr_opportunities (specialization_id);

-- Bookmarks
create table if not exists public.jisr_bookmarks (
  user_id uuid not null references public.jisr_users(id) on delete cascade,
  opportunity_id text not null references public.jisr_opportunities(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, opportunity_id)
);

alter table public.jisr_bookmarks
  add column if not exists created_at timestamptz not null default now();

-- Applications
create table if not exists public.jisr_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.jisr_users(id) on delete cascade,
  opportunity_id text not null references public.jisr_opportunities(id) on delete cascade,
  note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'shortlisted', 'accepted', 'rejected', 'demo')),
  created_at timestamptz not null default now(),
  unique (user_id, opportunity_id)
);

create index if not exists jisr_applications_opportunity_idx on public.jisr_applications (opportunity_id);

-- Shortlists (create if fresh; safely add specialization_id and relax legacy domain PK if upgrading)
create table if not exists public.jisr_shortlists (
  company_id uuid not null references public.jisr_users(id) on delete cascade,
  graduate_id uuid not null references public.jisr_users(id) on delete cascade,
  specialization_id text not null references public.jisr_specializations(id),
  created_at timestamptz not null default now(),
  primary key (company_id, graduate_id, specialization_id)
);

do $$
declare pk_name text;
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'jisr_shortlists' and column_name = 'domain'
  ) then
    select conname into pk_name
    from pg_constraint
    where conrelid = 'public.jisr_shortlists'::regclass and contype = 'p';

    if pk_name is not null and exists (
      select 1 from pg_constraint
      where conrelid = 'public.jisr_shortlists'::regclass
        and conname = pk_name
        and pg_get_constraintdef(oid) ilike '%domain%'
    ) then
      execute format('alter table public.jisr_shortlists drop constraint %I', pk_name);
    end if;

    alter table public.jisr_shortlists alter column domain drop not null;
    alter table public.jisr_shortlists
      add column if not exists specialization_id text references public.jisr_specializations(id);
  end if;
end $$;

create unique index if not exists jisr_shortlists_unique_spec_idx
  on public.jisr_shortlists (company_id, graduate_id, specialization_id)
  where specialization_id is not null;

create index if not exists jisr_shortlists_graduate_idx on public.jisr_shortlists (graduate_id);

-- Strict RLS: zero direct browser access for anon or authenticated roles.
do $$
declare item text;
begin
  foreach item in array array[
    'jisr_schema_migrations',
    'jisr_specializations',
    'jisr_tasks_bank',
    'jisr_users',
    'jisr_profiles',
    'jisr_sessions',
    'jisr_attempts',
    'jisr_opportunities',
    'jisr_bookmarks',
    'jisr_applications',
    'jisr_shortlists'
  ] loop
    execute format('alter table public.%I enable row level security', item);
    execute format('revoke all on table public.%I from public, anon, authenticated', item);
    execute format('grant select, insert, update, delete on table public.%I to service_role', item);
  end loop;
end $$;

-- Drop legacy function signatures safely before recreating (prevents return-type / param-name conflicts)
drop function if exists public.jisr_register_account(uuid, text, text, text, text, text, text, jsonb, text);
drop function if exists public.jisr_update_profile(uuid, text, text, text, text, jsonb, boolean, text);
drop function if exists public.jisr_toggle_shortlist(uuid, uuid, text);
drop function if exists public.jisr_candidates(uuid, text, text, integer);

-- 1. Atomic Account Registration
create or replace function public.jisr_register_account(
  p_id uuid,
  p_name text,
  p_email text,
  p_password text,
  p_role text,
  p_major text,
  p_city text,
  p_specializations jsonb,
  p_company text
) returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if p_role not in ('graduate', 'company', 'admin')
     or (p_role = 'graduate' and (length(p_major) = 0 or jsonb_array_length(p_specializations) = 0))
     or (p_role = 'company' and length(p_company) = 0) then
    raise exception using errcode = 'PT400', message = 'بيانات الحساب غير مكتملة.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements_text(p_specializations) s
    where not exists (select 1 from jisr_specializations where id = s and is_active = true)
  ) then
    raise exception using errcode = 'PT400', message = 'أحد التخصصات المختارة غير صالح أو غير مفعّل.';
  end if;

  insert into jisr_users (id, name, email, password, role)
  values (p_id, p_name, lower(p_email), p_password, p_role);

  insert into jisr_profiles (user_id, major, city, specializations, company)
  values (p_id, p_major, p_city, p_specializations, p_company);
end $$;

-- 2. Atomic Profile Update
create or replace function public.jisr_update_profile(
  p_user_id uuid,
  p_name text,
  p_major text,
  p_city text,
  p_bio text,
  p_specializations jsonb,
  p_visible boolean,
  p_company text
) returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if exists (
    select 1
    from jsonb_array_elements_text(p_specializations) s
    where not exists (select 1 from jisr_specializations where id = s)
  ) then
    raise exception using errcode = 'PT400', message = 'تخصص غير صالح.';
  end if;

  update jisr_users set name = p_name where id = p_user_id;
  update jisr_profiles
  set major = p_major,
      city = p_city,
      bio = p_bio,
      specializations = p_specializations,
      visible = p_visible,
      company = p_company
  where user_id = p_user_id;
end $$;

-- 3. Atomic Open Practical Attempt (checks active resume + retake lock + concurrency advisory lock)
create or replace function public.jisr_open_attempt(
  p_user_id uuid,
  p_specialization_id text,
  p_task_payload jsonb,
  p_topic_tag text,
  p_source text,
  p_starter_code text default ''
) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  active_row jisr_attempts;
  latest_row jisr_attempts;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':attempt:' || p_specialization_id, 0));

  select * into active_row
  from jisr_attempts
  where user_id = p_user_id
    and specialization_id = p_specialization_id
    and status in ('in_progress', 'awaiting_defense')
  limit 1;

  if found then
    return jsonb_build_object('attempt', to_jsonb(active_row), 'resumed', true);
  end if;

  if not exists (
    select 1
    from jisr_users u
    join jisr_specializations s on s.id = p_specialization_id
    where u.id = p_user_id and u.role = 'graduate' and s.is_active = true
  ) then
    raise exception using errcode = 'PT403', message = 'التخصص غير مفعّل أو الحساب غير مخوّل لبدء التقييم.';
  end if;

  select * into latest_row
  from jisr_attempts
  where user_id = p_user_id
    and specialization_id = p_specialization_id
  order by created_at desc
  limit 1;

  if found and latest_row.status = 'failed' and latest_row.locked_until is not null and latest_row.locked_until > now() then
    raise exception using errcode = 'PT423', message = 'إعادة الاختبار مقفلة مؤقتاً حتى انتهاء فترة المسار العلاجي.';
  end if;

  insert into jisr_attempts (
    user_id,
    specialization_id,
    task_payload,
    topic_tag,
    source,
    status,
    submitted_solution,
    started_at
  ) values (
    p_user_id,
    p_specialization_id,
    p_task_payload,
    p_topic_tag,
    p_source,
    'in_progress',
    coalesce(p_starter_code, ''),
    now()
  )
  returning * into active_row;

  return jsonb_build_object('attempt', to_jsonb(active_row), 'resumed', false);
end $$;

-- 4. Atomic Transition: Practical Solution -> 60s Code Defense
create or replace function public.jisr_start_defense(
  p_user_id uuid,
  p_attempt_id uuid,
  p_solution text,
  p_paste_attempts integer,
  p_tab_switches integer,
  p_integrity_level text,
  p_defense_question text,
  p_targeted_hint text
) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  attempt_row jisr_attempts;
begin
  select * into attempt_row
  from jisr_attempts
  where id = p_attempt_id and user_id = p_user_id
  for update;

  if not found then
    raise exception using errcode = 'PT404', message = 'التقييم غير موجود.';
  end if;

  if attempt_row.status = 'awaiting_defense' then
    return to_jsonb(attempt_row);
  end if;

  if attempt_row.status <> 'in_progress' then
    raise exception using errcode = 'PT409', message = 'تم تسليم هذا التقييم مسبقاً.';
  end if;

  update jisr_attempts
  set submitted_solution = p_solution,
      paste_attempts_blocked = greatest(0, p_paste_attempts),
      tab_switches_count = greatest(0, p_tab_switches),
      integrity_level = p_integrity_level,
      defense_question = p_defense_question,
      targeted_logic_hint = p_targeted_hint,
      submitted_at = now(),
      defense_started_at = now(),
      status = 'awaiting_defense'
  where id = attempt_row.id
  returning * into attempt_row;

  return to_jsonb(attempt_row);
end $$;

-- 5. Atomic Completion: 60s Defense Answer + Rubric Evaluation + Retake Lock
create or replace function public.jisr_complete_attempt(
  p_user_id uuid,
  p_attempt_id uuid,
  p_defense_answer text,
  p_defense_time_used_sec integer,
  p_skill_score integer,
  p_status text,
  p_strengths jsonb,
  p_gaps jsonb,
  p_code_review_notes text,
  p_defense_assessment text,
  p_remedial_plan jsonb,
  p_remedial_days integer,
  p_locked_until timestamptz,
  p_evaluation_duration_sec integer
) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  attempt_row jisr_attempts;
begin
  select * into attempt_row
  from jisr_attempts
  where id = p_attempt_id and user_id = p_user_id
  for update;

  if not found then
    raise exception using errcode = 'PT404', message = 'التقييم غير موجود.';
  end if;

  if attempt_row.status in ('passed', 'failed') then
    return to_jsonb(attempt_row);
  end if;

  if attempt_row.status <> 'awaiting_defense' then
    raise exception using errcode = 'PT409', message = 'يجب تسليم الحل العملي وتوليد سؤال الدفاع أولاً.';
  end if;

  update jisr_attempts
  set defense_answer = p_defense_answer,
      defense_time_used_sec = greatest(0, p_defense_time_used_sec),
      defense_submitted_at = now(),
      skill_score = p_skill_score,
      status = p_status,
      strengths = p_strengths,
      gaps = p_gaps,
      code_review_notes = p_code_review_notes,
      defense_assessment = p_defense_assessment,
      remedial_plan = case when p_status = 'passed' then null else p_remedial_plan end,
      remedial_days = case when p_status = 'passed' then 0 else p_remedial_days end,
      locked_until = case when p_status = 'passed' then null else p_locked_until end,
      evaluation_duration_sec = greatest(0, coalesce(p_evaluation_duration_sec, 1))
  where id = attempt_row.id
  returning * into attempt_row;

  return to_jsonb(attempt_row);
end $$;

-- 6. Atomic Bookmark Toggle
create or replace function public.jisr_toggle_bookmark(
  p_user_id uuid,
  p_opportunity_id text
) returns boolean
language plpgsql
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':bookmark:' || p_opportunity_id, 0));

  if not exists (select 1 from jisr_opportunities where id = p_opportunity_id) then
    raise exception using errcode = 'PT404', message = 'الفرصة غير موجودة.';
  end if;

  delete from jisr_bookmarks
  where user_id = p_user_id and opportunity_id = p_opportunity_id;

  if found then
    return false;
  end if;

  insert into jisr_bookmarks (user_id, opportunity_id)
  values (p_user_id, p_opportunity_id);
  return true;
end $$;

-- 7. Atomic Application (strictly enforces passed practical attempt >= 70 on specialization)
create or replace function public.jisr_apply(
  p_user_id uuid,
  p_opportunity_id text,
  p_note text
) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  opportunity_row jisr_opportunities;
  application_row jisr_applications;
begin
  select * into opportunity_row
  from jisr_opportunities
  where id = p_opportunity_id;

  if not found then
    raise exception using errcode = 'PT404', message = 'الفرصة غير موجودة.';
  end if;

  if not exists (
    select 1
    from jisr_attempts
    where user_id = p_user_id
      and specialization_id = opportunity_row.specialization_id
      and status = 'passed'
      and skill_score >= 70
  ) then
    raise exception using errcode = 'PT403', message = 'اجتز الاختبار العملي لهذا التخصص بدرجة 70 فأعلى قبل التقديم.';
  end if;

  insert into jisr_applications (user_id, opportunity_id, note, status)
  values (
    p_user_id,
    p_opportunity_id,
    p_note,
    case when opportunity_row.demo then 'demo' else 'pending' end
  )
  returning * into application_row;

  return jsonb_build_object('id', application_row.id, 'demo', opportunity_row.demo);
end $$;

-- 8. Atomic Shortlist Toggle
create or replace function public.jisr_toggle_shortlist(
  p_company_id uuid,
  p_graduate_id uuid,
  p_specialization_id text
) returns boolean
language plpgsql
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(
    hashtextextended(p_company_id::text || ':shortlist:' || p_graduate_id::text || ':' || p_specialization_id, 0)
  );

  if not exists (
    select 1
    from jisr_attempts a
    join jisr_profiles p on p.user_id = a.user_id
    join jisr_users u on u.id = p.user_id
    where a.user_id = p_graduate_id
      and a.specialization_id = p_specialization_id
      and a.status = 'passed'
      and a.skill_score >= 70
      and p.visible = true
      and u.role = 'graduate'
  ) then
    raise exception using errcode = 'PT404', message = 'المرشح غير متاح أو غير مؤهل.';
  end if;

  delete from jisr_shortlists
  where company_id = p_company_id
    and graduate_id = p_graduate_id
    and specialization_id = p_specialization_id;

  if found then
    return false;
  end if;

  insert into jisr_shortlists (company_id, graduate_id, specialization_id)
  values (p_company_id, p_graduate_id, p_specialization_id);
  return true;
end $$;

-- 9. Qualified Candidates Query (best passing practical attempt per visible graduate, never exposes email)
create or replace function public.jisr_candidates(
  p_company_id uuid,
  p_specialization_id text default '',
  p_q text default '',
  p_min integer default 70
) returns table (
  id uuid,
  name text,
  major text,
  city text,
  bio text,
  specialization_id text,
  attempt_id uuid,
  skill_score integer,
  integrity_level text,
  paste_attempts_blocked integer,
  tab_switches_count integer,
  task_title text,
  topic_tag text,
  strengths jsonb,
  gaps jsonb,
  ai_fit_summary text,
  recommended_interview_focus text,
  assessed_at timestamptz,
  shortlisted boolean
)
language sql
stable
set search_path = public, pg_temp
as $$
  with ranked as (
    select
      a.*,
      row_number() over (
        partition by a.user_id, a.specialization_id
        order by a.skill_score desc, a.defense_submitted_at desc nulls last, a.created_at desc, a.id
      ) as rank
    from jisr_attempts a
    where a.status = 'passed'
      and a.skill_score >= greatest(70, least(100, p_min))
      and a.specialization_id is not null
  )
  select
    u.id,
    u.name,
    p.major,
    p.city,
    p.bio,
    a.specialization_id,
    a.id as attempt_id,
    a.skill_score,
    a.integrity_level,
    a.paste_attempts_blocked,
    a.tab_switches_count,
    coalesce(a.task_payload->>'title', '') as task_title,
    a.topic_tag,
    a.strengths,
    a.gaps,
    a.ai_fit_summary,
    a.recommended_interview_focus,
    coalesce(a.defense_submitted_at, a.submitted_at, a.created_at) as assessed_at,
    exists (
      select 1
      from jisr_shortlists s
      where s.company_id = p_company_id
        and s.graduate_id = u.id
        and s.specialization_id = a.specialization_id
    ) as shortlisted
  from ranked a
  join jisr_users u on u.id = a.user_id
  join jisr_profiles p on p.user_id = u.id
  where a.rank = 1
    and u.role = 'graduate'
    and p.visible = true
    and (p_specialization_id = '' or a.specialization_id = p_specialization_id)
    and (
      p_q = ''
      or strpos(
        lower(u.name || ' ' || p.major || ' ' || p.city || ' ' || coalesce(a.task_payload->>'title', '')),
        lower(p_q)
      ) > 0
    )
  order by a.skill_score desc, u.name;
$$;

-- 10. Atomic Application Status Update (owner company only, non-demo only)
create or replace function public.jisr_update_application(
  p_company_id uuid,
  p_application_id uuid,
  p_status text
) returns boolean
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if p_status not in ('pending', 'shortlisted', 'accepted', 'rejected') then
    raise exception using errcode = 'PT400', message = 'حالة غير صالحة.';
  end if;

  update jisr_applications a
  set status = p_status
  from jisr_opportunities o
  where a.id = p_application_id
    and o.id = a.opportunity_id
    and o.company_id = p_company_id
    and not o.demo;

  return found;
end $$;

-- Lock down execute privileges on all application functions
do $$
declare fn record;
begin
  for fn in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'jisr_register_account',
        'jisr_update_profile',
        'jisr_open_attempt',
        'jisr_start_defense',
        'jisr_complete_attempt',
        'jisr_toggle_bookmark',
        'jisr_apply',
        'jisr_toggle_shortlist',
        'jisr_candidates',
        'jisr_update_application'
      )
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn.signature);
    execute format('grant execute on function %s to service_role', fn.signature);
  end loop;
end $$;

insert into public.jisr_schema_migrations (version)
values ('202611270001')
on conflict do nothing;

notify pgrst, 'reload schema';

commit;
