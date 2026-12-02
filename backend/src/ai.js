import { GoogleGenAI, Type } from '@google/genai';
import { config } from './config.js';
import { seedFallbackTasks } from './memoryStore.js';
import {
  AUTO_SUBMIT_DEFENSE_TEXT,
  clampScore,
  determinePassStatus,
  normalizeRemedialDays,
  pickNonRepeatingFallbackTask,
} from './rulesEngine.js';

const ACTIVE_GEMINI_FALLBACK_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'];

export class EvaluationUnavailableError extends Error {
  constructor(message = 'تعذر الاتصال بمحرك التقييم حالياً. تم حفظ إجابتك ويمكنك إعادة محاولة التقييم دون فقدان عملك.') {
    super(message);
    this.name = 'EvaluationUnavailableError';
    this.code = 'AI_EVALUATION_UNAVAILABLE';
    this.status = 503;
    this.retryable = true;
  }
}

export const STRICT_ARABIC_TECH_GUARD = `[قيد لغوي صارم — إلزامي وغير قابل للتجاوز]:
- يجب كتابة جميع الشروحات والأسئلة والملاحظات باللغة العربية الفصيحة المهنية فقط، مع السماح حصراً بالمصطلحات البرمجية والأكواد القياسية باللغة الإنجليزية (ASCII).
- يُمنع منعاً باتاً إخراج أي أحرف من لغات أخرى غير العربية والإنجليزية القياسية (يُحظر تماماً ظهور أي أحرف عبرية أو روسية/سيريلية أو يونانية أو آسيوية أو رموز مشوّهة أو أحرف تحكم).`;

// Strips Hebrew, Cyrillic/Russian, Greek, CJK/Hangul/Kana, Indic/Thai, replacement chars, and control bytes
const FORBIDDEN_SCRIPT_RE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u0370-\u05FF\u0900-\u1FFF\u2E80-\u9FFF\uA000-\uD7AF\uF900-\uFAFF\uFFFD]+/g;

