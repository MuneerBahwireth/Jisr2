import { randomBytes, randomUUID, scryptSync } from 'node:crypto';

function hashDemoPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export const DEFAULT_RUBRIC_WEIGHTS = Object.freeze({
  mcq: 20,
  debugging: 25,
  implementation: 40,
  defense: 15,
});

export function publicTrackView(track) {
  if (!track) return null;
  return {
    id: track.id,
    name_ar: track.name_ar,
    name_en: track.name_en,
    description: track.description,
    icon: track.icon || 'Code2',
    color: track.color || 'blue',
    is_active: Boolean(track.is_active),
    sort_order: track.sort_order ?? 100,
  };
}

/**
 * Public-safe Tech Stack view — strictly strips system_prompt and rubric_criteria.
 */
export function publicStackView(stack) {
  if (!stack) return null;
  return {
    id: stack.id,
    track_id: stack.track_id,
    legacy_specialization_id: stack.legacy_specialization_id || 'web',
    name_ar: stack.name_ar,
    name_en: stack.name_en,
    description: stack.description,
    language_mode: stack.language_mode || 'javascript',
    task_format: stack.task_format || 'code',
    icon: stack.icon || 'Code2',
    color: stack.color || 'blue',
    is_active: Boolean(stack.is_active),
    sort_order: stack.sort_order ?? 100,
    rubric_weights: stack.rubric_weights || DEFAULT_RUBRIC_WEIGHTS,
    competency_pool: Array.isArray(stack.competency_pool) ? stack.competency_pool : [],
  };
}

/**
 * Strips correct_index from MCQ questions before sending to any browser client.
 */
export function sanitizeMcqForClient(questions) {
  if (!Array.isArray(questions)) return [];
  return questions.map((q, idx) => ({
    id: String(q?.id || `mcq_${idx + 1}`),
    question_text: String(q?.question_text || ''),
    code_snippet: typeof q?.code_snippet === 'string' && q.code_snippet.trim() ? q.code_snippet : null,
    options: Array.isArray(q?.options) ? q.options.slice(0, 4).map((o) => String(o ?? '')) : [],
    competency_tag: String(q?.competency_tag || ''),
  }));
}

export function seedTracks() {
  const now = new Date().toISOString();
  return [
    {
      id: 'track_frontend',
      name_ar: 'تطوير الواجهات الأمامية',
      name_en: 'Frontend Engineering',
      description: 'بناء واجهات تفاعلية حديثة عالية الأداء وإدارة الحالة والوصولية.',
      icon: 'Code2',
      color: 'blue',
      is_active: true,
      sort_order: 1,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'track_backend',
      name_ar: 'تطوير الخلفية وواجهات API',
      name_en: 'Backend & API Engineering',
      description: 'تصميم خوادم آمنة وقواعد بيانات واستعلامات عالية الكفاءة ومعالجة الأخطاء.',
      icon: 'database',
      color: 'green',
      is_active: true,
      sort_order: 2,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'track_data_ai',
      name_ar: 'البيانات والذكاء الاصطناعي',
      name_en: 'Data & AI Engineering',
      description: 'تنظيف البيانات وبناء مسارات التحليل البرمجي ودمج نماذج الذكاء الاصطناعي.',
      icon: 'ChartNoAxesCombined',
      color: 'purple',
      is_active: true,
      sort_order: 3,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'track_ui_ux',
      name_ar: 'تصميم المنتجات وتجربة المستخدم',
      name_en: 'Product Design & UI/UX',
      description: 'هندسة التدفقات التفاعلية ونظم التصميم وإتاحة الوصول وتجربة المستخدم العربية.',
      icon: 'PenTool',
      color: 'orange',
      is_active: true,
      sort_order: 4,
      created_at: now,
      updated_at: now,
    },
  ];
}

export function seedTechStacks() {
  const now = new Date().toISOString();
  return [
    {
      id: 'stack_react',
      track_id: 'track_frontend',
      legacy_specialization_id: 'web',
      name_ar: 'React (تطوير الواجهات)',
      name_en: 'React / Modern JS',
      description: 'مكوّنات React الحديثة، Hooks، إدارة الحالة الحتمية، النماذج التفاعلية، ومنع التسربات والأخطاء.',
      language_mode: 'javascript',
      task_format: 'code',
      icon: 'Code2',
      color: 'blue',
      is_active: true,
      sort_order: 1,
      rubric_weights: { ...DEFAULT_RUBRIC_WEIGHTS },
      system_prompt:
        'أنت مهندس واجهات أمامية أول (Staff React Engineer) ومقيّم معتمد في منصة «جِسر». تقيس الكفاءة العملية الحقيقية في React وJavaScript/JSX الحديثة: إدارة الحالة غير القابلة للتغيير (Immutability)، Hooks lifecycle، تنظيف التأثيرات الجانبية، التحقق من المدخلات، ومنع إعادة التصيير غير الضرورية.',
      rubric_criteria:
        'الجزء الأول (التشخيص والإصلاح — 25%): تشخيص السبب الجذري للخلل في React/JS وإصلاحه دون كسر السلوك مع تبرير تقني واضح.\nالجزء الثاني (البناء العملي — 40%): تحقيق جميع المتطلبات الوظيفية بـ React/JS نظيفة ومعالجة الحالات الحدية.\nالجزء الثالث (الدفاع الفوري — 15%): إثبات الفهم الحقيقي لأسطر الكود والقرارات المعمارية.',
      competency_pool: [
        { id: 'react_hooks_stale', title_ar: 'إدارة الحالة والخطافات (Hooks & Stale Closures)', tag: 'react_hooks_state' },
        { id: 'react_forms_validation', title_ar: 'النماذج التفاعلية والتحقق المتقدم (Forms & Validation)', tag: 'react_forms_validation' },
        { id: 'react_async_race', title_ar: 'الطلبات غير المتزامنة ومنع سباق الحالة (Async & Race Conditions)', tag: 'react_async_fetch' },
        { id: 'react_tables_perf', title_ar: 'الجداول والترتيب والتقسيم والأداء (Tables & Memoization)', tag: 'react_tables_perf' },
        { id: 'react_reducer_undo', title_ar: 'مخفضات الحالة وإلغاء التراجع (useReducer & Immutable Updates)', tag: 'react_reducer_state' },
      ],
      created_at: now,
      updated_at: now,
    },
    {
      id: 'stack_laravel',
      track_id: 'track_backend',
      legacy_specialization_id: 'web',
      name_ar: 'Laravel / PHP (تطوير الخلفية)',
      name_en: 'Laravel / PHP',
      description: 'بناء واجهات API آمنة بـ Laravel وPHP 8، Eloquent، التحقق من الطلبات، Middleware، ومعالجة N+1.',
      language_mode: 'php',
      task_format: 'code',
      icon: 'database',
      color: 'green',
      is_active: true,
      sort_order: 2,
      rubric_weights: { ...DEFAULT_RUBRIC_WEIGHTS },
      system_prompt:
        'أنت مهندس خلفية أول (Senior Laravel / PHP Architect) ومقيّم معتمد في منصة «جِسر». تقيس الكفاءة العملية الحقيقية في PHP 8 وLaravel: Eloquent ORM، منع استعلامات N+1، Middleware، FormRequest Validation، Transactions، ومنع ثغرات Mass Assignment وSQL Injection.',
      rubric_criteria:
        'الجزء الأول (التشخيص والإصلاح — 25%): اكتشاف الخلل الأمني أو الأدائي في كود PHP/Laravel وإصلاحه بدقة مع شرح السبب.\nالجزء الثاني (البناء العملي — 40%): بناء الميزة المطلوبة بأسلوب Laravel نظيف ومعالجة الأخطاء والاستثناءات.\nالجزء الثالث (الدفاع الفوري — 15%): تبرير دقيق لاختيارات Eloquent أو Middleware أو التحقق.',
      competency_pool: [
        { id: 'laravel_eloquent_n1', title_ar: 'استعلامات Eloquent ومنع N+1', tag: 'laravel_eloquent_n1' },
        { id: 'laravel_middleware_auth', title_ar: 'بناء Middleware والتحكم بالصلاحيات', tag: 'laravel_middleware_auth' },
        { id: 'laravel_validation_req', title_ar: 'التحقق من الطلبات وحماية Mass Assignment', tag: 'laravel_validation_security' },
        { id: 'laravel_transactions', title_ar: 'معاملات قاعدة البيانات ومنع التضارب (Transactions)', tag: 'laravel_db_transactions' },
        { id: 'laravel_api_resources', title_ar: 'تصميم API Resources والاستجابات المعيارية', tag: 'laravel_api_resources' },
      ],
      created_at: now,
      updated_at: now,
    },
    {
      id: 'stack_nodejs',
      track_id: 'track_backend',
      legacy_specialization_id: 'web',
      name_ar: 'Node.js / Express (تطوير الخلفية)',
      name_en: 'Node.js / Express',
      description: 'خوادم Express 5، البرمجة غير المتزامنة Async/Await، معالجة الأخطاء، Rate Limiting، وأمن APIs.',
      language_mode: 'javascript',
      task_format: 'code',
      icon: 'layers',
      color: 'green',
      is_active: true,
      sort_order: 3,
      rubric_weights: { ...DEFAULT_RUBRIC_WEIGHTS },
      system_prompt:
        'أنت مهندس نظم خلفية أول (Staff Node.js / Express Engineer) ومقيّم معتمد في منصة «جِسر». تقيس الكفاءة العملية في Node.js وExpress: تدفقات Middleware، معالجة الأخطاء غير المتزامنة، التحقق الصارم من المدخلات، Idempotency، Rate Limiting، ومنع تسرب البيانات الحساسة.',
      rubric_criteria:
        'الجزء الأول (التشخيص والإصلاح — 25%): اكتشاف الخلل غير المتزامن أو الأمني في كود Node/Express وإصلاحه مع تبرير واضح.\nالجزء الثاني (البناء العملي — 40%): تنفيذ نقطة النهاية أو الـ Middleware المطلوبة بحالات خطأ HTTP صحيحة.\nالجزء الثالث (الدفاع الفوري — 15%): شرح آلية التنفيذ والأمان وتدفق الأخطاء في الكود.',
      competency_pool: [
        { id: 'node_async_errors', title_ar: 'معالجة الأخطاء غير المتزامنة في Express', tag: 'node_async_errors' },
        { id: 'node_rate_limit', title_ar: 'تحديد معدل الطلبات والحماية (Rate Limiting & Auth)', tag: 'node_rate_limiting' },
        { id: 'node_idempotency', title_ar: 'ضمان عدم التكرار والعمليات الآمنة (Idempotency)', tag: 'node_idempotency' },
        { id: 'node_validation_sanitize', title_ar: 'التحقق من المدخلات وتصفية البيانات', tag: 'node_input_validation' },
        { id: 'node_streams_perf', title_ar: 'التعامل مع القوائم الكبيرة والترقيم (Pagination & Perf)', tag: 'node_pagination_perf' },
      ],
      created_at: now,
      updated_at: now,
    },
    {
      id: 'stack_python_data',
      track_id: 'track_data_ai',
      legacy_specialization_id: 'data',
      name_ar: 'Python (البيانات والخلفية)',
      name_en: 'Python / Data & APIs',
      description: 'تنظيف وتحويل البيانات بـ Python، معالجة الاستثناءات، القواميس والتجميع الإحصائي، وواجهات FastAPI.',
      language_mode: 'python',
      task_format: 'code',
      icon: 'ChartNoAxesCombined',
      color: 'purple',
      is_active: true,
      sort_order: 4,
      rubric_weights: { ...DEFAULT_RUBRIC_WEIGHTS },
      system_prompt:
        'أنت مهندس بيانات وPython أول (Senior Python Data Engineer) ومقيّم معتمد في منصة «جِسر». تقيس الكفاءة العملية الحقيقية في Python 3: تنظيف البيانات الناقصة والمكررة، التجميع الإحصائي الدقيق، تجنب أخطاء Mutable Default Arguments والكسور العشرية، ومعالجة الحالات الحدية بوضوح.',
      rubric_criteria:
        'الجزء الأول (التشخيص والإصلاح — 25%): اكتشاف الخلل المنطقي أو البرمجي في كود Python وإصلاحه مع تبرير تقني.\nالجزء الثاني (البناء العملي — 40%): بناء خط معالجة أو دالة تحليل دقيقة بـ Python نظيفة ومقروءة.\nالجزء الثالث (الدفاع الفوري — 15%): تفسير دقيق للتعقيد الزمني ومعالجة القيم الشاذة والفارغة.',
      competency_pool: [
        { id: 'py_cleaning_dedup', title_ar: 'تنظيف السجلات وإزالة التكرار (Data Cleaning)', tag: 'python_data_cleaning' },
        { id: 'py_aggregation_kpi', title_ar: 'التجميع الإحصائي وحساب المؤشرات (Aggregations & KPIs)', tag: 'python_kpi_aggregation' },
        { id: 'py_mutable_bugs', title_ar: 'أخطاء المراجع والمتغيرات الافتراضية القابلة للتعديل', tag: 'python_mutable_state' },
        { id: 'py_pipeline_validation', title_ar: 'التحقق من مخططات البيانات ومعالجة الاستثناءات', tag: 'python_schema_validation' },
        { id: 'py_time_series', title_ar: 'تحليل الفترات الزمنية ومعدل الاحتفاظ (Time Windows)', tag: 'python_time_windows' },
      ],
      created_at: now,
      updated_at: now,
    },
    {
      id: 'stack_vue',
      track_id: 'track_frontend',
      legacy_specialization_id: 'web',
      name_ar: 'Vue.js (تطوير الواجهات)',
      name_en: 'Vue 3 / Composition API',
      description: 'تطوير واجهات تفاعلية بـ Vue 3 وComposition API، إدارة التفاعلية (Reactivity)، والنماذج.',
      language_mode: 'javascript',
      task_format: 'code',
      icon: 'Code2',
      color: 'blue',
      is_active: true,
      sort_order: 5,
      rubric_weights: { ...DEFAULT_RUBRIC_WEIGHTS },
      system_prompt:
        'أنت مهندس Vue 3 أول ومقيّم معتمد في منصة «جِسر». تقيّم إتقان Composition API (ref, reactive, computed, watch)، تجنب فقدان التفاعلية، وإدارة النماذج والحالات الحدية في Vue وJavaScript.',
      rubric_criteria:
        'التشخيص والإصلاح (25%): إصلاح خلل التفاعلية في Vue 3.\nالبناء العملي (40%): كتابة composable أو مكوّن نظيف ومختبر.\nالدفاع الفوري (15%): شرح سبب الحفاظ على التفاعلية والأداء.',
      competency_pool: [
        { id: 'vue_reactivity', title_ar: 'التفاعلية في Composition API (ref vs reactive)', tag: 'vue_reactivity' },
        { id: 'vue_computed_watch', title_ar: 'الخصائص المحسوبة والمراقبات (computed & watch)', tag: 'vue_computed_watch' },
        { id: 'vue_forms', title_ar: 'النماذج المخصصة والتحقق (v-model & Validation)', tag: 'vue_forms' },
        { id: 'vue_composables', title_ar: 'تصميم Composables قابلة لإعادة الاستخدام', tag: 'vue_composables' },
      ],
      created_at: now,
      updated_at: now,
    },
    {
      id: 'stack_ui_ux_systems',
      track_id: 'track_ui_ux',
      legacy_specialization_id: 'design',
      name_ar: 'UI/UX Systems (تصميم المنتجات)',
      name_en: 'UI/UX Design Systems',
      description: 'هندسة تدفقات المستخدم العربية (RTL)، حالات الخطأ والاسترداد، نظم التصميم، وإتاحة الوصول WCAG.',
      language_mode: 'design',
      task_format: 'design_spec',
      icon: 'PenTool',
      color: 'orange',
      is_active: true,
      sort_order: 6,
      rubric_weights: { ...DEFAULT_RUBRIC_WEIGHTS },
      system_prompt:
        'أنت مدير تصميم منتجات أول (Principal Product Designer) ومقيّم معتمد في منصة «جِسر». تقيس القدرة على تشخيص عيوب تجربة المستخدم العربية (RTL) وبناء مواصفات تدفقات ونظم تصميم عملية قابلة للتنفيذ.',
      rubric_criteria:
        'التشخيص والإصلاح (25%): تحديد عيوب سهولة الاستخدام وإتاحة الوصول في تدفق معطوب واقتراح إصلاح دقيق.\nالبناء العملي (40%): صياغة مواصفة تدفق وحالات شاشة كاملة (Empty/Loading/Error/Success) ومقاييس نجاح.\nالدفاع الفوري (15%): تبرير القرارات التصميمية بناءً على سلوك المستخدم.',
      competency_pool: [
        { id: 'ux_rtl_checkout', title_ar: 'تدفقات الدفع العربية ومعالجة الأخطاء (RTL Checkout)', tag: 'ux_rtl_checkout' },
        { id: 'ux_onboarding', title_ar: 'تجربة التسجيل الأولى وتقليل التعثر (Onboarding)', tag: 'ux_onboarding' },
        { id: 'ux_a11y_wcag', title_ar: 'إتاحة الوصول والتباين ولوحة المفاتيح (WCAG)', tag: 'ux_accessibility' },
        { id: 'ux_design_tokens', title_ar: 'نظم التصميم والمكونات المتجاوبة (Design Systems)', tag: 'ux_design_systems' },
      ],
      created_at: now,
      updated_at: now,
    },
  ];
}

