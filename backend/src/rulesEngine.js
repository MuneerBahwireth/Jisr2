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

// --- Jisr v2.0 Multi-Part + 10-Question MCQ Gateway Deterministic Constants ---
export const ASSESSMENT_V2_WEIGHTS = Object.freeze({
  mcq: 0.2,
  debugging: 0.25,
  implementation: 0.4,
  defense: 0.15,
});
export const MCQ_QUESTION_COUNT = 10;
export const MCQ_PER_QUESTION_SEC = 30;
export const PART1_MIN_DELTA = 10;
export const PART2_MIN_DELTA = 20;
export const PART1_UNMODIFIED_ERROR =
  'لم تقم بتعديل كود الجزء الأول (التشخيص والإصلاح) بعد؛ أصلح الخلل بـ 10 أحرف فعلية على الأقل.';
export const PART2_UNMODIFIED_ERROR =
  'لم تقم بتعديل كود الجزء الثاني (البناء العملي) بعد؛ أضف حلك العملي بـ 20 حرفاً فعلياً على الأقل.';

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
 * Checks whether a graduate currently has an active retake lock for a specialization or stack.
 */
export function getRetakeLockStatus(attempts, userId, targetId, nowMs = Date.now()) {
  const relevant = (attempts || [])
    .filter(
      (a) =>
        (a.user_id ?? a.candidate_id) === userId &&
        (a.stack_id === targetId || (!a.stack_id && a.specialization_id === targetId) || a.specialization_id === targetId)
    )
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

const PURE_COMMENT_LINE_RE = /^(?:\/\/|#|\/\*|\*|<!--|--\s)/;
const CODE_SYNTAX_RE = /(?:[=(){}[\];<>]|=>|::|->|\$[a-zA-Z_])/;
const CODE_KEYWORD_RE =
  /\b(?:function|const|let|var|return|if|else|for|while|switch|case|break|continue|class|extends|implements|import|export|from|default|async|await|try|catch|finally|throw|new|this|self|def|elif|lambda|with|yield|public|private|protected|static|readonly|use|namespace|echo|print|SELECT|INSERT|UPDATE|DELETE|FROM|WHERE|JOIN|GROUP|ORDER|HAVING|CREATE|ALTER|TABLE|INDEX|useState|useEffect|useMemo|useCallback|useRef|ref|computed|reactive|watch|defineProps|defineEmits)\b/i;
const REPEATED_NOISE_RE = /(.)\1{5,}/;

/**
 * Extracts ONLY the lines newly added or modified by the graduate compared to starterCode/buggyCode.
 * Prevents the AI defense generator from questioning untouched starter template lines.
 */
export function extractCodeDelta(submittedCode = '', starterCode = '') {
  const normSol = normalizeForDiff(submittedCode);
  const normStarter = normalizeForDiff(starterCode);

  const starterLines = new Map();
  if (normStarter) {
    for (const line of normStarter.split('\n')) {
      const key = line.replace(/\s+/g, '');
      if (!key) continue;
      starterLines.set(key, (starterLines.get(key) || 0) + 1);
    }
  }

  const addedLines = [];
  for (const rawLine of normSol.split('\n')) {
    const trimmed = rawLine.trim();
    const key = trimmed.replace(/\s+/g, '');
    if (!key) continue;
    const count = starterLines.get(key) || 0;
    if (count > 0) {
      starterLines.set(key, count - 1);
    } else {
      addedLines.push(trimmed);
    }
  }

  const nonCommentLines = addedLines.filter((line) => !PURE_COMMENT_LINE_RE.test(line));
  return {
    addedLines,
    addedText: addedLines.join('\n'),
    nonCommentLines,
    nonCommentText: nonCommentLines.join('\n'),
    deltaChars: computeSolutionDelta(submittedCode, starterCode),
  };
}

/**
 * Checks whether the graduate's added/modified delta contains real programming syntax/keywords
 * or appears to be random/gibberish/non-code input.
 */
export function analyzeCodeDelta(addedText = '', taskFormat = 'code') {
  const trimmed = String(addedText || '').trim();
  if (!trimmed) {
    return {
      isLikelyNonCode: true,
      reason: 'لم تُضف أي أسطر جديدة أو معدّلة مقارنة بالكود الابتدائي.',
      sampleSnippet: '',
    };
  }

  const firstLine = trimmed.split('\n').find((l) => l.trim().length > 0) || trimmed;
  const sampleSnippet = firstLine.trim().slice(0, 60);
  const compact = trimmed.replace(/\s+/g, '');

  if (REPEATED_NOISE_RE.test(compact)) {
    return {
      isLikelyNonCode: true,
      reason: 'النص المضاف يحتوي على تكرار عشوائي للأحرف وليس شيفرة برمجية.',
      sampleSnippet,
    };
  }

  if (taskFormat === 'design_spec' || taskFormat === 'marketing_strategy') {
    const words = trimmed.split(/\s+/).filter((w) => w.length >= 2);
    const hasSingleLongMash = words.some((w) => w.length >= 24 && /^[a-zA-Z0-9\u0600-\u06FF]+$/.test(w));
    if (words.length < 3 || hasSingleLongMash) {
      return {
        isLikelyNonCode: true,
        reason: 'النص المضاف يبدو غير مكتمل أو عبارة عن أحرف عشوائية غير مفهومة.',
        sampleSnippet,
      };
    }
    return { isLikelyNonCode: false, reason: '', sampleSnippet };
  }

  const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
  const nonComment = lines.filter((l) => !PURE_COMMENT_LINE_RE.test(l)).join('\n');
  const codeBody = nonComment || trimmed;

  const hasSyntax = CODE_SYNTAX_RE.test(codeBody);
  const hasKeyword = CODE_KEYWORD_RE.test(codeBody);

  if (!hasSyntax && !hasKeyword) {
    return {
      isLikelyNonCode: true,
      reason: 'النص المضاف يخلو من التراكيب أو التعليمات البرمجية الصالحة (يبدو نصاً عادياً أو حروفاً عشوائية).',
      sampleSnippet,
    };
  }

  return { isLikelyNonCode: false, reason: '', sampleSnippet };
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
 * v2.0 Deterministic Multi-Part Submission Guard:
 * - Part 1 (Debugging): >= 10 actual non-whitespace added/modified chars vs buggy_code
 * - Part 2 (Implementation): >= 20 actual non-whitespace added/modified chars vs starter_code
 */
export function validateMultiPartSubmission({
  part1Code = '',
  part1BuggyCode = '',
  part2Code = '',
  part2StarterCode = '',
}) {
  const p1 = typeof part1Code === 'string' ? part1Code : '';
  const p2 = typeof part2Code === 'string' ? part2Code : '';

  if (p1.trim().length < PART1_MIN_DELTA) {
    return {
      isValid: false,
      part: 'part1',
      error: PART1_UNMODIFIED_ERROR,
      part1Delta: 0,
      part2Delta: computeSolutionDelta(p2, part2StarterCode),
    };
  }
  if (p1.length > SOLUTION_MAX_LENGTH) {
    return {
      isValid: false,
      part: 'part1',
      error: `تجاوز كود الجزء الأول الحد الأقصى المسموح به (${SOLUTION_MAX_LENGTH} حرف).`,
    };
  }
  const part1Delta = computeSolutionDelta(p1, part1BuggyCode);
  if (typeof part1BuggyCode === 'string' && part1BuggyCode.trim().length > 0 && part1Delta < PART1_MIN_DELTA) {
    return {
      isValid: false,
      part: 'part1',
      error: PART1_UNMODIFIED_ERROR,
      part1Delta,
      part2Delta: computeSolutionDelta(p2, part2StarterCode),
    };
  }

  if (p2.trim().length < SOLUTION_MIN_LENGTH) {
    return {
      isValid: false,
      part: 'part2',
      error: PART2_UNMODIFIED_ERROR,
      part1Delta,
      part2Delta: 0,
    };
  }
  if (p2.length > SOLUTION_MAX_LENGTH) {
    return {
      isValid: false,
      part: 'part2',
      error: `تجاوز كود الجزء الثاني الحد الأقصى المسموح به (${SOLUTION_MAX_LENGTH} حرف).`,
    };
  }
  const part2Delta = computeSolutionDelta(p2, part2StarterCode);
  if (typeof part2StarterCode === 'string' && part2StarterCode.trim().length > 0 && part2Delta < PART2_MIN_DELTA) {
    return {
      isValid: false,
      part: 'part2',
      error: PART2_UNMODIFIED_ERROR,
      part1Delta,
      part2Delta,
    };
  }

  return { isValid: true, part1Delta, part2Delta };
}

/**
 * v2.0 Dynamic Competency Rotation:
 * Selects `count` untested competencies from `competencyPool` avoiding `previousTags`.
 * If exhausted, deterministically recycles the oldest tested competencies.
 */
export function selectNextCompetencies(competencyPool = [], previousTags = [], count = 2, seed = '') {
  const pool = Array.isArray(competencyPool) ? competencyPool.filter((c) => c && c.tag) : [];
  if (pool.length === 0) return [];

  const normalizedHistory = (previousTags || []).map((t) => String(t || '').toLowerCase().trim()).filter(Boolean);
  const testedSet = new Set(normalizedHistory);

  const untested = pool.filter((c) => !testedSet.has(String(c.tag).toLowerCase().trim()));
  const selected = [];

  if (untested.length > 0) {
    const startIdx = computeSeedIndex(seed || `comp_${normalizedHistory.length}`, untested.length);
    for (let i = 0; i < untested.length && selected.length < count; i++) {
      selected.push(untested[(startIdx + i) % untested.length]);
    }
  }

  if (selected.length < count) {
    // Recycle oldest-tested competencies first (earliest last-seen index in normalizedHistory)
    const selectedTags = new Set(selected.map((c) => c.tag));
    const remaining = pool
      .filter((c) => !selectedTags.has(c.tag))
      .sort((a, b) => {
        const idxA = normalizedHistory.lastIndexOf(String(a.tag).toLowerCase().trim());
        const idxB = normalizedHistory.lastIndexOf(String(b.tag).toLowerCase().trim());
        return idxA - idxB;
      });
    for (const item of remaining) {
      if (selected.length >= count) break;
      selected.push(item);
    }
  }

  return selected;
}

/**
 * v2.0 Deterministic Server-Side MCQ Grading (Zero AI, Never Trusts Client).
 * Each correct answer yields 10% of the MCQ score (total 0..100, contributing 20% to Skill Score).
 */
export function gradeMcqAnswers(serverQuestions = [], submittedAnswers = []) {
  const questions = Array.isArray(serverQuestions) ? serverQuestions : [];
  const totalCount = questions.length;
  if (totalCount === 0) {
    return { correctCount: 0, totalCount: 0, mcqScore: 0, perQuestionResults: [] };
  }

  const answerById = new Map();
  for (const ans of submittedAnswers || []) {
    if (ans && typeof ans.question_id === 'string') {
      answerById.set(ans.question_id, ans);
    }
  }

  let correctCount = 0;
  const perQuestionResults = questions.map((q) => {
    const submitted = answerById.get(q.id);
    const selectedIndex =
      submitted && typeof submitted.selected_index === 'number' && Number.isInteger(submitted.selected_index)
        ? submitted.selected_index
        : null;
    const isCorrect = selectedIndex !== null && selectedIndex === q.correct_index;
    if (isCorrect) correctCount += 1;
    return {
      question_id: q.id,
      selected_index: selectedIndex,
      is_correct: isCorrect,
      time_spent_sec: Math.max(0, Math.min(MCQ_PER_QUESTION_SEC, Number(submitted?.time_spent_sec) || 0)),
    };
  });

  const mcqScore = clampScore(Math.round((correctCount / totalCount) * 100));
  return {
    correctCount,
    totalCount,
    mcqScore,
    perQuestionResults,
  };
}

/**
 * v2.0 Deterministic 4-Axis Weighted Skill Score Formula (Zero AI Arithmetic):
 * skill_score = round(mcq * 0.20 + debugging * 0.25 + implementation * 0.40 + defense * 0.15)
 */
export function computeWeightedSkillScore({
  mcqScore = 0,
  mcqCorrectCount = 0,
  mcqTotalCount = MCQ_QUESTION_COUNT,
  debuggingRaw = 0,
  implementationRaw = 0,
  defenseRaw = 0,
}) {
  const mcq = clampScore(mcqScore);
  const debugging = clampScore(debuggingRaw);
  const implementation = clampScore(implementationRaw);
  const defense = clampScore(defenseRaw);

  const skillScore = clampScore(
    Math.round(
      mcq * ASSESSMENT_V2_WEIGHTS.mcq +
        debugging * ASSESSMENT_V2_WEIGHTS.debugging +
        implementation * ASSESSMENT_V2_WEIGHTS.implementation +
        defense * ASSESSMENT_V2_WEIGHTS.defense
    )
  );

  return {
    skillScore,
    scoresBreakdown: {
      mcq: {
        raw: mcq,
        weight: 20,
        weighted: Number((mcq * ASSESSMENT_V2_WEIGHTS.mcq).toFixed(1)),
        correct_count: Math.max(0, Math.min(mcqTotalCount, Number(mcqCorrectCount) || 0)),
        total_count: mcqTotalCount,
      },
      debugging: {
        raw: debugging,
        weight: 25,
        weighted: Number((debugging * ASSESSMENT_V2_WEIGHTS.debugging).toFixed(1)),
      },
      implementation: {
        raw: implementation,
        weight: 40,
        weighted: Number((implementation * ASSESSMENT_V2_WEIGHTS.implementation).toFixed(1)),
      },
      defense: {
        raw: defense,
        weight: 15,
        weighted: Number((defense * ASSESSMENT_V2_WEIGHTS.defense).toFixed(1)),
      },
    },
  };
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
    (t) =>
      (t.specialization_id === specializationId || t.stack_id === specializationId) &&
      t.is_fallback !== false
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
 * Supports v1 specializationId AND v2 hierarchical trackId / stackId filters.
 */
export function filterAndSortQualifiedCandidates(
  attempts,
  candidates,
  specializations,
  filters = { specializationId: 'all', trackId: '', stackId: '', minScore: PASS_SCORE_THRESHOLD, searchQuery: '' }
) {
  const candidateMap = new Map((candidates || []).map((c) => [c.id, c]));
  const specMap = new Map((specializations || []).map((s) => [s.id, s]));
  const query = (filters.searchQuery || '').trim().toLowerCase();
  const effectiveMinScore = Math.max(PASS_SCORE_THRESHOLD, Number(filters.minScore) || PASS_SCORE_THRESHOLD);

  const bestPassedByPair = new Map();
  for (const attempt of attempts || []) {
    if (attempt.status !== 'passed' || attempt.skill_score < PASS_SCORE_THRESHOLD) continue;
    const ownerId = attempt.user_id ?? attempt.candidate_id;
    const domainKey = attempt.stack_id || attempt.specialization_id;
    const pairKey = `${ownerId}::${domainKey}`;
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

    if (filters.trackId && filters.trackId !== 'all' && attempt.track_id !== filters.trackId) {
      continue;
    }

    if (filters.stackId && filters.stackId !== 'all' && attempt.stack_id !== filters.stackId) {
      continue;
    }

    if (attempt.skill_score < effectiveMinScore) continue;

    const taskTitle = attempt.task_title ?? attempt.task_payload?.title ?? '';
    if (query) {
      const searchable = `${candidate.name ?? candidate.full_name ?? ''} ${candidate.major ?? candidate.university_major ?? ''} ${candidate.city ?? ''} ${taskTitle} ${attempt.stack_id ?? ''}`.toLowerCase();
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