export function sanitizeAiText(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(FORBIDDEN_SCRIPT_RE, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function sanitizeStringArray(arr, fallback = []) {
  if (!Array.isArray(arr)) return fallback;
  const cleaned = arr.map((item) => sanitizeAiText(String(item ?? ''))).filter(Boolean);
  return cleaned.length > 0 ? cleaned : fallback;
}

/**
 * Deterministically identifies the actual programming/specification language of a submitted solution
 * so Gemini never hallucinates mismatched libraries or frameworks.
 */
export function detectSubmittedCodeLanguage(solution, taskFormat = 'code') {
  const code = String(solution || '');
  const trimmed = code.trim();

  if (/\bdef\s+\w+\s*\(|\bimport\s+\w+\s*(?:as\s+\w+)?\s*$|^\s*from\s+\w+\s+import\b|\belif\b|\bprint\s*\(/m.test(trimmed)) {
    return 'Python';
  }
  if (/\b(SELECT|WITH)\b[\s\S]*\bFROM\b|\bGROUP\s+BY\b|\bLEFT\s+JOIN\b/i.test(trimmed)) {
    return 'SQL';
  }
  if (/\b(useState|useEffect|useMemo|useReducer|useRef)\b|<[A-Z][A-Za-z0-9]*[\s/>]|className=/.test(trimmed)) {
    return 'React / JSX (JavaScript)';
  }
  if (/\binterface\s+\w+\s*\{|\btype\s+\w+\s*=|:\s*(string|number|boolean|Record<|Array<)/.test(trimmed)) {
    return 'TypeScript';
  }
  if (/\b(function|const|let|var|class|async|await|return|=>|Map|Set|document\.|window\.)\b/.test(trimmed)) {
    return 'JavaScript';
  }
  if (/<!DOCTYPE\s+html|<html|<div|<form|<input|<style/i.test(trimmed)) {
    return 'HTML / CSS';
  }
  if (taskFormat === 'design_spec' || taskFormat === 'marketing_strategy' || /^#{1,3}\s+/m.test(trimmed)) {
    return 'Markdown / مواصفة نصية منظمة';
  }
  return 'JavaScript / نص برمجي قياسي';
}

const FIRST_TASK_ROTATION_THEMES = {
  code: [
    'النماذج التفاعلية والتحقق من المدخلات وإتاحة الوصول (Interactive Forms, Validation & ARIA)',
    'إدارة الحالة وتحديثاتها الحتمية (State Management, Reducers & Undo/Redo)',
    'الجداول التفاعلية والترتيب والتقسيم لصفحات (Data Tables, Multi-Column Sorting & Pagination)',
    'التصفية متعددة المعايير وإدارة سلة أو كتالوج بيانات (Multi-Criteria Filtering & Aggregation)',
  ],
  data_analysis: [
    'تنظيف بيانات الطلبات وحساب مؤشرات الإيرادات والاحتفاظ بـ SQL',
    'تحليل مسار التحويل (Funnel Drop-off) ومقارنة الشرائح إحصائياً',
    'تحليل سلوك العملاء بالتجزئة الزمنية (Cohort Retention & Window Functions)',
  ],
  design_spec: [
    'تصميم تدفق الدفع العربي (RTL) وحالات الخطأ والاسترداد',
    'إعادة تصميم رحلة التسجيل الأولى (Onboarding) وتقليل التعثر',
    'هندسة شاشة لوحة تحكم وتنظيم الجداول والمرشحات على الهاتف وسطح المكتب',
  ],
  marketing_strategy: [
    'إعداد خطة حملة إطلاق رقمية متكاملة مع SEO وتقويم محتوى وUTM',
    'تشخيص انخفاض معدل التحويل (Conversion Funnel) وتصميم تجارب A/B',
    'بناء استراتيجية احتفاظ بالعملاء وإعادة الاستهداف عبر المحتوى والقياس',
  ],
};

let aiThemeCursor = 0;

function pickRotatedTheme(taskFormat, seed) {
  const themes = FIRST_TASK_ROTATION_THEMES[taskFormat];
  if (!themes || themes.length === 0) return '';
  if (seed !== undefined && seed !== null && String(seed).length > 0) {
    let hash = 0;
    const str = String(seed);
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    }
    return themes[hash % themes.length];
  }
  const picked = themes[aiThemeCursor % themes.length];
  aiThemeCursor = (aiThemeCursor + 1) % 100_000;
  return picked;
}

export function getGeminiModel() {
  return config.geminiModel;
}

export function isGeminiConfigured() {
  const key = (config.geminiApiKey || '').trim();
  if (!key || key.length <= 10) return false;
  if (/^your-|^MY_GEMINI_API_KEY$|\[.*\]|<.*>/i.test(key)) return false;
  return true;
}

function createDefaultGeminiClient() {
  const apiKey = config.geminiApiKey;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: config.geminiTimeoutMs,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function scrubSecrets(text) {
  let out = String(text ?? '');
  const key = (config.geminiApiKey || '').trim();
  if (key.length >= 8) {
    out = out.split(key).join('[REDACTED]');
  }
  return out
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]')
    .replace(/AQ\.[0-9A-Za-z._-]{10,}/g, '[REDACTED]');
}

function extractGeminiErrorInfo(err) {
  const rawMessage = scrubSecrets(err instanceof Error ? err.message : String(err ?? ''));
  let httpStatus = Number(err?.status ?? err?.statusCode ?? 0) || 0;
  let apiStatus = '';
  let apiMessage = rawMessage;

  // @google/genai ApiError often serializes JSON `{ error: { code, message, status } }` into err.message
  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart));
      const payload = parsed?.error || parsed;
      if (payload && typeof payload === 'object') {
        if (!httpStatus && Number(payload.code)) httpStatus = Number(payload.code);
        if (typeof payload.status === 'string') apiStatus = payload.status;
        if (typeof payload.message === 'string') apiMessage = scrubSecrets(payload.message);
      }
    } catch {
      // Keep rawMessage when not valid JSON
    }
  }

  return {
    name: err instanceof Error ? err.name : '',
    httpStatus,
    apiStatus,
    apiMessage,
    rawMessage,
  };
}

export function isModelNotFoundError(err) {
  const { httpStatus, apiStatus, apiMessage, rawMessage } = extractGeminiErrorInfo(err);
  const combined = `${apiStatus} ${apiMessage} ${rawMessage}`;
  return httpStatus === 404 || /\b404\b|NOT_FOUND/i.test(combined);
}

export function isNonRetryableGeminiError(err) {
  const { httpStatus, apiStatus, apiMessage, rawMessage } = extractGeminiErrorInfo(err);
  const combined = `${apiStatus} ${apiMessage} ${rawMessage}`;
  if (combined.includes('GEMINI_API_KEY_MISSING')) return true;
  if (isModelNotFoundError(err)) return true;
  if (httpStatus === 401 || httpStatus === 403 || /\b401\b|\b403\b|UNAUTHENTICATED|PERMISSION_DENIED|API_KEY_INVALID/i.test(combined)) {
    return true;
  }
  if (httpStatus === 400 || /\b400\b|INVALID_ARGUMENT|FAILED_PRECONDITION/i.test(combined)) {
    return true;
  }
  return false;
}

