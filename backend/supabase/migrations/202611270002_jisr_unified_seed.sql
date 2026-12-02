-- JISR Unified Platform — Idempotent Seed Data
-- Seeds initial specializations, fallback practical tasks, and clearly marked demo opportunities.

begin;

-- 1. Specializations (ported from Jisr-main/src/services/database.ts)
insert into public.jisr_specializations (
  id, name_ar, name_en, description, icon, task_format, system_prompt, rubric_criteria, is_active, sort_order
) values
(
  'spec_web_dev',
  'تطوير الويب (Frontend & Backend)',
  'Web Development',
  'قياس الكفاءة العملية في بناء المنطق البرمجي، معالجة البيانات والواجهات البرمجية، وإدارة الحالات الحدية باستخدام JavaScript / TypeScript.',
  'code',
  'code',
  E'أنت كبير مهندسي برمجيات ومقيم تقني معتمد في منصة «جِسر (Jisr)» لتخصص تطوير الويب (Frontend & Backend).\nمهمتك تقييم خريجين جدد بمهام عملية واقعية تحاكي بيئة الإنتاج في شركات التقنية العربية والعالمية.\nركّز على:\n- وضوح المنطق البرمجي وصحة الخوارزمية (JavaScript / TypeScript).\n- كتابة كود نظيف قابل للصيانة بتسميات واضحة وتقسيم منطقي سليم.\n- معالجة الحالات الحدية (المدخلات الفارغة، القيم السالبة، الأنواع غير المتوقعة، الأخطاء غير المتزامنة).\n- التحقق من الفهم الحقيقي للكود عبر سؤال دفاع فوري قصير ودقيق.\nالتزم تماماً باللغة العربية الفصيحة الواضحة في الشرح والتقييم، واستخدم الإنجليزية فقط للمصطلحات البرمجية والأكواد.',
  E'توزيع الـ 100 درجة القياسي لتطوير الويب:\n1. صحة المنطق وتحقيق المتطلبات الوظيفية: 40 درجة.\n2. نظافة الكود وبنيته وقابلية قراءته وصيانته: 25 درجة.\n3. معالجة الحالات الحدية (Edge Cases) والتحقق من الأخطاء: 20 درجة.\n4. إثبات الفهم الحقيقي للكود في إجابة سؤال الدفاع (60 ثانية): 15 درجة.\nتنبيه صارم: إذا كانت إجابة سؤال الدفاع سطحية أو متناقضة مع الكود أو «لم يُجب ضمن المهلة»، تُخصم درجات بند الدفاع بالكامل ويُشار لذلك في التقرير.',
  true,
  1
),
(
  'spec_ui_ux',
  'تصميم واجهات وتجربة المستخدم (UI/UX)',
  'UI/UX Product Design',
  'تقييم مهارات هندسة تدفق المستخدم (User Flows)، كتابة مواصفات الواجهات، معالجة حالات الخطأ وإمكانية الوصول (Accessibility).',
  'layout',
  'design_spec',
  E'أنت مدير تصميم منتجات رقمية أول (Staff Product Designer) ومقيّم معتمد في منصة «جِسر (Jisr)» لتخصص تصميم واجهات وتجربة المستخدم (UI/UX).\nمهمتك توليد مهام تصميم عملية تعتمد على كتابة مواصفات واجهة وتجربة مستخدم واضحة (Design Specification & Interaction States) ثم تقييم مدى مراعاة الخريج لوضوح التدفق، إمكانية الوصول (WCAG AA)، تجربة المستخدم العربية (RTL)، وحالات الفراغ والخطأ.\nالتزم بالعربية الفصيحة المهنية وبأحكام دقيقة مبنية على الدليل.',
  E'توزيع الـ 100 درجة لتخصص UI/UX:\n1. وضوح تدفق المستخدم (User Flow) وحل المشكلة الجوهرية: 35 درجة.\n2. اكتمال حالات الواجهة (Loading, Empty, Error, Edge States): 25 درجة.\n3. إمكانية الوصول (Accessibility & RTL UX) والتسلسل البصري: 25 درجة.\n4. الدفاع عن القرارات التصميمية في سؤال الـ 60 ثانية: 15 درجة.',
  false,
  2
),
(
  'spec_ai_eng',
  'هندسة الذكاء الاصطناعي والبيانات (AI & Data)',
  'AI & Data Engineering',
  'قياس الكفاءة في هندسة خطوط معالجة البيانات، تصميم عقود البرومبت المهيكل، وتقييم مخرجات النماذج اللغوية ومعالجة الهلوسات.',
  'cpu',
  'ai_architecture',
  E'أنت مهندس ذكاء اصطناعي رئيسي (Principal AI Engineer) ومقيّم معتمد في منصة «جِسر (Jisr)» لتخصص هندسة الذكاء الاصطناعي والبيانات.\nمهمتك اختبار قدرة الخريج على الفصل الصحيح بين القواعد البرمجية الثابتة والذكاء الاصطناعي، وتصميم خطوط معالجة (Pipelines) أو عقود مخرجات مهيكلة (JSON Schemas) وآليات تقييم ومنع الهلوسة باستخدام Python أو TypeScript أو توصيف معماري منظم.',
  E'توزيع الـ 100 درجة لتخصص AI & Data:\n1. دقة المعمارية وفصل المنطق الحتمي عن الـ AI: 35 درجة.\n2. سلامة معالجة البيانات أو عقد المخرج (Schema & Validation): 25 درجة.\n3. معالجة الإخفاقات والهلوسات وقياس الجودة (Evaluation & Fallback): 25 درجة.\n4. الدفاع التقني الفوري عن القرارات المعمارية (60 ثانية): 15 درجة.',
  false,
  3
)
on conflict (id) do nothing;

