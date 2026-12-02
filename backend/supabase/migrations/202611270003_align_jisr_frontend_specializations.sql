-- JISR Unified Platform — Align Specializations with JISR Frontend Domains
-- Non-destructive & idempotent: aligns IDs (frontend, data, design, marketing),
-- exact Arabic/English names, descriptions, icons, colors, and sort_order,
-- adds practical fallback tasks for each aligned specialization, and safely deactivates old spec_* rows.

begin;

-- 1. Expand jisr_specializations schema to support exact JISR Frontend icons, colors, and practical formats
alter table public.jisr_specializations
  add column if not exists color text not null default 'blue';

do $$
declare c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.jisr_specializations'::regclass
      and contype = 'c'
      and (
        pg_get_constraintdef(oid) ilike '%icon%'
        or pg_get_constraintdef(oid) ilike '%task_format%'
        or pg_get_constraintdef(oid) ilike '%color%'
      )
  loop
    execute format('alter table public.jisr_specializations drop constraint if exists %I', c.conname);
  end loop;

  alter table public.jisr_specializations
    add constraint jisr_specializations_icon_check
      check (icon in ('Code2', 'ChartNoAxesCombined', 'PenTool', 'Megaphone', 'code', 'layout', 'cpu', 'database', 'shield', 'layers')),
    add constraint jisr_specializations_task_format_check
      check (task_format in ('code', 'data_analysis', 'design_spec', 'marketing_strategy', 'ai_architecture')),
    add constraint jisr_specializations_color_check
      check (color in ('blue', 'purple', 'orange', 'green'));
end $$;