export function formatReadableError(err) {
  if (!(err instanceof Error)) return 'تعذر الاتصال بخدمة Gemini API حالياً.';
  const { name, httpStatus, apiStatus, apiMessage, rawMessage } = extractGeminiErrorInfo(err);
  const combined = `${apiStatus} ${apiMessage} ${rawMessage}`;

  if (name === 'TimeoutError' || name === 'AbortError' || /GEMINI_TIMEOUT|TIMEOUT|aborted/i.test(combined)) {
    return 'انتهت مهلة الاتصال بخدمة Gemini API (Timeout).';
  }
  if (combined.includes('GEMINI_API_KEY_MISSING')) {
    return 'مفتاح Gemini API غير مهيأ في بيئة الخادم.';
  }
  if (httpStatus === 404 || /\b404\b|NOT_FOUND/i.test(combined)) {
    return 'النموذج المطلوب غير متاح أو تم إيقافه (404 Model Not Found) — يرجى تحديث GEMINI_MODEL إلى نموذج نشط.';
  }
  if (
    /location is not supported|region.*not supported|country.*not supported|FAILED_PRECONDITION/i.test(combined) &&
    (httpStatus === 400 || /\b400\b|location|region|country/i.test(combined))
  ) {
    return 'المنطقة الجغرافية غير مدعومة حالياً في Gemini API (400 Region/Location Not Supported).';
  }
  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    /\b401\b|\b403\b|UNAUTHENTICATED|PERMISSION_DENIED|API_KEY_INVALID|invalid api key/i.test(combined)
  ) {
    return 'مفتاح Gemini API غير صالح أو لا يملك الصلاحية المطلوبة (401/403 Invalid Key).';
  }
  if (httpStatus === 429 || /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(combined)) {
    return 'تم تجاوز حصة أو حد الطلبات المسموح في Gemini API (429 Quota Exceeded).';
  }
  if (httpStatus === 400 || /\b400\b|INVALID_ARGUMENT/i.test(combined)) {
    return 'إعدادات الطلب غير متوافقة مع النموذج المختار (400 Invalid Argument).';
  }
  if (httpStatus === 503 || /\b503\b|UNAVAILABLE|high demand|overloaded/i.test(combined)) {
    return 'خدمة Gemini تشهد ضغطاً مرتفعاً مؤقتاً (503 Service Unavailable).';
  }
  return 'تعذر إتمام الطلب عبر Gemini API مؤقتاً.';
}

/**
 * Builds model-safe Gemini request config, only attaching `thinkingConfig`
 * when explicitly requested AND supported by the target model family.
 */
export function buildGenerateConfig(
  model,
  { systemInstruction, responseSchema, abortSignal, thinkingConfig } = {}
) {
  const normalizedModel = String(model || '').toLowerCase();
  const requestConfig = {
    systemInstruction,
    responseMimeType: 'application/json',
    responseSchema,
    abortSignal,
  };

  if (thinkingConfig && typeof thinkingConfig === 'object') {
    const isLite = normalizedModel.includes('lite');
    const isGemini25 = normalizedModel.includes('gemini-2.5');
    const isGemini3x = /gemini-3(\.\d+)?-/.test(normalizedModel);

    if (typeof thinkingConfig.thinkingBudget === 'number' && isGemini25 && !isLite) {
      requestConfig.thinkingConfig = { thinkingBudget: thinkingConfig.thinkingBudget };
    } else if (typeof thinkingConfig.thinkingLevel === 'string' && isGemini3x && !isLite) {
      const level = thinkingConfig.thinkingLevel.toLowerCase();
      // gemini-3.8-* rejects thinkingLevel='minimal' with 400 INVALID_ARGUMENT
      if (!(normalizedModel.includes('gemini-3.8') && level === 'minimal')) {
        requestConfig.thinkingConfig = { thinkingLevel: level };
      }
    }
  }

  return requestConfig;
}

async function withTimeout(promiseFactory, timeoutMs) {
  const signal = AbortSignal.timeout(timeoutMs);
  return await new Promise((resolve, reject) => {
    const onAbort = () => reject(Object.assign(new Error('GEMINI_TIMEOUT'), { name: 'TimeoutError' }));
    if (signal.aborted) return onAbort();
    signal.addEventListener('abort', onAbort, { once: true });

    Promise.resolve()
      .then(() => promiseFactory(signal))
      .then((value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      })
      .catch((err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      });
  });
}

/**
 * Invokes Google Gemini with strict JSON responseSchema, AbortSignal.timeout,
 * and automatic 1x retry on transient network/parsing failure.
 */