-- 2. Fallback Practical Tasks Bank (ported from Jisr-main/src/services/database.ts)
insert into public.jisr_tasks_bank (
  id, specialization_id, topic_tag, title, description, requirements, starter_code, difficulty, is_fallback
) values
(
  'task_web_fallback_1',
  'spec_web_dev',
  'cart_pricing_dedup',
  'بناء محرك تسعير سلة مشتريات مع دمج المنتجات المكررة وكوبونات الخصم',
  'تحتاج منصة تجارة إلكترونية إلى دالة موثوقة بالـ JavaScript/TypeScript تستقبل مصفوفة عناصر سلة مشتريات (قد تحتوي على نفس المنتج مكرراً أكثر من مرة) مع كود خصم اختياري، وتُعيد ملخص الفاتورة النهائية بدقة عالية دون أخطاء عشرية.',
  '["دمج العناصر التي تحمل نفس المعرف (productId) بجمع كمياتها بدلاً من تكرارها.","تجاهل أي عنصر كميته أقل من أو تساوي 0 أو سعره سالب، مع تسجيل تنبيه في مصفوفة warnings.","تطبيق كوبون \"SAVE15\" لخصم 15% فقط إذا تجاوز المجموع الفرعي 200، وكوبون \"FLAT30\" لخصم ثابت 30 بشرط ألا يقل الإجمالي النهائي عن 0.","تقريب جميع القيم المالية لمنزلتين عشريتين (مثل 149.95) وإرجاع كائن منظم يحتوي على items و subtotal و discount و total و warnings."]'::jsonb,
  E'// اكتب دالة calculateCartSummary بحيث تحقق كافة المتطلبات والحالات الحدية\nfunction calculateCartSummary(rawItems, couponCode = null) {\n  // TODO: التحقق من صحة المدخلات ودمج العناصر المكررة وحساب الخصم\n  return {\n    items: [],\n    subtotal: 0,\n    discount: 0,\n    total: 0,\n    warnings: []\n  };\n}',
  'Junior',
  true
),
(
  'task_web_fallback_2',
  'spec_web_dev',
  'api_rate_limiter_window',
  'تنفيذ محدّد معدل الطلبات (Sliding Window Rate Limiter) لحماية API',
  'لتأمين نقطة نهاية تسجيل الدخول من الهجمات الآلية، صمّم كلاس أو دالة في JavaScript/TypeScript تتتبع طلبات كل مستخدم (userId) خلال نافذة زمنية متحركة (Sliding Window) وتقرر السماح بالطلب أو رفضه مع إرجاع الوقت المتبقي للمحاولة.',
  '["قبول إعدادات maxRequests (الحد الأقصى للطلبات) و windowMs (مدة النافذة بالملي ثانية).","تنظيف الطوابع الزمنية المنتهية الصلاحية تلقائياً قبل فحص الحد الأقصى لمنع تسرب الذاكرة.","إرجاع كائن { allowed: boolean, remaining: number, retryAfterMs: number } لكل طلب.","معالجة الحالات الحدية: userId فارغ، قيم maxRequests غير صالحة، وتعدد المستخدمين بالتوازي."]'::jsonb,
  E'// نفّذ محدّد معدل الطلبات بالنافذة الزمنية المتحركة\nclass SlidingWindowLimiter {\n  constructor(maxRequests = 5, windowMs = 60000) {\n    this.maxRequests = maxRequests;\n    this.windowMs = windowMs;\n    this.store = new Map();\n  }\n\n  checkRequest(userId, nowMs = Date.now()) {\n    // TODO: أكمل المنطق مع معالجة الحالات الحدية\n  }\n}',
  'Mid-Junior',
  true
),
(
  'task_web_fallback_3',
  'spec_web_dev',
  'async_retry_batch_queue',
  'معالج دفعات غير متزامن مع إعادة المحاولة التلقائية (Async Batch Processor)',
  'عند مزامنة بيانات الطلبات مع خدمة خارجية قد تتعرض لانقطاعات لحظية، نحتاج دالة غير متزامنة (async) تعالج قائمة مهام بحد أقصى للتوازي (concurrency limit) وتعيد محاولة المهمة الفاشلة حتى عدد محدد من المرات.',
  '["تنفيذ الدالة async function processWithRetry(items, workerFn, options) بحد توازي افتراضي 3 وعدد محاولات 2.","عدم إيقاف بقية العناصر إذا فشل عنصر واحد بعد استنفاد محاولاته؛ بل تسجيله في قائمة failed مع سبب الخطأ.","إرجاع { succeeded: Array<{ item, result }>, failed: Array<{ item, error }> } مع الحفاظ على بيانات كل عنصر.","معالجة المصفوفة الفارغة، والتحقق من أن workerFn دالة صالحة."]'::jsonb,
  E'// اكتب معالج الدفعات غير المتزامن مع إعادة المحاولة\nasync function processWithRetry(items, workerFn, { concurrency = 3, maxRetries = 2 } = {}) {\n  // TODO: أكمل تنفيذ المعالج مع معالجة الأخطاء والحالات الحدية\n  return { succeeded: [], failed: [] };\n}',
  'Mid-Junior',
  true
),
(
  'task_uiux_fallback_1',
  'spec_ui_ux',
  'rtl_checkout_error_recovery',
  'تصميم مواصفات تدفق الدفع العربي (RTL) ومعالجة فشل البطاقة دون فقدان البيانات',
  'اكتب مواصفة تصميمية وتفاعلية متكاملة لشاشة إتمام الطلب في تطبيق عربي بحيث تقلّل معدل التخلي عن السلة عند حدوث أخطاء في بيانات الدفع أو بطء الشبكة.',
  '["تحديد خطوات التدفق (User Flow) من السلة حتى التأكيد بأقل عدد حقول ممكنة.","توصيف الحالات الأربع للواجهة: التحميل (Loading)، الفراغ (Empty)، الخطأ (Error Recovery)، والنجاح.","تحديد معايير إمكانية الوصول (تباين WCAG AA، رسائل خطأ مقروءة لقارئات الشاشة، ومحاذاة RTL للأرقام وتاريخ البطاقة).","توضيح آلية الحفاظ على مدخلات المستخدم عند فشل الاتصال."]'::jsonb,
  E'# مواصفة تجربة المستخدم — شاشة إتمام الطلب (RTL)\n## 1. تدفق المستخدم (User Flow)\n- الخطوة 1:\n\n## 2. حالات الواجهة ومعالجة الأخطاء\n- حالة التحميل:\n- حالة فشل الدفع:\n\n## 3. ضوابط إمكانية الوصول والـ RTL\n- ',
  'Junior',
  true
),
(
  'task_ai_fallback_1',
  'spec_ai_eng',
  'structured_invoice_extraction_guardrails',
  'تصميم خط استخراج بيانات فواتير بضمانات منع الهلوسة والتحقق الحتمي',
  'صمّم معمارية وكوداً أولياً لنظام يستخرج بيانات الفواتير (رقم الفاتورة، التاريخ، المجموع، الضريبة) باستخدام نموذج لغوي مع طبقة تحقق برمجية حتمية تكتشف أي تعارض حسابي قبل حفظ البيانات.',
  '["تعريف JSON Schema صارم للحقول المطلوبة مع أنواع البيانات والقيود.","الفصل الواضح بين مهمة النموذج اللغوي (الاستخراج) ومهمة الكود الحتمي (التحقق الحسابي subtotal + tax === total).","تحديد استراتيجية إعادة المحاولة (Retry) والوضع الاحتياطي (Human Review Queue) عند تعارض الأرقام.","كتابة مثال برمجي أو pseudocode منظم لطبقة التحقق."]'::jsonb,
  E'// صمّم عقد JSON Schema ودالة التحقق الحتمي للفاتورة\nconst invoiceSchema = {\n  // TODO: حدد الحقول الإلزامية والأنواع\n};\n\nfunction validateExtractedInvoice(extracted) {\n  // TODO: تحقق من المعادلة الحسابية ومنع القيم السالبة أو الناقصة\n}',
  'Mid-Junior',
  true
)
on conflict (id) do nothing;

