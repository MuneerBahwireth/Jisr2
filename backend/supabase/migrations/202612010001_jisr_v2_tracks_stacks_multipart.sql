-- Jisr v2.0 Non-Breaking Architectural Upgrade:
-- 1. Two-tier hierarchical catalog: jisr_tracks -> jisr_tech_stacks
-- 2. Multi-part assessment + 10-question MCQ gateway columns on jisr_attempts & jisr_tasks_bank
-- 3. Profile track & stack selections on jisr_profiles
-- Safe to run repeatedly (fully idempotent; preserves all existing rows and legacy endpoints).

begin;

-- 1. Parent Tracks table
create table if not exists public.jisr_tracks (
  id text primary key,
  name_ar text not null,
  name_en text not null,
  description text not null default '',
  icon text not null default 'Code2',
  color text not null default 'blue',
  is_active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Child Tech Stacks table
create table if not exists public.jisr_tech_stacks (
  id text primary key,
  track_id text not null references public.jisr_tracks(id) on delete cascade,
  legacy_specialization_id text not null default 'web',
  name_ar text not null,
  name_en text not null,
  description text not null default '',
  language_mode text not null default 'javascript'
    check (language_mode in ('php', 'javascript', 'typescript', 'python', 'sql', 'design', 'marketing')),
  task_format text not null default 'code'
    check (task_format in ('code', 'data_analysis', 'design_spec', 'marketing_strategy', 'ai_architecture')),
  icon text not null default 'Code2',
  color text not null default 'blue',
  is_active boolean not null default true,
  sort_order integer not null default 100,
  system_prompt text not null,
  rubric_weights jsonb not null default '{"mcq":20,"debugging":25,"implementation":40,"defense":15}'::jsonb,
  rubric_criteria text not null,
  competency_pool jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_jisr_tech_stacks_track_active
  on public.jisr_tech_stacks(track_id, is_active, sort_order);

-- 3. Extend jisr_profiles non-destructively
alter table public.jisr_profiles
  add column if not exists selected_track_id text,
  add column if not exists selected_stack_ids jsonb not null default '[]'::jsonb;

-- 4. Extend jisr_tasks_bank non-destructively
alter table public.jisr_tasks_bank
  add column if not exists stack_id text,
  add column if not exists competency_tags jsonb not null default '[]'::jsonb,
  add column if not exists part1_debugging jsonb,
  add column if not exists part2_implementation jsonb,
  add column if not exists mcq_questions jsonb;

create index if not exists idx_jisr_tasks_bank_stack
  on public.jisr_tasks_bank(stack_id);

-- 5. Extend jisr_attempts non-destructively for 4-stage v2 assessment
alter table public.jisr_attempts
  add column if not exists track_id text,
  add column if not exists stack_id text,
  add column if not exists competency_tags jsonb not null default '[]'::jsonb,
  add column if not exists mcq_questions_json jsonb,
  add column if not exists mcq_answers_json jsonb,
  add column if not exists mcq_correct_count integer,
  add column if not exists mcq_score integer,
  add column if not exists part1_submitted_code text not null default '',
  add column if not exists part1_explanation text not null default '',
  add column if not exists part2_submitted_code text not null default '',
  add column if not exists targeted_part_for_defense text,
  add column if not exists scores_breakdown jsonb;

-- Allow 'mcq_in_progress' status alongside legacy statuses
do $$
declare
  c_name text;
begin
  select conname into c_name
  from pg_constraint
  where conrelid = 'public.jisr_attempts'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%awaiting_defense%';

  if c_name is not null then
    execute format('alter table public.jisr_attempts drop constraint %I', c_name);
  end if;

  alter table public.jisr_attempts
    add constraint jisr_attempts_status_v2_check
    check (status in ('mcq_in_progress', 'in_progress', 'awaiting_defense', 'passed', 'failed'));
exception
  when duplicate_object then null;
end $$;

create index if not exists idx_jisr_attempts_user_stack
  on public.jisr_attempts(user_id, stack_id, created_at desc);

create index if not exists idx_jisr_attempts_qualified_stack
  on public.jisr_attempts(track_id, stack_id, skill_score desc)
  where status = 'passed' and skill_score >= 70;

-- 6. Strict RLS (server service_role only, matching v1 security posture)
alter table public.jisr_tracks enable row level security;
alter table public.jisr_tech_stacks enable row level security;
revoke all on table public.jisr_tracks from anon, authenticated;
revoke all on table public.jisr_tech_stacks from anon, authenticated;

-- 7. Seed default Tracks (idempotent)
insert into public.jisr_tracks (id, name_ar, name_en, description, icon, color, is_active, sort_order)
values
  ('track_frontend', 'تطوير الواجهات الأمامية', 'Frontend Engineering', 'بناء واجهات تفاعلية حديثة عالية الأداء وإدارة الحالة والوصولية.', 'Code2', 'blue', true, 1),
  ('track_backend', 'تطوير الخلفية وواجهات API', 'Backend & API Engineering', 'تصميم خوادم آمنة وقواعد بيانات واستعلامات عالية الكفاءة ومعالجة الأخطاء.', 'database', 'green', true, 2),
  ('track_data_ai', 'البيانات والذكاء الاصطناعي', 'Data & AI Engineering', 'تنظيف البيانات وبناء مسارات التحليل البرمجي ودمج نماذج الذكاء الاصطناعي.', 'ChartNoAxesCombined', 'purple', true, 3),
  ('track_ui_ux', 'تصميم المنتجات وتجربة المستخدم', 'Product Design & UI/UX', 'هندسة التدفقات التفاعلية ونظم التصميم وإتاحة الوصول وتجربة المستخدم العربية.', 'PenTool', 'orange', true, 4)
on conflict (id) do nothing;

-- 8. Seed initial Tech Stacks (idempotent)
insert into public.jisr_tech_stacks
  (id, track_id, legacy_specialization_id, name_ar, name_en, description, language_mode, task_format, icon, color, is_active, sort_order, system_prompt, rubric_criteria, competency_pool)
values
  (
    'stack_react', 'track_frontend', 'web',
    'React (تطوير الواجهات)', 'React / Modern JS',
    'مكوّنات React الحديثة، Hooks، إدارة الحالة الحتمية، النماذج التفاعلية، ومنع التسربات والأخطاء.',
    'javascript', 'code', 'Code2', 'blue', true, 1,
    'أنت مهندس واجهات أمامية أول (Staff React Engineer) ومقيّم معتمد في منصة «جِسر». تقيس الكفاءة العملية الحقيقية في React وJavaScript/JSX الحديثة.',
    'التشخيص والإصلاح (25%)، البناء العملي (40%)، الدفاع الفوري (15%)، والأسئلة التطبيقية (20%).',
    '[{"id":"react_hooks_stale","title_ar":"إدارة الحالة والخطافات (Hooks & Stale Closures)","tag":"react_hooks_state"},{"id":"react_forms_validation","title_ar":"النماذج التفاعلية والتحقق المتقدم","tag":"react_forms_validation"},{"id":"react_async_race","title_ar":"الطلبات غير المتزامنة ومنع سباق الحالة","tag":"react_async_fetch"},{"id":"react_tables_perf","title_ar":"الجداول والترتيب والأداء","tag":"react_tables_perf"},{"id":"react_reducer_undo","title_ar":"مخفضات الحالة والتحديثات النقية","tag":"react_reducer_state"}]'::jsonb
  ),
  (
    'stack_laravel', 'track_backend', 'web',
    'Laravel / PHP (تطوير الخلفية)', 'Laravel / PHP',
    'بناء واجهات API آمنة بـ Laravel وPHP 8، Eloquent، التحقق من الطلبات، Middleware، ومعالجة N+1.',
    'php', 'code', 'database', 'green', true, 2,
    'أنت مهندس خلفية أول (Senior Laravel / PHP Architect) ومقيّم معتمد في منصة «جِسر». تقيس الكفاءة العملية الحقيقية في PHP 8 وLaravel.',
    'التشخيص والإصلاح (25%)، البناء العملي (40%)، الدفاع الفوري (15%)، والأسئلة التطبيقية (20%).',
    '[{"id":"laravel_eloquent_n1","title_ar":"استعلامات Eloquent ومنع N+1","tag":"laravel_eloquent_n1"},{"id":"laravel_middleware_auth","title_ar":"بناء Middleware والتحكم بالصلاحيات","tag":"laravel_middleware_auth"},{"id":"laravel_validation_req","title_ar":"التحقق من الطلبات وحماية Mass Assignment","tag":"laravel_validation_security"},{"id":"laravel_transactions","title_ar":"معاملات قاعدة البيانات ومنع التضارب","tag":"laravel_db_transactions"},{"id":"laravel_api_resources","title_ar":"تصميم API Resources والاستجابات المعيارية","tag":"laravel_api_resources"}]'::jsonb
  ),
  (
    'stack_nodejs', 'track_backend', 'web',
    'Node.js / Express (تطوير الخلفية)', 'Node.js / Express',
    'خوادم Express 5، البرمجة غير المتزامنة Async/Await، معالجة الأخطاء، Rate Limiting، وأمن APIs.',
    'javascript', 'code', 'layers', 'green', true, 3,
    'أنت مهندس نظم خلفية أول (Staff Node.js / Express Engineer) ومقيّم معتمد في منصة «جِسر». تقيس الكفاءة العملية في Node.js وExpress.',
    'التشخيص والإصلاح (25%)، البناء العملي (40%)، الدفاع الفوري (15%)، والأسئلة التطبيقية (20%).',
    '[{"id":"node_async_errors","title_ar":"معالجة الأخطاء غير المتزامنة في Express","tag":"node_async_errors"},{"id":"node_rate_limit","title_ar":"تحديد معدل الطلبات والحماية","tag":"node_rate_limiting"},{"id":"node_idempotency","title_ar":"ضمان عدم التكرار والعمليات الآمنة","tag":"node_idempotency"},{"id":"node_validation_sanitize","title_ar":"التحقق من المدخلات وتصفية البيانات","tag":"node_input_validation"},{"id":"node_streams_perf","title_ar":"الترقيم والأداء","tag":"node_pagination_perf"}]'::jsonb
  ),
  (
    'stack_python_data', 'track_data_ai', 'data',
    'Python (البيانات والخلفية)', 'Python / Data & APIs',
    'تنظيف وتحويل البيانات بـ Python، معالجة الاستثناءات، القواميس والتجميع الإحصائي، وواجهات FastAPI.',
    'python', 'code', 'ChartNoAxesCombined', 'purple', true, 4,
    'أنت مهندس بيانات وPython أول (Senior Python Data Engineer) ومقيّم معتمد في منصة «جِسر». تقيس الكفاءة العملية الحقيقية في Python 3.',
    'التشخيص والإصلاح (25%)، البناء العملي (40%)، الدفاع الفوري (15%)، والأسئلة التطبيقية (20%).',
    '[{"id":"py_cleaning_dedup","title_ar":"تنظيف السجلات وإزالة التكرار","tag":"python_data_cleaning"},{"id":"py_aggregation_kpi","title_ar":"التجميع الإحصائي وحساب المؤشرات","tag":"python_kpi_aggregation"},{"id":"py_mutable_bugs","title_ar":"أخطاء المراجع والمتغيرات الافتراضية","tag":"python_mutable_state"},{"id":"py_pipeline_validation","title_ar":"التحقق من مخططات البيانات ومعالجة الاستثناءات","tag":"python_schema_validation"},{"id":"py_time_series","title_ar":"تحليل الفترات الزمنية ومعدل الاحتفاظ","tag":"python_time_windows"}]'::jsonb
  ),
  (
    'stack_vue', 'track_frontend', 'web',
    'Vue.js (تطوير الواجهات)', 'Vue 3 / Composition API',
    'تطوير واجهات تفاعلية بـ Vue 3 وComposition API، إدارة التفاعلية، والنماذج.',
    'javascript', 'code', 'Code2', 'blue', true, 5,
    'أنت مهندس Vue 3 أول ومقيّم معتمد في منصة «جِسر». تقيّم إتقان Composition API والتفاعلية.',
    'التشخيص والإصلاح (25%)، البناء العملي (40%)، الدفاع الفوري (15%)، والأسئلة التطبيقية (20%).',
    '[{"id":"vue_reactivity","title_ar":"التفاعلية في Composition API","tag":"vue_reactivity"},{"id":"vue_computed_watch","title_ar":"الخصائص المحسوبة والمراقبات","tag":"vue_computed_watch"},{"id":"vue_forms","title_ar":"النماذج المخصصة والتحقق","tag":"vue_forms"},{"id":"vue_composables","title_ar":"تصميم Composables قابلة لإعادة الاستخدام","tag":"vue_composables"}]'::jsonb
  ),
  (
    'stack_ui_ux_systems', 'track_ui_ux', 'design',
    'UI/UX Systems (تصميم المنتجات)', 'UI/UX Design Systems',
    'هندسة تدفقات المستخدم العربية (RTL)، حالات الخطأ والاسترداد، نظم التصميم، وإتاحة الوصول WCAG.',
    'design', 'design_spec', 'PenTool', 'orange', true, 6,
    'أنت مدير تصميم منتجات أول ومقيّم معتمد في منصة «جِسر». تقيّم تدفقات المستخدم العربية وإتاحة الوصول.',
    'التشخيص والإصلاح (25%)، البناء العملي (40%)، الدفاع الفوري (15%)، والأسئلة التطبيقية (20%).',
    '[{"id":"ux_rtl_checkout","title_ar":"تدفقات الدفع العربية ومعالجة الأخطاء","tag":"ux_rtl_checkout"},{"id":"ux_onboarding","title_ar":"تجربة التسجيل الأولى وتقليل التعثر","tag":"ux_onboarding"},{"id":"ux_a11y_wcag","title_ar":"إتاحة الوصول والتباين ولوحة المفاتيح","tag":"ux_accessibility"},{"id":"ux_design_tokens","title_ar":"نظم التصميم والمكونات المتجاوبة","tag":"ux_design_systems"}]'::jsonb
  )
on conflict (id) do nothing;

-- Record migration version if table exists
insert into public.jisr_schema_migrations (version)
values ('202612010001')
on conflict (version) do nothing;

commit;