export async function generateStructuredJsonWithRetry({
  systemInstruction,
  contents,
  responseSchema,
  validate,
  thinkingConfig,
  timeoutMs = config.geminiTimeoutMs,
  clientFactory = createDefaultGeminiClient,
  model = getGeminiModel(),
}) {
  const ai = clientFactory();
  const candidateModels = [
    model,
    ...ACTIVE_GEMINI_FALLBACK_MODELS.filter((m) => m !== model),
  ];
  let lastError = null;

  for (let mIdx = 0; mIdx < candidateModels.length; mIdx++) {
    const activeModel = candidateModels[mIdx];
    let modelNotFound = false;

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await withTimeout(
          (abortSignal) =>
            ai.models.generateContent({
              model: activeModel,
              contents,
              config: buildGenerateConfig(activeModel, {
                systemInstruction,
                responseSchema,
                abortSignal,
                thinkingConfig,
              }),
            }),
          timeoutMs
        );

        const rawText = String(response?.text ?? '').trim();
        if (!rawText) {
          throw new Error('EMPTY_MODEL_RESPONSE');
        }

        const cleaned = rawText
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();

        const parsed = JSON.parse(cleaned);
        if (validate && !validate(parsed)) {
          throw new Error('SCHEMA_VALIDATION_FAILED');
        }

        return parsed;
      } catch (err) {
        lastError = err;
        if (isModelNotFoundError(err)) {
          modelNotFound = true;
          break;
        }
        if (attempt < 2 && !isNonRetryableGeminiError(err)) {
          await new Promise((resolve) => setTimeout(resolve, 350));
        } else {
          break;
        }
      }
    }

    if (!modelNotFound) {
      break;
    }
  }

  throw new Error(formatReadableError(lastError));
}

/**
 * Operation 1: Generate a fresh, non-repeating practical task via Gemini
 * with deterministic fallback to `jisr_tasks_bank`.
 */
