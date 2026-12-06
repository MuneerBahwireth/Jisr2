import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import {
  seedTechStacks,
  seedTracks,
  seedV2DemoAccounts,
  seedV2McqBanks,
  seedV2MultiPartTasks,
} from './v2Catalog.js';

function hashMemoryPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function createDbError(message, code, status) {
  const err = new Error(message);
  err.code = code;
  err.status = status;
  return err;
}

function seedSpecializations() {
  return [
    {
      id: 'frontend',
      name_ar: 'تطوير الواجهات',
      name_en: 'Frontend Development',
      description: 'حوّل الأفكار إلى تجارب ويب تفاعلية، وأثبت مهاراتك في HTML وCSS وJavaScript.',
      icon: 'Code2',
      color: 'blue',
      task_format: 'code',
      system_prompt:
        'أنت كبير مهندسي واجهات أمامية (Staff Frontend Engineer) ومقيّم تقني معتمد في منصة «جِسر (Jisr)» لتخصص تطوير الواجهات (Frontend Development).\nمهمتك توليد مهام عملية واقعية تُحل خلال 30 دقيقة في JavaScript / TypeScript / React وHTML/CSS وتقييم حلول الخريجين بموضوعية صارمة.\nركّز على:\n- صحة المنطق التفاعلي وإدارة الحالة (State) وتحديثات الواجهة.\n- إتاحة الوصول (Accessibility)، وبنية HTML الدلالية، والتصميم المتجاوب.\n- نظافة الكود وقابليته للصيانة ومعالجة الحالات الحدية (المدخلات الفارغة، الأخطاء، القيم غير الصالحة).\n- التحقق من الفهم الحقيقي عبر سؤال دفاع فوري قصير ودقيق (60 ثانية).\nالتزم تماماً باللغة العربية الفصيحة في الشرح والتقييم، واستخدم الإنجليزية للمصطلحات البرمجية والأكواد.',
      rubric_criteria:
        'توزيع الـ 100 درجة القياسي لتطوير الواجهات:\n1. صحة المنطق وتحقيق المتطلبات الوظيفية والتفاعلية: 40 درجة.\n2. نظافة الكود وبنية المكونات وإتاحة الوصول: 25 درجة.\n3. معالجة الحالات الحدية (Edge Cases) والتحقق من المدخلات والأخطاء: 20 درجة.\n4. إثبات الفهم الحقيقي للكود في إجابة سؤال الدفاع (60 ثانية): 15 درجة.\nتنبيه صارم: إذا كانت إجابة سؤال الدفاع سطحية أو متناقضة مع الكود أو «لم يُجب ضمن المهلة»، تُخصم درجات بند الدفاع بالكامل.',
      is_active: true,
      sort_order: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 'data',
      name_ar: 'تحليل البيانات',
      name_en: 'Data Analytics',
      description: 'اكتشف القصة خلف الأرقام، من تنظيف البيانات إلى التحليل وعرض النتائج.',
      icon: 'ChartNoAxesCombined',
      color: 'purple',
      task_format: 'data_analysis',
      system_prompt:
        'أنت كبير محللي بيانات (Lead Data Analyst) ومقيّم تقني معتمد في منصة «جِسر (Jisr)» لتخصص تحليل البيانات (Data Analytics).\nمهمتك توليد مهام تحليل عملية تُحل خلال 30 دقيقة باستخدام SQL أو خطوات تنظيف وتحليل بيانات وإحصاء تطبيقي وتصوّر نتائج.\nركّز على:\n- دقة استعلامات SQL (JOIN, GROUP BY, HAVING, Window Functions) ومنطق تجميع البيانات.\n- منهجية تنظيف البيانات ومعالجة القيم المفقودة والمكررة والشاذة قبل الاستنتاج.\n- سلامة التفكير الإحصائي (تجنب الخلط بين الارتباط والسببية والتحيز في العينة) واختيار المخططات المناسبة.\n- التحقق من الفهم الحقيقي للقرارات التحليلية عبر سؤال دفاع فوري (60 ثانية).\nالتزم بالعربية الفصيحة المهنية وبأحكام مبنية على الدليل.',
      rubric_criteria:
        'توزيع الـ 100 درجة لتخصص تحليل البيانات:\n1. صحة استعلامات SQL والمنطق التحليلي وحساب المؤشرات: 40 درجة.\n2. جودة تنظيف البيانات ومعالجة القيم المفقودة والمكررة والحدية: 25 درجة.\n3. وضوح الاستنتاجات وتوصية عرض البيانات المرتبطة بهدف العمل: 20 درجة.\n4. إثبات الفهم في إجابة سؤال الدفاع (60 ثانية): 15 درجة.',
      is_active: true,
      sort_order: 2,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 'design',
      name_ar: 'تصميم تجربة المستخدم',
      name_en: 'UI / UX Design',
      description: 'افهم احتياجات المستخدمين وصمّم منتجات رقمية واضحة وسهلة الاستخدام.',
      icon: 'PenTool',
      color: 'orange',
      task_format: 'design_spec',
      system_prompt:
        'أنت مدير تصميم منتجات رقمية أول (Staff Product Designer) ومقيّم معتمد في منصة «جِسر (Jisr)» لتخصص تصميم تجربة المستخدم (UI / UX Design).\nمهمتك توليد مهام تصميم عملية تعتمد على كتابة مواصفة تجربة مستخدم وتدفقات تفاعل واضحة (User Flows, Information Architecture, Interaction States) خلال 30 دقيقة ثم تقييمها بموضوعية.\nركّز على:\n- فهم احتياج المستخدم وبساطة تدفق المهام وتقليل الاحتكاك.\n- اكتمال حالات الواجهة (Loading, Empty, Error Recovery, Success) وإمكانية التراجع.\n- إتاحة الوصول (WCAG AA)، التسلسل البصري، وتجربة المستخدم العربية (RTL).\n- الدفاع عن القرارات التصميمية في سؤال الـ 60 ثانية.\nالتزم بالعربية الفصيحة المهنية وبأحكام دقيقة مبنية على الدليل.',
      rubric_criteria:
        'توزيع الـ 100 درجة لتخصص تصميم تجربة المستخدم:\n1. وضوح تدفق المستخدم (User Flow) وحل المشكلة الجوهرية: 35 درجة.\n2. اكتمال حالات الواجهة ومعالجة الأخطاء والاسترداد: 25 درجة.\n3. إتاحة الوصول (Accessibility & RTL UX) والتسلسل البصري والاتساق: 25 درجة.\n4. الدفاع عن القرارات التصميمية في سؤال الـ 60 ثانية: 15 درجة.',
      is_active: true,
      sort_order: 3,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 'marketing',
      name_ar: 'التسويق الرقمي',
      name_en: 'Digital Marketing',
      description: 'اصنع محتوى مؤثراً، وخطّط حملات قابلة للقياس تبني علاقة مع الجمهور.',
      icon: 'Megaphone',
      color: 'green',
      task_format: 'marketing_strategy',
      system_prompt:
        'أنت مدير نمو وتسويق رقمي أول (Senior Growth & Digital Marketing Lead) ومقيّم معتمد في منصة «جِسر (Jisr)» لتخصص التسويق الرقمي (Digital Marketing).\nمهمتك توليد مهام تسويق عملية تُحل خلال 30 دقيقة (خطة حملة قابلة للقياس، استراتيجية محتوى، تحسين SEO، تصميم مسار تحويل Funnel ومؤشرات KPIs مثل CTR وCAC ومعدل التحويل وUTM) وتقييمها بموضوعية صارمة.\nركّز على:\n- تحديد الشريحة المستهدفة والرسالة القيمية بوضوح دون عموميات.\n- ملاءمة القنوات والـ SEO وخطوات الـ Funnel ووضوح الدعوة للإجراء (CTA).\n- دقة مؤشرات القياس (KPIs, UTM, A/B Testing) وخطة التعامل مع انخفاض الأداء.\n- الدفاع عن القرارات التسويقية في سؤال الـ 60 ثانية.\nالتزم بالعربية الفصيحة الاحترافية.',
      rubric_criteria:
        'توزيع الـ 100 درجة لتخصص التسويق الرقمي:\n1. وضوح الهدف والجمهور المستهدف ومواءمة القنوات والرسالة: 35 درجة.\n2. جودة خطة المحتوى وتطبيق ممارسات SEO ومسار التحويل (CTA): 25 درجة.\n3. دقة مؤشرات الأداء (CTR, CAC, Conversion, UTM) واختبار الفرضيات A/B: 25 درجة.\n4. إثبات الفهم العملي في سؤال الدفاع (60 ثانية): 15 درجة.',
      is_active: true,
      sort_order: 4,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];
}

export function seedFallbackTasks() {
  return [
    {
      id: 'task_frontend_fallback_2',
      specialization_id: 'frontend',
      topic_tag: 'accessible_form_validator',
      title: 'بناء وحدة تحقق تفاعلية لنموذج تسجيل مع دعم إتاحة الوصول (Accessibility)',
      description:
        'اكتب دالة أو وحدة JavaScript تدير التحقق من مدخلات نموذج تسجيل (الاسم، البريد، كلمة المرور، المجال) وتُعيد رسائل خطأ عربية واضحة وسمات إتاحة الوصول (aria-invalid وaria-describedby) للحقول غير الصالحة.',
      requirements: [
        'التحقق من الاسم (3 أحرف على الأقل)، البريد بصيغة صحيحة، وكلمة المرور (8 أحرف على الأقل مع رقم).',
        'إرجاع كائن { isValid, errors, ariaAttributes } يربط كل حقل خاطئ بسمات aria-invalid وaria-describedby.',
        'تنظيف المسافات الزائدة ومنع أخطاء التشغيل عند تمرير قيم null أو undefined.',
        'إرجاع اسم أول حقل خاطئ (firstInvalidField) لنقل التركيز إليه تلقائياً بلوحة المفاتيح.',
      ],
      starter_code:
        '// اكتب دالة التحقق من النموذج مع دعم إتاحة الوصول\nfunction validateSignupForm(fields) {\n  // TODO: تحقق من جميع الحقول وأرجع الأخطاء وسمات ARIA\n  return { isValid: false, errors: {}, ariaAttributes: {}, firstInvalidField: null };\n}',
      difficulty: 'Junior',
      is_fallback: true,
    },
    {
      id: 'task_frontend_fallback_3',
      specialization_id: 'frontend',
      topic_tag: 'kanban_state_reducer',
      title: 'إدارة حالة لوحة مهام (Kanban State Reducer) مع دعم التراجع والتحديث الحتمي',
      description:
        'صمّم دالة reducer نقية (Immutable State Management) تدير حالة لوحة مهام بثلاثة أعمدة (todo وin_progress وdone) وتدعم إضافة مهمة، نقلها بين الأعمدة، وتبديل أولويتها مع الحفاظ على عدم تعديل الحالة السابقة مباشرة.',
      requirements: [
        'تنفيذ الأفعال ADD_TASK وMOVE_TASK وDELETE_TASK دون تعديل كائن الحالة الأصلي (Immutability).',
        'منع إضافة مهمة بعنوان فارغ أو نقل مهمة إلى عمود غير معرّف مع إرجاع الحالة دون كسر.',
        'حفظ سجل history مبسّط لآخر 5 حالات لدعم إجراء UNDO وإعادة الحالة السابقة بدقة.',
        'تحديث عدادات كل عمود (counts) وإرجاع الحالة الجديدة بشكل منظم.',
      ],
      starter_code:
        '// اكتب دالة إدارة الحالة النقية للوحة المهام مع دعم UNDO\nfunction boardReducer(state, action) {\n  // TODO: عالج ADD_TASK و MOVE_TASK و DELETE_TASK و UNDO دون تعديل state مباشرة\n  return state;\n}',
      difficulty: 'Mid-Junior',
      is_fallback: true,
    },
    {
      id: 'task_frontend_fallback_4',
      specialization_id: 'frontend',
      topic_tag: 'sortable_paginated_table_engine',
      title: 'محرك جداول تفاعلي للترتيب متعدد الأعمدة والتقسيم إلى صفحات (Table Sorting & Pagination)',
      description:
        'تحتاج لوحة تحكم إلى دالة JavaScript تستقبل مصفوفة سجلات مرشحين وتُعيد صفحة مرتّبة من الجدول بناءً على عمود الترتيب والاتجاه (تصاعدي/تنازلي) ورقم الصفحة وحجمها مع معالجة القيم الفارغة.',
      requirements: [
        'دعم الترتيب النصي العربي/الإنجليزي والترتيب الرقمي (مثل الدرجة أو التاريخ) دون تعديل المصفوفة الأصلية.',
        'وضع الصفوف ذات القيم المفقودة (null/undefined) دائماً في نهاية الترتيب لتجنّب تشويه الجدول.',
        'حساب بيانات التقسيم بدقة: { rows, page, pageSize, totalItems, totalPages, hasNext, hasPrev }.',
        'معالجة أرقام الصفحات خارج النطاق (أقل من 1 أو أكبر من totalPages) وتصحيحها بأمان.',
      ],
      starter_code:
        '// اكتب محرك الترتيب والتقسيم إلى صفحات للجدول\nfunction buildTablePage(records, { sortBy = null, sortDir = "asc", page = 1, pageSize = 10 } = {}) {\n  // TODO: نفّذ الترتيب الآمن وحساب شريحة الصفحة وبيانات التصفح\n  return { rows: [], page: 1, pageSize, totalItems: 0, totalPages: 0, hasNext: false, hasPrev: false };\n}',
      difficulty: 'Junior',
      is_fallback: true,
    },
    {
      id: 'task_frontend_fallback_5',
      specialization_id: 'frontend',
      topic_tag: 'multi_criteria_catalog_filter',
      title: 'بناء محرك تصفية متعدد المعايير لفرص التدريب مع حساب عدادات الفئات (Faceted Filtering)',
      description:
        'اكتب دالة JavaScript تصفّي قائمة فرص تدريبية حسب التخصص، نمط العمل (حضوري/هجين/عن بُعد)، الحد الأدنى للدرجة، وكلمة بحث اختيارية، وتُعيد النتائج المطابقة مع عدّاد الفرص المتاحة لكل تخصص.',
      requirements: [
        'تطبيق جميع المرشحات النشطة معاً وتجاهل المرشحات الفارغة أو ذات القيمة "all".',
        'تطبيع نص البحث (إزالة المسافات الزائدة وعدم الحساسية لحالة الأحرف) والبحث في العنوان والوسوم.',
        'حساب خريطة facets تُظهر عدد الفرص المطابقة لكل تخصص بعد التصفية.',
        'حماية الدالة ضد المصفوفات الفارغة أو العناصر الناقصة دون رمي استثناءات.',
      ],
      starter_code:
        '// اكتب دالة التصفية متعددة المعايير وحساب العدادات\nfunction filterOpportunitiesCatalog(items, filters = {}) {\n  // TODO: طبّق المرشحات النشطة واحسب facets لكل تخصص\n  return { results: [], total: 0, facets: {} };\n}',
      difficulty: 'Junior',
      is_fallback: true,
    },
    {
      id: 'task_frontend_fallback_1',
      specialization_id: 'frontend',
      topic_tag: 'cart_pricing_dedup',
      title: 'بناء محرك تسعير سلة مشتريات مع دمج المنتجات المكررة وكوبونات الخصم',
      description:
        'تحتاج واجهة متجر إلكتروني إلى دالة موثوقة بالـ JavaScript/TypeScript تستقبل عناصر سلة مشتريات (قد تحتوي على نفس المنتج مكرراً) مع كود خصم اختياري، وتُعيد ملخص الفاتورة بدقة دون أخطاء عشرية.',
      requirements: [
        'دمج العناصر التي تحمل نفس المعرف (productId) بجمع كمياتها بدلاً من تكرارها.',
        'تجاهل أي عنصر كميته <= 0 أو سعره سالب مع تسجيل تنبيه واضح في warnings.',
        'تطبيق كوبون SAVE15 لخصم 15% فقط إذا تجاوز المجموع الفرعي 200، وكوبون FLAT30 لخصم ثابت 30 دون أن يقل الإجمالي عن 0.',
        'تقريب القيم المالية لمنزلتين عشريتين وإرجاع { items, subtotal, discount, total, warnings }.',
      ],
      starter_code:
        '// اكتب دالة calculateCartSummary بحيث تحقق كافة المتطلبات والحالات الحدية\nfunction calculateCartSummary(rawItems, couponCode = null) {\n  // TODO: التحقق من صحة المدخلات ودمج العناصر المكررة وحساب الخصم\n  return { items: [], subtotal: 0, discount: 0, total: 0, warnings: [] };\n}',
      difficulty: 'Junior',
      is_fallback: true,
    },
    {
      id: 'task_data_fallback_1',
      specialization_id: 'data',
      topic_tag: 'sql_ecommerce_cleaning_kpis',
      title: 'تنظيف بيانات الطلبات وكتابة استعلام SQL لحساب الإيرادات الصافية والاحتفاظ بالعملاء',
      description:
        'لديك جدولان: orders(order_id, customer_id, order_date, amount, status) وcustomers(customer_id, city, signup_date). تحتوي البيانات على صفوف مكررة، وقيم سالبة، وحالات ملغاة. اكتب خطة التنظيف واستعلام SQL دقيق لاستخراج أداء كل مدينة.',
      requirements: [
        'تحديد خطوات تنظيف البيانات: إزالة التكرار على order_id، استبعاد الطلبات الملغاة أو ذات amount <= 0، وتوحيد تنسيق التواريخ.',
        'كتابة استعلام SQL يحسب لكل مدينة: عدد العملاء الفريدين، إجمالي الإيرادات الصافية، ومتوسط قيمة الطلب (AOV).',
        'تصفية المدن التي تحتوي على 5 طلبات مكتملة على الأقل باستخدام HAVING وترتيب النتائج تنازلياً حسب الإيرادات.',
        'تحديد الرسم البياني الأنسب لعرض مقارنة المدن وشرح سبب تجنب المتوسط وحده عند وجود قيم متطرفة.',
      ],
      starter_code:
        '-- 1. خطة تنظيف البيانات والتحقق من جودتها:\n-- TODO: اذكر خطوات فحص القيم المفقودة والمكررة والشاذة\n\n-- 2. استعلام SQL الرئيسي:\nWITH cleaned_orders AS (\n  -- TODO: اكتب استعلام التنظيف ومنع التكرار\n)\nSELECT\n  -- TODO: احسب المؤشرات المطلوبة لكل مدينة\nFROM cleaned_orders;\n\n-- 3. توصية التصوّر البصري والملاحظة الإحصائية:\n-- TODO',
      difficulty: 'Junior',
      is_fallback: true,
    },
    {
      id: 'task_data_fallback_2',
      specialization_id: 'data',
      topic_tag: 'funnel_dropoff_analysis',
      title: 'تحليل تسرب المستخدمين في مسار التسجيل وتحديد أسباب الانخفاض إحصائياً',
      description:
        'لوحظ انخفاض معدل إكمال التسجيل في تطبيق من 62% إلى 44% خلال أسبوعين. لديك جدول events(user_id, event_name, device_type, event_time). صمّم استعلام SQL لحساب معدل التحويل عبر المراحل وحدّد كيف تتحقق من السبب دون تحيّز.',
      requirements: [
        'كتابة استعلام SQL لحساب عدد المستخدمين الفريدين ومعدل التحويل بين المراحل: visit -> signup_start -> signup_complete حسب device_type.',
        'اكتشاف الشريحة أو الجهاز الأكثر تسبباً في التسرب باستخدام نسب التحويل المقارنة.',
        'توضيح الفرق بين الارتباط والسببية وكيفية تصميم عينة أو تجربة للتحقق من السبب الحقيقي.',
        'اقتراح مؤشرين رئيسيين (KPIs) ونوع المخطط الزمني الأنسب لمتابعة التحسن بعد الإصلاح.',
      ],
      starter_code:
        '-- تحليل مسار التحويل (Funnel Drop-off)\nSELECT\n  -- TODO: احسب المراحل ونسب التحويل حسب نوع الجهاز\nFROM events;\n\n-- التحليل الإحصائي وتجنّب التحيّز:\n-- TODO',
      difficulty: 'Mid-Junior',
      is_fallback: true,
    },
    {
      id: 'task_design_fallback_1',
      specialization_id: 'design',
      topic_tag: 'rtl_checkout_error_recovery',
      title: 'تصميم مواصفة تدفق الدفع العربي (RTL) ومعالجة فشل البطاقة دون فقدان البيانات',
      description:
        'اكتب مواصفة تصميمية وتفاعلية متكاملة لشاشة إتمام الطلب في تطبيق عربي بحيث تقلّل التخلي عن السلة عند حدوث أخطاء في الدفع أو بطء الاتصال.',
      requirements: [
        'تحديد خطوات التدفق (User Flow) من السلة حتى التأكيد بأقل عدد حقول وخطوات ممكنة.',
        'توصيف الحالات الأربع للواجهة: التحميل (Loading)، الفراغ (Empty)، الخطأ والاسترداد (Error Recovery)، والنجاح.',
        'تحديد ضوابط إتاحة الوصول (تباين WCAG AA، رسائل خطأ واضحة ومحددة، ومحاذاة RTL لحقول الأرقام وتاريخ البطاقة).',
        'توضيح آلية الحفاظ على مدخلات المستخدم وإتاحة التراجع (Undo/Retry) مع معيار نجاح لاختبار قابلية الاستخدام.',
      ],
      starter_code:
        '# مواصفة تجربة المستخدم — شاشة إتمام الطلب (RTL)\n## 1. تدفق المستخدم (User Flow)\n- الخطوة 1:\n\n## 2. حالات الواجهة والاسترداد من الخطأ\n- حالة التحميل:\n- حالة فشل الدفع:\n\n## 3. إتاحة الوصول (WCAG AA) وضوابط RTL\n- \n\n## 4. معيار اختبار قابلية الاستخدام\n- ',
      difficulty: 'Junior',
      is_fallback: true,
    },
    {
      id: 'task_design_fallback_2',
      specialization_id: 'design',
      topic_tag: 'onboarding_usability_audit',
      title: 'تحسين رحلة التسجيل الأولى (Onboarding) لتطبيق تعليمي وتقليل التعثر',
      description:
        'أظهرت مقابلات المستخدمين أن 40% من الخريجين يتوقفون في شاشة إنشاء الملف بسبب طول النموذج وغموض رسائل الخطأ. أعد تصميم تجربة الرحلة ووثّق قراراتك التصميمية.',
      requirements: [
        'تحديد نقاط التعثر الحالية في خريطة رحلة المستخدم واقتراح تقسيم واضح للخطوات (Progressive Disclosure).',
        'توصيف التسلسل الهرمي البصري والمساحات البيضاء والاتساق بين الشاشات على الهاتف وسطح المكتب.',
        'كتابة أمثلة عملية لرسائل خطأ ومساعدة دقيقة (Microcopy) بدلاً من الرسائل العامة.',
        'تحديد 3 أسئلة مقابلة مستخدم محايدة ومفتوحة ومؤشر قياس قبل/بعد للتحقق من نجاح إعادة التصميم.',
      ],
      starter_code:
        '# إعادة تصميم رحلة التسجيل الأولى (Onboarding)\n## 1. نقاط التعثر والتدفق المقترح\n- \n\n## 2. التسلسل البصري ورسائل الخطأ (Microcopy)\n- \n\n## 3. أسئلة البحث المحايدة ومؤشرات النجاح\n- ',
      difficulty: 'Junior',
      is_fallback: true,
    },
    {
      id: 'task_marketing_fallback_1',
      specialization_id: 'marketing',
      topic_tag: 'startup_launch_campaign_plan',
      title: 'إعداد خطة حملة تسويق رقمي قابلة للقياس لإطلاق منصة تدريبية للخريجين',
      description:
        'تستعد شركة ناشئة لإطلاق معسكر تدريبي مجاني للخريجين الجدد خلال 14 يوماً بميزانية محدودة. صمّم خطة حملة رقمية متكاملة تجمع بين المحتوى وSEO والقياس الدقيق للأداء.',
      requirements: [
        'تحديد الهدف الذكي (SMART Goal)، والشريحة المستهدفة بدقة، والقنوات التسويقية المناسبة ومبرر اختيار كل قناة.',
        'بناء تقويم محتوى لمدة أسبوع متوازن بين محتوى تعليمي وتفاعلي وتحفيزي مع دعوة واضحة للإجراء (CTA).',
        'تحديد 4 كلمات مفتاحية وصفية لـ SEO وعنوان صفحة مقصودة (Landing Page) متوافق مع نية البحث.',
        'تصميم هيكل روابط UTM ومؤشرات القياس (CTR، معدل التحويل، CAC) مع سيناريو اختبار A/B وخطة تصحيح إذا انخفض الأداء.',
      ],
      starter_code:
        '# خطة الحملة التسويقية الرقمية\n## 1. الهدف والجمهور المستهدف والقنوات\n- \n\n## 2. تقويم المحتوى المتوازن والـ CTA\n- \n\n## 3. تحسين محركات البحث (SEO) والصفحة المقصودة\n- \n\n## 4. تتبع UTM ومؤشرات القياس (CTR / Conversion / CAC) واختبار A/B\n- ',
      difficulty: 'Junior',
      is_fallback: true,
    },
    {
      id: 'task_marketing_fallback_2',
      specialization_id: 'marketing',
      topic_tag: 'conversion_funnel_optimization',
      title: 'تشخيص انخفاض معدل التحويل في حملة إعلانية وبناء خطة تحسين مبنية على البيانات',
      description:
        'حققت حملة إعلانية نسبة نقر مرتفعة (CTR = 4.2%) لكن معدل التحويل على الصفحة المقصودة انخفض إلى 0.8% مع ارتفاع CAC. حلّل المشكلة وضع خطة تحسين عملية.',
      requirements: [
        'تشخيص الفجوة بين الإعلان والصفحة المقصودة (Message Match، سرعة التحميل، وضوح الـ CTA).',
        'اقتراح 3 فرضيات قابلة للاختبار عبر A/B Testing مع تحديد المؤشر الحاسم لكل تجربة.',
        'وضع هيكل تتبّع UTM لفصل أداء كل إعلان وقناة بدقة قبل اتخاذ قرار زيادة أو إيقاف الإنفاق.',
        'تحديد خطة محتوى توعوي لبناء الثقة ومعالجة أسئلة وتعليقات الجمهور المتكررة.',
      ],
      starter_code:
        '# تشخيص وتحسين مسار التحويل (Conversion Optimization)\n## 1. تحليل الفجوة بين CTR ومعدل التحويل\n- \n\n## 2. فرضيات اختبار A/B ومؤشرات الحسم\n- \n\n## 3. هيكل UTM وخطة تحسين المحتوى والثقة\n- ',
      difficulty: 'Mid-Junior',
      is_fallback: true,
    },
  ];
}

function seedOpportunities() {
  const now = new Date().toISOString();
  return [
    {
      id: 'demo-op-1',
      company_id: null,
      title: 'تطوير واجهة ومنطق متجر إلكتروني',
      company: 'مدار',
      company_en: 'madar',
      logo: 'm',
      color: 'blue',
      specialization_id: 'frontend',
      type: 'مشروع عملي',
      location: 'عن بُعد',
      mode: 'عن بُعد',
      duration: '4 أسابيع',
      description:
        'ابنِ تجربة متجر إلكتروني متجاوبة مع منطق تسعير موثوق واختبارات وحدوية من خلال تسليمات أسبوعية ومراجعة كود.',
      requirements: [
        'اجتياز الاختبار العملي لتطوير الويب بدرجة 70 فأعلى',
        'إتقان JavaScript/TypeScript وهياكل البيانات',
        'الالتزام بمراجعة الكود والتسليمات الأسبوعية',
      ],
      tags: ['TypeScript', 'React', 'Node.js'],
      demo: true,
      created_at: now,
    },
    {
      id: 'demo-op-2',
      company_id: null,
      title: 'مطور ويب مبتدئ (Full-Stack)',
      company: 'مَدى',
      company_en: 'mada',
      logo: '◒',
      color: 'blue',
      specialization_id: 'frontend',
      type: 'وظيفة مبتدئة',
      location: 'الرياض',
      mode: 'هجين',
      duration: 'دوام كامل',
      description:
        'طوّر واجهات وخدمات ويب مرنة ضمن فريق هندسي، وشارك في مراجعات الكود وتصميم نقاط نهاية API آمنة.',
      requirements: [
        'ملف إثبات كفاءة موثق بدرجة 70 فأعلى',
        'فهم عملي لمعالجة الأخطاء والحالات الحدية',
        'مهارات التواصل والعمل الجماعي',
      ],
      tags: ['JavaScript', 'REST API', 'PostgreSQL'],
      demo: true,
      created_at: now,
    },
    {
      id: 'demo-op-3',
      company_id: null,
      title: 'متدرب تصميم تجربة المستخدم (UI/UX)',
      company: 'نقطة',
      company_en: 'nuqta',
      logo: 'n',
      color: 'purple',
      specialization_id: 'design',
      type: 'تدريب تعاوني',
      location: 'الرياض',
      mode: 'هجين',
      duration: '3 أشهر',
      description:
        'شارك فريق المنتج في هندسة تدفقات المستخدم العربية (RTL)، وتصميم حالات الواجهة وإمكانية الوصول في منتج حقيقي.',
      requirements: [
        'اجتياز اختبار UI/UX العملي بدرجة 70 فأعلى',
        'الإلمام بمبادئ إمكانية الوصول WCAG AA',
        'القدرة على توثيق القرارات التصميمية',
      ],
      tags: ['Figma', 'RTL UX', 'Accessibility'],
      demo: true,
      created_at: now,
    },
    {
      id: 'demo-op-4',
      company_id: null,
      title: 'متدرب هندسة ذكاء اصطناعي وبيانات',
      company: 'نواة',
      company_en: 'nawa',
      logo: '✳',
      color: 'green',
      specialization_id: 'data',
      type: 'تدريب مهني',
      location: 'جدة',
      mode: 'حضوري',
      duration: 'شهران',
      description:
        'شارك في بناء خطوط استخراج بيانات مهيكلة بضمانات تحقق حتمية وقياس جودة مخرجات النماذج اللغوية.',
      requirements: [
        'اجتياز اختبار هندسة الذكاء الاصطناعي والبيانات بدرجة 70 فأعلى',
        'فهم عقود JSON Schema ومنع الهلوسة',
        'التفكير التحليلي والمنهجي',
      ],
      tags: ['Gemini API', 'JSON Schema', 'Data Pipelines'],
      demo: true,
      created_at: now,
    },
    {
      id: 'demo-op-5',
      company_id: null,
      title: 'إعداد حملة تسويقية رقمية',
      company: 'أثر',
      company_en: 'athar',
      logo: 'a',
      color: 'orange',
      specialization_id: 'marketing',
      type: 'مشروع عملي',
      location: 'عن بُعد',
      mode: 'عن بُعد',
      duration: '3 أسابيع',
      description:
        'خطّط لحملة تسويقية لمنتج رقمي، وحدّد الجمهور والرسائل والقنوات ومؤشرات النجاح في ملف أعمال قابل للمشاركة.',
      requirements: [
        'اجتياز الاختبار العملي للتسويق الرقمي بدرجة 70 فأعلى',
        'مهارات كتابة المحتوى وتحليل سلوك الجمهور',
        'إتقان مؤشرات القياس وUTM',
      ],
      tags: ['Content', 'SEO', 'Analytics'],
      demo: true,
      created_at: now,
    },
    {
      id: 'demo-op-6',
      company_id: null,
      title: 'بحث وتحسين تجربة تطبيق',
      company: 'وِصل',
      company_en: 'wasl',
      logo: 'w',
      color: 'purple',
      specialization_id: 'design',
      type: 'مشروع عملي',
      location: 'عن بُعد',
      mode: 'عن بُعد',
      duration: 'أسبوعان',
      description:
        'اكتشف نقاط التحسين في تجربة تطبيق رقمي، وأعدّ دراسة حالة تعرض خطوات البحث والتحليل والتصميم.',
      requirements: [
        'اجتياز الاختبار العملي لتصميم تجربة المستخدم بدرجة 70 فأعلى',
        'القدرة على توثيق القرارات التصميمية',
        'معرفة بمبادئ إتاحة الوصول',
      ],
      tags: ['Research', 'Prototyping', 'Figma'],
      demo: true,
      created_at: now,
    },
  ];
}

export const DEMO_ADMIN_EMAIL = 'admin@jisr.app';

export function createMemoryStore({ adminPassword = process.env.ADMIN_DEMO_PASSWORD, seedDemos = true } = {}) {
  const users = new Map();
  const sessions = new Map();
  const specializations = new Map(seedSpecializations().map((s) => [s.id, s]));
  const tracks = new Map(seedTracks().map((t) => [t.id, t]));
  const techStacks = new Map(seedTechStacks().map((s) => [s.id, s]));
  const fallbackTasks = seedFallbackTasks();
  const v2MultiPartTasks = seedV2MultiPartTasks();
  const v2McqBanks = seedV2McqBanks();
  const opportunities = new Map(seedOpportunities().map((o) => [o.id, o]));
  const attempts = new Map();
  const bookmarks = new Map(); // userId -> Set<opportunityId>
  const applications = new Map(); // id -> application
  const shortlists = new Set(); // `${companyId}::${graduateId}::${specializationId}`

  // Pre-seed demo company & qualified graduates across the 4 core Tech Stacks
  if (seedDemos) {
    const demo = seedV2DemoAccounts();
    for (const u of demo.users) users.set(u.id, u);
    for (const a of demo.attempts) attempts.set(a.id, a);
  }

  // Seed verified admin@jisr.app account when ADMIN_DEMO_PASSWORD is configured in env
  const configuredAdminPassword = typeof adminPassword === 'string' ? adminPassword.trim() : '';
  if (configuredAdminPassword.length >= 8) {
    const adminId = randomUUID();
    users.set(adminId, {
      id: adminId,
      name: 'مشرف منصة جِسر (لجنة التحكيم)',
      email: DEMO_ADMIN_EMAIL,
      password: hashMemoryPassword(configuredAdminPassword),
      role: 'admin',
      created_at: new Date().toISOString(),
      profile: {
        user_id: adminId,
        major: '',
        city: 'الرياض',
        bio: 'حساب مشرف معتمد لاختبار التوجيه الديناميكي للتخصصات.',
        specializations: [],
        selected_track_id: null,
        selected_stack_ids: [],
        visible: false,
        company: '',
      },
    });
  }

  return {
    mode: 'memory',
    async health() {
      return true;
    },
    async getUser(id) {
      return users.get(id) || null;
    },
    async getUserByEmail(email) {
      const normalized = String(email || '').trim().toLowerCase();
      return [...users.values()].find((u) => u.email === normalized) || null;
    },
    async getSession(tokenHash) {
      const s = sessions.get(tokenHash);
      if (!s) return null;
      if (s.expires <= Date.now()) {
        sessions.delete(tokenHash);
        return null;
      }
      return users.get(s.userId) || null;
    },
    async setSession(tokenHash, userId, expires) {
      for (const [k, v] of sessions.entries()) {
        if (v.expires <= Date.now()) sessions.delete(k);
      }
      sessions.set(tokenHash, { userId, expires });
    },
    async deleteSession(tokenHash) {
      sessions.delete(tokenHash);
    },
    async register(data) {
      const normalizedEmail = String(data.p_email || '').trim().toLowerCase();
      if ([...users.values()].some((u) => u.email === normalizedEmail)) {
        throw createDbError('duplicate email', '23505', 409);
      }
      const user = {
        id: data.p_id,
        name: data.p_name,
        email: normalizedEmail,
        password: data.p_password,
        role: data.p_role,
        created_at: new Date().toISOString(),
        profile: {
          user_id: data.p_id,
          major: data.p_major || '',
          city: data.p_city || '',
          bio: '',
          specializations: Array.isArray(data.p_specializations) ? data.p_specializations : [],
          selected_track_id: data.p_selected_track_id || null,
          selected_stack_ids: Array.isArray(data.p_selected_stack_ids) ? data.p_selected_stack_ids : [],
          visible: false,
          company: data.p_company || '',
        },
      };
      users.set(user.id, user);
      return user;
    },
    async updateProfile(data) {
      const user = users.get(data.p_user_id);
      if (!user) return null;
      user.name = data.p_name;
      user.profile = {
        ...user.profile,
        major: data.p_major || '',
        city: data.p_city || '',
        bio: data.p_bio || '',
        specializations: Array.isArray(data.p_specializations) ? data.p_specializations : [],
        selected_track_id:
          data.p_selected_track_id !== undefined
            ? data.p_selected_track_id
            : user.profile?.selected_track_id || null,
        selected_stack_ids: Array.isArray(data.p_selected_stack_ids)
          ? data.p_selected_stack_ids
          : user.profile?.selected_stack_ids || [],
        visible: Boolean(data.p_visible),
        company: data.p_company || '',
      };
      return user;
    },
    async hasAdminUser() {
      return [...users.values()].some((u) => u.role === 'admin');
    },
    async updateUserRole(userId, newRole) {
      const user = users.get(userId);
      if (!user) return null;
      user.role = newRole;
      return user;
    },
    async listUsersForAdmin({ role = 'all', q = '' } = {}) {
      const allUsers = [...users.values()];
      const allAttempts = [...attempts.values()];
      const allApps = [...applications.values()];
      const allTracks = [...tracks.values()];
      const allStacks = [...techStacks.values()];

      const attemptsByUser = new Map();
      for (const a of allAttempts) {
        if (!attemptsByUser.has(a.user_id)) attemptsByUser.set(a.user_id, []);
        attemptsByUser.get(a.user_id).push(a);
      }

      const appsCountByUser = new Map();
      for (const ap of allApps) {
        appsCountByUser.set(ap.user_id, (appsCountByUser.get(ap.user_id) || 0) + 1);
      }

      const needle = String(q || '').trim().toLowerCase();
      const mapped = allUsers
        .map((u) => {
          const userAttempts = (attemptsByUser.get(u.id) || [])
            .slice()
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          const passed = userAttempts.filter((a) => a.status === 'passed');
          const failed = userAttempts.filter((a) => a.status === 'failed');
          const inProgress = userAttempts.filter((a) =>
            ['mcq_in_progress', 'in_progress', 'awaiting_defense'].includes(a.status)
          );
          const scored = userAttempts
            .map((a) => a.skill_score)
            .filter((s) => typeof s === 'number');
          const bestScore = scored.length ? Math.max(...scored) : null;
          const latest = userAttempts[0] || null;

          return {
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            created_at: u.created_at,
            major: u.profile?.major || '',
            city: u.profile?.city || '',
            company: u.profile?.company || '',
            bio: u.profile?.bio || '',
            specializations: Array.isArray(u.profile?.specializations) ? u.profile.specializations : [],
            selected_track_id: u.profile?.selected_track_id || null,
            selected_stack_ids: Array.isArray(u.profile?.selected_stack_ids) ? u.profile.selected_stack_ids : [],
            visible: Boolean(u.profile?.visible),
            stats: {
              attempts_count: userAttempts.length,
              passed_count: passed.length,
              failed_count: failed.length,
              in_progress_count: inProgress.length,
              best_score: bestScore,
              latest_attempt_at: latest?.created_at || null,
              latest_status: latest?.status || null,
              applications_count: appsCountByUser.get(u.id) || 0,
            },
            recent_attempts: userAttempts.slice(0, 6).map((a) => ({
              id: a.id,
              stack_id: a.stack_id || null,
              track_id: a.track_id || null,
              specialization_id: a.specialization_id || null,
              skill_score: a.skill_score ?? null,
              status: a.status,
              created_at: a.created_at,
            })),
          };
        })
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      const filtered = mapped.filter((u) => {
        if (role && role !== 'all' && u.role !== role) return false;
        if (!needle) return true;
        const hay = [u.name, u.email, u.company, u.major, u.city, u.selected_track_id || '']
          .join(' ')
          .toLowerCase();
        return hay.includes(needle);
      });

      const finished = allAttempts.filter((a) => a.status === 'passed' || a.status === 'failed');
      const passedTotal = finished.filter((a) => a.status === 'passed').length;

      return {
        users: filtered,
        summary: {
          total_users: allUsers.length,
          graduates_count: allUsers.filter((u) => u.role === 'graduate').length,
          companies_count: allUsers.filter((u) => u.role === 'company').length,
          admins_count: allUsers.filter((u) => u.role === 'admin').length,
          total_attempts: allAttempts.length,
          passed_attempts: passedTotal,
          pass_rate: finished.length ? Math.round((passedTotal / finished.length) * 100) : 0,
          active_tracks: allTracks.filter((t) => t.is_active).length,
          active_stacks: allStacks.filter((s) => s.is_active).length,
        },
      };
    },

    // --- Specializations & Tasks Bank ---
    async listSpecializations({ activeOnly = false } = {}) {
      const list = [...specializations.values()].sort(
        (a, b) => (a.sort_order ?? 100) - (b.sort_order ?? 100)
      );
      return activeOnly ? list.filter((s) => s.is_active) : list;
    },
    async getSpecializationById(id) {
      return specializations.get(id) || null;
    },
    async createSpecialization(spec) {
      if (specializations.has(spec.id)) {
        throw createDbError('duplicate specialization', '23505', 409);
      }
      const now = new Date().toISOString();
      const created = {
        ...spec,
        created_at: now,
        updated_at: now,
      };
      specializations.set(created.id, created);
      return created;
    },
    async updateSpecialization(id, patch) {
      const existing = specializations.get(id);
      if (!existing) return null;
      const updated = {
        ...existing,
        ...patch,
        updated_at: new Date().toISOString(),
      };
      specializations.set(id, updated);
      return updated;
    },
    async getFallbackTasks(specializationId) {
      return fallbackTasks.filter((t) => t.specialization_id === specializationId && t.is_fallback !== false);
    },

    // --- v2.0 Hierarchical Tracks & Tech Stacks ---
    async listTracks({ activeOnly = false } = {}) {
      const list = [...tracks.values()].sort((a, b) => (a.sort_order ?? 100) - (b.sort_order ?? 100));
      return activeOnly ? list.filter((t) => t.is_active) : list;
    },
    async getTrackById(id) {
      return tracks.get(id) || null;
    },
    async createTrack(track) {
      if (tracks.has(track.id)) {
        throw createDbError('duplicate track', '23505', 409);
      }
      const now = new Date().toISOString();
      const created = {
        ...track,
        created_at: now,
        updated_at: now,
      };
      tracks.set(created.id, created);
      return created;
    },
    async updateTrack(id, patch) {
      const existing = tracks.get(id);
      if (!existing) return null;
      const updated = {
        ...existing,
        ...patch,
        updated_at: new Date().toISOString(),
      };
      tracks.set(id, updated);
      return updated;
    },
    async listStacks({ activeOnly = false, trackId = '' } = {}) {
      let list = [...techStacks.values()].sort((a, b) => (a.sort_order ?? 100) - (b.sort_order ?? 100));
      if (activeOnly) list = list.filter((s) => s.is_active);
      if (trackId) list = list.filter((s) => s.track_id === trackId);
      return list;
    },
    async getStackById(id) {
      return techStacks.get(id) || null;
    },
    async createStack(stack) {
      if (techStacks.has(stack.id)) {
        throw createDbError('duplicate stack', '23505', 409);
      }
      const now = new Date().toISOString();
      const created = {
        ...stack,
        rubric_weights: stack.rubric_weights || { mcq: 20, debugging: 25, implementation: 40, defense: 15 },
        competency_pool: Array.isArray(stack.competency_pool) ? stack.competency_pool : [],
        created_at: now,
        updated_at: now,
      };
      techStacks.set(created.id, created);
      return created;
    },
    async updateStack(id, patch) {
      const existing = techStacks.get(id);
      if (!existing) return null;
      const updated = {
        ...existing,
        ...patch,
        updated_at: new Date().toISOString(),
      };
      techStacks.set(id, updated);
      return updated;
    },
    async getMultiPartFallbackTasks(stackId) {
      return v2MultiPartTasks[stackId] || [];
    },
    async getFallbackMcqBank(stackId) {
      return v2McqBanks[stackId] || [];
    },

    // --- Opportunities & Graduate Workspace ---
    async opportunities() {
      return [...opportunities.values()]
        .sort((a, b) => {
          if (Boolean(a.demo) !== Boolean(b.demo)) return a.demo ? 1 : -1;
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        })
        .map((o) => ({ ...o, companyEn: o.company_en, logo: o.logo || o.company[0] }));
    },
    async me(userId) {
      const userAttempts = [...attempts.values()]
        .filter((a) => a.user_id === userId)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      const userBookmarks = [...(bookmarks.get(userId) || [])];
      const userApplications = [...applications.values()]
        .filter((a) => a.user_id === userId)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      return {
        attempts: userAttempts,
        bookmarks: userBookmarks,
        applications: userApplications,
      };
    },

    // --- Practical Attempts Lifecycle ---
    async activeAttempt(userId, specializationId) {
      return (
        [...attempts.values()].find(
          (a) =>
            a.user_id === userId &&
            a.specialization_id === specializationId &&
            ['in_progress', 'awaiting_defense'].includes(a.status)
        ) || null
      );
    },
    async listUserAttemptsForSpecialization(userId, specializationId) {
      return [...attempts.values()]
        .filter((a) => a.user_id === userId && a.specialization_id === specializationId)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    },
    async openAttempt(params) {
      const existing = await this.activeAttempt(params.p_user_id, params.p_specialization_id);
      if (existing) {
        return { attempt: existing, resumed: true };
      }
      const id = randomUUID();
      const now = new Date().toISOString();
      const attempt = {
        id,
        user_id: params.p_user_id,
        specialization_id: params.p_specialization_id,
        task_payload: params.p_task_payload,
        topic_tag: params.p_topic_tag,
        source: params.p_source,
        status: 'in_progress',
        started_at: now,
        submitted_at: null,
        defense_started_at: null,
        defense_submitted_at: null,
        created_at: now,
        submitted_solution: params.p_starter_code || '',
        paste_attempts_blocked: 0,
        tab_switches_count: 0,
        integrity_level: 'عالية',
        defense_question: null,
        targeted_logic_hint: null,
        defense_answer: null,
        defense_time_used_sec: null,
        skill_score: null,
        strengths: [],
        gaps: [],
        code_review_notes: null,
        defense_assessment: null,
        remedial_plan: null,
        remedial_days: 0,
        locked_until: null,
        evaluation_duration_sec: null,
        ai_fit_summary: null,
        recommended_interview_focus: null,
      };
      attempts.set(id, attempt);
      return { attempt, resumed: false };
    },
    async ownAttempt(userId, attemptId) {
      const a = attempts.get(attemptId);
      return a && a.user_id === userId ? a : null;
    },
    async saveDraft(userId, attemptId, { submittedSolution, pasteAttemptsBlocked, tabSwitchesCount, integrityLevel }) {
      const a = attempts.get(attemptId);
      if (!a || a.user_id !== userId || a.status !== 'in_progress') return false;
      a.submitted_solution = submittedSolution;
      a.paste_attempts_blocked = pasteAttemptsBlocked;
      a.tab_switches_count = tabSwitchesCount;
      a.integrity_level = integrityLevel;
      return true;
    },
    async startDefense(params) {
      const a = attempts.get(params.p_attempt_id);
      if (!a || a.user_id !== params.p_user_id) {
        throw createDbError('التقييم غير موجود.', 'PT404', 404);
      }
      if (a.status === 'awaiting_defense') return a;
      if (a.status !== 'in_progress') {
        throw createDbError('تم تسليم هذا التقييم مسبقاً.', 'PT409', 409);
      }
      const now = new Date().toISOString();
      Object.assign(a, {
        submitted_solution: params.p_solution,
        paste_attempts_blocked: params.p_paste_attempts,
        tab_switches_count: params.p_tab_switches,
        integrity_level: params.p_integrity_level,
        defense_question: params.p_defense_question,
        targeted_logic_hint: params.p_targeted_hint,
        submitted_at: now,
        defense_started_at: now,
        status: 'awaiting_defense',
      });
      return a;
    },
    async saveDefenseAnswer(userId, attemptId, { defenseAnswer, defenseTimeUsedSec }) {
      const a = attempts.get(attemptId);
      if (!a || a.user_id !== userId || a.status !== 'awaiting_defense') return false;
      a.defense_answer = defenseAnswer;
      a.defense_time_used_sec = Math.max(0, defenseTimeUsedSec);
      return true;
    },
    async completeAttempt(params) {
      const a = attempts.get(params.p_attempt_id);
      if (!a || a.user_id !== params.p_user_id) {
        throw createDbError('التقييم غير موجود.', 'PT404', 404);
      }
      if (a.status === 'passed' || a.status === 'failed') return a;
      if (a.status !== 'awaiting_defense') {
        throw createDbError('يجب تسليم الحل العملي وتوليد سؤال الدفاع أولاً.', 'PT409', 409);
      }
      Object.assign(a, {
        defense_answer: params.p_defense_answer,
        defense_time_used_sec: Math.max(0, params.p_defense_time_used_sec),
        defense_submitted_at: new Date().toISOString(),
        skill_score: params.p_skill_score,
        status: params.p_status,
        strengths: params.p_strengths,
        gaps: params.p_gaps,
        code_review_notes: params.p_code_review_notes,
        defense_assessment: params.p_defense_assessment,
        remedial_plan: params.p_status === 'passed' ? null : params.p_remedial_plan,
        remedial_days: params.p_status === 'passed' ? 0 : params.p_remedial_days,
        locked_until: params.p_status === 'passed' ? null : params.p_locked_until,
        evaluation_duration_sec: Math.max(0, params.p_evaluation_duration_sec || 1),
      });
      return a;
    },

    // --- v2.0 Multi-Part + MCQ Assessment Lifecycle ---
    async activeStackAttempt(userId, stackId) {
      return (
        [...attempts.values()].find(
          (a) =>
            a.user_id === userId &&
            a.stack_id === stackId &&
            ['mcq_in_progress', 'in_progress', 'awaiting_defense'].includes(a.status)
        ) || null
      );
    },
    async listUserAttemptsForStack(userId, stackId) {
      return [...attempts.values()]
        .filter((a) => a.user_id === userId && a.stack_id === stackId)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    },
    async openMultiPartAttempt({
      userId,
      trackId,
      stackId,
      specializationId,
      competencyTags = [],
      mcqQuestions = [],
      mcqSource = 'ai',
    }) {
      const existing = await this.activeStackAttempt(userId, stackId);
      if (existing) {
        return { attempt: existing, resumed: true };
      }
      const id = randomUUID();
      const now = new Date().toISOString();
      const attempt = {
        id,
        user_id: userId,
        specialization_id: specializationId || 'web',
        track_id: trackId,
        stack_id: stackId,
        competency_tags: competencyTags,
        task_payload: {
          stack_id: stackId,
          title: 'جارٍ تجهيز الأجزاء العملية...',
          part1_debugging: null,
          part2_implementation: null,
        },
        topic_tag: competencyTags.join('_') || `${stackId}_v2`,
        source: mcqSource,
        status: 'mcq_in_progress',
        started_at: now,
        submitted_at: null,
        defense_started_at: null,
        defense_submitted_at: null,
        created_at: now,
        mcq_questions_json: mcqQuestions,
        mcq_answers_json: [],
        mcq_correct_count: null,
        mcq_score: null,
        part1_submitted_code: '',
        part1_explanation: '',
        part2_submitted_code: '',
        submitted_solution: '',
        paste_attempts_blocked: 0,
        tab_switches_count: 0,
        integrity_level: 'عالية',
        targeted_part_for_defense: null,
        defense_question: null,
        targeted_logic_hint: null,
        defense_answer: null,
        defense_time_used_sec: null,
        skill_score: null,
        scores_breakdown: null,
        strengths: [],
        gaps: [],
        code_review_notes: null,
        defense_assessment: null,
        remedial_plan: null,
        remedial_days: 0,
        locked_until: null,
        evaluation_duration_sec: null,
        ai_fit_summary: null,
        recommended_interview_focus: null,
      };
      attempts.set(id, attempt);
      return { attempt, resumed: false };
    },
    async attachPracticalTasks(attemptId, { taskPayload, topicTag, source, competencyTags }) {
      const a = attempts.get(attemptId);
      if (!a) return null;
      a.task_payload = taskPayload;
      if (topicTag) a.topic_tag = topicTag;
      if (source) a.source = source;
      if (Array.isArray(competencyTags) && competencyTags.length > 0) {
        a.competency_tags = competencyTags;
      }
      if (!a.part1_submitted_code && taskPayload?.part1_debugging?.buggy_code) {
        a.part1_submitted_code = taskPayload.part1_debugging.buggy_code;
      }
      if (!a.part2_submitted_code && taskPayload?.part2_implementation?.starter_code) {
        a.part2_submitted_code = taskPayload.part2_implementation.starter_code;
      }
      return a;
    },
    async submitMcqStage(
      userId,
      attemptId,
      { mcqAnswers, mcqCorrectCount, mcqScore, pasteAttemptsBlocked, tabSwitchesCount, integrityLevel }
    ) {
      const a = attempts.get(attemptId);
      if (!a || a.user_id !== userId) {
        throw createDbError('التقييم غير موجود.', 'PT404', 404);
      }
      if (a.status !== 'mcq_in_progress') {
        return a;
      }
      const now = new Date().toISOString();
      a.mcq_answers_json = mcqAnswers;
      a.mcq_correct_count = mcqCorrectCount;
      a.mcq_score = mcqScore;
      a.paste_attempts_blocked = Math.max(a.paste_attempts_blocked || 0, pasteAttemptsBlocked || 0);
      a.tab_switches_count = Math.max(a.tab_switches_count || 0, tabSwitchesCount || 0);
      a.integrity_level = integrityLevel || a.integrity_level;
      // Reset practical 30-min clock when entering Stage 2 & 3 workspace
      a.started_at = now;
      a.status = 'in_progress';
      if (!a.part1_submitted_code && a.task_payload?.part1_debugging?.buggy_code) {
        a.part1_submitted_code = a.task_payload.part1_debugging.buggy_code;
      }
      if (!a.part2_submitted_code && a.task_payload?.part2_implementation?.starter_code) {
        a.part2_submitted_code = a.task_payload.part2_implementation.starter_code;
      }
      return a;
    },
    async saveMultiPartDraft(
      userId,
      attemptId,
      {
        part1SubmittedCode,
        part1Explanation,
        part2SubmittedCode,
        pasteAttemptsBlocked,
        tabSwitchesCount,
        integrityLevel,
      }
    ) {
      const a = attempts.get(attemptId);
      if (!a || a.user_id !== userId || !['mcq_in_progress', 'in_progress'].includes(a.status)) {
        return false;
      }
      if (typeof part1SubmittedCode === 'string') a.part1_submitted_code = part1SubmittedCode;
      if (typeof part1Explanation === 'string') a.part1_explanation = part1Explanation;
      if (typeof part2SubmittedCode === 'string') a.part2_submitted_code = part2SubmittedCode;
      a.submitted_solution = `${a.part1_submitted_code || ''}\n\n${a.part2_submitted_code || ''}`.trim();
      a.paste_attempts_blocked = pasteAttemptsBlocked;
      a.tab_switches_count = tabSwitchesCount;
      a.integrity_level = integrityLevel;
      return true;
    },
    async startMultiPartDefense({
      userId,
      attemptId,
      part1Code,
      part1Explanation,
      part2Code,
      pasteAttemptsBlocked,
      tabSwitchesCount,
      integrityLevel,
      targetedPart,
      defenseQuestion,
      targetedHint,
    }) {
      const a = attempts.get(attemptId);
      if (!a || a.user_id !== userId) {
        throw createDbError('التقييم غير موجود.', 'PT404', 404);
      }
      if (a.status === 'awaiting_defense') return a;
      if (a.status !== 'in_progress') {
        throw createDbError('تم تسليم هذا التقييم مسبقاً أو لم تنتهِ مرحلة الأسئلة التطبيقية.', 'PT409', 409);
      }
      const now = new Date().toISOString();
      Object.assign(a, {
        part1_submitted_code: part1Code,
        part1_explanation: part1Explanation || '',
        part2_submitted_code: part2Code,
        submitted_solution: `// === الجزء الأول: التشخيص والإصلاح ===\n${part1Code}\n\n// === الجزء الثاني: البناء العملي ===\n${part2Code}`,
        paste_attempts_blocked: pasteAttemptsBlocked,
        tab_switches_count: tabSwitchesCount,
        integrity_level: integrityLevel,
        targeted_part_for_defense: targetedPart || 'part2',
        defense_question: defenseQuestion,
        targeted_logic_hint: targetedHint || '',
        submitted_at: now,
        defense_started_at: now,
        status: 'awaiting_defense',
      });
      return a;
    },
    async completeMultiPartAttempt({
      userId,
      attemptId,
      defenseAnswer,
      defenseTimeUsedSec,
      skillScore,
      scoresBreakdown,
      status,
      strengths,
      gaps,
      codeReviewNotes,
      defenseAssessment,
      remedialPlan,
      remedialDays,
      lockedUntil,
      evaluationDurationSec,
    }) {
      const a = attempts.get(attemptId);
      if (!a || a.user_id !== userId) {
        throw createDbError('التقييم غير موجود.', 'PT404', 404);
      }
      if (a.status === 'passed' || a.status === 'failed') return a;
      if (a.status !== 'awaiting_defense') {
        throw createDbError('يجب تسليم الحل العملي وتوليد سؤال الدفاع أولاً.', 'PT409', 409);
      }
      Object.assign(a, {
        defense_answer: defenseAnswer,
        defense_time_used_sec: Math.max(0, defenseTimeUsedSec),
        defense_submitted_at: new Date().toISOString(),
        skill_score: skillScore,
        scores_breakdown: scoresBreakdown,
        status,
        strengths,
        gaps,
        code_review_notes: codeReviewNotes,
        defense_assessment: defenseAssessment,
        remedial_plan: status === 'passed' ? null : remedialPlan,
        remedial_days: status === 'passed' ? 0 : remedialDays,
        locked_until: status === 'passed' ? null : lockedUntil,
        evaluation_duration_sec: Math.max(1, evaluationDurationSec || 1),
      });
      return a;
    },

    // --- Marketplace & Applications ---
    async toggleBookmark(userId, opportunityId) {
      if (!opportunities.has(opportunityId)) {
        throw createDbError('الفرصة غير موجودة.', 'PT404', 404);
      }
      let set = bookmarks.get(userId);
      if (!set) {
        set = new Set();
        bookmarks.set(userId, set);
      }
      if (set.has(opportunityId)) {
        set.delete(opportunityId);
        return false;
      }
      set.add(opportunityId);
      return true;
    },
    async apply(userId, opportunityId, note) {
      const op = opportunities.get(opportunityId);
      if (!op) {
        throw createDbError('الفرصة غير موجودة.', 'PT404', 404);
      }
      const qualified = [...attempts.values()].some(
        (a) =>
          a.user_id === userId &&
          a.specialization_id === op.specialization_id &&
          a.status === 'passed' &&
          a.skill_score >= 70
      );
      if (!qualified) {
        throw createDbError('اجتز الاختبار العملي لهذا التخصص بدرجة 70 فأعلى قبل التقديم.', 'PT403', 403);
      }
      const duplicate = [...applications.values()].some(
        (a) => a.user_id === userId && a.opportunity_id === opportunityId
      );
      if (duplicate) {
        throw createDbError('سبق أن تقدّمت لهذه الفرصة.', '23505', 409);
      }
      const appRow = {
        id: randomUUID(),
        user_id: userId,
        opportunity_id: opportunityId,
        note: note || '',
        status: op.demo ? 'demo' : 'pending',
        created_at: new Date().toISOString(),
      };
      applications.set(appRow.id, appRow);
      return { id: appRow.id, demo: Boolean(op.demo) };
    },

    // --- Company Portal ---
    async candidates({
      p_company_id,
      p_specialization_id = '',
      p_track_id = '',
      p_stack_id = '',
      p_q = '',
      p_min = 70,
    }) {
      const minScore = Math.max(70, Math.min(100, Number(p_min) || 70));
      const bestByPair = new Map();
      for (const a of attempts.values()) {
        if (a.status !== 'passed' || a.skill_score < minScore) continue;
        const domainKey = a.stack_id || a.specialization_id;
        if (!domainKey) continue;
        const key = `${a.user_id}::${domainKey}`;
        const prev = bestByPair.get(key);
        if (
          !prev ||
          a.skill_score > prev.skill_score ||
          (a.skill_score === prev.skill_score &&
            new Date(a.defense_submitted_at || a.created_at).getTime() >
              new Date(prev.defense_submitted_at || prev.created_at).getTime())
        ) {
          bestByPair.set(key, a);
        }
      }
      const query = String(p_q || '').trim().toLowerCase();
      const rows = [];
      for (const a of bestByPair.values()) {
        const u = users.get(a.user_id);
        if (!u || u.role !== 'graduate' || !u.profile?.visible) continue;
        if (p_specialization_id && a.specialization_id !== p_specialization_id) continue;
        if (p_track_id && a.track_id !== p_track_id) continue;
        if (p_stack_id && a.stack_id !== p_stack_id) continue;
        const stackObj = a.stack_id ? techStacks.get(a.stack_id) : null;
        const trackObj = a.track_id ? tracks.get(a.track_id) : null;
        const taskTitle = a.task_payload?.title || '';
        if (query) {
          const hay = `${u.name} ${u.profile.major} ${u.profile.city} ${taskTitle} ${stackObj?.name_ar || ''} ${stackObj?.name_en || ''}`.toLowerCase();
          if (!hay.includes(query)) continue;
        }
        rows.push({
          id: u.id,
          name: u.name,
          major: u.profile.major || '',
          city: u.profile.city || '',
          bio: u.profile.bio || '',
          specialization_id: a.specialization_id,
          track_id: a.track_id || null,
          track_name_ar: trackObj?.name_ar || null,
          stack_id: a.stack_id || null,
          stack_name_ar: stackObj?.name_ar || null,
          attempt_id: a.id,
          skill_score: a.skill_score,
          mcq_correct_count: a.mcq_correct_count ?? null,
          mcq_score: a.mcq_score ?? null,
          scores_breakdown: a.scores_breakdown ?? null,
          integrity_level: a.integrity_level,
          paste_attempts_blocked: a.paste_attempts_blocked,
          tab_switches_count: a.tab_switches_count,
          task_title: taskTitle,
          topic_tag: a.topic_tag,
          strengths: a.strengths || [],
          gaps: a.gaps || [],
          ai_fit_summary: a.ai_fit_summary ?? null,
          recommended_interview_focus: a.recommended_interview_focus ?? null,
          assessed_at: a.defense_submitted_at || a.submitted_at || a.created_at,
          shortlisted: shortlists.has(`${p_company_id}::${u.id}::${a.specialization_id}`),
        });
      }
      return rows.sort((a, b) => b.skill_score - a.skill_score || a.name.localeCompare(b.name));
    },
    async getCandidateProof(companyId, graduateId, attemptId) {
      const graduate = users.get(graduateId);
      if (!graduate || graduate.role !== 'graduate' || !graduate.profile?.visible) {
        return null;
      }
      const attempt = attempts.get(attemptId);
      if (!attempt || attempt.user_id !== graduateId || attempt.status !== 'passed' || attempt.skill_score < 70) {
        return null;
      }
      return {
        candidate: {
          id: graduate.id,
          name: graduate.name,
          major: graduate.profile?.major || '',
          city: graduate.profile?.city || '',
          bio: graduate.profile?.bio || '',
        },
        attempt,
        shortlisted: shortlists.has(`${companyId}::${graduateId}::${attempt.specialization_id}`),
      };
    },
    async saveAttemptFitSummary(attemptId, { fitSummary, interviewFocus }) {
      const a = attempts.get(attemptId);
      if (!a) return null;
      a.ai_fit_summary = fitSummary;
      a.recommended_interview_focus = interviewFocus;
      return a;
    },
    async toggleShortlist(companyId, graduateId, specializationId) {
      const graduate = users.get(graduateId);
      const qualified = [...attempts.values()].some(
        (a) =>
          a.user_id === graduateId &&
          a.specialization_id === specializationId &&
          a.status === 'passed' &&
          a.skill_score >= 70
      );
      if (!graduate || graduate.role !== 'graduate' || !graduate.profile?.visible || !qualified) {
        throw createDbError('المرشح غير متاح أو غير مؤهل.', 'PT404', 404);
      }
      const key = `${companyId}::${graduateId}::${specializationId}`;
      if (shortlists.has(key)) {
        shortlists.delete(key);
        return false;
      }
      shortlists.add(key);
      return true;
    },
    async company(userId) {
      const companyOps = [...opportunities.values()]
        .filter((o) => o.company_id === userId)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      if (!companyOps.length) return { opportunities: companyOps, applications: [] };
      const opIds = new Set(companyOps.map((o) => o.id));
      const companyApps = [...applications.values()]
        .filter((a) => opIds.has(a.opportunity_id))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .map((a) => {
          const u = users.get(a.user_id);
          return {
            ...a,
            name: u?.name,
            major: u?.profile?.major,
            city: u?.profile?.city,
          };
        });
      return { opportunities: companyOps, applications: companyApps };
    },
    async createOpportunity(opportunity) {
      const created = {
        ...opportunity,
        company_en: opportunity.company_en || '',
        logo: opportunity.logo || (opportunity.company ? opportunity.company[0] : 'j'),
        created_at: new Date().toISOString(),
      };
      opportunities.set(created.id, created);
      return [created];
    },
    async updateApplication(companyId, applicationId, status) {
      if (!['pending', 'shortlisted', 'accepted', 'rejected'].includes(status)) {
        throw createDbError('حالة غير صالحة.', 'PT400', 400);
      }
      const appRow = applications.get(applicationId);
      if (!appRow) return false;
      const op = opportunities.get(appRow.opportunity_id);
      if (!op || op.company_id !== companyId || op.demo) return false;
      appRow.status = status;
      return true;
    },
  };
}
