// Deterministic business rules engine (Zero AI).
// Ported and adapted from Jisr-main/src/services/rulesEngine.ts.

export const PASS_SCORE_THRESHOLD = 70;
export const SOLUTION_MIN_LENGTH = 20;
export const SOLUTION_MIN_DELTA = 20;
export const SOLUTION_MAX_LENGTH = 5000;
export const UNMODIFIED_STARTER_ERROR =
  'لم تقم بتعديل الكود الابتدائي بعد؛ أضف حلك العملي أولاً (20 حرفاً إضافية على الأقل)';
export const ASSESSMENT_DURATION_SEC = 30 * 60; // 30 minutes
export const DEFENSE_DURATION_SEC = 60; // 60 seconds
export const DEFENSE_GRACE_SEC = 10; // network latency grace window
export const AUTO_SUBMIT_DEFENSE_TEXT = 'لم يُجب ضمن المهلة';

export function clampScore(score) {
  if (typeof score !== 'number' || !Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Deterministic qualification threshold rule: score >= 70 passes.
 */
export function determinePassStatus(score) {
  return clampScore(score) >= PASS_SCORE_THRESHOLD ? 'passed' : 'failed';
}

/**
 * Deterministic integrity level calculation based on tab switches & blocked paste attempts.
 */
export function calculateIntegrityLevel(tabSwitches, pasteAttempts) {
  const tabs = Math.max(0, Number.isFinite(tabSwitches) ? Math.floor(tabSwitches) : 0);
  const pastes = Math.max(0, Number.isFinite(pasteAttempts) ? Math.floor(pasteAttempts) : 0);

  if (tabs === 0 && pastes === 0) return 'عالية';
  if (tabs <= 2 && pastes <= 2) return 'متوسطة';
  return 'تتطلب مراجعة';
}

/**
 * Deterministic remedial duration (0 for passed, 3..14 days for failed).
 */
export function normalizeRemedialDays(status, suggestedDays) {
  if (status === 'passed') return 0;
  if (typeof suggestedDays !== 'number' || !Number.isFinite(suggestedDays)) return 5;
  return Math.max(3, Math.min(14, Math.round(suggestedDays)));
}

/**
 * Computes ISO timestamp for retake lock expiry (null if passed).
 */
export function calculateLockedUntil(status, remedialDays, nowMs = Date.now()) {
  if (status === 'passed') return null;
  const days = normalizeRemedialDays(status, remedialDays);
  return new Date(nowMs + days * 86_400_000).toISOString();
}

export function formatMsToCountdown(remainingMs) {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSec / 86_400);
  const hours = Math.floor((totalSec % 86_400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds };
}

/**
 * Checks whether a graduate currently has an active retake lock for a specialization.
 */
export function getRetakeLockStatus(attempts, userId, specializationId, nowMs = Date.now()) {
  const relevant = (attempts || [])
    .filter((a) => (a.user_id ?? a.candidate_id) === userId && a.specialization_id === specializationId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const latest = relevant[0] ?? null;

  if (!latest || latest.status !== 'failed' || !latest.locked_until) {
    return {
      isLocked: false,
      lockedUntil: null,
      remainingMs: 0,
      countdown: { days: 0, hours: 0, minutes: 0, seconds: 0 },
      lockedAttempt: null,
    };
  }

  const lockEndMs = new Date(latest.locked_until).getTime();
  const remainingMs = Math.max(0, lockEndMs - nowMs);

  if (remainingMs <= 0) {
    return {
      isLocked: false,
      lockedUntil: null,
      remainingMs: 0,
      countdown: { days: 0, hours: 0, minutes: 0, seconds: 0 },
      lockedAttempt: null,
    };
  }

  return {
    isLocked: true,
    lockedUntil: latest.locked_until,
    remainingMs,
    countdown: formatMsToCountdown(remainingMs),
    lockedAttempt: latest,
  };
}

function normalizeForDiff(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n+/g, '\n')
    .trim();
}

/**
 * Computes the number of actual non-whitespace characters added or modified
 * compared to starterCode (ignoring extra whitespace).
 */
export function computeSolutionDelta(solution, starterCode = '') {
  const normSol = normalizeForDiff(solution);
  const normStarter = normalizeForDiff(starterCode);

  if (!normStarter) {
    return normSol.replace(/\s+/g, '').length;
  }
  if (normSol === normStarter) return 0;

  const solCompact = normSol.replace(/\s+/g, '');
  const startCompact = normStarter.replace(/\s+/g, '');
  if (solCompact === startCompact) return 0;

  const starterLines = new Map();
  for (const line of normStarter.split('\n')) {
    const key = line.replace(/\s+/g, '');
    if (!key) continue;
    starterLines.set(key, (starterLines.get(key) || 0) + 1);
  }

  let addedOrModifiedChars = 0;
  for (const line of normSol.split('\n')) {
    const key = line.replace(/\s+/g, '');
    if (!key) continue;
    const count = starterLines.get(key) || 0;
    if (count > 0) {
      starterLines.set(key, count - 1);
    } else {
      addedOrModifiedChars += key.length;
    }
  }

  let prefix = 0;
  const minLen = Math.min(solCompact.length, startCompact.length);
  while (prefix < minLen && solCompact[prefix] === startCompact[prefix]) {
    prefix++;
  }
  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    solCompact[solCompact.length - 1 - suffix] === startCompact[startCompact.length - 1 - suffix]
  ) {
    suffix++;
  }

  const spanChanged = Math.max(
    solCompact.length - prefix - suffix,
    startCompact.length - prefix - suffix
  );

  return Math.min(addedOrModifiedChars, spanChanged);
}

/**
 * Deterministic validation for practical assessment solution submission.
 * Enforces non-empty bounds and at least 20 actual added/modified characters relative to starterCode.
 */
export function validateSolutionSubmission(solution, starterCode = '') {
  if (typeof solution !== 'string') {
    return {
      isValid: false,
      error: 'لا يمكن تسليم حل فارغ. يرجى كتابة حلك العملي داخل المحرر أولاً.',
      charCount: 0,
      deltaChars: 0,
    };
  }

  const trimmed = solution.trim();
  const charCount = trimmed.length;

  if (charCount === 0) {
    return {
      isValid: false,
      error: 'لا يمكن تسليم حل فارغ. يرجى كتابة حلك العملي داخل المحرر أولاً.',
      charCount: 0,
      deltaChars: 0,
    };
  }

  if (charCount < SOLUTION_MIN_LENGTH) {
    return {
      isValid: false,
      error: `الحل قصير جداً (${charCount} حرف). الحد الأدنى المسموح به هو ${SOLUTION_MIN_LENGTH} حرفاً على الأقل لتقييم منطقك بشكل عادل.`,
      charCount,
      deltaChars: 0,
    };
  }

  if (solution.length > SOLUTION_MAX_LENGTH) {
    return {
      isValid: false,
      error: `تجاوز الحل الحد الأقصى المسموح به (${SOLUTION_MAX_LENGTH} حرف). يرجى اختصار الكود والمحاولة مجدداً.`,
      charCount: solution.length,
      deltaChars: 0,
    };
  }

  const deltaChars = computeSolutionDelta(solution, starterCode);
  if (typeof starterCode === 'string' && starterCode.trim().length > 0 && deltaChars < SOLUTION_MIN_DELTA) {
    return {
      isValid: false,
      error: UNMODIFIED_STARTER_ERROR,
      charCount,
      deltaChars,
    };
  }

  return { isValid: true, charCount, deltaChars };
}

/**
 * Deterministic validation for the 60-second code defense answer.
 */
export function validateDefenseAnswer(answer, isAutoSubmit = false) {
  const trimmed = typeof answer === 'string' ? answer.trim() : '';

  if (isAutoSubmit) {
    return {
      isValid: true,
      normalizedAnswer: trimmed.length > 0 ? trimmed : AUTO_SUBMIT_DEFENSE_TEXT,
    };
  }

  if (!trimmed) {
    return {
      isValid: false,
      normalizedAnswer: '',
      error: 'يرجى كتابة إجابة توضّح منطق حلك قبل التأكيد، أو انتظار انتهاء المهلة.',
    };
  }

  if (trimmed.length < 5) {
    return {
      isValid: false,
      normalizedAnswer: trimmed,
      error: 'الإجابة مقتضبة جداً؛ اكتب جملة موجزة توضح قرارك البرمجي (5 أحرف على الأقل).',
    };
  }

  if (trimmed.length > 2000) {
    return {
      isValid: false,
      normalizedAnswer: trimmed.slice(0, 2000),
      error: 'الإجابة طويلة جداً؛ يرجى اختصار التوضيح إلى أقل من 2000 حرف.',
    };
  }

  return { isValid: true, normalizedAnswer: trimmed };
}

/**
 * Computes elapsed seconds from a server timestamp, capped cleanly.
 */
export function computeElapsedSeconds(startedAtIso, nowMs = Date.now()) {
  if (!startedAtIso) return 0;
  const startMs = new Date(startedAtIso).getTime();
  if (!Number.isFinite(startMs)) return 0;
  return Math.max(0, Math.round((nowMs - startMs) / 1000));
}

let fallbackRotationCursor = 0;

function computeSeedIndex(seed, length) {
  if (length <= 1) return 0;
  if (seed !== undefined && seed !== null && String(seed).length > 0) {
    const str = String(seed);
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    }
    return hash % length;
  }
  const idx = fallbackRotationCursor % length;
  fallbackRotationCursor = (fallbackRotationCursor + 1) % 100_000;
  return idx;
}

