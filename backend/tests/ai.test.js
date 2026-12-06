import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EvaluationUnavailableError,
  STRICT_ARABIC_TECH_GUARD,
  buildGenerateConfig,
  buildHierarchicalSystemPrompt,
  detectSubmittedCodeLanguage,
  evaluateAttempt,
  evaluateMultiPartAttempt,
  formatReadableError,
  generateDefenseQuestion,
  generateFitSummary,
  generateMcqQuestions,
  generateMultiPartAssessment,
  generateMultiPartDefenseQuestion,
  generateTask,
  sanitizeAiText,
} from '../src/ai.js';

const sampleSpec = {
  id: 'frontend',
  name_ar: 'تطوير الواجهات',
  name_en: 'Frontend Development',
  task_format: 'code',
  system_prompt: 'أنت مقيّم تقني أول معتمد في منصة جسر لتخصص تطوير الواجهات.',
  rubric_criteria: 'صحة المنطق 40، نظافة الكود 25، الحالات الحدية 20، الدفاع 15.',
};

const fallbackBank = [
  {
    id: 'task_frontend_fallback_1',
    specialization_id: 'frontend',
    topic_tag: 'cart_pricing_dedup',
    title: 'محرك تسعير سلة المشتريات',
    description: 'بناء دالة تسعير دقيقة.',
    requirements: ['دمج المكررات', 'التقريب العشري'],
    starter_code: 'function calculateCartSummary() {}',
    difficulty: 'Junior',
    is_fallback: true,
  },
  {
    id: 'task_frontend_fallback_2',
    specialization_id: 'frontend',
    topic_tag: 'api_rate_limiter_window',
    title: 'محدد معدل الطلبات',
    description: 'تنفيذ Sliding Window Rate Limiter.',
    requirements: ['تنظيف المنتهي', 'حساب retryAfterMs'],
    starter_code: 'class SlidingWindowLimiter {}',
    difficulty: 'Mid-Junior',
    is_fallback: true,
  },
];

test('generateTask uses Gemini structured output when healthy and avoids repeated topic_tag', async () => {
  let receivedSystemInstruction = '';
  const mockClient = () => ({
    models: {
      async generateContent({ config }) {
        receivedSystemInstruction = config.systemInstruction;
        return {
          text: JSON.stringify({
            topic_tag: 'inventory_reservation_lock',
            title: 'نظام حجز المخزون المؤقت',
            description: 'بناء دالة لحجز الكميات ومنع البيع الزائد.',
            requirements: ['منع الكميات السالبة', 'حجز ذري', 'انتهاء المهلة', 'إرجاع ملخص'],
            starter_code: 'function reserveInventory(items) { return []; }',
            difficulty: 'Junior',
          }),
        };
      },
    },
  });

  const res = await generateTask(sampleSpec, ['cart_pricing_dedup'], fallbackBank, {
    clientFactory: mockClient,
    silent: true,
  });

  assert.equal(res.source, 'ai');
  assert.equal(res.usedFallback, false);
  assert.equal(res.data.topic_tag, 'inventory_reservation_lock');
  assert.ok(receivedSystemInstruction.includes(sampleSpec.system_prompt));
});

test('generateTask retries once on invalid Gemini output then falls back without repeating previous tags', async () => {
  let calls = 0;
  const failingClient = () => ({
    models: {
      async generateContent() {
        calls++;
        return { text: '{"invalid": true}' };
      },
    },
  });

  const res = await generateTask(sampleSpec, ['cart_pricing_dedup'], fallbackBank, {
    clientFactory: failingClient,
    silent: true,
  });

  assert.equal(calls, 2);
  assert.equal(res.source, 'fallback');
  assert.equal(res.usedFallback, true);
  assert.equal(res.data.topic_tag, 'api_rate_limiter_window');
});

test('generateDefenseQuestion falls back gracefully referencing submitted solution', async () => {
  const solution = `function calculateCartSummary(items) {\n  if (!Array.isArray(items)) return null;\n  return items.length;\n}`;
  const res = await generateDefenseQuestion(sampleSpec, fallbackBank[0], solution, {
    disableAI: true,
    silent: true,
  });

  assert.equal(res.usedFallback, true);
  assert.ok(res.data.defense_question.includes('calculateCartSummary'));
  assert.ok(res.data.targeted_logic_hint.length > 5);
});