/**
 * 10-question practical MCQ fallback banks per stack.
 * Note: correct_index MUST NEVER be sent to the browser.
 */
export function seedV2McqBanks() {
  return {
    stack_react: [
      {
        id: 'react_mcq_1',
        question_text: 'عند استدعاء setCount(count + 1) مرتين متتاليتين داخل نفس معالج النقر في React، ما النتيجة المتوقعة ولماذا؟',
        code_snippet: 'function handleDouble() {\n  setCount(count + 1);\n  setCount(count + 1);\n}',
        options: [
          'يزيد العداد بمقدار 1 فقط لأن كلا الاستدعاءين يقرآن نفس لقطة الحالة (snapshot)؛ والحل استخدام setCount(c => c + 1).',
          'يزيد العداد بمقدار 2 دائماً لأن React يحدث count فوراً وبشكل متزامن.',
          'يتوقف المكوّن بخطأ Too many re-renders.',
          'يُعاد تعيين العداد إلى صفر عند الاستدعاء الثاني.',
        ],
        correct_index: 0,
        competency_tag: 'react_hooks_state',
      },
      {
        id: 'react_mcq_2',
        question_text: 'ما المشكلة الرئيسية في الكود التالي عند البحث السريع المتكرر عن مستخدمين؟',
        code_snippet: 'useEffect(() => {\n  fetch(`/api/users?q=${query}`)\n    .then(r => r.json())\n    .then(setResults);\n}, [query]);',
        options: [
          'احتمال سباق الطلبات (Race Condition) حيث يصل رد استعلام قديم متأخراً ويكتب فوق النتيجة الأحدث؛ ويجب استخدام AbortController أو علم تجاهل.',
          'دالة fetch لا تعمل داخل useEffect في React 18.',
          'مصفوفة الاعتماديات [query] تسبب حلقة لا نهائية.',
          'setResults لا تقبل مصفوفات JSON.',
        ],
        correct_index: 0,
        competency_tag: 'react_async_fetch',
      },
      {
        id: 'react_mcq_3',
        question_text: 'لماذا يُعد استخدام فهرس المصفوفة (index) كـ key في قائمة قابلة لإعادة الترتيب أو الحذف خطأً عملياً؟',
        code_snippet: '{items.map((item, idx) => <Row key={idx} item={item} />)}',
        options: [
          'يربط React حالة المكوّنات الداخلية (مثل حقول الإدخال) بالفهرس بدلاً من هوية العنصر، فتنتقل القيم لعناصر خاطئة بعد الحذف أو الترتيب.',
          'يمنع React من تصيير أكثر من 10 عناصر.',
          'يجعل الخاصية item undefined عند أول تصيير.',
          'يُجبر المتصفح على إعادة تحميل الصفحة بالكامل.',
        ],
        correct_index: 0,
        competency_tag: 'react_tables_perf',
      },
      {
        id: 'react_mcq_4',
        question_text: 'في الكود التالي، لماذا لا تتحدث الواجهة عند إضافة عنصر جديد إلى القائمة؟',
        code_snippet: 'function addItem(next) {\n  items.push(next);\n  setItems(items);\n}',
        options: [
          'لأن push تعدّل المصفوفة في مكانها ويبقى المرجع (Reference) نفسه، فيعتبر React أن الحالة لم تتغير (Object.is).',
          'لأن الدالة push محظورة في الوضع الصارم لـ JavaScript.',
          'لأن setItems تتطلب كائناً وليس مصفوفة.',
          'لأن المتغير next يجب تحويله أولاً إلى نص.',
        ],
        correct_index: 0,
        competency_tag: 'react_reducer_state',
      },
      {
        id: 'react_mcq_5',
        question_text: 'متى يُفضّل استخدام useReducer بدلاً من عدة حالات useState منفصلة؟',
        code_snippet: null,
        options: [
          'عندما تترابط انتقالات الحالة المعقدة وتعتمد الحالة التالية على السابقة عبر أحداث واضحة (مثل التراجع Undo أو نماذج متعددة الخطوات).',
          'عندما نحتاج فقط لتخزين قيمة نصية واحدة لحقل بحث بسيط.',
          'لإجراء مكالمات HTTP تلقائياً داخل دالة الـ reducer.',
          'لاستبدال useEffect في اشتراكات WebSocket.',
        ],
        correct_index: 0,
        competency_tag: 'react_reducer_state',
      },
      {
        id: 'react_mcq_6',
        question_text: 'ما الغرض من دالة التنظيف (Cleanup Function) المُعادة من useEffect؟',
        code_snippet: 'useEffect(() => {\n  const id = setInterval(tick, 1000);\n  return () => clearInterval(id);\n}, []);',
        options: [
          'إلغاء المؤقتات والاشتراكات قبل إعادة تشغيل التأثير أو عند إزالة المكوّن لمنع تسرب الذاكرة (Memory Leak).',
          'إرسال نتائج التأثير تلقائياً إلى الخادم.',
          'منع المكوّن من التصيير الأول.',
          'تجميد قيم props الخاصة بالمكوّن الأب.',
        ],
        correct_index: 0,
        competency_tag: 'react_hooks_state',
      },
      {
        id: 'react_mcq_7',
        question_text: 'ما الفارق العملي الأدق بين Controlled Input و Uncontrolled Input في نماذج React؟',
        code_snippet: null,
        options: [
          'في Controlled تكون قيمة الحقل محكومة بحالة React عبر value و onChange مما يسهّل التحقق الفوري وتعطيل الإرسال بدقة.',
          'في Controlled لا يمكن استخدام نوع input="email".',
          'في Uncontrolled لا يمكن قراءة قيمة الحقل عند الإرسال.',
          'لا يوجد فرق سوى اسم الخاصية defaultChecked.',
        ],
        correct_index: 0,
        competency_tag: 'react_forms_validation',
      },
      {
        id: 'react_mcq_8',
        question_text: 'أين يجب تنفيذ حساب قائمة مفلترة مشتقة من props و state في React؟',
        code_snippet: null,
        options: [
          'مباشرة أثناء التصيير (أو داخل useMemo عند كِبر البيانات) بدلاً من نسخها في state إضافية عبر useEffect.',
          'داخل useEffect وتخزينها في useState منفصل في كل الحالات.',
          'داخل window.localStorage قبل كل تصيير.',
          'داخل ملف index.html.',
        ],
        correct_index: 0,
        competency_tag: 'react_tables_perf',
      },
      {
        id: 'react_mcq_9',
        question_text: 'ما السبب الأرجح لظهور خطأ "Rendered more hooks than during the previous render"؟',
        code_snippet: 'if (isLoading) return <Spinner />;\nconst [open, setOpen] = useState(false);',
        options: [
          'استدعاء Hook بعد عبارة return شرطية، مما يكسر قاعدة استدعاء الـ Hooks بنفس الترتيب في كل تصيير.',
          'استخدام أكثر من ثلاثة useState في نفس الملف.',
          'تمرير قيمة false إلى useState.',
          'إعادة عنصر JSX باسم Spinner.',
        ],
        correct_index: 0,
        competency_tag: 'react_hooks_state',
      },
      {
        id: 'react_mcq_10',
        question_text: 'لتحسين إتاحة الوصول (Accessibility) لرسالة خطأ تحت حقل إدخال في نموذج React، ما التوليفة الأنسب؟',
        code_snippet: null,
        options: [
          'ربط الحقل بـ aria-invalid و aria-describedby نحو معرّف رسالة الخطأ التي تحمل role="alert".',
          'إظهار رسالة الخطأ فقط داخل console.log.',
          'استخدام لون أصفر فاتح دون نص خطأ واضح.',
          'إزالة عنصر label والاعتماد على placeholder فقط.',
        ],
        correct_index: 0,
        competency_tag: 'react_forms_validation',
      },
    ],

    stack_laravel: [
      {
        id: 'laravel_mcq_1',
        question_text: 'ما المشكلة الأدائية الواضحة في الكود التالي داخل Laravel Controller وكيف تُعالج؟',
        code_snippet: '$orders = Order::latest()->take(50)->get();\nforeach ($orders as $order) {\n  echo $order->customer->name;\n}',
        options: [
          'مشكلة استعلامات N+1؛ وتُحل باستخدام Eager Loading عبر Order::with(\'customer\')->latest()->take(50)->get().',
          'الدالة take(50) لا تعمل مع latest().',
          'الخاصية name يجب استدعاؤها كدالة name().',
          'يجب استخدام Order::all() بدلاً من get().',
        ],
        correct_index: 0,
        competency_tag: 'laravel_eloquent_n1',
      },
      {
        id: 'laravel_mcq_2',
        question_text: 'ما الخطر الأمني عند تنفيذ User::create($request->all()) دون ضبط $fillable؟',
        code_snippet: null,
        options: [
          'ثغرة Mass Assignment حيث قد يحقن المستخدم حقولاً حساسة مثل is_admin أو role؛ والحل استخدام $request->validated() مع $fillable صريح.',
          'يتوقف خادم PHP عن العمل لعدم دعم all().',
          'يُحذف الجدول تلقائياً من قاعدة البيانات.',
          'تُشفّر كلمة المرور مرتين تلقائياً.',
        ],
        correct_index: 0,
        competency_tag: 'laravel_validation_security',
      },
      {
        id: 'laravel_mcq_3',
        question_text: 'عند خصم رصيد من محفظة وإنشاء سجل فاتورة مرتبط بها في Laravel، ما الإجراء الضروري لضمان اتساق البيانات؟',
        code_snippet: null,
        options: [
          'تغليف العمليتين داخل DB::transaction(...) مع قفل الصف lockForUpdate() عند التحقق من الرصيد.',
          'تنفيذ العمليتين في مسارين منفصلين بدون التحقق من الأخطاء.',
          'استخدام sleep(2) بين الاستعلامين.',
          'حفظ الفاتورة أولاً في الجلسة Session فقط.',
        ],
        correct_index: 0,
        competency_tag: 'laravel_db_transactions',
      },
      {
        id: 'laravel_mcq_4',
        question_text: 'في Middleware مخصص لفحص صلاحية الدور في Laravel، ما كود الحالة HTTP الصحيح عند كون المستخدم مسجّلاً ولكن لا يملك الصلاحية؟',
        code_snippet: 'if (!$request->user()?->hasRole($role)) {\n  return response()->json([\'error\' => \'Forbidden\'], ???);\n}',
        options: [
          '403 Forbidden (أما 401 فيُستخدم لعدم المصادقة أصلاً).',
          '200 OK مع نص خطأ.',
          '404 Not Found دائماً.',
          '301 Moved Permanently.',
        ],
        correct_index: 0,
        competency_tag: 'laravel_middleware_auth',
      },
      {
        id: 'laravel_mcq_5',
        question_text: 'لماذا يُفضّل استخدام API Resource (JsonResource) بدلاً من إرجاع نموذج Eloquent مباشرة من Controller؟',
        code_snippet: null,
        options: [
          'للتحكم الصارم في شكل الـ JSON وإخفاء الحقول الداخلية وتوحيد الحقول المشتقة دون تسريب أعمدة الجدول.',
          'لأن Laravel يمنع إرجاع مصفوفات من Controller.',
          'لتعطيل التحقق من CORS تلقائياً.',
          'لإلغاء الحاجة إلى الترقيم Pagination.',
        ],
        correct_index: 0,
        competency_tag: 'laravel_api_resources',
      },
      {
        id: 'laravel_mcq_6',
        question_text: 'ما الخطأ في كتابة استعلام الخام التالي داخل Laravel؟',
        code_snippet: 'DB::select("SELECT * FROM users WHERE email = \'" . $email . "\'");',
        options: [
          'ثغرة SQL Injection مباشرة؛ ويجب تمرير المعاملات عبر Parameter Binding: DB::select(\'... WHERE email = ?\', [$email]).',
          'DB::select لا تدعم جملة WHERE.',
          'علامات التنصيص المزدوجة ممنوعة في PHP 8.',
          'يجب استخدام echo قبل DB::select.',
        ],
        correct_index: 0,
        competency_tag: 'laravel_validation_security',
      },
      {
        id: 'laravel_mcq_7',
        question_text: 'ما فائدة قاعدة التحقق unique:users,email عند تحديث بيانات مستخدم قائم؟',
        code_snippet: null,
        options: [
          'يجب استثناء معرّف المستخدم الحالي (Rule::unique(\'users\', \'email\')->ignore($user->id)) وإلا سيفشل التحديث إذا أبقى بريده كما هو.',
          'تسمح بتكرار البريد الإلكتروني لجميع المستخدمين.',
          'تحذف السجلات القديمة تلقائياً.',
          'لا تعمل مع FormRequest.',
        ],
        correct_index: 0,
        competency_tag: 'laravel_validation_security',
      },
      {
        id: 'laravel_mcq_8',
        question_text: 'ما الفرق الجوهري بين $query->whereHas(\'items\') و $query->with(\'items\') في Eloquent؟',
        code_snippet: null,
        options: [
          'whereHas يفلتر السجلات الرئيسية التي تملك علاقة مطابقة، بينما with يحمّل العلاقة مسبقاً (Eager Load) دون تصفية السجلات الرئيسية.',
          'كلاهما ينفذ نفس الاستعلام بالضبط.',
          'with يحذف السجلات التي ليس لها items.',
          'whereHas يعمل فقط مع علاقات belongsTo.',
        ],
        correct_index: 0,
        competency_tag: 'laravel_eloquent_n1',
      },
      {
        id: 'laravel_mcq_9',
        question_text: 'عند فشل التحقق داخل Laravel FormRequest لطلب API يحمل الترويسة Accept: application/json، ماذا يُرجع Laravel تلقائياً؟',
        code_snippet: null,
        options: [
          'استجابة JSON بكود الحالة 422 Unprocessable Entity تتضمن رسائل الأخطاء لكل حقل.',
          'إعادة توجيه 302 إلى الصفحة الرئيسية.',
          'استجابة فارغة بكود 204.',
          'خطأ 500 Internal Server Error.',
        ],
        correct_index: 0,
        competency_tag: 'laravel_api_resources',
      },
      {
        id: 'laravel_mcq_10',
        question_text: 'ما الميزة الأساسية لاستخدام paginate(20) بدلاً من get() في نقطة نهاية تعرض آلاف السجلات؟',
        code_snippet: null,
        options: [
          'تقييد استهلاك الذاكرة وحجم الاستجابة وتقليل زمن الاستعلام عبر LIMIT/OFFSET مع إرجاع بيانات الصفحات.',
          'تشفير السجلات تلقائياً بـ AES-256.',
          'إزالة التكرار من جميع الأعمدة.',
          'حفظ النتائج في ذاكرة المتصفح لمدة عام.',
        ],
        correct_index: 0,
        competency_tag: 'laravel_eloquent_n1',
      },
    ],

    stack_nodejs: [
      {
        id: 'node_mcq_1',
        question_text: 'ما المشكلة في الكود التالي عند إرسال رد خطأ داخل Middleware في Express؟',
        code_snippet: 'function requireAuth(req, res, next) {\n  if (!req.user) {\n    res.status(401).json({ error: "Unauthorized" });\n  }\n  next();\n}',
        options: [
          'يُستدعى next() حتى بعد إرسال 401 لأن return مفقودة، مما يؤدي لتنفيذ المسار المحمي وخطأ ERR_HTTP_HEADERS_SENT.',
          'الدالة res.status(401) غير موجودة في Express 5.',
          'يجب استدعاء next(req) بدلاً من next().',
          'الشرط !req.user يعيد true دائماً.',
        ],
        correct_index: 0,
        competency_tag: 'node_async_errors',
      },
      {
        id: 'node_mcq_2',
        question_text: 'كيف تتعرف Express على معالج الأخطاء المركزي (Error-Handling Middleware)؟',
        code_snippet: null,
        options: [
          'بتعريف الدالة بـ 4 معاملات صريحة بالترتيب: (err, req, res, next).',
          'بتسمية الدالة handleError فقط بأي عدد من المعاملات.',
          'بوضعها في أول سطر قبل express.json().',
          'بإرجاع Promise.reject داخل المسار.',
        ],
        correct_index: 0,
        competency_tag: 'node_async_errors',
      },
      {
        id: 'node_mcq_3',
        question_text: 'لماذا يُفضّل استخدام مفتاح عدم التكرار (Idempotency-Key) في نقاط نهاية الدفع أو إنشاء الطلبات؟',
        code_snippet: null,
        options: [
          'لمنع إنشاء طلب مكرر أو خصم مزدوج عند إعادة إرسال نفس الطلب بسبب انقطاع الشبكة.',
          'لتقليل حجم ملفات CSS في الواجهة.',
          'لتجاوز فحص CORS تلقائياً.',
          'لضغط استجابة JSON إلى صيغة ثنائية.',
        ],
        correct_index: 0,
        competency_tag: 'node_idempotency',
      },
      {
        id: 'node_mcq_4',
        question_text: 'ما الثغرة الواضحة عند مقارنة توكن سري بـ token === expectedToken في Node.js؟',
        code_snippet: null,
        options: [
          'إمكانية هجوم التوقيت (Timing Attack)؛ والأفضل مقارنة بصمات متساوية الطول باستخدام crypto.timingSafeEqual.',
          'المعامل === لا يعمل مع النصوص في Node.js 22.',
          'يؤدي لتسرب الذاكرة في حلقة الأحداث.',
          'يُحوّل النص تلقائياً إلى أحرف كبيرة.',
        ],
        correct_index: 0,
        competency_tag: 'node_rate_limiting',
      },
      {
        id: 'node_mcq_5',
        question_text: 'ما تأثير تشغيل عملية تشفير متزامنة ثقيلة (مثل scryptSync بتكلفة ضخمة) داخل مسار عام دون تقييد معدل الطلبات؟',
        code_snippet: null,
        options: [
          'حجب Event Loop في Node.js وتجميد استجابة بقية المستخدمين، مما يفتح الباب لهجوم حجب الخدمة (DoS).',
          'تُشغّل تلقائياً على بطاقة الرسوميات GPU.',
          'تضاعف سرعة استعلامات قاعدة البيانات.',
          'لا تؤثر على الطلبات المتزامنة الأخرى.',
        ],
        correct_index: 0,
        competency_tag: 'node_rate_limiting',
      },
      {
        id: 'node_mcq_6',
        question_text: 'ما كود الحالة HTTP الأنسب عند رفض طلب يحتوي على حقل مفقود أو صيغة بريد إلكتروني غير صالحة؟',
        code_snippet: null,
        options: [
          '400 Bad Request (أو 422 Unprocessable Entity) مع رسالة خطأ واضحة دون كشف Stack Trace.',
          '500 Internal Server Error.',
          '201 Created.',
          '403 Forbidden.',
        ],
        correct_index: 0,
        competency_tag: 'node_input_validation',
      },
      {
        id: 'node_mcq_7',
        question_text: 'لماذا يجب تحديد حد أقصى لـ page و limit في نقاط نهاية الترقيم (Pagination) على الخادم؟',
        code_snippet: 'const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));',
        options: [
          'لمنع العميل من طلب limit=1000000 وإغراق الذاكرة أو قاعدة البيانات، وضمان التعامل الآمن مع قيم NaN والسالبة.',
          'لأن JSON لا يدعم أكثر من 100 عنصر.',
          'لإخفاء إجمالي عدد الصفحات دائماً.',
          'لإلغاء الحاجة إلى الفهارس في قاعدة البيانات.',
        ],
        correct_index: 0,
        competency_tag: 'node_pagination_perf',
      },
      {
        id: 'node_mcq_8',
        question_text: 'ما فائدة خيار httpOnly عند ضبط كوكي الجلسة (Session Cookie) في Express؟',
        code_snippet: null,
        options: [
          'يمنع أكواد JavaScript في المتصفح (document.cookie) من قراءة التوكن، مما يقلل خطر سرقة الجلسة عبر XSS.',
          'يسمح بإرسال الكوكي عبر HTTP غير المشفر فقط.',
          'يحذف الكوكي فور تحديث الصفحة.',
          'يجعل الكوكي متاحاً لجميع النطاقات الخارجية.',
        ],
        correct_index: 0,
        competency_tag: 'node_rate_limiting',
      },
      {
        id: 'node_mcq_9',
        question_text: 'في دالة غير متزامنة تتعامل مع 3 استعلامات مستقلة عن بعضها، ما الطريقة الأسرع والأكثر أماناً لتنفيذها؟',
        code_snippet: null,
        options: [
          'استخدام Promise.all([...]) لتنفيذها بالتوازي بدلاً من await المتسلسل الذي يضاعف زمن الانتظار.',
          'وضع كل await داخل setTimeout.',
          'استدعاؤها دون await وتجاهل الأخطاء.',
          'دمجها في ملف JSON واحد.',
        ],
        correct_index: 0,
        competency_tag: 'node_async_errors',
      },
      {
        id: 'node_mcq_10',
        question_text: 'لماذا يُمنع تمرير req.body مباشرة لتحديث سجل مستخدم في قاعدة البيانات دون قائمة بيضاء للحقول (Allowlist / Zod)?',
        code_snippet: null,
        options: [
          'لمنع حقن حقول حساسة غير مصرح بها مثل role: "admin" أو verified: true.',
          'لأن req.body يكون دائماً فارغاً في Express.',
          'لأن express.json() يحذف القيم الرقمية.',
          'لأن قواعد البيانات ترفض الكائنات التي تحتوي على أكثر من حقلين.',
        ],
        correct_index: 0,
        competency_tag: 'node_input_validation',
      },
    ],

    stack_python_data: [
      {
        id: 'py_mcq_1',
        question_text: 'ما الخلل الخفي في تعريف الدالة التالية في Python؟',
        code_snippet: 'def append_event(event, bucket=[]):\n    bucket.append(event)\n    return bucket',
        options: [
          'القائمة الافتراضية bucket=[] تُنشأ مرة واحدة عند تعريف الدالة وتُشارك بين جميع الاستدعاءات؛ والحل استخدام bucket=None ثم إنشاؤها داخل الدالة.',
          'لا يمكن إرجاع قائمة من دالة في Python.',
          'الدالة append تعيد قائمة جديدة ولا تعدّل bucket.',
          'المعامل event يجب أن يكون نصاً فقط.',
        ],
        correct_index: 0,
        competency_tag: 'python_mutable_state',
      },
      {
        id: 'py_mcq_2',
        question_text: 'عند حساب متوسط سعر المبيعات لقائمة قد تكون فارغة أو تحتوي على قيم None، ما السلوك الصحيح؟',
        code_snippet: null,
        options: [
          'تصفية القيم غير الصالحة (None أو غير الرقمية) أولاً، ومعالجة حالة القائمة الفارغة بإرجاع 0.0 أو None دون رمي ZeroDivisionError.',
          'القسمة مباشرة على len(prices) وتجاهل الاستثناء.',
          'استبدال None بالقيمة 100 دائماً.',
          'تحويل القائمة إلى نص ثم حساب طوله.',
        ],
        correct_index: 0,
        competency_tag: 'python_data_cleaning',
      },
      {
        id: 'py_mcq_3',
        question_text: 'لماذا يؤدي التحقق 0.1 + 0.2 == 0.3 في Python إلى False عند حساب المبالغ المالية؟',
        code_snippet: null,
        options: [
          'بسبب تمثيل الفاصلة العائمة الثنائية (IEEE 754)؛ ويجب استخدام Decimal أو الحساب بأصغر وحدة نقدية صحيحة (هللات/سنتات) أو التقريب الدقيق.',
          'بسبب خطأ في معامل == في Python 3.',
          'لأن الجمع في Python يقرب للأقرب عدد صحيح.',
          'لأن الأعداد العشرية لا تُدعم في القواميس.',
        ],
        correct_index: 0,
        competency_tag: 'python_kpi_aggregation',
      },
      {
        id: 'py_mcq_4',
        question_text: 'ما الفرق العملي بين data["key"] و data.get("key", 0) عند قراءة حقول غير مضمونة من سجل JSON؟',
        code_snippet: null,
        options: [
          'data["key"] يرمي KeyError إذا غاب المفتاح، بينما data.get("key", 0) يعيد القيمة الافتراضية بأمان.',
          'data.get تحذف المفتاح بعد قراءته.',
          'data["key"] أبطأ بـ O(n).',
          'لا يوجد أي فرق بينهما.',
        ],
        correct_index: 0,
        competency_tag: 'python_schema_validation',
      },
      {
        id: 'py_mcq_5',
        question_text: 'ما التعقيد الزمني للبحث عن وجود معرّف داخل set مقارنة بـ list في Python عند إزالة التكرار من 100,000 سجل؟',
        code_snippet: null,
        options: [
          'البحث في set بمتوسط O(1) بينما في list هو O(n)، لذا استخدام set يحول الإزالة من O(n²) إلى O(n).',
          'البحث في list أسرع دائماً لأنه مرتب.',
          'كلاهما O(n²).',
          'set لا يقبل النصوص كعناصر.',
        ],
        correct_index: 0,
        competency_tag: 'python_data_cleaning',
      },
      {
        id: 'py_mcq_6',
        question_text: 'ما الخطأ في استخدام except: pass بشكل عام داخل خط معالجة بيانات Python؟',
        code_snippet: null,
        options: [
          'يبتلع جميع الأخطاء بصمت (بما فيها أخطاء المنطق والنظام) ويُنتج تقارير مضللة؛ يجب اصطياد استثناءات محددة مثل (ValueError, TypeError) وتسجيل السجلات المرفوضة.',
          'الكلمة pass غير صالحة داخل except.',
          'يمنع Python من إغلاق الملفات.',
          'يعيد تشغيل البرنامج من البداية.',
        ],
        correct_index: 0,
        competency_tag: 'python_schema_validation',
      },
      {
        id: 'py_mcq_7',
        question_text: 'عند تجميع المبيعات حسب الفئة، ما ميزة استخدام collections.defaultdict(float) أو dict.setdefault؟',
        code_snippet: null,
        options: [
          'تهيئة القيمة الابتدائية لكل مفتاح جديد تلقائياً دون تكرار شروط if key not in totals وتقليل الأخطاء.',
          'ترتيب القاموس تنازلياً حسب القيمة تلقائياً.',
          'منع إضافة أكثر من 10 مفاتيح.',
          'تحويل النصوص العربية إلى أرقام.',
        ],
        correct_index: 0,
        competency_tag: 'python_kpi_aggregation',
      },
      {
        id: 'py_mcq_8',
        question_text: 'عند نسخ قاموس يحتوي على قوائم داخلية متداخلة، ما الفرق بين copy() و copy.deepcopy()؟',
        code_snippet: null,
        options: [
          'copy() ينسخ السطح فقط (Shallow Copy) فتبقى القوائم الداخلية مشتركة، بينما deepcopy() ينسخ كل المستويات باستقلال كامل.',
          'copy() أبطأ لأنه يقرأ القرص.',
          'deepcopy() لا يعمل مع القوائم.',
          'كلاهما يعطيان نفس النتيجة تماماً.',
        ],
        correct_index: 0,
        competency_tag: 'python_mutable_state',
      },
      {
        id: 'py_mcq_9',
        question_text: 'كيف يُحسب معدل الاحتفاظ الشهري (Retention Rate) لشريحة عملاء سجلوا في يناير وعادوا للشراء في فبراير؟',
        code_snippet: null,
        options: [
          '(عدد عملاء شريحة يناير الذين اشتروا في فبراير ÷ إجمالي عملاء شريحة يناير) × 100، باستخدام معرّفات عملاء فريدة (distinct).',
          '(إجمالي طلبات فبراير ÷ إجمالي طلبات يناير) × 100.',
          'طرح عدد عملاء فبراير من عملاء يناير.',
          'جمع إيرادات الشهرين والقسمة على 2.',
        ],
        correct_index: 0,
        competency_tag: 'python_time_windows',
      },
      {
        id: 'py_mcq_10',
        question_text: 'ما الفائدة العملية من استخدام المولدات (Generators) عبر yield عند قراءة ملف CSV ضخم؟',
        code_snippet: null,
        options: [
          'معالجة الصفوف صفاً بصف (Lazy Evaluation) باستهلاك ذاكرة ثابت O(1) بدلاً من تحميل الملف بالكامل في الذاكرة.',
          'تشفير محتوى الملف تلقائياً.',
          'مضاعفة عدد الأعمدة المقروءة.',
          'تخطي صف العناوين دائماً بدون كود.',
        ],
        correct_index: 0,
        competency_tag: 'python_data_cleaning',
      },
    ],

    stack_vue: [
      {
        id: 'vue_mcq_1',
        question_text: 'ما المشكلة عند تفكيك كائن reactive مباشرة باستخدام const { count } = state في Vue 3؟',
        code_snippet: 'const state = reactive({ count: 0 });\nconst { count } = state;',
        options: [
          'يفقد المتغير count التفاعلية (Reactivity)؛ والحل استخدام toRefs(state) أو قراءة state.count مباشرة.',
          'يرمي Vue خطأ نحوياً فورياً.',
          'يتحول count إلى مصفوفة.',
          'تتضاعف قيمة count تلقائياً.',
        ],
        correct_index: 0,
        competency_tag: 'vue_reactivity',
      },
      {
        id: 'vue_mcq_2',
        question_text: 'ما الفرق الأساسي بين computed و method في قوالب Vue 3؟',
        code_snippet: null,
        options: [
          'computed يخزّن نتيجته مؤقتاً (cached) ولا يعيد الحساب إلا عند تغيّر اعتمادياته التفاعلية، بينما method تُنفّذ في كل إعادة تصيير.',
          'computed لا يمكنه قراءة ref.',
          'method لا تعمل مع v-for.',
          'computed يُستخدم فقط لإرسال طلبات POST.',
        ],
        correct_index: 0,
        competency_tag: 'vue_computed_watch',
      },
      {
        id: 'vue_mcq_3',
        question_text: 'متى نستخدم watch بدلاً من computed في Vue 3؟',
        code_snippet: null,
        options: [
          'عند الحاجة لتنفيذ آثار جانبية (Side Effects) مثل طلب API أو حفظ في الخادم عند تغيّر قيمة تفاعلية.',
          'لحساب مجموع عناصر مصفوفة وعرضه في القالب.',
          'لتعريف خصائص props.',
          'لاستبدال v-if.',
        ],
        correct_index: 0,
        competency_tag: 'vue_computed_watch',
      },
      {
        id: 'vue_mcq_4',
        question_text: 'كيف نصل لقيمة متغير معرّف بـ const name = ref("أحمد") داخل قسم <script setup>؟',
        code_snippet: null,
        options: [
          'عبر name.value (أما داخل <template> فيُفك تغليفه تلقائياً).',
          'عبر name() كدالة.',
          'عبر this.name.get().',
          'مباشرة بـ name = "سارة" دون .value.',
        ],
        correct_index: 0,
        competency_tag: 'vue_reactivity',
      },
      {
        id: 'vue_mcq_5',
        question_text: 'كيف يمنع watchEffect تسرب الطلبات المتداخلة عند تغيّر استعلام البحث بسرعة؟',
        code_snippet: null,
        options: [
          'باستخدام دالة onCleanup لإلغاء AbortController السابق قبل إطلاق الطلب الجديد.',
          'بتعطيل v-model على حقل البحث.',
          'باستخدام v-once على القائمة.',
          'لا يدعم watchEffect التنظيف.',
        ],
        correct_index: 0,
        competency_tag: 'vue_composables',
      },
      {
        id: 'vue_mcq_6',
        question_text: 'ما الهدف من ربط :key بمعرّف فريد عند استخدام v-for في Vue؟',
        code_snippet: null,
        options: [
          'تمكين خوارزمية Virtual DOM من تتبع هوية كل عنصر وإعادة استخدام العقد بدقة دون خلط الحالة.',
          'ترتيب القائمة أبجدياً تلقائياً.',
          'إخفاء العناصر الفارغة.',
          'تمكين استخدام CSS Grid.',
        ],
        correct_index: 0,
        competency_tag: 'vue_reactivity',
      },
      {
        id: 'vue_mcq_7',
        question_text: 'ما الفائدة من المبدّل v-model.trim على حقول النماذج في Vue؟',
        code_snippet: null,
        options: [
          'إزالة المسافات الزائدة من بداية ونهاية النص المدخل تلقائياً قبل تحديث الحالة.',
          'حذف جميع الأرقام من الحقل.',
          'تحديد الحد الأقصى بـ 10 أحرف.',
          'تحويل النص إلى JSON.',
        ],
        correct_index: 0,
        competency_tag: 'vue_forms',
      },
      {
        id: 'vue_mcq_8',
        question_text: 'في Vue 3، ما الطريقة المعيارية لبناء مكوّن إدخال مخصص يدعم v-model؟',
        code_snippet: null,
        options: [
          'استقبال خاصية modelValue وإطلاق حدث update:modelValue (أو استخدام defineModel في Vue 3.4+).',
          'تعديل قيمة prop مباشرة داخل المكوّن الابن.',
          'استخدام window.inputValue العام.',
          'استخدام v-html.',
        ],
        correct_index: 0,
        competency_tag: 'vue_forms',
      },
      {
        id: 'vue_mcq_9',
        question_text: 'ما الفرق بين v-if و v-show عند إخفاء لوحة يتبدّل ظهورها كثيراً؟',
        code_snippet: null,
        options: [
          'v-show يبقي العنصر في الـ DOM ويبدّل display:none (أخف للتبديل المتكرر)، بينما v-if يزيل ويعيد بناء المكوّن بالكامل.',
          'v-show يزيل العنصر من الـ DOM.',
          'v-if يبدّل opacity فقط.',
          'كلاهما متطابقان تماماً.',
        ],
        correct_index: 0,
        competency_tag: 'vue_reactivity',
      },
      {
        id: 'vue_mcq_10',
        question_text: 'ما الممارسة الصحيحة لتنظيف مستمع حدث نافذة window.addEventListener داخل Composable في Vue 3؟',
        code_snippet: null,
        options: [
          'تسجيله في onMounted وإزالته في onUnmounted لمنع تسرب الذاكرة وتكرار المستمعين.',
          'تركه دون إزالة لأن المتصفح يحذفه كل ثانية.',
          'إضافته داخل computed.',
          'وضعه داخل ملف package.json.',
        ],
        correct_index: 0,
        competency_tag: 'vue_composables',
      },
    ],

    stack_ui_ux_systems: [
      {
        id: 'ux_mcq_1',
        question_text: 'عند تصميم واجهة عربية (RTL)، ما القاعدة الصحيحة لأيقونات الاتجاه مثل سهم "التالي" و"السابق"؟',
        code_snippet: null,
        options: [
          'عكس أيقونات الاتجاه لتتماشى مع القراءة من اليمين إلى اليسار (السهم نحو اليسار يعني التقدم/التالي)، مع إبقاء الرموز العالمية غير الاتجاهية مثل علامة الصح كما هي.',
          'إبقاء جميع الأسهم متجهة لليمين كما في الإنجليزية.',
          'عكس جميع الأرقام والصور الفوتوغرافية.',
          'محاذاة النصوص العربية إلى اليسار دائماً.',
        ],
        correct_index: 0,
        competency_tag: 'ux_rtl_checkout',
      },
      {
        id: 'ux_mcq_2',
        question_text: 'ما الحد الأدنى لنسبة التباين (Contrast Ratio) للنصوص العادية وفق معيار WCAG 2.1 AA؟',
        code_snippet: null,
        options: [
          '4.5:1 للنص العادي و 3:1 للنصوص الكبيرة والعناصر التفاعلية.',
          '1.5:1 لجميع النصوص.',
          '10:1 كحد أدنى إجباري لكل الأيقونات.',
          'لا يحدد WCAG أي نسب تباين.',
        ],
        correct_index: 0,
        competency_tag: 'ux_accessibility',
      },
      {
        id: 'ux_mcq_3',
        question_text: 'لماذا يُعد الاعتماد على placeholder فقط بديلاً عن label خطأً جسيماً في النماذج؟',
        code_snippet: null,
        options: [
          'يختفي الـ placeholder فور بدء الكتابة مما يرهق الذاكرة العاملة للمستخدم ويضر قارئات الشاشة عند المراجعة وتصحيح الأخطاء.',
          'لأن المتصفحات لا تعرض placeholder بالعربية.',
          'لأنه يزيد حجم الصفحة بـ 5 ميجابايت.',
          'لأنه يمنع استخدام زر الإرسال.',
        ],
        correct_index: 0,
        competency_tag: 'ux_onboarding',
      },
      {
        id: 'ux_mcq_4',
        question_text: 'عند فشل عملية دفع إلكتروني بسبب رفض البطاقة، ما أفضل تجربة استرداد (Error Recovery)؟',
        code_snippet: null,
        options: [
          'الاحتفاظ ببيانات السلة والعنوان، عرض سبب واضح بلغة بشرية (وليس كود تقني)، وإتاحة تغيير وسيلة الدفع أو إعادة المحاولة بنقرة واحدة.',
          'تفريغ سلة المشتريات وإعادة المستخدم للصفحة الرئيسية.',
          'عرض رسالة "Error 502" فقط.',
          'تعطيل زر الدفع نهائياً لمدة ساعة.',
        ],
        correct_index: 0,
        competency_tag: 'ux_rtl_checkout',
      },
      {
        id: 'ux_mcq_5',
        question_text: 'ما الحالات الخمس الأساسية التي يجب توثيقها لكل شاشة بيانات في مواصفة التصميم؟',
        code_snippet: null,
        options: [
          'حالة التحميل (Loading)، الحالة الفارغة (Empty)، حالة الخطأ (Error)، الحالة الممتلئة (Populated)، والحالة الجزئية/النجاح.',
          'اللون الفاتح والداكن فقط.',
          'شاشة تسجيل الدخول فقط.',
          'حجم الخط ولون الخلفية فقط.',
        ],
        correct_index: 0,
        competency_tag: 'ux_design_systems',
      },
      {
        id: 'ux_mcq_6',
        question_text: 'ما الفائدة العملية من Design Tokens (مثل color.surface.primary و spacing.md) في نظام التصميم؟',
        code_snippet: null,
        options: [
          'توحيد القيم البصرية الدلالية بين التصميم والكود وتسهيل التحديث والاتساق عبر جميع الشاشات.',
          'إلغاء الحاجة لاختبارات المستخدمين.',
          'منع المطورين من استخدام CSS.',
          'توليد النصوص التسويقية تلقائياً.',
        ],
        correct_index: 0,
        competency_tag: 'ux_design_systems',
      },
      {
        id: 'ux_mcq_7',
        question_text: 'كيف تقلل الاحتكاك في شاشة التسجيل الأولى (Onboarding) لتطبيق جديد؟',
        code_snippet: null,
        options: [
          'الاكتفاء بالحقول الأساسية فقط (Progressive Disclosure) وتأجيل البيانات غير العاجلة لما بعد وصول المستخدم لأول قيمة فعلية.',
          'طلب 15 حقلاً إجبارياً في الخطوة الأولى.',
          'إخفاء رسائل التحقق حتى نهاية الخطوة الرابعة.',
          'فرض مشاهدة فيديو مدته 5 دقائق دون زر تخطي.',
        ],
        correct_index: 0,
        competency_tag: 'ux_onboarding',
      },
      {
        id: 'ux_mcq_8',
        question_text: 'ما الحجم الأدنى الموصى به لمناطق اللمس (Touch Target) للأزرار على الجوال لتجنب النقرات الخاطئة؟',
        code_snippet: null,
        options: [
          '44×44 بكسل منطقي على الأقل (أو 48×48dp في Material) مع تباعد مناسب بين الأزرار المتجاورة.',
          '16×16 بكسل.',
          '24×24 بكسل دون أي تباعد.',
          '120×120 بكسل لكل رابط نصي.',
        ],
        correct_index: 0,
        competency_tag: 'ux_accessibility',
      },
      {
        id: 'ux_mcq_9',
        question_text: 'لماذا يجب عدم الاعتماد على اللون وحده (أحمر/أخضر) للدلالة على حالة الخطأ أو النجاح؟',
        code_snippet: null,
        options: [
          'لضمان وضوح الحالة للمستخدمين المصابين بعمى الألوان عبر دمج اللون مع أيقونة ونص صريح.',
          'لأن اللون الأخضر لا يظهر في الشاشات الحديثة.',
          'لتقليل استهلاك البطارية فقط.',
          'لأن CSS لا يدعم أكثر من لونين.',
        ],
        correct_index: 0,
        competency_tag: 'ux_accessibility',
      },
      {
        id: 'ux_mcq_10',
        question_text: 'ما المقياس الأكثر دلالة على نجاح إعادة تصميم مسار الدفع؟',
        code_snippet: null,
        options: [
          'ارتفاع معدل إتمام الدفع (Checkout Completion Rate) وانخفاض نسبة الأخطاء والانسحاب في كل خطوة.',
          'زيادة عدد النقرات اللازمة لإكمال الطلب.',
          'إطالة مدة بقاء المستخدم في شاشة إدخال العنوان.',
          'تغيير الخطوط دون قياس سلوك المستخدم.',
        ],
        correct_index: 0,
        competency_tag: 'ux_rtl_checkout',
      },
    ],
  };
}