export async function generateTask(
  specialization,
  previousTopicTags = [],
  fallbackTasks = [],
  options = {}
) {
  const start = Date.now();
  const prevTags = (previousTopicTags || []).filter((t) => typeof t === 'string' && t.trim());
  const prevSet = new Set(prevTags.map((t) => t.toLowerCase().trim()));

  if (!options.disableAI && (options.clientFactory || isGeminiConfigured())) {
    try {
      const rotatedTheme = pickRotatedTheme(specialization.task_format, options.seed);
      const systemInstruction = `${specialization.system_prompt}\n\nمعيار التقييم المعتمد لهذا التخصص:\n${specialization.rubric_criteria}\n\n${STRICT_ARABIC_TECH_GUARD}`;
      const formatHint =
        specialization.task_format === 'code'
          ? 'كود JavaScript/TypeScript عملي مع هيكل دالة أو مكوّن في starter_code.'
          : specialization.task_format === 'data_analysis'
            ? 'قالب استعلام SQL وتحليل وتنظيف بيانات منظم في starter_code.'
            : specialization.task_format === 'design_spec'
              ? 'مواصفة تصميم وتدفق مستخدم وحالات واجهة منظمة بالـ Markdown في starter_code.'
              : specialization.task_format === 'marketing_strategy'
                ? 'قالب خطة حملة تسويقية رقمية ومحتوى وSEO ومؤشرات KPIs بالـ Markdown في starter_code.'
                : 'تصميم معماري وكود أولي/JSON Schema لخط معالجة بيانات أو ذكاء اصطناعي في starter_code.';

      const contents = `
[السياق]:
تخصص الاختبار: ${specialization.name_ar} (${specialization.name_en})
معرف التخصص: ${specialization.id}
صيغة المهمة المطلوبة: ${formatHint}
المحور المقترح للتنويع في هذه المحاولة: ${rotatedTheme || 'مهمة عملية واقعية متنوعة'}
المواضيع المحظور تكرارها نهائياً (سبق للخريج اختبارها): ${prevTags.length > 0 ? prevTags.join(', ') : 'لا يوجد'}

[المهمة]:
ولّد مهمة عملية واقعية متجددة ومختلفة تماماً عن المواضيع المحظورة، تلتزم بالمحور المقترح أعلاه (وتتجنب حصر المحاولات الأولى في مهام البحث والفلترة التقليدية فقط)، مناسبة لخريج جديد ويمكن حلها خلال 30 دقيقة، بحيث تقيس قدرته على التنفيذ العملي ومعالجة الحالات الحدية.

[القيود]:
1. يُمنع تكرار أي موضوع في قائمة المواضيع المحظورة أو فكرة مشابهة لها.
2. يجب أن يكون topic_tag بالإنجليزية بأسلوب snake_case قصير وفريد.
3. جميع النصوص (العنوان، الوصف، المتطلبات) باللغة العربية الفصيحة المهنية دون أي أحرف غريبة أو لغات غير عربية/إنجليزية برمجية.
4. يجب أن تحتوي المتطلبات على 4 نقاط دقيقة وقابلة للتحقق.
5. يجب أن يكون starter_code نظيفاً ومناسباً ليبدأ الخريج الكتابة فيه فوراً.
6. التزم بمخرج JSON الصارم فقط دون أي نص خارجي.`;

      const data = await generateStructuredJsonWithRetry({
        systemInstruction,
        contents,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            topic_tag: { type: Type.STRING },
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            requirements: { type: Type.ARRAY, items: { type: Type.STRING } },
            starter_code: { type: Type.STRING },
            difficulty: { type: Type.STRING, enum: ['Junior', 'Mid-Junior'] },
          },
          required: ['topic_tag', 'title', 'description', 'requirements', 'starter_code', 'difficulty'],
        },
        validate: (parsed) =>
          Boolean(
            parsed.topic_tag &&
              !prevSet.has(String(parsed.topic_tag).toLowerCase().trim()) &&
              parsed.title &&
              parsed.description &&
              Array.isArray(parsed.requirements) &&
              parsed.requirements.length >= 2 &&
              typeof parsed.starter_code === 'string'
          ),
        timeoutMs: options.timeoutMs,
        clientFactory: options.clientFactory,
        model: options.model,
      });

      return {
        source: 'ai',
        usedFallback: false,
        durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
        data: {
          id: `task_ai_${Date.now()}`,
          specialization_id: specialization.id,
          topic_tag: sanitizeAiText(data.topic_tag),
          title: sanitizeAiText(data.title),
          description: sanitizeAiText(data.description),
          requirements: sanitizeStringArray(data.requirements),
          starter_code: sanitizeAiText(data.starter_code) || data.starter_code,
          difficulty: data.difficulty === 'Mid-Junior' ? 'Mid-Junior' : 'Junior',
        },
      };
    } catch (err) {
      if (!options.silent) {
        console.warn(`Gemini generateTask unavailable (${err.message}); falling back to task bank.`);
      }
    }
  }

  const effectiveFallbackBank = [...(fallbackTasks || [])];
  if (effectiveFallbackBank.length < 3) {
    const existingTags = new Set(effectiveFallbackBank.map((t) => String(t.topic_tag || '').toLowerCase().trim()));
    for (const builtin of seedFallbackTasks()) {
      if (
        builtin.specialization_id === specialization.id &&
        !existingTags.has(String(builtin.topic_tag).toLowerCase().trim())
      ) {
        effectiveFallbackBank.push(builtin);
        existingTags.add(String(builtin.topic_tag).toLowerCase().trim());
      }
    }
  }

  const picked = pickNonRepeatingFallbackTask(effectiveFallbackBank, specialization.id, prevTags, {
    seed: options.seed,
  });
  const task = picked ?? {
    id: `task_fallback_emerg_${Date.now()}`,
    specialization_id: specialization.id,
    topic_tag: `fallback_${specialization.id}_${Date.now()}`,
    title: `مهمة عملية احتياطية — ${specialization.name_ar}`,
    description:
      'اكتب حلاً عملياً منظماً يعالج البيانات المدخلة مع التحقق من القيم الفارغة والحالات الحدية وإرجاع مخرج منظم.',
    requirements: [
      'التحقق من صحة المدخلات قبل المعالجة.',
      'معالجة الحالات الحدية والقيم الفارغة دون أخطاء تشغيل.',
      'كتابة بنية واضحة وقابلة للصيانة.',
      'توثيق منطق القرار في الحل.',
    ],
    starter_code: '// اكتب حلك العملي هنا\nfunction solveTask(input) {\n  // TODO\n  return null;\n}',
    difficulty: 'Junior',
  };

  return {
    source: 'fallback',
    usedFallback: true,
    durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
    data: {
      id: task.id,
      specialization_id: specialization.id,
      topic_tag: task.topic_tag,
      title: task.title,
      description: task.description,
      requirements: task.requirements,
      starter_code: task.starter_code,
      difficulty: task.difficulty === 'Mid-Junior' ? 'Mid-Junior' : 'Junior',
    },
  };
}

/**
 * Operation 2: Generate a tailored 60-second code defense question.
 */
