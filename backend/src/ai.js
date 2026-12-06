import { GoogleGenAI, Type } from '@google/genai';
import { config } from './config.js';
import { seedFallbackTasks } from './memoryStore.js';
import {
  AUTO_SUBMIT_DEFENSE_TEXT,
  analyzeCodeDelta,
  clampScore,
  determinePassStatus,
  extractCodeDelta,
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

  if (/<\?php|\$\w+\s*=|->\w+\s*\(|namespace\s+App\\|Illuminate\\|use\s+Closure;/m.test(trimmed)) {
    return 'PHP / Laravel';
  }
  if (/\bdef\s+\w+\s*\(|\bimport\s+\w+\s*(?:as\s+\w+)?\s*$|^\s*from\s+\w+\s+import\b|\belif\b|\bprint\s*\(/m.test(trimmed)) {
    return 'Python';
  }
  if (/\b(SELECT|WITH)\b[\s\S]*\bFROM\b|\bGROUP\s+BY\b|\bLEFT\s+JOIN\b/i.test(trimmed)) {
    return 'SQL';
  }
  if (/\b(useState|useEffect|useMemo|useReducer|useRef)\b|<[A-Z][A-Za-z0-9]*[\s/>]|className=/.test(trimmed)) {
    return 'React / JSX (JavaScript)';
  }
  if (/\b(ref|reactive|computed|watch|onMounted|onUnmounted)\b.*from\s+['"]vue['"]/.test(trimmed)) {
    return 'Vue 3 / JavaScript';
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

export function isModelFailoverError(err) {
  const { name, httpStatus, apiStatus, apiMessage, rawMessage } = extractGeminiErrorInfo(err);
  const combined = `${apiStatus} ${apiMessage} ${rawMessage}`;
  if (isModelNotFoundError(err)) return true;
  if (httpStatus === 429 || /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(combined)) return true;
  if (name === 'TimeoutError' || name === 'AbortError' || /GEMINI_TIMEOUT|TIMEOUT/i.test(combined)) return true;
  if (httpStatus === 503 || /\b503\b|UNAVAILABLE|overloaded/i.test(combined)) return true;
  return false;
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
    let shouldFailoverModel = false;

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
          shouldFailoverModel = true;
          break;
        }
        if (attempt < 2 && !isNonRetryableGeminiError(err)) {
          await new Promise((resolve) => setTimeout(resolve, 350));
        } else {
          if (isModelFailoverError(err)) {
            shouldFailoverModel = true;
          }
          break;
        }
      }
    }

    if (!shouldFailoverModel) {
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

  const starterCode = task?.starter_code || '';
  const solDelta = extractCodeDelta(submittedSolution, starterCode);
  const codeForDefense = solDelta.addedText || submittedSolution;
  const deltaQuality = analyzeCodeDelta(solDelta.addedText || submittedSolution, specialization.task_format);
  const detectedLanguage = detectSubmittedCodeLanguage(codeForDefense, specialization.task_format);

  if (!options.disableAI && (options.clientFactory || isGeminiConfigured())) {
    try {
      const nonCodeWarning = deltaQuality.isLikelyNonCode
        ? `\n[تنبيه حرج — إدخال غير برمجي]: الإضافة التي كتبها الخريج لا تحتوي على شيفرة برمجية صالحة (${deltaQuality.reason}). يُمنع تماماً سؤال الخريج عن القالب الابتدائي؛ واجهه صراحةً بما كتبه حرفياً («${deltaQuality.sampleSnippet}») واسأله عن سبب عدم كتابة منطق برمجي فعلي وما التعديل الصحيح المطلوب.`
        : '';

      const systemInstruction = `${specialization.system_prompt}

أنت الآن في مرحلة «الدفاع الفوري عن الكود (60 ثانية)» للتحقق من أن الخريج كتب الحل بنفسه ويفهم منطقه فعلياً.

[ضابط الالتزام بكود الخريج الفعلي فقط — إلزامي]:
- القسم المعروض أدناه يحتوي حصرياً على الأسطر التي أضافها أو عدّلها الخريج نفسه (وليس القالب الابتدائي).
- يُمنع منعاً باتاً صياغة سؤال الدفاع عن أي دالة أو متغير أو سطر من القالب الابتدائي لم يكتبه أو يعدّله الخريج.
- حدّد أولاً لغة الكود أو الصيغة المُسلّمة فعلياً من الخريج (اللغة المرصودة: ${detectedLanguage}) والتزم بها تماماً.
- يُمنع منعاً باتاً افتراض وجود مكتبات أو أطر عمل أو دوال أو خطافات ما لم تكن مكتوبة حرفياً في إضافة الخريج.
- استند فقط إلى المتغيرات والشروط والأسطر الظاهرة فعلياً داخل إضافة الخريج.${nonCodeWarning}

${STRICT_ARABIC_TECH_GUARD}`;

      const contents = `
[السياق]:
التخصص: ${specialization.name_ar}
عنوان المهمة: ${task.title}
وصف المهمة: ${task.description}
اللغة/الصيغة المرصودة في تعديلات الخريج: ${detectedLanguage}

[الأسطر التي أضافها أو عدّلها الخريج فعلياً فقط (مصدر سؤال الدفاع الحصري)]:
\`\`\`
${codeForDefense}
\`\`\`

[المهمة]:
1. تحقّق أولاً من جودة ولغة الإضافة الفعلية أعلاه (${detectedLanguage}).
2. ${
        deltaQuality.isLikelyNonCode
          ? `بما أن الإضافة تبدو نصاً غير برمجي أو أحرفاً عشوائية، واجه الخريج باقتباس ما كتبه («${deltaQuality.sampleSnippet}») واسأله ماذا قصد بها وما الحل البرمجي الصحيح المطلوب.`
          : 'استخرج سؤال دفاع واحد دقيق جداً ومحدد حول سطر أو شرط أو متغير ورد فعلياً في الأسطر التي أضافها/عدّلها الخريج أعلاه (وليس من القالب الابتدائي).'
      }

[القيود]:
1. السؤال باللغة العربية الفصيحة فقط، قصير ومباشر (جملة أو جملتين فقط) ليتمكن الخريج من الإجابة عنه خلال 60 ثانية.
2. يُحظر تماماً استخدام أي أحرف غير عربية (باستثناء المصطلحات البرمجية الإنجليزية القياسية الموجودة فعلياً في إضافة الخريج).
3. أرجع مخرج JSON صارم فقط.`;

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

  if (deltaQuality.isLikelyNonCode) {
    return {
      usedFallback: true,
      durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
      data: {
        defense_question: `النص الذي أضفته في المحرر («${deltaQuality.sampleSnippet || 'بدون منطق برمجي'}») لا يشكّل كوداً برمجياً واضحاً بلغة ${detectedLanguage}؛ ما الغرض البرمجي الذي قصدته بهذه الإضافة، وما البنية الصحيحة التي كان يجب كتابتها لحل المهمة؟`,
        targeted_logic_hint: 'التحقق من جدية الإضافة ومعرفة الخريج بالبنية البرمجية المطلوبة.',
      },
    };
  }

  const candidateLines = solDelta.addedLines.length > 0 ? solDelta.addedLines : String(submittedSolution || '').split('\n');
  const firstMeaningfulLine =
    candidateLines
      .map((line) => line.trim())
      .find((line) => line.length > 8 && !line.startsWith('//')) ??
    candidateLines[0] ??
    'الإضافة التي كتبتها';

  return {
    usedFallback: true,
    durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
    data: {
      defense_question: `في الجزء الذي أضفته «${firstMeaningfulLine.slice(0, 65)}»، لماذا اخترت هذا الأسلوب بالتحديد، وكيف يتعامل الكود إذا وردت مدخلات فارغة أو غير صالحة؟`,
      targeted_logic_hint: 'التحقق من فهم الإضافة المكتوبة ومعالجة الحالات الحدية.',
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

  const starterCode = task?.starter_code || '';
  const solDelta = extractCodeDelta(submittedSolution, starterCode);
  const deltaQuality = analyzeCodeDelta(solDelta.addedText || submittedSolution, specialization.task_format);
  const detectedLanguage = detectSubmittedCodeLanguage(solDelta.addedText || submittedSolution, specialization.task_format);

  try {
    const systemInstruction = `${specialization.system_prompt}

[معيار التصحيح الملزم (Strict Rubric)]:
${specialization.rubric_criteria}

[ضوابط الدقة وعدم الهلوسة]:
- القالب الابتدائي (starter_code) لا يُحسب ضمن جهد الخريج مطلقاً؛ قيّم حصراً الأسطر التي أضافها أو عدّلها الخريج فعلياً.
- قيّم الحل بناءً على لغته الفعلية المرصودة (${detectedLanguage}) والأدلة المكتوبة حرفياً فقط؛ لا تفترض وجود مكتبات أو أسطر غير موجودة في كود الخريج.
- إذا أضاف الخريج أحرفاً عشوائية أو نصاً غير برمجي لا ينفّذ المطلوب، امنحه 0 صراحةً ولا تمنح درجات مجاملة.${
      deltaQuality.isLikelyNonCode
        ? `\n- [فحص تلقائي]: الإضافة الفعلية للخريج تخلو من البنية البرمجية الصالحة (${deltaQuality.reason}). يجب خصم درجة الكود بالكامل.`
        : ''
    }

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

[القالب الابتدائي الأصلي (لا يُحسب ضمن درجة الخريج)]:
\`\`\`
${starterCode || 'لا يوجد قالب ابتدائي'}
\`\`\`

[الأسطر التي أضافها أو عدّلها الخريج فعلياً فقط (موضوع التقييم الأساسي)]:
\`\`\`
${solDelta.addedText || submittedSolution}
\`\`\`

[الحل الكامل المُسلّم من الخريج]:
\`\`\`
${submittedSolution}
\`\`\`

[سؤال الدفاع (60 ثانية)]:
${defenseQuestion}

[إجابة الخريج على سؤال الدفاع]:
${defenseAnswer || AUTO_SUBMIT_DEFENSE_TEXT}

[المهمة]:
قيّم الإضافة العملية الفعلية وإجابة سؤال الدفاع بموضوعية صارمة وفق Rubric التخصص، وأصدر مخرج JSON صارماً باللغة العربية الفصيحة (مع اقتصار الإنجليزية على المصطلحات البرمجية القياسية فقط) يحتوي على:
- skill_score (0..100)
- strengths (2-4 نقاط قوة مبنية على تعديلات الخريج الفعلية، أو «لا توجد نقاط قوة تقنية موثقة» إذا لم يُضف حلاً صالحاً)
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

    const isCodingFormat =
      specialization.task_format !== 'design_spec' && specialization.task_format !== 'marketing_strategy';
    const rawScore = isCodingFormat && deltaQuality.isLikelyNonCode ? 0 : raw.skill_score;
    const score = clampScore(rawScore);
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

// ============================================================================
// Jisr v2.0 — Hierarchical Prompt Routing, 10-Q MCQ Gateway & Multi-Part Engine
// ============================================================================

const LANGUAGE_MODE_LABELS = {
  php: 'PHP 8 / Laravel',
  javascript: 'JavaScript / React / Node.js',
  typescript: 'TypeScript',
  python: 'Python 3',
  sql: 'SQL',
  design: 'مواصفة تصميم واجهات وتجربة مستخدم (Markdown UI/UX)',
  marketing: 'استراتيجية تسويق رقمي (Markdown)',
};

const LANGUAGE_MODE_EXT = {
  php: 'php',
  javascript: 'js',
  typescript: 'ts',
  python: 'py',
  sql: 'sql',
  design: 'md',
  marketing: 'md',
};

/**
 * 3-Layer Hierarchical System Prompt Builder:
 * Layer 1: Global Guardrails (Strict Arabic/ASCII tech, zero hallucination, strict language_mode match)
 * Layer 2: Tech Stack specific system_prompt + rubric_criteria
 * Layer 3: Dynamic selected competencies for this attempt
 */
export function buildHierarchicalSystemPrompt(stack, selectedCompetencies = [], extraInstructions = '') {
  const langLabel = LANGUAGE_MODE_LABELS[stack.language_mode] || stack.language_mode || 'JavaScript';
  const compText =
    Array.isArray(selectedCompetencies) && selectedCompetencies.length > 0
      ? selectedCompetencies.map((c, i) => `${i + 1}. ${c.title_ar} (${c.tag})`).join('\n')
      : 'كفاءات عملية أساسية في التقنية المختارة';

  return `${STRICT_ARABIC_TECH_GUARD}

[ضابط الالتزام بالتقنية واللغة — صارم وغير قابل للتجاوز]:
- التقنية المعتمدة حصراً لهذا التقييم: ${stack.name_ar} (${stack.name_en}) — اللغة المطلوبة: ${langLabel}.
- يجب أن تكون جميع الأكواد والمقتطفات مطابقة حصراً لـ ${langLabel}.
- أثناء التقييم: إذا سلّم الخريج كوداً بلغة برمجية أخرى مخالفة للتقنية المطلوبة أو نصاً غير مرتبط بالحل، امنح الجزء المعني درجة 0 صراحةً.
- يُمنع افتراض وجود مكتبات أو دوال غير مكتوبة حرفياً في كود الخريج.

[توجيه التقنية المخصص من قاعدة البيانات]:
${stack.system_prompt}

[معايير التقييم المعتمدة للتقنية (Rubric)]:
${stack.rubric_criteria}

[الكفاءات المستهدفة في هذه الجلسة]:
${compText}${extraInstructions ? `\n\n${extraInstructions}` : ''}`;
}

function buildDynamicFallbackMcqs(stack, selectedCompetencies = []) {
  const comps =
    Array.isArray(selectedCompetencies) && selectedCompetencies.length > 0
      ? selectedCompetencies
      : (stack.competency_pool || []).length > 0
        ? stack.competency_pool
        : [{ title_ar: stack.name_ar, tag: stack.id }];

  const templates = [
    (c) => ({
      question_text: `عند العمل على «${c.title_ar}» في ${stack.name_ar}، ما الممارسة الهندسية الأكثر أماناً قبل معالجة المدخلات القادمة من المستخدم؟`,
      options: [
        'التحقق الصارم من النوع والحدود ومعالجة القيم الفارغة (null/undefined) قبل التنفيذ.',
        'تمرير المدخلات مباشرة كما وردت دون فحص لتقليل الأسطر.',
        'تجاهل الاستثناءات بصمت وإرجاع نتيجة نجاح 200 دائماً.',
        'تخزين البيانات الحساسة داخل نصوص ثابتة في الكود المصدري.',
      ],
      correct_index: 0,
    }),
    (c) => ({
      question_text: `أثناء تشخيص خلل إنتاجي متكرر في «${c.title_ar}» ضمن ${stack.name_ar}، ما الخطوة الأولى الأكثر دقة لعزل السبب الجذري؟`,
      options: [
        'إعادة إنتاج الخلل بمدخلات حدّية مصغّرة وتتبع تدفق الحالة والبيانات خطوة بخطوة.',
        'إعادة كتابة المشروع بالكامل بلغة أخرى دون قراءة السجل.',
        'إخفاء رسالة الخطأ عن الواجهة والاعتماد على تحديث الصفحة.',
        'زيادة المهلة الزمنية إلى 10 دقائق دون فحص الكود.',
      ],
      correct_index: 0,
    }),
    (c) => ({
      question_text: `ما السبب الرئيسي لتفادي تعديل الحالة المشتركة (Shared Mutable State) بشكل غير منضبط في مشاريع ${stack.name_ar}؟`,
      options: [
        'لأن التعديل الجانبي غير المتوقع يسبب أخطاء يصعب تتبعها ويخلّ بحتمية النتائج عند تزامن العمليات.',
        'لأن لغات البرمجة الحديثة تمنع استخدام المتغيرات تماماً.',
        'لأنه يمنع قراءة ملفات الإعدادات.',
        'لأنه يزيد حجم الخطوط في المتصفح.',
      ],
      correct_index: 0,
    }),
    (c) => ({
      question_text: `عند تحسين أداء ميزة مرتبطة بـ «${c.title_ar}» في ${stack.name_ar} تتعامل مع آلاف السجلات، ما النهج الأمثل؟`,
      options: [
        'استخدام هياكل بحث O(1) مثل Map/Set وتقسيم النتائج (Pagination) وتقليل العمليات المكررة داخل الحلقات.',
        'تحميل كل السجلات في الذاكرة وفرزها داخل حلقة متداخلة O(n²).',
        'إعادة طلب نفس البيانات من الخادم لكل عنصر على حدة.',
        'تعطيل التخزين المؤقت والفهارس تماماً.',
      ],
      correct_index: 0,
    }),
    (c) => ({
      question_text: `كيف تضمن قابلية صيانة ميزة «${c.title_ar}» في ${stack.name_ar} عند نمو الفريق التقني؟`,
      options: [
        'فصل المسؤوليات في دوال صغيرة واضحة التسمية مع اختبارات للحالات الحدية وتوثيق العقود.',
        'وضع كامل منطق التطبيق في دالة واحدة بطول ألف سطر.',
        'تكرار نسخ ولصق نفس الكود في كل ملف عند الحاجة.',
        'استخدام أسماء متغيرات من حرف واحد مثل a و b و x.',
      ],
      correct_index: 0,
    }),
  ];

  return Array.from({ length: 10 }, (_, idx) => {
    const comp = comps[idx % comps.length];
    const tpl = templates[idx % templates.length](comp);
    return {
      id: `${stack.id}_dyn_mcq_${idx + 1}`,
      question_text: tpl.question_text,
      code_snippet: null,
      options: tpl.options,
      correct_index: tpl.correct_index,
      competency_tag: comp.tag || stack.id,
    };
  });
}

/**
 * v2.0 Stage 1: Generate 10 practical, code-snippet/scenario-based MCQ questions for a specific Tech Stack.
 * `correct_index` is kept strictly server-side and NEVER returned directly by API views.
 */
export async function generateMcqQuestions(
  stack,
  selectedCompetencies = [],
  fallbackMcqBank = [],
  options = {}
) {
  const start = Date.now();
  const langLabel = LANGUAGE_MODE_LABELS[stack.language_mode] || stack.language_mode;

  if (!options.disableAI && (options.clientFactory || isGeminiConfigured())) {
    try {
      const systemInstruction = buildHierarchicalSystemPrompt(
        stack,
        selectedCompetencies,
        'أنت تولّد الآن المرحلة الأولى (بوابة الأسئلة التطبيقية السريعة — 10 أسئلة اختيار من متعدد، 30 ثانية لكل سؤال).'
      );

      const contents = `
[السياق]:
التقنية المطلوبة: ${stack.name_ar} (${stack.name_en})
اللغة البرمجية/التقنية الحصرية: ${langLabel}

[المهمة]:
ولّد بالضبط 10 أسئلة اختيار من متعدد تطبيقية وعملية (وليست تعريفات نظرية جافة) تقيس كفاءة خريج مبتدئ في ${stack.name_ar}.
اجعل 4 أسئلة على الأقل تحتوي على code_snippet قصير (2-5 أسطر) بلغة ${langLabel} يسأل عن مخرجه أو الخلل فيه أو أفضل إصلاح له، وبقية الأسئلة سيناريوهات عملية واقعية.

[القيود]:
1. بالضبط 10 أسئلة في مصفوفة questions.
2. لكل سؤال بالضبط 4 خيارات منطقية وغير مكررة في options، و correct_index رقم صحيح بين 0 و 3 (نوّع موضع الإجابة الصحيحة بين 0 و 1 و 2 و 3 ولا تجعلها دائماً 0).
3. جميع النصوص باللغة العربية الفصيحة فقط مع المصطلحات البرمجية الإنجليزية القياسية (ASCII) حصراً.
4. code_snippet نص فارغ "" إذا لم يحتج السؤال مقتطف كود.
5. التزم بمخرج JSON الصارم فقط.`;

      const data = await generateStructuredJsonWithRetry({
        systemInstruction,
        contents,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  question_text: { type: Type.STRING },
                  code_snippet: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correct_index: { type: Type.INTEGER },
                  competency_tag: { type: Type.STRING },
                },
                required: ['id', 'question_text', 'options', 'correct_index', 'competency_tag'],
              },
            },
          },
          required: ['questions'],
        },
        validate: (parsed) =>
          Array.isArray(parsed?.questions) &&
          parsed.questions.length === 10 &&
          parsed.questions.every(
            (q) =>
              sanitizeAiText(q?.question_text).length > 8 &&
              Array.isArray(q?.options) &&
              q.options.length === 4 &&
              Number.isInteger(q?.correct_index) &&
              q.correct_index >= 0 &&
              q.correct_index <= 3
          ),
        timeoutMs: options.timeoutMs || Math.min(config.geminiTimeoutMs, 20000),
        clientFactory: options.clientFactory,
        model: options.model,
      });

      return {
        source: 'ai',
        usedFallback: false,
        durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
        questions: data.questions.map((q, idx) => ({
          id: sanitizeAiText(q.id) || `mcq_${stack.id}_${idx + 1}`,
          question_text: sanitizeAiText(q.question_text),
          code_snippet:
            typeof q.code_snippet === 'string' && q.code_snippet.trim()
              ? sanitizeAiText(q.code_snippet) || q.code_snippet.trim()
              : null,
          options: q.options.slice(0, 4).map((opt) => sanitizeAiText(String(opt ?? ''))),
          correct_index: q.correct_index,
          competency_tag: sanitizeAiText(q.competency_tag || selectedCompetencies[0]?.tag || stack.id),
        })),
      };
    } catch (err) {
      if (!options.silent) {
        console.warn(`Gemini generateMcqQuestions unavailable (${err.message}); falling back to MCQ bank.`);
      }
    }
  }

  // Deterministic shuffled-options copy of fallback bank so options aren't always index 0
  const baseBank =
    Array.isArray(fallbackMcqBank) && fallbackMcqBank.length >= 10
      ? fallbackMcqBank.slice(0, 10)
      : buildDynamicFallbackMcqs(stack, selectedCompetencies);

  const seedStr = String(options.seed || stack.id);
  let seedHash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seedHash = (seedHash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }

  const rotatedQuestions = baseBank.map((q, idx) => {
    const shift = (seedHash + idx * 3 + 1) % 4;
    const opts = Array.isArray(q.options) ? q.options.slice(0, 4) : [];
    const rotatedOpts = opts.map((_, i) => opts[(i - shift + 4) % 4]);
    const newCorrect = (q.correct_index + shift) % 4;
    return {
      ...q,
      options: rotatedOpts,
      correct_index: newCorrect,
    };
  });

  return {
    source: 'fallback',
    usedFallback: true,
    durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
    questions: rotatedQuestions,
  };
}

/**
 * v2.0 Stage 2 & 3 (SINGLE Gemini JSON Call):
 * Generates both `part1_debugging` (25%) and `part2_implementation` (40%) together,
 * keeping code snippets concise (15–35 lines) to minimize latency and token cost.
 */
export async function generateMultiPartAssessment(
  stack,
  selectedCompetencies = [],
  previousTopicTags = [],
  fallbackTasks = [],
  options = {}
) {
  const start = Date.now();
  const prevTags = (previousTopicTags || []).filter((t) => typeof t === 'string' && t.trim());
  const langLabel = LANGUAGE_MODE_LABELS[stack.language_mode] || stack.language_mode;
  const ext = LANGUAGE_MODE_EXT[stack.language_mode] || 'js';
  const comp1 = selectedCompetencies[0] || { title_ar: `تشخيص الأخطاء في ${stack.name_ar}`, tag: `${stack.id}_debug` };
  const comp2 = selectedCompetencies[1] || selectedCompetencies[0] || { title_ar: `بناء ميزة عملية بـ ${stack.name_ar}`, tag: `${stack.id}_impl` };

  if (!options.disableAI && (options.clientFactory || isGeminiConfigured())) {
    try {
      const systemInstruction = buildHierarchicalSystemPrompt(
        stack,
        selectedCompetencies,
        'أنت تولّد الآن الجزأين العمليين لجلسة اختبار واحدة مركزة (30 دقيقة): الجزء الأول تشخيص وإصلاح (Debugging) والجزء الثاني بناء ميزة عملية (Implementation) في طلب JSON واحد.'
      );

      const contents = `
[السياق]:
التقنية: ${stack.name_ar} (${stack.name_en})
اللغة المطلوبة حصراً: ${langLabel}
كفاءة الجزء الأول (التشخيص والإصلاح — 25%): ${comp1.title_ar} (${comp1.tag})
كفاءة الجزء الثاني (البناء العملي — 40%): ${comp2.title_ar} (${comp2.tag})
المواضيع السابقة المحظور تكرارها: ${prevTags.length > 0 ? prevTags.join(', ') : 'لا يوجد'}

[المهمة]:
ولّد اختباراً عملياً متكاملاً مكوّناً من جزأين في نفس الرد JSON:
1. part1_debugging: كود معطوب واقعي قصير (15 إلى 30 سطراً فقط) بلغة ${langLabel} يحتوي على خلل منطقي أو أدائي أو أمني واضح يرتبط بـ «${comp1.title_ar}»، مع وصف المشكلة وتلميحين موجزين.
2. part2_implementation: ميزة عملية محددة ترتبط بـ «${comp2.title_ar}» بلغة ${langLabel} مع 4 متطلبات قابلة للتحقق و starter_code نظيف ومختصر (10 إلى 20 سطراً).

[القيود]:
1. جميع النصوص العربية فصيحة ومباشرة دون أي أحرف أجنبية مشوهة.
2. الأكواد مختصرة وواضحة وقابلة للحل داخل 30 دقيقة.
3. topic_tag بصيغة snake_case إنجليزية فريدة.
4. أرجع JSON صارماً فقط.`;

      const data = await generateStructuredJsonWithRetry({
        systemInstruction,
        contents,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            topic_tag: { type: Type.STRING },
            title: { type: Type.STRING },
            difficulty: { type: Type.STRING, enum: ['Junior', 'Mid-Junior'] },
            part1_debugging: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                filename: { type: Type.STRING },
                buggy_code: { type: Type.STRING },
                hints: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['title', 'description', 'filename', 'buggy_code', 'hints'],
            },
            part2_implementation: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                filename: { type: Type.STRING },
                requirements: { type: Type.ARRAY, items: { type: Type.STRING } },
                starter_code: { type: Type.STRING },
              },
              required: ['title', 'description', 'filename', 'requirements', 'starter_code'],
            },
          },
          required: ['topic_tag', 'title', 'difficulty', 'part1_debugging', 'part2_implementation'],
        },
        validate: (parsed) =>
          Boolean(
            parsed?.title &&
              parsed?.part1_debugging?.buggy_code &&
              parsed?.part2_implementation?.starter_code &&
              Array.isArray(parsed?.part2_implementation?.requirements) &&
              parsed.part2_implementation.requirements.length >= 2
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
          id: `v2_ai_${Date.now()}`,
          stack_id: stack.id,
          topic_tag: sanitizeAiText(data.topic_tag) || `${stack.id}_${Date.now()}`,
          title: sanitizeAiText(data.title),
          difficulty: data.difficulty === 'Mid-Junior' ? 'Mid-Junior' : 'Junior',
          competency_tags: [comp1.tag, comp2.tag].filter(Boolean),
          part1_debugging: {
            title: sanitizeAiText(data.part1_debugging.title),
            description: sanitizeAiText(data.part1_debugging.description),
            language: stack.language_mode,
            filename: sanitizeAiText(data.part1_debugging.filename) || `debug_task.${ext}`,
            buggy_code: sanitizeAiText(data.part1_debugging.buggy_code) || data.part1_debugging.buggy_code,
            hints: sanitizeStringArray(data.part1_debugging.hints),
          },
          part2_implementation: {
            title: sanitizeAiText(data.part2_implementation.title),
            description: sanitizeAiText(data.part2_implementation.description),
            language: stack.language_mode,
            filename: sanitizeAiText(data.part2_implementation.filename) || `feature_task.${ext}`,
            requirements: sanitizeStringArray(data.part2_implementation.requirements),
            starter_code:
              sanitizeAiText(data.part2_implementation.starter_code) ||
              data.part2_implementation.starter_code,
          },
        },
      };
    } catch (err) {
      if (!options.silent) {
        console.warn(`Gemini generateMultiPartAssessment unavailable (${err.message}); falling back.`);
      }
    }
  }

  const picked = pickNonRepeatingFallbackTask(fallbackTasks || [], stack.id, prevTags, {
    seed: options.seed,
  });

  const task = picked || {
    id: `v2_fallback_${stack.id}_${Date.now()}`,
    stack_id: stack.id,
    topic_tag: `${stack.id}_${comp1.tag || 'practical'}`,
    title: `اختبار عملي متعدد الأبعاد — ${stack.name_ar}`,
    difficulty: 'Junior',
    competency_tags: [comp1.tag, comp2.tag].filter(Boolean),
    part1_debugging: {
      title: `تشخيص وإصلاح خلل عملي في ${comp1.title_ar}`,
      description: `راجع المقتطف التالي بلغة ${langLabel}، واكتشف الخلل في التحقق من المدخلات ومعالجة القيم الفارغة ثم أصلحه واشرح سبب العطل بإيجاز.`,
      language: stack.language_mode,
      filename: `debug_task.${ext}`,
      buggy_code:
        stack.language_mode === 'python'
          ? `def summarize_items(items, result=[]):\n    for x in items:\n        result.append(x["price"] * x["qty"])\n    return sum(result) / len(result)\n`
          : stack.language_mode === 'php'
            ? `<?php\nfunction calcTotal(array $items): float {\n    $sum = 0;\n    foreach ($items as $it) {\n        $sum += $it['price'] * $it['qty'];\n    }\n    return $sum / count($items);\n}\n`
            : `// كود يحتوي على أخطاء في معالجة القيم الفارغة والمدخلات\nexport function summarizeRecords(records) {\n  let total = 0;\n  for (const r of records) {\n    total += r.value;\n  }\n  return { count: records.length, average: total / records.length };\n}\n`,
      hints: [
        'تحقق من حالة المصفوفة الفارغة لمنع القسمة على صفر.',
        'تحقق من صلاحية كل عنصر وتجاهل القيم السالبة أو الناقصة.',
      ],
    },
    part2_implementation: {
      title: `بناء ميزة عملية في ${comp2.title_ar}`,
      description: `نفّذ ميزة عملية نظيفة بلغة ${langLabel} لمعالجة سجلات المستخدمين وتصفيتها مع التحقق من صحة المدخلات وإرجاع ملخص منظم.`,
      language: stack.language_mode,
      filename: `feature_task.${ext}`,
      requirements: [
        'التحقق الصارم من المدخلات وتجاهل السجلات غير الصالحة دون أخطاء تشغيل.',
        'تجنب تعديل البيانات الأصلية (Immutability) وإرجاع مخرج منظم.',
        'معالجة الحالات الحدية مثل المصفوفة الفارغة والتكرار.',
        'كتابة كود مقروء ومقسّم بوضوح وفق ممارسات التقنية المختارة.',
      ],
      starter_code:
        stack.language_mode === 'python'
          ? `def process_feature(records: list[dict]) -> dict:\n    # TODO: نفّذ الميزة المطلوبة بـ Python نظيفة\n    return {"items": [], "rejected": 0}\n`
          : stack.language_mode === 'php'
            ? `<?php\nfunction processFeature(array $records): array {\n    // TODO: نفّذ الميزة المطلوبة بـ PHP نظيفة\n    return ['items' => [], 'rejected' => 0];\n}\n`
            : `export function processFeature(records = []) {\n  // TODO: نفّذ الميزة المطلوبة وفق المتطلبات الأربع\n  return { items: [], rejected: 0 };\n}\n`,
    },
  };

  return {
    source: 'fallback',
    usedFallback: true,
    durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
    data: task,
  };
}

/**
 * v2.0 Stage 4: Targeted 60-Second Defense Question on Part 1 or Part 2.
 */
export async function generateMultiPartDefenseQuestion(
  stack,
  taskPayload,
  { part1Code = '', part1Explanation = '', part2Code = '' },
  options = {}
) {
  const start = Date.now();
  const buggyCode = taskPayload?.part1_debugging?.buggy_code || '';
  const starterCode = taskPayload?.part2_implementation?.starter_code || '';

  const p1Delta = extractCodeDelta(part1Code, buggyCode);
  const p2Delta = extractCodeDelta(part2Code, starterCode);
  const p1TextForDefense = p1Delta.addedText || part1Code;
  const p2TextForDefense = p2Delta.addedText || part2Code;

  const p1Quality = analyzeCodeDelta(p1Delta.addedText || part1Code, stack.task_format || 'code');
  const p2Quality = analyzeCodeDelta(p2Delta.addedText || part2Code, stack.task_format || 'code');

  const detectedLang1 = detectSubmittedCodeLanguage(p1TextForDefense, stack.task_format);
  const detectedLang2 = detectSubmittedCodeLanguage(p2TextForDefense, stack.task_format);
  const expectedLang = LANGUAGE_MODE_LABELS[stack.language_mode] || stack.language_mode;
  const bothNonCode = p1Quality.isLikelyNonCode && p2Quality.isLikelyNonCode;

  if (!options.disableAI && (options.clientFactory || isGeminiConfigured())) {
    try {
      const nonCodeRule = bothNonCode
        ? `\n- [تنبيه حرج — إدخال غير برمجي]: كلتا الإضافتين في الجزء الأول والثاني تخلو من الكود البرمجي الصالح وتبدو أحرفاً عشوائية أو نصاً غير برمجي (${p2Quality.reason || p1Quality.reason}). يُمنع تماماً سؤال الخريج عن القالب الابتدائي؛ واجهه صراحةً باقتباس النص الذي أدخله فعلياً واسأله عن سبب عدم كتابة حل برمجي وما التعديل الصحيح المطلوب.`
        : `\n- ملاحظة: ${p1Quality.isLikelyNonCode ? 'الجزء الأول لا يحتوي كوداً برمجياً صالحاً' : 'الجزء الأول يحتوي تعديلاً برمجياً'}، و${p2Quality.isLikelyNonCode ? 'الجزء الثاني لا يحتوي كوداً برمجياً صالحاً' : 'الجزء الثاني يحتوي كوداً برمجياً'}؛ فضّل استهداف الجزء الذي كتب فيه الخريج كوداً فعلياً أو واجهه بوضوح عند وجود نص غير برمجي.`;

      const systemInstruction = buildHierarchicalSystemPrompt(
        stack,
        [],
        `أنت الآن في مرحلة «الدفاع الفوري عن الكود (60 ثانية)».
- اللغات المرصودة فعلياً في تعديلات الخريج: الجزء الأول (${detectedLang1})، الجزء الثاني (${detectedLang2}).
- [قاعدة إلزامية صارمة]: النصوص المعروضة أدناه تمثّل **فقط** الأسطر التي أضافها أو عدّلها الخريج بنفسه (تمت إزالة القوالب الابتدائية).
- يُمنع منعاً باتاً صياغة سؤال دفاع حول أي دالة أو متغير من القالب الابتدائي لم يكتبه الخريج نفسه.
- اختر إما 'part1' أو 'part2' واسأل سؤالاً واحداً دقيقاً حول سطر أو نص كتبه الخريج حرفياً في ذلك الجزء.${nonCodeRule}`
      );

      const contents = `
[عنوان الاختبار]: ${taskPayload?.title || stack.name_ar}
[الجزء الأول — المطلوب]: ${taskPayload?.part1_debugging?.title || 'التشخيص والإصلاح'}
[تعديلات الخريج الفعلية فقط في الجزء الأول (مصدر السؤال الحصري)]:
\`\`\`
${p1TextForDefense}
\`\`\`
[تبرير الخريج للجزء الأول]: ${part1Explanation || 'لم يُكتب تبرير'}

[الجزء الثاني — المطلوب]: ${taskPayload?.part2_implementation?.title || 'البناء العملي'}
[تعديلات الخريج الفعلية فقط في الجزء الثاني (مصدر السؤال الحصري)]:
\`\`\`
${p2TextForDefense}
\`\`\`

[المهمة]:
${
  bothNonCode
    ? 'بما أن تعديلات الخريج أعلاه لا تحتوي على كود برمجي صالح بل أحرف/نصوص غير برمجية، وجّه سؤال دفاع مباشر باللغة العربية الفصيحة يقتبس ما كتبه الخريج حرفياً ويسأله عن مقصده البرمجي وما الحل الصحيح بلغة التقنية المطلوبة.'
    : 'استخرج سؤال دفاع واحد قصير ومباشر باللغة العربية الفصيحة (يمكن الإجابة عنه خلال 60 ثانية) يستهدف حصرياً سطراً أو شرطاً أو متغيراً أضافه الخريج بنفسه في تعديلاته أعلاه.'
} حدّد targeted_part_for_defense بقيمة 'part1' أو 'part2'. أرجع JSON صارماً فقط.`;

      const data = await generateStructuredJsonWithRetry({
        systemInstruction,
        contents,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            targeted_part_for_defense: { type: Type.STRING, enum: ['part1', 'part2'] },
            defense_question: { type: Type.STRING },
            targeted_logic_hint: { type: Type.STRING },
          },
          required: ['targeted_part_for_defense', 'defense_question', 'targeted_logic_hint'],
        },
        validate: (parsed) => Boolean(sanitizeAiText(parsed?.defense_question).length > 10),
        timeoutMs: options.timeoutMs,
        clientFactory: options.clientFactory,
        model: options.model,
      });

      return {
        usedFallback: false,
        durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
        data: {
          targeted_part_for_defense: data.targeted_part_for_defense === 'part1' ? 'part1' : 'part2',
          defense_question: sanitizeAiText(data.defense_question),
          targeted_logic_hint: sanitizeAiText(data.targeted_logic_hint || ''),
        },
      };
    } catch (err) {
      if (!options.silent) {
        console.warn(`Gemini generateMultiPartDefenseQuestion unavailable (${err.message}); using fallback.`);
      }
    }
  }

  if (bothNonCode) {
    const preferPart2 = p2Delta.addedText.trim().length >= p1Delta.addedText.trim().length;
    const targetPart = preferPart2 ? 'part2' : 'part1';
    const snippet = (preferPart2 ? p2Quality.sampleSnippet : p1Quality.sampleSnippet) || 'إدخال غير برمجي';
    return {
      usedFallback: true,
      durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
      data: {
        targeted_part_for_defense: targetPart,
        defense_question: `في ${targetPart === 'part1' ? 'الجزء الأول (التشخيص)' : 'الجزء الثاني (البناء العملي)'} أضفتَ النص التالي: «${snippet}»، وهو لا يشكّل كوداً برمجياً صالحاً بلغة ${expectedLang}؛ ما المنطق الذي قصدته بهذه الإضافة، وكيف كان ينبغي كتابة الحل الصحيح؟`,
        targeted_logic_hint: 'مواجهة الإدخال غير البرمجي والتحقق من فهم الحل المطلوب.',
      },
    };
  }

  // Prefer the part where the graduate actually wrote valid code edits (never fall back to untouched starter lines)
  const usePart2 = !p2Quality.isLikelyNonCode || p1Quality.isLikelyNonCode;
  const targetPart = usePart2 ? 'part2' : 'part1';
  const targetLines = usePart2
    ? (p2Delta.addedLines.length > 0 ? p2Delta.addedLines : String(part2Code || '').split('\n'))
    : (p1Delta.addedLines.length > 0 ? p1Delta.addedLines : String(part1Code || '').split('\n'));

  const snippetLine =
    targetLines
      .map((l) => l.trim())
      .find((l) => l.length > 8 && !l.startsWith('//') && !l.startsWith('#')) ||
    targetLines[0] ||
    'السطر الذي أضفته في حلك';

  return {
    usedFallback: true,
    durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
    data: {
      targeted_part_for_defense: targetPart,
      defense_question: `في ${targetPart === 'part1' ? 'الجزء الأول (التشخيص)' : 'الجزء الثاني (البناء العملي)'} عند السطر الذي كتبته «${snippetLine.slice(0, 60)}»، لماذا اخترت هذا التصميم تحديداً، وكيف يتصرف الكود عند ورود مدخلات فارغة أو غير صالحة؟`,
      targeted_logic_hint: 'التحقق من فهم الإضافة المكتوبة ومعالجة الحالات الحدية.',
    },
  };
}

/**
 * v2.0 4-Axis Evaluator:
 * AI evaluates ONLY the 3 qualitative/practical axes (`debugging_raw`, `implementation_raw`, `defense_raw`)
 * on 0..100 scale. The server deterministically combines them with server-graded `mcq_score` (20/25/40/15).
 * NEVER fabricates a fake score on AI outage — throws retryable EvaluationUnavailableError (503).
 */
export async function evaluateMultiPartAttempt(
  stack,
  taskPayload,
  {
    part1Code = '',
    part1Explanation = '',
    part2Code = '',
    defenseQuestion = '',
    defenseAnswer = '',
    targetedPart = 'part2',
    mcqCorrectCount = 0,
    mcqScore = 0,
  },
  options = {}
) {
  const start = Date.now();

  if (options.disableAI || (!options.clientFactory && !isGeminiConfigured())) {
    throw new EvaluationUnavailableError();
  }

  const p1 = taskPayload?.part1_debugging || {};
  const p2 = taskPayload?.part2_implementation || {};
  const p1Delta = extractCodeDelta(part1Code, p1.buggy_code || '');
  const p2Delta = extractCodeDelta(part2Code, p2.starter_code || '');
  const p1Quality = analyzeCodeDelta(p1Delta.addedText || part1Code, stack.task_format || 'code');
  const p2Quality = analyzeCodeDelta(p2Delta.addedText || part2Code, stack.task_format || 'code');

  const detectedLang1 = detectSubmittedCodeLanguage(p1Delta.addedText || part1Code, stack.task_format);
  const detectedLang2 = detectSubmittedCodeLanguage(p2Delta.addedText || part2Code, stack.task_format);
  const expectedLang = LANGUAGE_MODE_LABELS[stack.language_mode] || stack.language_mode;

  try {
    const autoWarnings = [];
    if (p1Quality.isLikelyNonCode) {
      autoWarnings.push(`- فحص الجزء الأول: الإضافة تخلو من البنية البرمجية الصالحة (${p1Quality.reason}) — امنح debugging_raw = 0.`);
    }
    if (p2Quality.isLikelyNonCode) {
      autoWarnings.push(`- فحص الجزء الثاني: الإضافة تخلو من البنية البرمجية الصالحة (${p2Quality.reason}) — امنح implementation_raw = 0.`);
    }

    const systemInstruction = buildHierarchicalSystemPrompt(
      stack,
      [],
      `أنت تقيّم الآن 3 محاور منفصلة على مقياس 0..100 لكل محور (ولا تحسب المجموع الموزون بنفسك، فالسيرفر سيحسب المعادلة الحتمية):
- debugging_raw (0..100): دقة تشخيص وإصلاح كود الجزء الأول + صحة التبرير (مبني حصراً على التعديلات التي أضافها الخريج، ولا يُحسب الكود المعطوب الأصلي ضمن درجته).
- implementation_raw (0..100): اكتمال وجودة البناء العملي في الجزء الثاني ومعالجة الحالات الحدية (مبني حصراً على الأسطر التي أضافها الخريج فوق starter_code).
- defense_raw (0..100): إثبات الفهم الحقيقي في إجابة الدفاع الفوري (60 ثانية).
- اللغة المطلوبة هي (${expectedLang})، واللغات المرصودة لتعديلات الخريج هي: الجزء الأول (${detectedLang1})، الجزء الثاني (${detectedLang2}).
- [قاعدة صفرية صارمة]: إذا كتب الخريج أحرفاً عشوائية أو نصاً غير برمجي أو لغة مخالفة تماماً أو ترك الحل ناقصاً، امنح ذلك الجزء 0 صراحةً ولا تمنح درجات مجاملة أبداً.${
        autoWarnings.length > 0 ? `\n${autoWarnings.join('\n')}` : ''
      }`
    );

    const reqList = Array.isArray(p2.requirements)
      ? p2.requirements.map((r, i) => `${i + 1}. ${r}`).join('\n')
      : '';

    const contents = `
[معلومات الجلسة]:
التقنية: ${stack.name_ar} (${stack.name_en})
نتيجة الأسئلة التطبيقية (تم تصحيحها خادمياً): ${mcqCorrectCount}/10 (${mcqScore}%)

[الجزء الأول — التشخيص والإصلاح (Debugging)]:
المطلوب: ${p1.title || ''} — ${p1.description || ''}
الكود المعطوب الأصلي (لا يُحسب للخريج):
\`\`\`
${p1.buggy_code || ''}
\`\`\`
التعديلات/الأسطر التي أضافها الخريج فعلياً في الجزء الأول فقط:
\`\`\`
${p1Delta.addedText || 'لم يُضف شيئاً'}
\`\`\`
الكود الكامل المُسلّم للجزء الأول:
\`\`\`
${part1Code}
\`\`\`
تبرير الخريج للجزء الأول: ${part1Explanation || 'لم يُكتب تبرير'}

[الجزء الثاني — البناء العملي (Implementation)]:
المطلوب: ${p2.title || ''} — ${p2.description || ''}
المتطلبات:
${reqList}
القالب الابتدائي الأصلي starter_code (لا يُحسب للخريج):
\`\`\`
${p2.starter_code || 'لا يوجد قالب ابتدائي'}
\`\`\`
التعديلات/الأسطر التي أضافها الخريج فعلياً في الجزء الثاني فقط:
\`\`\`
${p2Delta.addedText || 'لم يُضف شيئاً'}
\`\`\`
الكود الكامل المُسلّم للجزء الثاني:
\`\`\`
${part2Code}
\`\`\`

[الجزء الثالث — الدفاع الفوري (60 ثانية) حول ${targetedPart === 'part1' ? 'الجزء الأول' : 'الجزء الثاني'}]:
السؤال: ${defenseQuestion}
إجابة الخريج: ${defenseAnswer || AUTO_SUBMIT_DEFENSE_TEXT}

[المهمة]:
أرجع JSON صارماً باللغة العربية الفصيحة يحتوي على:
- debugging_raw (0..100)
- implementation_raw (0..100)
- defense_raw (0..100)
- strengths (2-4 نقاط قوة مبنية على الدليل الفعلي في تعديلات الخريج، أو تبيّن عدم وجود تنفيذ برمجي صالح)
- gaps (الثغرات الفعلية المحددة)
- code_review_notes (ملاحظات مراجعة موجزة للجزأين الأول والثاني مع الإشارة لأي إدخال عشوائي أو ناقص)
- defense_assessment (تقييم إجابة الدفاع)
- remedial_plan (2-4 مراحل عملية مخصصة لتقنية ${stack.name_ar} لسد الفجوات المرصودة)
- remedial_days (عدد أيام مقترح بين 3 و 14 في حال الرسوب، أو 0 عند التميز)`;

    const raw = await generateStructuredJsonWithRetry({
      systemInstruction,
      contents,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          debugging_raw: { type: Type.INTEGER },
          implementation_raw: { type: Type.INTEGER },
          defense_raw: { type: Type.INTEGER },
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
          'debugging_raw',
          'implementation_raw',
          'defense_raw',
          'strengths',
          'gaps',
          'code_review_notes',
          'defense_assessment',
          'remedial_plan',
          'remedial_days',
        ],
      },
      validate: (parsed) =>
        typeof parsed?.debugging_raw === 'number' &&
        typeof parsed?.implementation_raw === 'number' &&
        typeof parsed?.defense_raw === 'number' &&
        Array.isArray(parsed?.strengths) &&
        Array.isArray(parsed?.gaps),
      timeoutMs: options.timeoutMs,
      clientFactory: options.clientFactory,
      model: options.model,
    });

    const isCodingStack = stack.task_format !== 'design_spec' && stack.task_format !== 'marketing_strategy';
    const finalDebuggingRaw = isCodingStack && p1Quality.isLikelyNonCode ? 0 : clampScore(raw.debugging_raw);
    const finalImplementationRaw = isCodingStack && p2Quality.isLikelyNonCode ? 0 : clampScore(raw.implementation_raw);

    return {
      usedFallback: false,
      durationSec: Math.max(1, Math.round((Date.now() - start) / 1000)),
      data: {
        debugging_raw: finalDebuggingRaw,
        implementation_raw: finalImplementationRaw,
        defense_raw: clampScore(raw.defense_raw),
        strengths: sanitizeStringArray(raw.strengths, ['لا توجد نقاط قوة تقنية موثقة في هذه المحاولة.']),
        gaps: sanitizeStringArray(raw.gaps, []),
        code_review_notes: sanitizeAiText(raw.code_review_notes),
        defense_assessment: sanitizeAiText(raw.defense_assessment || ''),
        remedial_plan: Array.isArray(raw.remedial_plan)
          ? raw.remedial_plan.map((step) => ({
              day_range: sanitizeAiText(step?.day_range || ''),
              topic: sanitizeAiText(step?.topic || ''),
              action_task: sanitizeAiText(step?.action_task || ''),
              resource_hint: sanitizeAiText(step?.resource_hint || ''),
            }))
          : [],
        remedial_days: raw.remedial_days,
      },
    };
  } catch (err) {
    if (!options.silent) {
      console.warn(`Gemini evaluateMultiPartAttempt unavailable (${err.message}); returning retryable 503.`);
    }
    throw new EvaluationUnavailableError();
  }
}