/**
 * Picks a fallback task for a specialization while avoiding previously attempted topic_tags
 * and rotating across available fresh tasks so new users get diverse first tasks.
 */
export function pickNonRepeatingFallbackTask(tasks, specializationId, previousTopicTags = [], options = {}) {
  const prevSet = new Set(previousTopicTags.map((t) => String(t).toLowerCase().trim()));
  const specTasks = (tasks || []).filter(
    (t) => t.specialization_id === specializationId && t.is_fallback !== false
  );

  if (specTasks.length === 0) return null;

  const freshTasks = specTasks.filter((t) => !prevSet.has(String(t.topic_tag).toLowerCase().trim()));
  const pool = freshTasks.length > 0 ? freshTasks : specTasks;
  if (pool.length === 1) return pool[0];

  const idx = computeSeedIndex(options?.seed, pool.length);
  return pool[idx];
}

/**
 * Deterministic candidate filtering & descending score sorting (Zero AI).
 * Strictly enforces status === 'passed' and skill_score >= 70.
 */
export function filterAndSortQualifiedCandidates(
  attempts,
  candidates,
  specializations,
  filters = { specializationId: 'all', minScore: PASS_SCORE_THRESHOLD, searchQuery: '' }
) {
  const candidateMap = new Map((candidates || []).map((c) => [c.id, c]));
  const specMap = new Map((specializations || []).map((s) => [s.id, s]));
  const query = (filters.searchQuery || '').trim().toLowerCase();
  const effectiveMinScore = Math.max(PASS_SCORE_THRESHOLD, Number(filters.minScore) || PASS_SCORE_THRESHOLD);

  const bestPassedByPair = new Map();
  for (const attempt of attempts || []) {
    if (attempt.status !== 'passed' || attempt.skill_score < PASS_SCORE_THRESHOLD) continue;
    const ownerId = attempt.user_id ?? attempt.candidate_id;
    const pairKey = `${ownerId}::${attempt.specialization_id}`;
    const existing = bestPassedByPair.get(pairKey);
    if (
      !existing ||
      attempt.skill_score > existing.skill_score ||
      (attempt.skill_score === existing.skill_score &&
        new Date(attempt.created_at).getTime() > new Date(existing.created_at).getTime())
    ) {
      bestPassedByPair.set(pairKey, attempt);
    }
  }

  const rows = [];
  for (const attempt of bestPassedByPair.values()) {
    const ownerId = attempt.user_id ?? attempt.candidate_id;
    const candidate = candidateMap.get(ownerId);
    if (!candidate) continue;

    if (
      filters.specializationId &&
      filters.specializationId !== 'all' &&
      attempt.specialization_id !== filters.specializationId
    ) {
      continue;
    }

    if (attempt.skill_score < effectiveMinScore) continue;

    const taskTitle = attempt.task_title ?? attempt.task_payload?.title ?? '';
    if (query) {
      const searchable = `${candidate.name ?? candidate.full_name ?? ''} ${candidate.major ?? candidate.university_major ?? ''} ${candidate.city ?? ''} ${taskTitle}`.toLowerCase();
      if (!searchable.includes(query)) continue;
    }

    rows.push({
      attempt,
      candidate,
      specialization: specMap.get(attempt.specialization_id),
    });
  }

  return rows.sort((a, b) => {
    if (b.attempt.skill_score !== a.attempt.skill_score) {
      return b.attempt.skill_score - a.attempt.skill_score;
    }
    return new Date(b.attempt.created_at).getTime() - new Date(a.attempt.created_at).getTime();
  });
}