-- 2. Upsert the 4 exact JISR Frontend specializations (all active, exact sort_order 1..4)
insert into public.jisr_specializations (
  id, name_ar, name_en, description, icon, color, task_format, system_prompt, rubric_criteria, is_active, sort_order
) values
(
  'frontend',
  'تطوير الواجهات',
  'Frontend Development',
  'حوّل الأفكار إلى تجارب ويب تفاعلية، وأثبت مهاراتك في HTML وCSS وJavaScript.',
  'Code2',
  'blue',
  'code',
  E'أنت كبير مهندسي واجهات أمامية (Staff Frontend Engineer) ومقيّم تقني معتمد في منصة «جِسر (Jisr)» لتخصص تطوير الواجهات (Frontend Development).\nمهمتك توليد مهام عملية واقعية تُحل خلال 30 دقيقة في JavaScript / TypeScript / React وHTML/CSS وتقييم حلول الخريجين بموضوعية صارمة.\nركّز على:\n- صحة المنطق التفاعلي وإدارة الحالة (State) وتحديثات الواجهة.\n- إتاحة الوصول (Accessibility)، وبنية HTML الدلالية، والتصميم المتجاوب.\n- نظافة الكود وقابليته للصيانة ومعالجة الحالات الحدية (المدخلات الفارغة، الأخطاء، القيم غير الصالحة).\n- التحقق من الفهم الحقيقي عبر سؤال دفاع فوري قصير ودقيق (60 ثانية).\nالتزم تماماً باللغة العربية الفصيحة في الشرح والتقييم، واستخدم الإنجليزية للمصطلحات البرمجية والأكواد.',
  E'توزيع الـ 100 درجة القياسي لتطوير الواجهات:\n1. صحة المنطق وتحقيق المتطلبات الوظيفية والتفاعلية: 40 درجة.\n2. نظافة الكود وبنية المكونات وإتاحة الوصول: 25 درجة.\n3. معالجة الحالات الحدية (Edge Cases) والتحقق من المدخلات والأخطاء: 20 درجة.\n4. إثبات الفهم الحقيقي للكود في إجابة سؤال الدفاع (60 ثانية): 15 درجة.\nتنبيه صارم: إذا كانت إجابة سؤال الدفاع سطحية أو متناقضة مع الكود أو «لم يُجب ضمن المهلة»، تُخصم درجات بند الدفاع بالكامل.',
  true,
  1
),
(
  'data',
  'تحليل البيانات',
  'Data Analytics',
  'اكتشف القصة خلف الأرقام، من تنظيف البيانات إلى التحليل وعرض النتائج.',
  'ChartNoAxesCombined',
  'purple',
  'data_analysis',
  E'أنت كبير محللي بيانات (Lead Data Analyst) ومقيّم تقني معتمد في منصة «جِسر (Jisr)» لتخصص تحليل البيانات (Data Analytics).\nمهمتك توليد مهام تحليل عملية تُحل خلال 30 دقيقة باستخدام SQL أو خطوات تنظيف وتحليل بيانات وإحصاء تطبيقي وتصوّر نتائج.\nركّز على:\n- دقة استعلامات SQL (JOIN, GROUP BY, HAVING, Window Functions) ومنطق تجميع البيانات.\n- منهجية تنظيف البيانات ومعالجة القيم المفقودة والمكررة والشاذة قبل الاستنتاج.\n- سلامة التفكير الإحصائي (تجنب الخلط بين الارتباط والسببية والتحيز في العينة) واختيار المخططات المناسبة.\n- التحقق من الفهم الحقيقي للقرارات التحليلية عبر سؤال دفاع فوري (60 ثانية).\nالتزم بالعربية الفصيحة المهنية وبأحكام مبنية على الدليل.',
  E'توزيع الـ 100 درجة لتخصص تحليل البيانات:\n1. صحة استعلامات SQL والمنطق التحليلي وحساب المؤشرات: 40 درجة.\n2. جودة تنظيف البيانات ومعالجة القيم المفقودة والمكررة والحدية: 25 درجة.\n3. وضوح الاستنتاجات وتوصية عرض البيانات المرتبطة بهدف العمل: 20 درجة.\n4. إثبات الفهم في إجابة سؤال الدفاع (60 ثانية): 15 درجة.',
  true,
  2
),
(
  'design',
  'تصميم تجربة المستخدم',
  'UI / UX Design',
  'افهم احتياجات المستخدمين وصمّم منتجات رقمية واضحة وسهلة الاستخدام.',
  'PenTool',
  'orange',
  'design_spec',
  E'أنت مدير تصميم منتجات رقمية أول (Staff Product Designer) ومقيّم معتمد في منصة «جِسر (Jisr)» لتخصص تصميم تجربة المستخدم (UI / UX Design).\nمهمتك توليد مهام تصميم عملية تعتمد على كتابة مواصفة تجربة مستخدم وتدفقات تفاعل واضحة (User Flows, Information Architecture, Interaction States) خلال 30 دقيقة ثم تقييمها بموضوعية.\nركّز على:\n- فهم احتياج المستخدم وبساطة تدفق المهام وتقليل الاحتكاك.\n- اكتمال حالات الواجهة (Loading, Empty, Error Recovery, Success) وإمكانية التراجع.\n- إتاحة الوصول (WCAG AA)، التسلسل البصري، وتجربة المستخدم العربية (RTL).\n- الدفاع عن القرارات التصميمية في سؤال الـ 60 ثانية.\nالتزم بالعربية الفصيحة المهنية وبأحكام دقيقة مبنية على الدليل.',
  E'توزيع الـ 100 درجة لتخصص تصميم تجربة المستخدم:\n1. وضوح تدفق المستخدم (User Flow) وحل المشكلة الجوهرية: 35 درجة.\n2. اكتمال حالات الواجهة ومعالجة الأخطاء والاسترداد: 25 درجة.\n3. إتاحة الوصول (Accessibility & RTL UX) والتسلسل البصري والاتساق: 25 درجة.\n4. الدفاع عن القرارات التصميمية في سؤال الـ 60 ثانية: 15 درجة.',
  true,
  3
),
(
  'marketing',
  'التسويق الرقمي',
  'Digital Marketing',
  'اصنع محتوى مؤثراً، وخطّط حملات قابلة للقياس تبني علاقة مع الجمهور.',
  'Megaphone',
  'green',
  'marketing_strategy',
  E'أنت مدير نمو وتسويق رقمي أول (Senior Growth & Digital Marketing Lead) ومقيّم معتمد في منصة «جِسر (Jisr)» لتخصص التسويق الرقمي (Digital Marketing).\nمهمتك توليد مهام تسويق عملية تُحل خلال 30 دقيقة (خطة حملة قابلة للقياس، استراتيجية محتوى، تحسين SEO، تصميم مسار تحويل Funnel ومؤشرات KPIs مثل CTR وCAC ومعدل التحويل وUTM) وتقييمها بموضوعية صارمة.\nركّز على:\n- تحديد الشريحة المستهدفة والرسالة القيمية بوضوح دون عموميات.\n- ملاءمة القنوات والـ SEO وخطوات الـ Funnel ووضوح الدعوة للإجراء (CTA).\n- دقة مؤشرات القياس (KPIs, UTM, A/B Testing) وخطة التعامل مع انخفاض الأداء.\n- الدفاع عن القرارات التسويقية في سؤال الـ 60 ثانية.\nالتزم بالعربية الفصيحة الاحترافية.',
  E'توزيع الـ 100 درجة لتخصص التسويق الرقمي:\n1. وضوح الهدف والجمهور المستهدف ومواءمة القنوات والرسالة: 35 درجة.\n2. جودة خطة المحتوى وتطبيق ممارسات SEO ومسار التحويل (CTA): 25 درجة.\n3. دقة مؤشرات الأداء (CTR, CAC, Conversion, UTM) واختبار الفرضيات A/B: 25 درجة.\n4. إثبات الفهم العملي في سؤال الدفاع (60 ثانية): 15 درجة.',
  true,
  4
)
on conflict (id) do update set
  name_ar = excluded.name_ar,
  name_en = excluded.name_en,
  description = excluded.description,
  icon = excluded.icon,
  color = excluded.color,
  task_format = excluded.task_format,
  system_prompt = excluded.system_prompt,
  rubric_criteria = excluded.rubric_criteria,
  is_active = true,
  sort_order = excluded.sort_order,
  updated_at = now();