test('evaluateAttempt throws retryable 503 EvaluationUnavailableError on AI outage (never fabricates a fake score)', async () => {
  await assert.rejects(
    () =>
      evaluateAttempt(
        sampleSpec,
        fallbackBank[0],
        'function f(x) { return x; }',
        'كيف تعالج القيم الفارغة؟',
        'أتحقق من Array.isArray قبل التكرار.',
        { disableAI: true, silent: true }
      ),
    (err) =>
      err instanceof EvaluationUnavailableError &&
      err.code === 'AI_EVALUATION_UNAVAILABLE' &&
      err.status === 503 &&
      err.retryable === true
  );

  let calls = 0;
  const crashingClient = () => ({
    models: {
      async generateContent() {
        calls++;
        throw new Error('503 SERVICE_UNAVAILABLE');
      },
    },
  });

  await assert.rejects(
    () =>
      evaluateAttempt(
        sampleSpec,
        fallbackBank[0],
        'function calculateCartSummary(items) { return items; }',
        'لماذا استخدمت هذا الأسلوب؟',
        'لتبسيط التنفيذ ومعالجة الحالات الحدية.',
        { clientFactory: crashingClient, silent: true }
      ),
    (err) => err.code === 'AI_EVALUATION_UNAVAILABLE' && err.status === 503 && err.retryable === true
  );
  assert.ok(calls >= 2, `Expected retry calls >= 2, got ${calls}`);
});

test('evaluateAttempt succeeds with mocked Gemini rubric response and enforces deterministic threshold', async () => {
  const healthyClient = () => ({
    models: {
      async generateContent() {
        return {
          text: JSON.stringify({
            skill_score: 88,
            strengths: ['استخدام Map بكفاءة O(n)'],
            gaps: ['اختبار تغير السعر'],
            code_review_notes: 'حل منظم ونظيف.',
            defense_assessment: 'إجابة دقيقة ومقنعة.',
            remedial_plan: [],
            remedial_days: 0,
          }),
        };
      },
    },
  });

  const res = await evaluateAttempt(
    sampleSpec,
    fallbackBank[0],
    'function calculateCartSummary(items) { return items; }',
    'لماذا استخدمت Map؟',
    'لضمان تعقيد زمني O(n) ومنع التكرار.',
    { clientFactory: healthyClient, silent: true }
  );

  assert.equal(res.usedFallback, false);
  assert.equal(res.data.skill_score, 88);
  assert.equal(res.data.status, 'passed');
  assert.equal(res.data.remedial_days, 0);
  assert.equal(res.data.remedial_plan, null);
});

test('generateFitSummary produces grounded executive summary in fallback mode', async () => {
  const res = await generateFitSummary(
    sampleSpec,
    'معين العباسي',
    {
      skill_score: 88,
      integrity_level: 'عالية',
      strengths: ['استخدام Map بكفاءة عالية'],
      gaps: ['اختبارات الأداء المتقدمة'],
    },
    'مطور Backend',
    { disableAI: true, silent: true }
  );

  assert.equal(res.usedFallback, true);
  assert.ok(res.data.fit_summary.includes('معين العباسي'));
  assert.ok(res.data.fit_summary.includes('88/100'));
  assert.ok(res.data.recommended_interview_focus.includes('اختبارات الأداء المتقدمة'));
});

test('formatReadableError distinguishes 404, 400 region, 401/403 key, and 429 quota clearly', () => {
  assert.ok(
    formatReadableError(Object.assign(new Error('{"error":{"code":404,"status":"NOT_FOUND"}}'), { status: 404 })).includes(
      '404 Model Not Found'
    )
  );
  assert.ok(
    formatReadableError(
      Object.assign(new Error('{"error":{"code":400,"message":"User location is not supported for the API use.","status":"FAILED_PRECONDITION"}}'), {
        status: 400,
      })
    ).includes('400 Region/Location Not Supported')
  );
  assert.ok(
    formatReadableError(Object.assign(new Error('API_KEY_INVALID'), { status: 401 })).includes('401/403 Invalid Key')
  );
  assert.ok(
    formatReadableError(Object.assign(new Error('RESOURCE_EXHAUSTED'), { status: 429 })).includes('429 Quota Exceeded')
  );
});