export async function generateDefenseQuestion(specialization, task, submittedSolution, options = {}) {
  const start = Date.now();

  const detectedLanguage = detectSubmittedCodeLanguage(submittedSolution, specialization.task_format);

  if (!options.disableAI && (options.clientFactory || isGeminiConfigured())) {
    try {
      const systemInstruction = `${specialization.system_prompt}

أنت الآن في مرحلة «الدفاع الفوري عن الكود (60 ثانية)» للتحقق من أن الخريج كتب الحل بنفسه ويفهم منطقه فعلياً.

[ضابط الالتزام بالكود الفعلي — إلزامي]:
- حدّد أولاً لغة الكود أو الصيغة المُسلّمة فعلياً من الخريج (اللغة المرصودة: ${detectedLanguage}) والتزم بها تماماً.
- يُمنع منعاً باتاً افتراض وجود مكتبات أو أطر عمل أو دوال أو خطافات (مثل React hooks أو Redux أو Pandas أو غيرها) ما لم تكن مكتوبة حرفياً في كود الخريج المُسلّم.
- استند فقط إلى المتغيرات والشروط والأسطر الظاهرة فعلياً داخل الكود المُسلّم.

${STRICT_ARABIC_TECH_GUARD}`;

      const contents = `
[السياق]:
التخصص: ${specialization.name_ar}
عنوان المهمة: ${task.title}
وصف المهمة: ${task.description}
اللغة/الصيغة المرصودة في الحل المُسلّم: ${detectedLanguage}

[الحل الذي سلّمه الخريج]:
\`\`\`
${submittedSolution}
\`\`\`

[المهمة]:
1. تحقّق أولاً من اللغة البرمجية أو الصيغة الفعلية المستخدمة في الحل أعلاه (${detectedLanguage}).
2. استخرج سؤال دفاع واحد دقيق جداً ومحدد حول سطر أو شرط أو متغير أو قرار تصميمي/برمجي ورد فعلياً في حل الخريج نفسه (وليس سؤالاً نظرياً عاماً، ودون افتراض أي مكتبة غير موجودة في الحل).

[القيود]:
1. السؤال باللغة العربية الفصيحة فقط، قصير ومباشر (جملة أو جملتين فقط) ليتمكن الخريج من الإجابة عنه خلال 60 ثانية.
2. يُحظر تماماً استخدام أي أحرف غير عربية (باستثناء المصطلحات البرمجية الإنجليزية القياسية الموجودة فعلياً في الحل).
3. أشر بوضوح إلى متغير أو شرط أو خطوة محددة ظهرت فعلياً في حله، واسأل عن سبب اختيارها أو ماذا يحدث في حالة حدية معينة.
4. أرجع مخرج JSON صارم فقط.`;

      const data = await generateStructuredJsonWithRetry({
        systemInstruction,
        contents,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detected_language: { type: Type.STRING },
            defense_question: { type: Type.STRING },
            targeted_logic_hint: { type: Type.STRING },
          },
          required: ['defense_question', 'targeted_logic_hint'],
        },
        validate: (parsed) => Boolean(sanitizeAiText(parsed.defense_question).length > 10),
        timeoutMs: options.timeoutMs,
        clientFactory: options.clientFactory,
        model: options.model,
      });

      return {
        usedFallback: false,
        durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
        data: {
          detected_language: sanitizeAiText(data.detected_language || detectedLanguage),
          defense_question: sanitizeAiText(data.defense_question),
          targeted_logic_hint: sanitizeAiText(data.targeted_logic_hint || ''),
        },
      };
    } catch (err) {
      if (!options.silent) {
        console.warn(`Gemini generateDefenseQuestion unavailable (${err.message}); using fallback.`);
      }
    }
  }

  const firstMeaningfulLine =
    String(submittedSolution || '')
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.length > 10 && !line.startsWith('//')) ?? 'الجزء الأساسي من حلك';

  return {
    usedFallback: true,
    durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
    data: {
      defense_question: `في الجزء الخاص بـ «${firstMeaningfulLine.slice(0, 65)}» داخل حلك، لماذا اخترت هذا الأسلوب بالتحديد، وكيف يتعامل الكود إذا وردت مدخلات فارغة أو غير صالحة؟`,
      targeted_logic_hint: 'التحقق من فهم البنية المختارة ومعالجة الحالات الحدية.',
    },
  };
}

/**
 * Operation 3: Evaluate submitted practical solution + 60s defense answer against DB rubric.
 * Enforces deterministic pass threshold (>= 70) and remedial duration bounds (3..14 days).
 * NEVER fabricates a synthetic/fake score when Gemini is unavailable — throws EvaluationUnavailableError (503).
 */