-- 3. Safely deactivate old Jisr-main spec_* specializations without breaking any FKs
update public.jisr_specializations
set is_active = false,
    sort_order = 200,
    updated_at = now()
where id in ('spec_web_dev', 'spec_ui_ux', 'spec_ai_eng');

-- 4. Seed high-quality practical fallback tasks for all 4 aligned specializations
insert into public.jisr_tasks_bank (
  id, specialization_id, topic_tag, title, description, requirements, starter_code, difficulty, is_fallback
) values
(
  'task_frontend_fallback_1',
  'frontend',
  'cart_pricing_dedup',
  'بناء محرك تسعير سلة مشتريات مع دمج المنتجات المكررة وكوبونات الخصم',
  'تحتاج واجهة متجر إلكتروني إلى دالة موثوقة بالـ JavaScript/TypeScript تستقبل عناصر سلة مشتريات (قد تحتوي على نفس المنتج مكرراً) مع كود خصم اختياري، وتُعيد ملخص الفاتورة بدقة دون أخطاء عشرية.',
  '["دمج العناصر التي تحمل نفس المعرف (productId) بجمع كمياتها بدلاً من تكرارها.","تجاهل أي عنصر كميته <= 0 أو سعره سالب مع تسجيل تنبيه واضح في warnings.","تطبيق كوبون SAVE15 لخصم 15% فقط إذا تجاوز المجموع الفرعي 200، وكوبون FLAT30 لخصم ثابت 30 دون أن يقل الإجمالي عن 0.","تقريب القيم المالية لمنزلتين عشريتين وإرجاع { items, subtotal, discount, total, warnings }."]'::jsonb,
  E'// اكتب دالة calculateCartSummary بحيث تحقق كافة المتطلبات والحالات الحدية\nfunction calculateCartSummary(rawItems, couponCode = null) {\n  // TODO: التحقق من صحة المدخلات ودمج العناصر المكررة وحساب الخصم\n  return { items: [], subtotal: 0, discount: 0, total: 0, warnings: [] };\n}',
  'Junior',
  true
),
(
  'task_frontend_fallback_2',
  'frontend',
  'accessible_form_validator',
  'بناء وحدة تحقق تفاعلية لنموذج تواصل مع دعم إتاحة الوصول (Accessibility)',
  'اكتب دالة أو وحدة JavaScript تدير التحقق من مدخلات نموذج تسجيل (الاسم، البريد، كلمة المرور، المجال) وتُعيد رسائل خطأ عربية واضحة وسمات إتاحة الوصول (aria-invalid وaria-describedby) للحقول غير الصالحة.',
  '["التحقق من الاسم (3 أحرف على الأقل)، البريد بصيغة صحيحة، وكلمة المرور (8 أحرف على الأقل مع رقم).","إرجاع كائن { isValid, errors, ariaAttributes } يربط كل حقل خاطئ بسمات aria-invalid وaria-describedby.","تنظيف المسافات الزائدة ومنع أخطاء التشغيل عند تمرير قيم null أو undefined.","إرجاع اسم أول حقل خاطئ (firstInvalidField) لنقل التركيز إليه تلقائياً بلوحة المفاتيح."]'::jsonb,
  E'// اكتب دالة التحقق من النموذج مع دعم إتاحة الوصول\nfunction validateSignupForm(fields) {\n  // TODO: تحقق من جميع الحقول وأرجع الأخطاء وسمات ARIA\n  return { isValid: false, errors: {}, ariaAttributes: {}, firstInvalidField: null };\n}',
  'Junior',
  true
),
(
  'task_data_fallback_1',
  'data',
  'sql_ecommerce_cleaning_kpis',
  'تنظيف بيانات الطلبات وكتابة استعلام SQL لحساب الإيرادات الصافية والاحتفاظ بالعملاء',
  'لديك جدولان: orders(order_id, customer_id, order_date, amount, status) وcustomers(customer_id, city, signup_date). تحتوي البيانات على صفوف مكررة، وقيم سالبة، وحالات ملغاة. اكتب خطة التنظيف واستعلام SQL دقيق لاستخراج أداء كل مدينة.',
  '["تحديد خطوات تنظيف البيانات: إزالة التكرار على order_id، استبعاد الطلبات الملغاة أو ذات amount <= 0، وتوحيد تنسيق التواريخ.","كتابة استعلام SQL يحسب لكل مدينة: عدد العملاء الفريدين، إجمالي الإيرادات الصافية، ومتوسط قيمة الطلب (AOV).","تصفية المدن التي تحتوي على 5 طلبات مكتملة على الأقل باستخدام HAVING وترتيب النتائج تنازلياً حسب الإيرادات.","تحديد الرسم البياني الأنسب لعرض مقارنة المدن وشرح سبب تجنب المتوسط وحده عند وجود قيم متطرفة."]'::jsonb,
  E'-- 1. خطة تنظيف البيانات والتحقق من جودتها:\n-- TODO: اذكر خطوات فحص القيم المفقودة والمكررة والشاذة\n\n-- 2. استعلام SQL الرئيسي:\nWITH cleaned_orders AS (\n  -- TODO: اكتب استعلام التنظيف ومنع التكرار\n)\nSELECT\n  -- TODO: احسب المؤشرات المطلوبة لكل مدينة\nFROM cleaned_orders;\n\n-- 3. توصية التصوّر البصري والملاحظة الإحصائية:\n-- TODO',
  'Junior',
  true
),
(
  'task_data_fallback_2',
  'data',
  'funnel_dropoff_analysis',
  'تحليل تسرب المستخدمين في مسار التسجيل وتحديد أسباب الانخفاض إحصائياً',
  'لوحظ انخفاض معدل إكمال التسجيل في تطبيق من 62% إلى 44% خلال أسبوعين. لديك جدول events(user_id, event_name, device_type, event_time). صمّم استعلام SQL لحساب معدل التحويل عبر المراحل وحدّد كيف تتحقق من السبب دون تحيّز.',
  '["كتابة استعلام SQL لحساب عدد المستخدمين الفريدين ومعدل التحويل بين المراحل: visit -> signup_start -> signup_complete حسب device_type.","اكتشاف الشريحة أو الجهاز الأكثر تسبباً في التسرب باستخدام نسب التحويل المقارنة.","توضيح الفرق بين الارتباط والسببية وكيفية تصميم عينة أو تجربة للتحقق من السبب الحقيقي.","اقتراح مؤشرين رئيسيين (KPIs) ونوع المخطط الزمني الأنسب لمتابعة التحسن بعد الإصلاح."]'::jsonb,
  E'-- تحليل مسار التحويل (Funnel Drop-off)\nSELECT\n  -- TODO: احسب المراحل ونسب التحويل حسب نوع الجهاز\nFROM events;\n\n-- التحليل الإحصائي وتجنّب التحيّز:\n-- TODO',
  'Mid-Junior',
  true
),
(
  'task_design_fallback_1',
  'design',
  'rtl_checkout_error_recovery',
  'تصميم مواصفة تدفق الدفع العربي (RTL) ومعالجة فشل البطاقة دون فقدان البيانات',
  'اكتب مواصفة تصميمية وتفاعلية متكاملة لشاشة إتمام الطلب في تطبيق عربي بحيث تقلّل التخلي عن السلة عند حدوث أخطاء في الدفع أو بطء الاتصال.',
  '["تحديد خطوات التدفق (User Flow) من السلة حتى التأكيد بأقل عدد حقول وخطوات ممكنة.","توصيف الحالات الأربع للواجهة: التحميل (Loading)، الفراغ (Empty)، الخطأ والاسترداد (Error Recovery)، والنجاح.","تحديد ضوابط إتاحة الوصول (تباين WCAG AA، رسائل خطأ واضحة ومحددة، ومحاذاة RTL لحقول الأرقام وتاريخ البطاقة).","توضيح آلية الحفاظ على مدخلات المستخدم وإتاحة التراجع (Undo/Retry) مع معيار نجاح لاختبار قابلية الاستخدام."]'::jsonb,
  E'# مواصفة تجربة المستخدم — شاشة إتمام الطلب (RTL)\n## 1. تدفق المستخدم (User Flow)\n- الخطوة 1:\n\n## 2. حالات الواجهة والاسترداد من الخطأ\n- حالة التحميل:\n- حالة فشل الدفع:\n\n## 3. إتاحة الوصول (WCAG AA) وضوابط RTL\n- \n\n## 4. معيار اختبار قابلية الاستخدام\n- ',
  'Junior',
  true
),
(
  'task_design_fallback_2',
  'design',
  'onboarding_usability_audit',
  'تحسين رحلة التسجيل الأولى (Onboarding) لتطبيق تعليمي وتقليل التعثر',
  'أظهرت مقابلات المستخدمين أن 40% من الخريجين يتوقفون في شاشة إنشاء الملف بسبب طول النموذج وغموض رسائل الخطأ. أعد تصميم تجربة الرحلة ووثّق قراراتك التصميمية.',
  '["تحديد نقاط التعثر الحالية في خريطة رحلة المستخدم واقتراح تقسيم واضح للخطوات (Progressive Disclosure).","توصيف التسلسل الهرمي البصري والمساحات البيضاء والاتساق بين الشاشات على الهاتف وسطح المكتب.","كتابة أمثلة عملية لرسائل خطأ ومساعدة دقيقة (Microcopy) بدلاً من الرسائل العامة.","تحديد 3 أسئلة مقابلة مستخدم محايدة ومفتوحة ومؤشر قياس قبل/بعد للتحقق من نجاح إعادة التصميم."]'::jsonb,
  E'# إعادة تصميم رحلة التسجيل الأولى (Onboarding)\n## 1. نقاط التعثر والتدفق المقترح\n- \n\n## 2. التسلسل البصري ورسائل الخطأ (Microcopy)\n- \n\n## 3. أسئلة البحث المحايدة ومؤشرات النجاح\n- ',
  'Junior',
  true
),
(
  'task_marketing_fallback_1',
  'marketing',
  'startup_launch_campaign_plan',
  'إعداد خطة حملة تسويق رقمي قابلة للقياس لإطلاق منصة تدريبية للخريجين',
  'تستعد شركة ناشئة لإطلاق معسكر تدريبي مجاني للخريجين الجدد خلال 14 يوماً بميزانية محدودة. صمّم خطة حملة رقمية متكاملة تجمع بين المحتوى وSEO والقياس الدقيق للأداء.',
  '["تحديد الهدف الذكي (SMART Goal)، والشريحة المستهدفة بدقة، والقنوات التسويقية المناسبة ومبرر اختيار كل قناة.","بناء تقويم محتوى لمدة أسبوع متوازن بين محتوى تعليمي وتفاعلي وتحفيزي مع دعوة واضحة للإجراء (CTA).","تحديد 4 كلمات مفتاحية وصفية لـ SEO وعنوان صفحة مقصودة (Landing Page) متوافق مع نية البحث.","تصميم هيكل روابط UTM ومؤشرات القياس (CTR، معدل التحويل، CAC) مع سيناريو اختبار A/B وخطة تصحيح إذا انخفض الأداء."]'::jsonb,
  E'# خطة الحملة التسويقية الرقمية\n## 1. الهدف والجمهور المستهدف والقنوات\n- \n\n## 2. تقويم المحتوى المتوازن والـ CTA\n- \n\n## 3. تحسين محركات البحث (SEO) والصفحة المقصودة\n- \n\n## 4. تتبع UTM ومؤشرات القياس (CTR / Conversion / CAC) واختبار A/B\n- ',
  'Junior',
  true
),
(
  'task_marketing_fallback_2',
  'marketing',
  'conversion_funnel_optimization',
  'تشخيص انخفاض معدل التحويل في حملة إعلانية وبناء خطة تحسين مبنية على البيانات',
  'حققت حملة إعلانية نسبة نقر مرتفعة (CTR = 4.2%) لكن معدل التحويل على الصفحة المقصودة انخفض إلى 0.8% مع ارتفاع CAC. حلّل المشكلة وضع خطة تحسين عملية.',
  '["تشخيص الفجوة بين الإعلان والصفحة المقصودة (Message Match، سرعة التحميل، وضوح الـ CTA).","اقتراح 3 فرضيات قابلة للاختبار عبر A/B Testing مع تحديد المؤشر الحاسم لكل تجربة.","وضع هيكل تتبّع UTM لفصل أداء كل إعلان وقناة بدقة قبل اتخاذ قرار زيادة أو إيقاف الإنفاق.","تحديد خطة محتوى توعوي لبناء الثقة ومعالجة أسئلة وتعليقات الجمهور المتكررة."]'::jsonb,
  E'# تشخيص وتحسين مسار التحويل (Conversion Optimization)\n## 1. تحليل الفجوة بين CTR ومعدل التحويل\n- \n\n## 2. فرضيات اختبار A/B ومؤشرات الحسم\n- \n\n## 3. هيكل UTM وخطة تحسين المحتوى والثقة\n- ',
  'Mid-Junior',
  true
)
on conflict (id) do nothing;