test('buildGenerateConfig omits incompatible thinkingConfig on lite or unsupported models', () => {
  const liteCfg = buildGenerateConfig('gemini-3.5-flash-lite', {
    systemInstruction: 'sys',
    thinkingConfig: { thinkingBudget: 0 },
  });
  assert.equal('thinkingConfig' in liteCfg, false);

  const g38Minimal = buildGenerateConfig('gemini-3.8-flash', {
    systemInstruction: 'sys',
    thinkingConfig: { thinkingLevel: 'minimal' },
  });
  assert.equal('thinkingConfig' in g38Minimal, false);

  const g38Low = buildGenerateConfig('gemini-3.8-flash', {
    systemInstruction: 'sys',
    thinkingConfig: { thinkingLevel: 'low' },
  });
  assert.deepEqual(g38Low.thinkingConfig, { thinkingLevel: 'low' });
});

test('ISS-01: sanitizeAiText strips Hebrew, Cyrillic, and garbled characters while keeping Arabic and English code terms', () => {
  const polluted = 'شرح دالة useState שלום مع مصفوفة привет ورموز\uFFFD مشوهة في Python';
  const cleaned = sanitizeAiText(polluted);
  assert.equal(/[\u0590-\u05FF\u0400-\u04FF\uFFFD]/.test(cleaned), false);
  assert.ok(cleaned.includes('useState'));
  assert.ok(cleaned.includes('Python'));
  assert.ok(cleaned.includes('شرح دالة'));
});

test('ISS-01: detectSubmittedCodeLanguage identifies Python, React/JS, and SQL accurately', () => {
  assert.equal(
    detectSubmittedCodeLanguage('def calculate_total(items):\n  return sum(x for x in items)\n', 'code'),
    'Python'
  );
  assert.equal(
    detectSubmittedCodeLanguage('import React, { useState } from "react";\nexport function App() { const [x, setX] = useState(0); return <div>{x}</div>; }', 'code'),
    'React / JSX (JavaScript)'
  );
  assert.equal(
    detectSubmittedCodeLanguage('SELECT customer_id, SUM(amount) FROM orders GROUP BY customer_id;', 'data_analysis'),
    'SQL'
  );
});

test('ISS-01: generateDefenseQuestion & evaluateAttempt inject strict language guard and sanitize responses', async () => {
  let defenseSys = '';
  let defensePrompt = '';
  const mockDefenseClient = () => ({
    models: {
      async generateContent({ contents, config }) {
        defenseSys = config.systemInstruction;
        defensePrompt = contents;
        return {
          text: JSON.stringify({
            defense_question: 'لماذا استخدمت قائمة list שלום في دالة compute_avg привет بلغة Python؟',
            targeted_logic_hint: 'دالة compute_avg مع معالجة القسمة على صفر שלום',
          }),
        };
      },
    },
  });

  const pySolution = 'def compute_avg(nums):\n  if not nums:\n    return 0\n  return sum(nums) / len(nums)';
  const defRes = await generateDefenseQuestion(sampleSpec, fallbackBank[0], pySolution, {
    clientFactory: mockDefenseClient,
    silent: true,
  });

  assert.ok(defenseSys.includes(STRICT_ARABIC_TECH_GUARD));
  assert.ok(defensePrompt.includes('Python'));
  assert.equal(/[\u0590-\u05FF\u0400-\u04FF]/.test(defRes.data.defense_question), false);
  assert.equal(/[\u0590-\u05FF\u0400-\u04FF]/.test(defRes.data.targeted_logic_hint), false);
  assert.ok(defRes.data.defense_question.includes('compute_avg'));

  let evalSys = '';
  const mockEvalClient = () => ({
    models: {
      async generateContent({ config }) {
        evalSys = config.systemInstruction;
        return {
          text: JSON.stringify({
            skill_score: 78,
            strengths: ['معالجة القائمة الفارغة שלום بشكل سليم'],
            gaps: ['تحقق من نوع المدخلات привет'],
            code_review_notes: 'كود Python واضح שלום.',
            defense_assessment: 'إجابة صحيحة привет.',
            remedial_plan: [],
            remedial_days: 0,
          }),
        };
      },
    },
  });

  const evalRes = await evaluateAttempt(
    sampleSpec,
    fallbackBank[0],
    pySolution,
    defRes.data.defense_question,
    'تحققت من فراغ القائمة قبل القسمة لتجنب ZeroDivisionError.',
    { clientFactory: mockEvalClient, silent: true }
  );

  assert.ok(evalSys.includes(STRICT_ARABIC_TECH_GUARD));
  assert.equal(/[\u0590-\u05FF\u0400-\u04FF]/.test(evalRes.data.code_review_notes), false);
  assert.equal(/[\u0590-\u05FF\u0400-\u04FF]/.test(evalRes.data.defense_assessment), false);
  assert.equal(/[\u0590-\u05FF\u0400-\u04FF]/.test(evalRes.data.strengths[0]), false);
  assert.equal(/[\u0590-\u05FF\u0400-\u04FF]/.test(evalRes.data.gaps[0]), false);
});