export async function evaluateAttempt(
  specialization,
  task,
  submittedSolution,
  defenseQuestion,
  defenseAnswer,
  options = {}
) {
  const start = Date.now();

  if (options.disableAI || (!options.clientFactory && !isGeminiConfigured())) {
    throw new EvaluationUnavailableError();
  }

  const detectedLanguage = detectSubmittedCodeLanguage(submittedSolution, specialization.task_format);

  try {
    const systemInstruction = `${specialization.system_prompt}

[معيار التصحيح الملزم (Strict Rubric)]:
${specialization.rubric_criteria}

[ضوابط الدقة وعدم الهلوسة]:
- قيّم الحل بناءً على لغته الفعلية المرصودة (${detectedLanguage}) والأدلة المكتوبة حرفياً فقط؛ لا تفترض وجود مكتبات أو أسطر غير موجودة في كود الخريج.
- لا تمنح درجات مجاملة للحلول الناقصة أو الفارغة أو التي أخفقت في سؤال الدفاع.

${STRICT_ARABIC_TECH_GUARD}`;
    const requirementsList = Array.isArray(task.requirements)
      ? task.requirements.map((r, idx) => `${idx + 1}. ${r}`).join('\n')
      : '';

    const contents = `
[السياق]:
التخصص: ${specialization.name_ar} (${specialization.id})
المهمة: ${task.title}
الوصف: ${task.description}
اللغة/الصيغة الفعلية للحل المُسلّم: ${detectedLanguage}
المتطلبات:
${requirementsList}

[الحل المُسلّم من الخريج]:
\`\`\`
${submittedSolution}
\`\`\`

[سؤال الدفاع (60 ثانية)]:
${defenseQuestion}

[إجابة الخريج على سؤال الدفاع]:
${defenseAnswer || AUTO_SUBMIT_DEFENSE_TEXT}

[المهمة]:
قيّم الحل العملي وإجابة سؤال الدفاع بموضوعية صارمة وفق Rubric التخصص، وأصدر مخرج JSON صارماً باللغة العربية الفصيحة (مع اقتصار الإنجليزية على المصطلحات البرمجية القياسية فقط) يحتوي على:
- skill_score (0..100)
- strengths (2-4 نقاط قوة)
- gaps (الثغرات المحددة)
- code_review_notes
- defense_assessment
- remedial_plan (مصفوفة فارغة إذا skill_score >= 70، وإلا 2-4 مراحل مخصصة)
- remedial_days (0 إذا skill_score >= 70، وإلا بين 3 و 14)`;

    const raw = await generateStructuredJsonWithRetry({
      systemInstruction,
      contents,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          skill_score: { type: Type.INTEGER },
          strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          gaps: { type: Type.ARRAY, items: { type: Type.STRING } },
          code_review_notes: { type: Type.STRING },
          defense_assessment: { type: Type.STRING },
          remedial_plan: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                day_range: { type: Type.STRING },
                topic: { type: Type.STRING },
                action_task: { type: Type.STRING },
                resource_hint: { type: Type.STRING },
              },
              required: ['day_range', 'topic', 'action_task', 'resource_hint'],
            },
          },
          remedial_days: { type: Type.INTEGER },
        },
        required: [
          'skill_score',
          'strengths',
          'gaps',
          'code_review_notes',
          'defense_assessment',
          'remedial_plan',
          'remedial_days',
        ],
      },
      validate: (parsed) =>
        typeof parsed.skill_score === 'number' &&
        Array.isArray(parsed.strengths) &&
        Array.isArray(parsed.gaps) &&
        typeof parsed.code_review_notes === 'string',
      timeoutMs: options.timeoutMs,
      clientFactory: options.clientFactory,
      model: options.model,
    });

    const score = clampScore(raw.skill_score);
    const status = determinePassStatus(score);
    const remedialDays = normalizeRemedialDays(status, raw.remedial_days);
    const remedialPlan =
      status === 'passed'
        ? null
        : Array.isArray(raw.remedial_plan) && raw.remedial_plan.length > 0
          ? raw.remedial_plan.map((step) => ({
              day_range: sanitizeAiText(step?.day_range || ''),
              topic: sanitizeAiText(step?.topic || ''),
              action_task: sanitizeAiText(step?.action_task || ''),
              resource_hint: sanitizeAiText(step?.resource_hint || ''),
            }))
          : [];

    const sanitizedStrengths = sanitizeStringArray(raw.strengths, ['تنظيم واضح لبنية الحل الأولية.']);
    const sanitizedGaps = sanitizeStringArray(raw.gaps, []);
    const sanitizedNotes = sanitizeAiText(raw.code_review_notes);
    const sanitizedDefense = sanitizeAiText(raw.defense_assessment || '');

    return {
      usedFallback: false,
      durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
      data: {
        skill_score: score,
        status,
        strengths: sanitizedStrengths,
        gaps: sanitizedGaps,
        code_review_notes: sanitizedNotes,
        defense_assessment: sanitizedDefense,
        remedial_plan: remedialPlan,
        remedial_days: remedialDays,
      },
    };
  } catch (err) {
    if (!options.silent) {
      console.warn(`Gemini evaluateAttempt unavailable (${err.message}); returning retryable 503.`);
    }
    throw new EvaluationUnavailableError();
  }
}