-- 5. Align demo opportunities cleanly with the 4 JISR Frontend specializations
update public.jisr_opportunities
set specialization_id = case specialization_id
  when 'spec_web_dev' then 'frontend'
  when 'spec_ui_ux' then 'design'
  when 'spec_ai_eng' then 'data'
  else specialization_id
end
where specialization_id in ('spec_web_dev', 'spec_ui_ux', 'spec_ai_eng');

insert into public.jisr_opportunities (
  id, title, company, company_en, logo, color, specialization_id, type, location, mode, duration, description, requirements, tags, demo
) values
(
  'demo-op-5',
  'إعداد حملة تسويقية رقمية',
  'أثر',
  'athar',
  'a',
  'orange',
  'marketing',
  'مشروع عملي',
  'عن بُعد',
  'عن بُعد',
  '3 أسابيع',
  'خطّط لحملة تسويقية لمنتج رقمي، وحدّد الجمهور والرسائل والقنوات ومؤشرات النجاح في ملف أعمال قابل للمشاركة.',
  '["اجتياز الاختبار العملي للتسويق الرقمي بدرجة 70 فأعلى","مهارات كتابة المحتوى وتحليل سلوك الجمهور","إتقان مؤشرات القياس وUTM"]'::jsonb,
  '["Content","SEO","Analytics"]'::jsonb,
  true
),
(
  'demo-op-6',
  'بحث وتحسين تجربة تطبيق',
  'وِصل',
  'wasl',
  'w',
  'purple',
  'design',
  'مشروع عملي',
  'عن بُعد',
  'عن بُعد',
  'أسبوعان',
  'اكتشف نقاط التحسين في تجربة تطبيق رقمي، وأعدّ دراسة حالة تعرض خطوات البحث والتحليل والتصميم.',
  '["اجتياز الاختبار العملي لتصميم تجربة المستخدم بدرجة 70 فأعلى","القدرة على توثيق القرارات التصميمية","معرفة بمبادئ إتاحة الوصول"]'::jsonb,
  '["Research","Prototyping","Figma"]'::jsonb,
  true
)
on conflict (id) do nothing;

insert into public.jisr_schema_migrations (version)
values ('202611270003')
on conflict do nothing;

notify pgrst, 'reload schema';

commit;