test('generateTask automatically recovers when configured model returns 404 Model Not Found', async () => {
  const triedModels = [];
  const recoveryClient = () => ({
    models: {
      async generateContent({ model }) {
        triedModels.push(model);
        if (model === 'gemini-3.8-flash') {
          throw Object.assign(new Error('{"error":{"code":404,"status":"NOT_FOUND"}}'), { status: 404 });
        }
        return {
          text: JSON.stringify({
            topic_tag: 'interactive_stepper_form',
            title: 'بناء نموذج متعدد الخطوات مع حفظ الحالة',
            description: 'نفّذ مكون نموذج تفاعلي يتحقق من كل خطوة قبل الانتقال.',
            requirements: ['التحقق من الحقول', 'إتاحة الوصول', 'حفظ المسودة', 'معالجة الأخطاء'],
            starter_code: 'function StepperForm(steps) { return { step: 0 }; }',
            difficulty: 'Junior',
          }),
        };
      },
    },
  });

  const res = await generateTask(sampleSpec, [], fallbackBank, {
    clientFactory: recoveryClient,
    model: 'gemini-3.8-flash',
    silent: true,
  });

  assert.equal(res.source, 'ai');
  assert.equal(res.usedFallback, false);
  assert.deepEqual(triedModels, ['gemini-3.8-flash', 'gemini-4-hydrogen']);
});

test('v2.0: detectSubmittedCodeLanguage identifies PHP/Laravel and Vue 3 SFC accurately', () => {
  assert.equal(
    detectSubmittedCodeLanguage('<?php\nnamespace App\\Http\\Controllers;\nuse Illuminate\\Http\\Request;\nclass OrderController { public function index() {} }', 'code'),
    'PHP / Laravel'
  );
  assert.equal(
    detectSubmittedCodeLanguage('<script setup>\nimport { ref, computed } from "vue";\nconst count = ref(0);\n</script>\n<template><div>{{ count }}</div></template>', 'code'),
    'Vue 3 / JavaScript'
  );
});

test('v2.0: buildHierarchicalSystemPrompt, generateMcqQuestions, and generateMultiPartAssessment work for custom stacks', async () => {
  const customStack = {
    id: 'stack_go',
    track_id: 'track_backend',
    name_ar: 'Go (Gin/Fiber)',
    name_en: 'Go Backend',
    language_mode: 'javascript',
    system_prompt: 'أنت مقيّم تقني أول للغة Go وبناء خدمات HTTP عالية الأداء.',
    rubric_criteria: 'الأسئلة 20%، التشخيص 25%، البناء 40%، الدفاع 15%.',
    competency_pool: [
      { title_ar: 'معالجة التزامن', tag: 'go_concurrency' },
      { title_ar: 'وسيط التحقق', tag: 'go_middleware' },
    ],
  };

  const sysPrompt = buildHierarchicalSystemPrompt(customStack, customStack.competency_pool);
  assert.ok(sysPrompt.includes(customStack.system_prompt));
  assert.ok(sysPrompt.includes(STRICT_ARABIC_TECH_GUARD));

  const mcqRes = await generateMcqQuestions(customStack, customStack.competency_pool, [], {
    disableAI: true,
    silent: true,
  });
  assert.equal(mcqRes.questions.length, 10);
  for (const q of mcqRes.questions) {
    assert.equal(q.options.length, 4);
    assert.ok(q.correct_index >= 0 && q.correct_index <= 3);
  }

  const mpRes = await generateMultiPartAssessment(customStack, customStack.competency_pool, [], [], {
    disableAI: true,
    silent: true,
  });
  assert.ok(mpRes.data.part1_debugging.buggy_code.length > 10);
  assert.ok(mpRes.data.part2_implementation.starter_code.length > 10);
});