/**
 * Operation 4: Generate a 3-line executive fit summary for hiring companies.
 */
export async function generateFitSummary(specialization, candidateName, attempt, roleNeed = '', options = {}) {
  const start = Date.now();

  if (!options.disableAI && (options.clientFactory || isGeminiConfigured())) {
    try {
      const systemInstruction = `${specialization.system_prompt}\n\nأنت الآن تساعد مسؤول التوظيف التقني (Hiring Manager) على اتخاذ قرار ترشيح سريع ودقيق بناءً على أدلة إثبات الكفاءة الفعلية دون مبالغة.\n\n${STRICT_ARABIC_TECH_GUARD}`;
      const taskTitle = attempt.task_title || attempt.task_payload?.title || '';
      const strengths = Array.isArray(attempt.strengths) ? attempt.strengths : [];
      const gaps = Array.isArray(attempt.gaps) ? attempt.gaps : [];

      const contents = `
[بيانات المرشح الموثقة]:
الاسم: ${candidateName || 'مرشح مؤهل'}
التخصص: ${specialization.name_ar}
الدرجة الموثقة (Skill Score): ${attempt.skill_score}/100
مستوى الموثوقية (Integrity): ${attempt.integrity_level}
المهمة العملية: ${taskTitle}
نقاط القوة: ${strengths.join(' | ')}
الثغرات: ${gaps.length > 0 ? gaps.join(' | ') : 'لا توجد ثغرات جوهرية'}
ملاحظات المراجعة: ${attempt.code_review_notes || ''}
تقييم سؤال الدفاع: ${attempt.defense_assessment || ''}
احتياج الشركة المحدد: ${roleNeed?.trim() || 'وظيفة مطور مبتدئ جاهز للإنتاج الفوري'}

[المهمة]:
اكتب ملخص ملاءمة تنفيذي قصير (3 أسطر بحد أقصى) لمسؤول التوظيف يشرح بدقة لماذا يلائم هذا المرشح الدور، مع اقتراح محور واحد محدد للتركيز عليه في المقابلة الفنية. استند فقط إلى الأدلة أعلاه. أرجع JSON صارماً فقط.`;

      const data = await generateStructuredJsonWithRetry({
        systemInstruction,
        contents,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            fit_summary: { type: Type.STRING },
            recommended_interview_focus: { type: Type.STRING },
          },
          required: ['fit_summary', 'recommended_interview_focus'],
        },
        validate: (parsed) =>
          Boolean(sanitizeAiText(parsed.fit_summary) && sanitizeAiText(parsed.recommended_interview_focus)),
        timeoutMs: options.timeoutMs,
        clientFactory: options.clientFactory,
        model: options.model,
      });

      return {
        usedFallback: false,
        durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
        data: {
          fit_summary: sanitizeAiText(data.fit_summary),
          recommended_interview_focus: sanitizeAiText(data.recommended_interview_focus),
        },
      };
    } catch (err) {
      if (!options.silent) {
        console.warn(`Gemini generateFitSummary unavailable (${err.message}); using fallback.`);
      }
    }
  }

  const topStrength = (attempt.strengths || [])[0] ?? 'تطبيق عملي منظم لمتطلبات المهمة';
  const topGap = (attempt.gaps || [])[0] ?? 'استكمال اختبارات الحالات الطرفية المتقدمة';

  return {
    usedFallback: true,
    durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
    data: {
      fit_summary: `حقق ${candidateName} درجة كفاءة موثقة (${attempt.skill_score}/100) في ${specialization.name_ar} بموثوقية «${attempt.integrity_level}». تميّز في ${topStrength} وأثبت فهمه العملي خلال سؤال الدفاع، ما يجعله مرشحاً عملياً جاهزاً للمساهمة في ${roleNeed?.trim() || 'مهام الفريق التقني'}.`,
      recommended_interview_focus: `التحقق العملي من معالجة: ${topGap}.`,
    },
  };
}