/**
 * Deterministic validation for creating/editing a specialization in Admin Console.
 */
export function validateSpecializationForm(input) {
  const errors = {};

  if (!input?.name_ar?.trim() || input.name_ar.trim().length < 3) {
    errors.name_ar = 'يرجى إدخال اسم التخصص بالعربية (3 أحرف على الأقل).';
  }
  if (!input?.name_en?.trim() || input.name_en.trim().length < 2) {
    errors.name_en = 'يرجى إدخال اسم التخصص بالإنجليزية.';
  }
  if (!input?.description?.trim() || input.description.trim().length < 10) {
    errors.description = 'يرجى كتابة وصف مختصر للتخصص (10 أحرف على الأقل).';
  }
  if (!input?.system_prompt?.trim() || input.system_prompt.trim().length < 30) {
    errors.system_prompt = 'يجب أن يحتوي System Prompt على تعليمات واضحة للذكاء الاصطناعي (30 حرفاً على الأقل).';
  }
  if (!input?.rubric_criteria?.trim() || input.rubric_criteria.trim().length < 20) {
    errors.rubric_criteria = 'يرجى تحديد معيار توزيع الدرجات (Rubric Criteria) بوضوح.';
  }
  if (!['code', 'data_analysis', 'design_spec', 'marketing_strategy', 'ai_architecture'].includes(input?.task_format)) {
    errors.task_format = 'صيغة المهمة غير صالحة.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}