/**
 * Multi-part practical fallback tasks (Part 1 Debugging + Part 2 Implementation) per stack.
 * Concise 15-30 line snippets for fast execution and crisp evaluation.
 */
export function seedV2MultiPartTasks() {
  return {
    stack_react: [
      {
        id: 'v2_react_1',
        stack_id: 'stack_react',
        topic_tag: 'react_hooks_forms_v2',
        competency_tags: ['react_hooks_state', 'react_forms_validation'],
        difficulty: 'Junior',
        title: 'تشخيص تسرب حالة React وبناء نموذج تحقق تفاعلي',
        part1_debugging: {
          title: 'إصلاح خلل تحديث العداد وسباق البحث في مكوّن React',
          description:
            'يعاني مكوّن ProductSearch التالي من خللين عمليين: (1) عدّاد التحديث السريع لا يزيد بمقدار 2 عند النقر، و(2) عند الكتابة السريعة قد يكتب رد بحث قديم فوق البحث الأحدث. أصلح الكود واشرح السبب الجذري بإيجاز.',
          language: 'javascript',
          filename: 'ProductSearch.jsx',
          buggy_code: `import React, { useEffect, useState } from 'react';

export function ProductSearch({ fetchProducts }) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState([]);
  const [clicks, setClicks] = useState(0);

  useEffect(() => {
    fetchProducts(query).then((data) => {
      setItems(data);
    });
  }, [query]);

  function handleBoost() {
    setClicks(clicks + 1);
    setClicks(clicks + 1);
  }

  return (
    <div>
      <input value={query} onChange={(e) => setQuery(e.target.value)} />
      <button onClick={handleBoost}>تعزيز (+2): {clicks}</button>
      <ul>{items.map((it, idx) => <li key={idx}>{it.name}</li>)}</ul>
    </div>
  );
}`,
          hints: [
            'انتبه لتحديث الحالة بالاعتماد على القيمة السابقة داخل handleBoost.',
            'استخدم علم إلغاء (cancelled) أو AbortController داخل useEffect واستبدل key بالفهرس بمعرّف فريد.',
          ],
        },
        part2_implementation: {
          title: 'بناء دالة تحقق وحالة نموذج تسجيل دورة تدريبية في React',
          description:
            'اكتب دالة/مكوّن React نظيف للتحقق من نموذج تسجيل طالب (الاسم، البريد الإلكتروني، عدد المقاعد بين 1 و5) مع إرجاع أخطاء حقلية عربية واضحة، وتعطيل الإرسال أثناء التحقق، ودعم إعادة التعيين.',
          language: 'javascript',
          filename: 'EnrollmentForm.jsx',
          requirements: [
            'التحقق من أن الاسم ≥ 3 أحرف، والبريد الإلكتروني صالح الصيغة، وعدد المقاعد عدد صحيح بين 1 و5.',
            'إرجاع كائن أخطاء عربي لكل حقل غير صالح دون تعديل الحالة المباشر (Immutable).',
            'منع الإرسال المكرر عندما يكون isSubmitting = true.',
            'إضافة دالة reset تعيد الحقول والأخطاء إلى الحالة الابتدائية النظيفة.',
          ],
          starter_code: `import React, { useState } from 'react';

const INITIAL_FORM = { fullName: '', email: '', seats: 1 };

export function validateEnrollment(form) {
  // TODO: أعد كائن الأخطاء العربية لكل حقل غير صالح
  return {};
}

export function EnrollmentForm({ onSubmit }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // TODO: أكمل معالجات التغيير والإرسال وإعادة التعيين
  return null;
}`,
        },
      },
      {
        id: 'v2_react_2',
        stack_id: 'stack_react',
        topic_tag: 'react_reducer_table_v2',
        competency_tags: ['react_reducer_state', 'react_tables_perf'],
        difficulty: 'Junior',
        title: 'إصلاح Reducer غير نقي وبناء جدول ترتيب وتقسيم لصفحات',
        part1_debugging: {
          title: 'إصلاح تعديل الحالة المباشر (Mutation) في cartReducer',
          description:
            'الدالة cartReducer التالية تعدّل المصفوفة والعناصر في مكانها فلا يعيد React تصيير الواجهة بشكل صحيح، كما تسمح بكميات صفرية أو سالبة. أصلحها لتكون نقية (Pure & Immutable) واشرح السبب.',
          language: 'javascript',
          filename: 'cartReducer.js',
          buggy_code: `export function cartReducer(state, action) {
  if (action.type === 'ADD') {
    const existing = state.items.find((i) => i.id === action.item.id);
    if (existing) {
      existing.qty += action.item.qty;
    } else {
      state.items.push(action.item);
    }
    return state;
  }
  if (action.type === 'REMOVE') {
    state.items.splice(action.index, 1);
    return state;
  }
  return state;
}`,
          hints: [
            'تجنب push و splice وتعديل existing.qty مباشرة؛ أعد كائناً ومصفوفة جديدين دائماً.',
            'احذف العنصر أو تجاهل التحديث إذا أصبحت الكمية ≤ 0.',
          ],
        },
        part2_implementation: {
          title: 'بناء دالة ترتيب وتقسيم صفحات جدول بيانات (Pagination & Sorting)',
          description:
            'اكتب دالة مساعدة لجدول React تستقبل مصفوفة سجلات ومعايير الترتيب والصفحة وتعيد الشريحة الصحيحة وبيانات الصفحات دون تعديل المصفوفة الأصلية.',
          language: 'javascript',
          filename: 'paginateTable.js',
          requirements: [
            'عدم تعديل المصفوفة الأصلية (تجنب sort المباشر بدون نسخ).',
            'دعم الترتيب التصاعدي والتنازلي للنصوص العربية/الإنجليزية والأرقام.',
            'حساب totalPages وتقييد رقم الصفحة ضمن [1, totalPages] مع معالجة المصفوفة الفارغة.',
            'إرجاع { rows, page, totalPages, totalItems }.',
          ],
          starter_code: `export function paginateAndSort(records, { sortBy = 'name', dir = 'asc', page = 1, pageSize = 10 } = {}) {
  // TODO: نفّذ الترتيب الآمن وتقسيم الصفحات دون تعديل records
  return { rows: [], page: 1, totalPages: 1, totalItems: 0 };
}`,
        },
      },
    ],

    stack_laravel: [
      {
        id: 'v2_laravel_1',
        stack_id: 'stack_laravel',
        topic_tag: 'laravel_n1_middleware_v2',
        competency_tags: ['laravel_eloquent_n1', 'laravel_middleware_auth'],
        difficulty: 'Junior',
        title: 'إصلاح استعلام N+1 وMass Assignment وبناء Middleware صلاحيات',
        part1_debugging: {
          title: 'تشخيص وإصلاح N+1 وMass Assignment في OrderController',
          description:
            'يعاني OrderController التالي من مشكلتين خطيرتين في الإنتاج: (1) استعلامات N+1 داخل الحلقة، و(2) ثغرة Mass Assignment عند إنشاء الطلب مع إرجاع أعمدة غير مفلترة. أصلح الكود واشرح الخللين.',
          language: 'php',
          filename: 'OrderController.php',
          buggy_code: `<?php
namespace App\\Http\\Controllers;

use App\\Models\\Order;
use Illuminate\\Http\\Request;

class OrderController extends Controller
{
    public function index()
    {
        $orders = Order::latest()->get();
        return $orders->map(fn ($o) => [
            'id' => $o->id,
            'customer' => $o->customer->name,
            'total' => $o->total,
        ]);
    }

    public function store(Request $request)
    {
        $order = Order::create($request->all());
        return response()->json($order, 200);
    }
}`,
          hints: [
            'استخدم Eager Loading (with) و paginate بدلاً من جلب كل الصفوف.',
            'تحقق من المدخلات بـ $request->validate([...]) واستخدم كود 201 عند الإنشاء.',
          ],
        },
        part2_implementation: {
          title: 'بناء Middleware للتحقق من الدور وتحديد معدل الطلبات (RoleGuard)',
          description:
            'اكتب Laravel Middleware باسم EnsureHasRole يتحقق من وجود مستخدم مصادق عليه، ويسمح بالمرور فقط إذا طابق دوره أحد الأدوار المسموحة، مع إرجاع 401 أو 403 بصيغة JSON عربية موحّدة.',
          language: 'php',
          filename: 'EnsureHasRole.php',
          requirements: [
            'إذا لم يكن المستخدم مسجل الدخول، أرجع JSON بكود 401 Unauthorized.',
            'دعم تمرير دور واحد أو أكثر (...string $roles) والتحقق من انتماء $user->role لها.',
            'إذا لم يملك الصلاحية، أرجع JSON بكود 403 Forbidden دون كشف تفاصيل داخلية.',
            'تمرير الطلب إلى $next($request) عند استيفاء الشرط.',
          ],
          starter_code: `<?php
namespace App\\Http\\Middleware;

use Closure;
use Illuminate\\Http\\Request;
use Symfony\\Component\\HttpFoundation\\Response;

class EnsureHasRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        // TODO: تحقق من المصادقة والدور وأرجع 401 أو 403 عند اللزوم
        return $next($request);
    }
}`,
        },
      },
    ],

    stack_nodejs: [
      {
        id: 'v2_node_1',
        stack_id: 'stack_nodejs',
        topic_tag: 'node_async_ratelimit_v2',
        competency_tags: ['node_async_errors', 'node_rate_limiting'],
        difficulty: 'Junior',
        title: 'إصلاح أخطاء Express غير المتزامنة وبناء Rate Limiter',
        part1_debugging: {
          title: 'إصلاح ERR_HTTP_HEADERS_SENT وتسرّب الأخطاء في Express',
          description:
            'المسار والـ Middleware التاليان في Express يعانيان من استدعاء next() بعد الرد 401، وعدم اصطياد خطأ findUserById غير المتزامن، وتسريب حقل passwordHash في الاستجابة. أصلح الكود واشرح الأخطاء.',
          language: 'javascript',
          filename: 'userRoutes.js',
          buggy_code: `export function requireApiKey(req, res, next) {
  if (req.headers['x-api-key'] !== process.env.API_KEY) {
    res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

export async function getUserProfile(req, res, next) {
  const user = await findUserById(req.params.id);
  if (!user) {
    res.status(404).json({ error: 'Not found' });
  }
  res.json(user);
}`,
          hints: [
            'أضف return بعد إرسال 401 و 404 لمنع متابعة التنفيذ.',
            'غلّف الاستدعاء بـ try/catch ومرّر الخطأ إلى next(err)، واستبعد passwordHash قبل res.json.',
          ],
        },
        part2_implementation: {
          title: 'بناء Middleware لتحديد معدل الطلبات (In-Memory Sliding/Fixed Window Rate Limiter)',
          description:
            'اكتب دالة مصنع createRateLimiter({ windowMs, maxRequests }) تُرجع Express Middleware يقيد عدد الطلبات لكل عنوان IP/مستخدم خلال نافذة زمنية، ويعيد 429 مع ترويسة Retry-After عند التجاوز.',
          language: 'javascript',
          filename: 'rateLimiter.js',
          requirements: [
            'تتبع الطلبات لكل مفتاح (req.user?.id || req.ip) داخل Map مع تنظيف النوافذ المنتهية.',
            'إرجاع 429 Too Many Requests برسالة عربية وترويسة Retry-After بالثواني عند تجاوز maxRequests.',
            'إضافة ترويسة X-RateLimit-Remaining للطلبات المسموحة.',
            'استدعاء next() عند السماح بالطلب دون تسرب ذاكرة.',
          ],
          starter_code: `export function createRateLimiter({ windowMs = 60_000, maxRequests = 30 } = {}) {
  const store = new Map();

  return function rateLimitMiddleware(req, res, next) {
    // TODO: نفّذ تتبع النافذة الزمنية وإرجاع 429 مع Retry-After عند التجاوز
    next();
  };
}`,
        },
      },
    ],

    stack_python_data: [
      {
        id: 'v2_python_1',
        stack_id: 'stack_python_data',
        topic_tag: 'python_mutable_kpi_v2',
        competency_tags: ['python_mutable_state', 'python_data_cleaning'],
        difficulty: 'Junior',
        title: 'إصلاح أخطاء Python الشائعة وبناء خط تنظيف وتجميع مبيعات',
        part1_debugging: {
          title: 'إصلاح Mutable Default Argument وخطأ القسمة على صفر في Python',
          description:
            'الدالة التالية تعاني من مشاركة قائمة افتراضية بين الاستدعاءات، ورمي ZeroDivisionError عند خلو السجلات الصالحة، وعدم تجاهل القيم السالبة أو None. أصلح الكود واشرح الأسباب.',
          language: 'python',
          filename: 'metrics_fix.py',
          buggy_code: `def record_and_average(amount, history=[]):
    history.append(amount)
    avg = sum(history) / len(history)
    return {"count": len(history), "average": avg, "history": history}`,
          hints: [
            'استخدم history=None وأنشئ قائمة جديدة عند الحاجة.',
            'تحقق من أن amount رقم صالح (> 0) وتجنب القسمة على صفر عند فراغ القائمة.',
          ],
        },
        part2_implementation: {
          title: 'بناء دالة تنظيف وتجميع فواتير المبيعات (clean_and_summarize_orders)',
          description:
            'اكتب دالة Python تستقبل قائمة قواميس طلبات (قد تحوي مكررات بنفس order_id أو مبالغ فارغة/سالبة أو حالات ملغاة) وتعيد ملخصاً نظيفاً لكل فئة.',
          language: 'python',
          filename: 'orders_pipeline.py',
          requirements: [
            'إزالة الطلبات المكررة اعتماداً على order_id (الاحتفاظ بأول سجل صالح).',
            'تجاهل الطلبات التي حالتها "cancelled" أو التي مبلغها None أو ≤ 0 أو غير رقمي.',
            'حساب مجموع الإيرادات وعدد الطلبات ومتوسط الطلب لكل فئة (category) مقرباً لمنزلتين عشريتين.',
            'إرجاع قاموس منظم يحتوي على summary_by_category و rejected_count.',
          ],
          starter_code: `def clean_and_summarize_orders(orders: list[dict]) -> dict:
    # TODO: نظّف السجلات وأزل التكرار واحسب المؤشرات لكل فئة
    return {"summary_by_category": {}, "rejected_count": 0}`,
        },
      },
    ],

    stack_vue: [
      {
        id: 'v2_vue_1',
        stack_id: 'stack_vue',
        topic_tag: 'vue_reactivity_composable_v2',
        competency_tags: ['vue_reactivity', 'vue_composables'],
        difficulty: 'Junior',
        title: 'إصلاح فقدان التفاعلية في Vue 3 وبناء Composable للبحث المؤجّل',
        part1_debugging: {
          title: 'إصلاح تفكيك reactive وإلغاء مراقب في Vue 3',
          description:
            'المكوّن التالي يفقد التفاعلية بسبب تفكيك state مباشرة، ويعدّل prop داخل المكوّن الابن. أصلحه باستخدام toRefs و emit.',
          language: 'javascript',
          filename: 'CounterBox.vue.js',
          buggy_code: `import { reactive } from 'vue';

export function useCounterBox(props, emit) {
  const state = reactive({ count: props.initial, step: 1 });
  const { count } = state;

  function increment() {
    state.count += state.step;
    props.initial = state.count;
  }
  return { count, increment };
}`,
          hints: ['استخدم toRefs(state) وأطلق حدث emit("update:initial", state.count) بدلاً من تعديل props.'],
        },
        part2_implementation: {
          title: 'بناء Composable باسم useDebouncedSearch بـ Vue 3',
          description:
            'اكتب دالة useDebouncedSearch(fetcher, delayMs) تدير query و results و loading و error مع تأجيل البحث وإلغاء الطلبات القديمة.',
          language: 'javascript',
          filename: 'useDebouncedSearch.js',
          requirements: [
            'استخدام ref لكل من query و results و loading و error.',
            'تأجيل استدعاء fetcher بمقدار delayMs وتنظيف المؤقت السابق عبر onCleanup.',
            'منع كتابة رد قديم فوق الأحدث ومعالجة الاستثناءات بعرض رسالة خطأ عربية.',
            'تنظيف المؤقت عند onUnmounted.',
          ],
          starter_code: `import { ref, watch, onUnmounted } from 'vue';

export function useDebouncedSearch(fetcher, delayMs = 300) {
  const query = ref('');
  const results = ref([]);
  const loading = ref(false);
  const error = ref('');
  // TODO: نفّذ التأجيل وإلغاء الطلبات السابقة
  return { query, results, loading, error };
}`,
        },
      },
    ],

    stack_ui_ux_systems: [
      {
        id: 'v2_ux_1',
        stack_id: 'stack_ui_ux_systems',
        topic_tag: 'ux_rtl_checkout_spec_v2',
        competency_tags: ['ux_rtl_checkout', 'ux_accessibility'],
        difficulty: 'Junior',
        title: 'تشخيص عيوب شاشة دفع عربية وبناء مواصفة تدفق استرداد الأخطاء',
        part1_debugging: {
          title: 'تشخيص وإصلاح عيوب تجربة المستخدم وإتاحة الوصول في مواصفة دفع معطوبة',
          description:
            'مواصفة شاشة الدفع التالية تحتوي على 4 أخطاء تصميمية (اختفاء التسميات، مسح السلة عند الفشل، ضعف التباين، واتجاه أسهم خاطئ لـ RTL). عدّل المواصفة لتصحيحها واشرح قرارك.',
          language: 'design',
          filename: 'checkout-audit.md',
          buggy_code: `# مواصفة شاشة الدفع الحالية (بها عيوب)
- الحقول تعتمد على placeholder فقط بدون labels لتقليل المساحة.
- عند رفض البطاقة: عرض "Error 402" وإفراغ السلة والعودة للرئيسية.
- لون رسائل الخطأ: رمادي فاتح (#cccccc) على خلفية بيضاء.
- زر "إتمام الطلب" يحمل سهماً متجهاً لليمين (→) بحجم 24x24px.`,
          hints: ['أضف تسميات واضحة، استرداد أخطاء يحفظ السلة، تباين WCAG 4.5:1، ولمس ≥44px مع اتجاه RTL صحيح.'],
        },
        part2_implementation: {
          title: 'صياغة مواصفة تدفق وحالات شاشة الدفع العربية (RTL Checkout Spec)',
          description:
            'اكتب مواصفة تصميم عملية متكاملة لتدفق دفع عربي من 3 خطوات تشمل الحالات الخمس، إتاحة الوصول، ومؤشرات القياس.',
          language: 'design',
          filename: 'checkout-spec.md',
          requirements: [
            'تحديد خطوات التدفق الـ 3 بوضوح (العنوان، الدفع، التأكيد) مع إمكانية التعديل دون فقدان البيانات.',
            'توثيق الحالات الخمس: Loading و Empty و Error و Validation و Success.',
            'تضمين متطلبات WCAG 2.1 AA وRTL وأحجام اللمس للجوال.',
            'تحديد 3 مؤشرات قياس نجاح قابلة للقياس (KPIs).',
          ],
          starter_code: `# مواصفة تدفق الدفع العربي (RTL)
## 1. خطوات التدفق
- 

## 2. حالات الشاشة الخمس
- 

## 3. إتاحة الوصول والتوافق مع RTL
- 

## 4. مؤشرات قياس النجاح (KPIs)
- `,
        },
      },
    ],
  };
}