test('v2.0: generateMultiPartDefenseQuestion targets graduate additions (never untouched starter lines) and confronts random gibberish', async () => {
  const stack = {
    id: 'stack_react',
    track_id: 'track_frontend',
    name_ar: 'تطوير واجهات React',
    name_en: 'React Frontend',
    task_format: 'code',
    language_mode: 'javascript',
    system_prompt: 'أنت مقيّم تقني أول لواجهات React.',
    rubric_criteria: 'الأسئلة 20%، التشخيص 25%، البناء 40%، الدفاع 15%.',
  };
  const taskPayload = {
    title: 'تشخيص React وبناء مكون تصفية',
    part1_debugging: {
      title: 'إصلاح تسرب الحالة',
      description: 'أصلح الاستدعاء غير الآمن',
      buggy_code: 'function UntouchedBuggyStarter() {\n  return fetch("/api/orders");\n}',
    },
    part2_implementation: {
      title: 'بناء مكون بحث',
      description: 'أنشئ المكون',
      requirements: ['دعم الفلترة'],
      starter_code: 'export function UntouchedFeatureStarter() {\n  return null;\n}',
    },
  };

  // 1. Real graduate code added on top of starter -> prompt & fallback never reference Untouched* starter functions
  let capturedPrompt = '';
  const captureClient = () => ({
    models: {
      async generateContent({ contents }) {
        capturedPrompt = contents;
        return {
          text: JSON.stringify({
            targeted_part_for_defense: 'part2',
            defense_question: 'لماذا استخدمت useMemo مع query داخل مكون البحث الذي أضفته؟',
            targeted_logic_hint: 'فهم تحسين الأداء',
          }),
        };
      },
    },
  });

  const realDefense = await generateMultiPartDefenseQuestion(
    stack,
    taskPayload,
    {
      part1Code: `${taskPayload.part1_debugging.buggy_code}\nconst controller = new AbortController();`,
      part1Explanation: 'أضفت AbortController لإلغاء الطلب السابق.',
      part2Code: `${taskPayload.part2_implementation.starter_code}\nconst filtered = useMemo(() => items.filter((i) => i.includes(query)), [items, query]);`,
    },
    { clientFactory: captureClient, silent: true }
  );
  assert.equal(capturedPrompt.includes('UntouchedBuggyStarter'), false);
  assert.equal(capturedPrompt.includes('UntouchedFeatureStarter'), false);
  assert.ok(capturedPrompt.includes('AbortController'));
  assert.ok(capturedPrompt.includes('useMemo'));
  assert.equal(realDefense.data.targeted_part_for_defense, 'part2');

  // 2. Random gibberish added on top of starter -> fallback & AI confront literal gibberish, never starter template
  const gibDefenseFallback = await generateMultiPartDefenseQuestion(
    stack,
    taskPayload,
    {
      part1Code: `${taskPayload.part1_debugging.buggy_code}\nsdfsdfsdfsdfwqe`,
      part1Explanation: 'تست',
      part2Code: `${taskPayload.part2_implementation.starter_code}\nqwertyuiopasdfghjklzxcv`,
    },
    { disableAI: true, silent: true }
  );
  assert.equal(gibDefenseFallback.data.defense_question.includes('UntouchedBuggyStarter'), false);
  assert.equal(gibDefenseFallback.data.defense_question.includes('UntouchedFeatureStarter'), false);
  assert.ok(gibDefenseFallback.data.defense_question.includes('qwertyuiopasdfghjklzxcv'));

  // 3. Evaluation enforces 0 on non-code random additions even if mocked model tries to be generous
  const generousClient = () => ({
    models: {
      async generateContent() {
        return {
          text: JSON.stringify({
            debugging_raw: 45,
            implementation_raw: 55,
            defense_raw: 10,
            strengths: ['محاولة أولية'],
            gaps: ['إدخال نص غير برمجي'],
            code_review_notes: 'إدخال عشوائي.',
            defense_assessment: 'إجابة غير كافية.',
            remedial_plan: [],
            remedial_days: 7,
          }),
        };
      },
    },
  });

  const gibEval = await evaluateMultiPartAttempt(
    stack,
    taskPayload,
    {
      part1Code: `${taskPayload.part1_debugging.buggy_code}\nsdfsdfsdfsdfwqe`,
      part1Explanation: 'تست',
      part2Code: `${taskPayload.part2_implementation.starter_code}\nqwertyuiopasdfghjklzxcv`,
      defenseQuestion: gibDefenseFallback.data.defense_question,
      defenseAnswer: 'asdfghjkl',
      targetedPart: 'part2',
      mcqCorrectCount: 5,
      mcqScore: 50,
    },
    { clientFactory: generousClient, silent: true }
  );
  assert.equal(gibEval.data.debugging_raw, 0);
  assert.equal(gibEval.data.implementation_raw, 0);
});