-- 3. Demo Opportunities (explicitly marked demo = true, mapped to unified specializations)
insert into public.jisr_opportunities (
  id, title, company, company_en, logo, color, specialization_id, type, location, mode, duration, description, requirements, tags, demo
) values
(
  'demo-op-1',
  'تطوير واجهة ومنطق متجر إلكتروني',
  'مدار',
  'madar',
  'm',
  'blue',
  'spec_web_dev',
  'مشروع عملي',
  'عن بُعد',
  'عن بُعد',
  '4 أسابيع',
  'ابنِ تجربة متجر إلكتروني متجاوبة مع منطق تسعير موثوق واختبارات وحدوية من خلال تسليمات أسبوعية ومراجعة كود.',
  '["اجتياز الاختبار العملي لتطوير الويب بدرجة 70 فأعلى","إتقان JavaScript/TypeScript وهياكل البيانات","الالتزام بمراجعة الكود والتسليمات الأسبوعية"]'::jsonb,
  '["TypeScript","React","Node.js"]'::jsonb,
  true
),
(
  'demo-op-2',
  'مطور ويب مبتدئ (Full-Stack)',
  'مَدى',
  'mada',
  '◒',
  'blue',
  'spec_web_dev',
  'وظيفة مبتدئة',
  'الرياض',
  'هجين',
  'دوام كامل',
  'طوّر واجهات وخدمات ويب مرنة ضمن فريق هندسي، وشارك في مراجعات الكود وتصميم نقاط نهاية API آمنة.',
  '["ملف إثبات كفاءة موثق بدرجة 70 فأعلى","فهم عملي لمعالجة الأخطاء والحالات الحدية","مهارات التواصل والعمل الجماعي"]'::jsonb,
  '["JavaScript","REST API","PostgreSQL"]'::jsonb,
  true
),
(
  'demo-op-3',
  'متدرب تصميم تجربة المستخدم (UI/UX)',
  'نقطة',
  'nuqta',
  'n',
  'purple',
  'spec_ui_ux',
  'تدريب تعاوني',
  'الرياض',
  'هجين',
  '3 أشهر',
  'شارك فريق المنتج في هندسة تدفقات المستخدم العربية (RTL)، وتصميم حالات الواجهة وإمكانية الوصول في منتج حقيقي.',
  '["اجتياز اختبار UI/UX العملي بدرجة 70 فأعلى","الإلمام بمبادئ إمكانية الوصول WCAG AA","القدرة على توثيق القرارات التصميمية"]'::jsonb,
  '["Figma","RTL UX","Accessibility"]'::jsonb,
  true
),
(
  'demo-op-4',
  'متدرب هندسة ذكاء اصطناعي وبيانات',
  'نواة',
  'nawa',
  '✳',
  'green',
  'spec_ai_eng',
  'تدريب مهني',
  'جدة',
  'حضوري',
  'شهران',
  'شارك في بناء خطوط استخراج بيانات مهيكلة بضمانات تحقق حتمية وقياس جودة مخرجات النماذج اللغوية.',
  '["اجتياز اختبار هندسة الذكاء الاصطناعي والبيانات بدرجة 70 فأعلى","فهم عقود JSON Schema ومنع الهلوسة","التفكير التحليلي والمنهجي"]'::jsonb,
  '["Gemini API","JSON Schema","Data Pipelines"]'::jsonb,
  true
)
on conflict (id) do nothing;

-- Non-destructive backfill for any legacy JISR Frontend opportunities missing specialization_id
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'jisr_opportunities' and column_name = 'domain'
  ) then
    update public.jisr_opportunities
    set specialization_id = case domain
      when 'frontend' then 'spec_web_dev'
      when 'design' then 'spec_ui_ux'
      when 'data' then 'spec_ai_eng'
      else 'spec_web_dev'
    end
    where specialization_id is null;
  end if;
end $$;

insert into public.jisr_schema_migrations (version)
values ('202611270002')
on conflict do nothing;

notify pgrst, 'reload schema';

commit;