/**
 * Pre-seeded demo company + 4 qualified demo graduates across the 4 primary Tech Stacks
 * so Company Dashboard cascading filters (Track -> Stack) work out of the box in memoryStore.
 */
export function seedV2DemoAccounts() {
  const now = Date.now();
  const companyId = randomUUID();
  const companyUser = {
    id: companyId,
    name: 'نورة القحطاني — استقطاب المواهب',
    email: 'hr@madar.sa',
    password: hashDemoPassword('CompanyDemo123!'),
    role: 'company',
    created_at: new Date(now - 10 * 86_400_000).toISOString(),
    profile: {
      user_id: companyId,
      major: '',
      city: 'الرياض',
      bio: 'شركة تقنية سعودية تبني منتجات سحابية وتستقطب الكفاءات الموثقة عملياً.',
      specializations: [],
      selected_track_id: null,
      selected_stack_ids: [],
      visible: false,
      company: 'مدار للحلول الرقمية',
    },
  };

  const gradsConfig = [
    {
      name: 'سارة العتيبي',
      email: 'sara.react@demo.jisr.app',
      major: 'هندسة البرمجيات',
      city: 'الرياض',
      bio: 'مطوّرة واجهات أمامية متخصصة في React وإدارة الحالة وبناء النماذج التفاعلية عالية الوصولية.',
      track_id: 'track_frontend',
      stack_id: 'stack_react',
      specialization_id: 'web',
      topic_tag: 'react_hooks_forms_v2',
      competency_tags: ['react_hooks_state', 'react_forms_validation'],
      title: 'تشخيص تسرب حالة React وبناء نموذج تحقق تفاعلي',
      mcq_correct_count: 9,
      mcq_score: 90,
      debugging_raw: 88,
      implementation_raw: 91,
      defense_raw: 92,
      part1_code: `// Fixed stale closure & race condition using AbortController
useEffect(() => {
  let cancelled = false;
  fetchProducts(query).then((data) => {
    if (!cancelled) setItems(data);
  });
  return () => { cancelled = true; };
}, [query]);
const handleBoost = () => {
  setClicks((c) => c + 1);
  setClicks((c) => c + 1);
};`,
      part1_explanation: 'استخدمت التحديث الدالي (c => c + 1) لتجاوز قراءة نفس لقطة الحالة، وأضفت علم إلغاء داخل cleanup لمنع سباق الطلبات.',
      part2_code: `export function validateEnrollment(form) {
  const errors = {};
  if (!form.fullName || form.fullName.trim().length < 3) errors.fullName = 'الاسم يجب أن لا يقل عن 3 أحرف.';
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(form.email || '')) errors.email = 'البريد الإلكتروني غير صالح.';
  const seats = Number(form.seats);
  if (!Number.isInteger(seats) || seats < 1 || seats > 5) errors.seats = 'عدد المقاعد يجب أن يكون بين 1 و 5.';
  return errors;
}`,
      defense_question: 'لماذا أضفت المتغير cancelled داخل دالة التنظيف في useEffect بدلاً من الاعتماد على ترتيب الـ promises؟',
      defense_answer: 'لأن استجابة الشبكة للطلب الأقدم قد تصل بعد الطلب الأحدث فتكتب فوقه، وعلم الإلغاء يضمن تجاهل أي رد لاستعلام لم يعد نشطاً.',
      strengths: [
        'معالجة دقيقة لسباق الطلبات وتحديث الحالة الدالي في React',
        'تحقق حقلي عربي صارم ومنظم دون تعديل مباشر للحالة',
        'إجابة دفاع فورية دقيقة تثبت الفهم العملي الكامل',
      ],
      gaps: ['يمكن إضافة تغطية لاختبار الضغط المتكرر على زر إعادة التعيين'],
    },
    {
      name: 'خالد الشهري',
      email: 'khalid.laravel@demo.jisr.app',
      major: 'علوم الحاسب',
      city: 'جدة',
      bio: 'مطور خلفية PHP / Laravel مهتم بأمن واجهات API وتحسين استعلامات قواعد البيانات.',
      track_id: 'track_backend',
      stack_id: 'stack_laravel',
      specialization_id: 'web',
      topic_tag: 'laravel_n1_middleware_v2',
      competency_tags: ['laravel_eloquent_n1', 'laravel_middleware_auth'],
      title: 'إصلاح استعلام N+1 وMass Assignment وبناء Middleware صلاحيات',
      mcq_correct_count: 9,
      mcq_score: 90,
      debugging_raw: 86,
      implementation_raw: 88,
      defense_raw: 85,
      part1_code: `public function index() {
  return Order::with('customer:id,name')->latest()->paginate(20);
}
public function store(Request $request) {
  $validated = $request->validate(['customer_id' => 'required|integer', 'total' => 'required|numeric|min:1']);
  return response()->json(Order::create($validated), 201);
}`,
      part1_explanation: 'استبدلت الجلب المفتوح بـ with و paginate لإزالة N+1، وقيّدت الإنشاء بـ validate لحماية Mass Assignment مع إرجاع 201.',
      part2_code: `public function handle(Request $request, Closure $next, string ...$roles): Response {
  $user = $request->user();
  if (!$user) return response()->json(['error' => 'سجل الدخول للمتابعة.'], 401);
  if (!in_array($user->role, $roles, true)) return response()->json(['error' => 'غير مصرح لك.'], 403);
  return $next($request);
}`,
      defense_question: 'لماذا استخدمت in_array مع المعامل الثالث true في EnsureHasRole وما الفرق بين 401 و 403؟',
      defense_answer: 'المعامل true يفرض مقارنة صارمة للنوع والقيمة، و401 تعني غياب الهوية بينما 403 تعني أن المستخدم معروف لكنه لا يملك الدور المطلوب.',
      strengths: [
        'إزالة كاملة لاستعلامات N+1 باستخدام Eager Loading وتقييد الأعمدة',
        'تطبيق سليم لأكواد الحالة 401/403 وحماية Mass Assignment',
      ],
      gaps: ['إضافة OrderResource مخصص لفصل طبقة الإخراج عن نموذج Eloquent'],
    },
    {
      name: 'عمر الدوسري',
      email: 'omar.node@demo.jisr.app',
      major: 'تقنية المعلومات',
      city: 'الدمام',
      bio: 'مطور Node.js وExpress يبني خدمات خلفية سريعة وآمنة مع اختبارات آلية.',
      track_id: 'track_backend',
      stack_id: 'stack_nodejs',
      specialization_id: 'web',
      topic_tag: 'node_async_ratelimit_v2',
      competency_tags: ['node_async_errors', 'node_rate_limiting'],
      title: 'إصلاح أخطاء Express غير المتزامنة وبناء Rate Limiter',
      mcq_correct_count: 8,
      mcq_score: 80,
      debugging_raw: 84,
      implementation_raw: 85,
      defense_raw: 86,
      part1_code: `export function requireApiKey(req, res, next) {
  if (req.headers['x-api-key'] !== process.env.API_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  return next();
}
export async function getUserProfile(req, res, next) {
  try {
    const user = await findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'Not found' });
    const { passwordHash, ...safe } = user;
    return res.json(safe);
  } catch (err) { return next(err); }
}`,
      part1_explanation: 'أضفت return لمنع ERR_HTTP_HEADERS_SENT، وغلّفت الاستعلام بـ try/catch لتمرير الخطأ إلى next(err)، وحذفت passwordHash قبل الإرجاع.',
      part2_code: `export function createRateLimiter({ windowMs = 60_000, maxRequests = 30 } = {}) {
  const store = new Map();
  return (req, res, next) => {
    const key = req.user?.id || req.ip || 'anon';
    const now = Date.now();
    const entry = store.get(key);
    if (!entry || entry.resetAt <= now) {
      store.set(key, { count: 1, resetAt: now + windowMs });
      res.set('X-RateLimit-Remaining', String(maxRequests - 1));
      return next();
    }
    if (entry.count >= maxRequests) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'تم تجاوز حد الطلبات.' });
    }
    entry.count += 1;
    res.set('X-RateLimit-Remaining', String(maxRequests - entry.count));
    return next();
  };
}`,
      defense_question: 'ماذا يحدث في الذاكرة إذا أرسلت آلاف العناوين المختلفة طلباً واحداً ولم تعد مجدداً؟',
      defense_answer: 'ستبقى المفاتيح المنتهية داخل Map، ولذا يُضاف تنظيف دوري للمفاتيح التي تجاوزت resetAt أو استخدام Redis بـ TTL في الإنتاج.',
      strengths: [
        'معالجة دقيقة لتدفق Express ومنع تسرب passwordHash',
        'بناء Rate Limiter متكامل بترويسات Retry-After و X-RateLimit-Remaining',
      ],
      gaps: ['إضافة تنظيف دوري للمفاتيح المنتهية داخل الـ Map لمنع نمو الذاكرة'],
    },
    {
      name: 'ريم الزهراني',
      email: 'reem.python@demo.jisr.app',
      major: 'علم البيانات والذكاء الاصطناعي',
      city: 'الرياض',
      bio: 'محللة ومهندسة بيانات بـ Python وSQL متخصصة في تنظيف البيانات وبناء مؤشرات الأداء.',
      track_id: 'track_data_ai',
      stack_id: 'stack_python_data',
      specialization_id: 'data',
      topic_tag: 'python_mutable_kpi_v2',
      competency_tags: ['python_mutable_state', 'python_data_cleaning'],
      title: 'إصلاح أخطاء Python الشائعة وبناء خط تنظيف وتجميع مبيعات',
      mcq_correct_count: 10,
      mcq_score: 100,
      debugging_raw: 92,
      implementation_raw: 94,
      defense_raw: 90,
      part1_code: `def record_and_average(amount, history=None):
    items = list(history) if history is not None else []
    if isinstance(amount, (int, float)) and amount > 0:
        items.append(float(amount))
    avg = round(sum(items) / len(items), 2) if items else 0.0
    return {"count": len(items), "average": avg, "history": items}`,
      part1_explanation: 'استبدلت القائمة الافتراضية القابلة للتعديل بـ None وتجنبت القسمة على صفر وتحققت من صلاحية المبلغ قبل إضافته.',
      part2_code: `def clean_and_summarize_orders(orders: list[dict]) -> dict:
    seen = set()
    buckets = {}
    rejected = 0
    for row in orders or []:
        oid = row.get("order_id")
        amt = row.get("amount")
        if not oid or oid in seen or row.get("status") == "cancelled" or not isinstance(amt, (int, float)) or amt <= 0:
            rejected += 1
            continue
        seen.add(oid)
        cat = row.get("category") or "uncategorized"
        b = buckets.setdefault(cat, {"revenue": 0.0, "count": 0})
        b["revenue"] += float(amt)
        b["count"] += 1
    summary = {k: {"revenue": round(v["revenue"], 2), "count": v["count"], "avg": round(v["revenue"] / v["count"], 2)} for k, v in buckets.items()}
    return {"summary_by_category": summary, "rejected_count": rejected}`,
      defense_question: 'لماذا استخدمت set لتتبع order_id بدلاً من list أثناء تصفية التكرارات؟',
      defense_answer: 'لأن البحث في set يتم بزمن O(1) بالمتوسط مقارنة بـ O(n) في القائمة، مما يحافظ على سرعة خط التنظيف مع البيانات الكبيرة.',
      strengths: [
        'إتقان كامل في تجنب أخطاء Python المرجعية وتنظيف السجلات الشاذة',
        'اختيار هياكل بيانات فعّالة (set/setdefault) بتعقيد خطي O(n)',
      ],
      gaps: ['استخدام Decimal بدلاً من float في الأنظمة المحاسبية عالية الحساسية'],
    },
  ];

  const users = [companyUser];
  const attempts = [];

  gradsConfig.forEach((g, idx) => {
    const uid = randomUUID();
    const createdAt = new Date(now - (5 - idx) * 86_400_000).toISOString();
    const skillScore = Math.round(
      g.mcq_score * 0.2 + g.debugging_raw * 0.25 + g.implementation_raw * 0.4 + g.defense_raw * 0.15
    );
    users.push({
      id: uid,
      name: g.name,
      email: g.email,
      password: hashDemoPassword('DemoGraduate123!'),
      role: 'graduate',
      created_at: createdAt,
      profile: {
        user_id: uid,
        major: g.major,
        city: g.city,
        bio: g.bio,
        specializations: [g.specialization_id],
        selected_track_id: g.track_id,
        selected_stack_ids: [g.stack_id],
        visible: true,
        company: '',
      },
    });

    attempts.push({
      id: randomUUID(),
      user_id: uid,
      specialization_id: g.specialization_id,
      track_id: g.track_id,
      stack_id: g.stack_id,
      competency_tags: g.competency_tags,
      task_payload: {
        id: `demo_v2_${g.stack_id}`,
        stack_id: g.stack_id,
        title: g.title,
        topic_tag: g.topic_tag,
        difficulty: 'Junior',
        part1_debugging: { title: 'الجزء الأول — التشخيص والإصلاح', buggy_code: '' },
        part2_implementation: { title: 'الجزء الثاني — البناء العملي', starter_code: '' },
      },
      topic_tag: g.topic_tag,
      source: 'ai',
      status: 'passed',
      started_at: createdAt,
      submitted_at: createdAt,
      defense_started_at: createdAt,
      defense_submitted_at: createdAt,
      created_at: createdAt,
      mcq_questions_json: [],
      mcq_answers_json: [],
      mcq_correct_count: g.mcq_correct_count,
      mcq_score: g.mcq_score,
      part1_submitted_code: g.part1_code,
      part1_explanation: g.part1_explanation,
      part2_submitted_code: g.part2_code,
      submitted_solution: `${g.part1_code}\n\n${g.part2_code}`,
      paste_attempts_blocked: 0,
      tab_switches_count: 0,
      integrity_level: 'عالية',
      targeted_part_for_defense: 'part1',
      defense_question: g.defense_question,
      targeted_logic_hint: 'التحقق من فهم القرار البرمجي في الجزء العملي.',
      defense_answer: g.defense_answer,
      defense_time_used_sec: 32 + idx * 4,
      skill_score: skillScore,
      scores_breakdown: {
        mcq: { raw: g.mcq_score, weight: 20, weighted: Number((g.mcq_score * 0.2).toFixed(1)), correct_count: g.mcq_correct_count, total_count: 10 },
        debugging: { raw: g.debugging_raw, weight: 25, weighted: Number((g.debugging_raw * 0.25).toFixed(1)) },
        implementation: { raw: g.implementation_raw, weight: 40, weighted: Number((g.implementation_raw * 0.4).toFixed(1)) },
        defense: { raw: g.defense_raw, weight: 15, weighted: Number((g.defense_raw * 0.15).toFixed(1)) },
      },
      strengths: g.strengths,
      gaps: g.gaps,
      code_review_notes: `أظهر المرشح مستوى عملياً قوياً في ${g.stack_id} مع معالجة دقيقة للأخطاء والحالات الحدية.`,
      defense_assessment: 'إجابة مباشرة ودقيقة تثبت الفهم الحقيقي للحل دون تردد.',
      remedial_plan: null,
      remedial_days: 0,
      locked_until: null,
      evaluation_duration_sec: 4 + idx,
      ai_fit_summary: null,
      recommended_interview_focus: null,
    });
  });

  return { users, attempts };
}
