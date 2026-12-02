import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_SUBMIT_DEFENSE_TEXT,
  PASS_SCORE_THRESHOLD,
  calculateIntegrityLevel,
  calculateLockedUntil,
  clampScore,
  computeElapsedSeconds,
  determinePassStatus,
  filterAndSortQualifiedCandidates,
  getRetakeLockStatus,
  normalizeRemedialDays,
  pickNonRepeatingFallbackTask,
  validateDefenseAnswer,
  validateSolutionSubmission,
  validateSpecializationForm,
} from '../src/rulesEngine.js';

test('pass threshold strictly enforces >= 70 boundary and score clamping', () => {
  assert.equal(PASS_SCORE_THRESHOLD, 70);
  assert.equal(clampScore(-10), 0);
  assert.equal(clampScore(135), 100);
  assert.equal(clampScore(Number.NaN), 0);
  assert.equal(determinePassStatus(69), 'failed');
  assert.equal(determinePassStatus(69.4), 'failed');
  assert.equal(determinePassStatus(70), 'passed');
  assert.equal(determinePassStatus(94), 'passed');
});

test('integrity level calculation follows exact deterministic rules', () => {
  assert.equal(calculateIntegrityLevel(0, 0), 'عالية');
  assert.equal(calculateIntegrityLevel(1, 0), 'متوسطة');
  assert.equal(calculateIntegrityLevel(2, 2), 'متوسطة');
  assert.equal(calculateIntegrityLevel(3, 0), 'تتطلب مراجعة');
  assert.equal(calculateIntegrityLevel(0, 3), 'تتطلب مراجعة');
});

test('solution validation enforces 20..5000 trimmed character bounds', () => {
  assert.equal(validateSolutionSubmission('').isValid, false);
  assert.equal(validateSolutionSubmission('   short   ').isValid, false);
  assert.equal(validateSolutionSubmission('a'.repeat(5001)).isValid, false);

  const ok = validateSolutionSubmission('function sum(items) { return items.reduce((a, b) => a + b, 0); }');
  assert.equal(ok.isValid, true);
});

test('defense answer validation requires >= 5 chars on manual submit and falls back on auto-submit', () => {
  assert.equal(validateDefenseAnswer('   ', false).isValid, false);
  assert.equal(validateDefenseAnswer('نعم', false).isValid, false);

  const auto = validateDefenseAnswer('   ', true);
  assert.equal(auto.isValid, true);
  assert.equal(auto.normalizedAnswer, AUTO_SUBMIT_DEFENSE_TEXT);

  const manual = validateDefenseAnswer('استخدمت Map لضمان تعقيد زمني O(n) ومنع التكرار.', false);
  assert.equal(manual.isValid, true);
});

test('remedial lock enforces 3..14 days for failed attempts and null for passed', () => {
  const now = Date.parse('2026-11-27T10:00:00.000Z');
  assert.equal(normalizeRemedialDays('passed', 7), 0);
  assert.equal(normalizeRemedialDays('failed', 1), 3);
  assert.equal(normalizeRemedialDays('failed', 99), 14);
  assert.equal(calculateLockedUntil('passed', 5, now), null);

  const lockedUntil = calculateLockedUntil('failed', 5, now);
  assert.equal(lockedUntil, '2026-12-02T10:00:00.000Z');

  const attempts = [
    {
      id: 'att-1',
      user_id: 'u-1',
      specialization_id: 'frontend',
      status: 'failed',
      skill_score: 54,
      locked_until: lockedUntil,
      created_at: '2026-11-27T09:59:00.000Z',
    },
  ];

  const activeLock = getRetakeLockStatus(attempts, 'u-1', 'frontend', now + 60_000);
  assert.equal(activeLock.isLocked, true);
  assert.equal(activeLock.countdown.days, 4);

  const expiredLock = getRetakeLockStatus(attempts, 'u-1', 'frontend', now + 6 * 86_400_000);
  assert.equal(expiredLock.isLocked, false);
});

test('fallback task picker avoids previously attempted topic_tags', () => {
  const bank = [
    { id: 't1', specialization_id: 'frontend', topic_tag: 'cart_pricing_dedup', is_fallback: true },
    { id: 't2', specialization_id: 'frontend', topic_tag: 'api_rate_limiter_window', is_fallback: true },
    { id: 't3', specialization_id: 'frontend', topic_tag: 'async_retry_batch_queue', is_fallback: true },
  ];

  const picked = pickNonRepeatingFallbackTask(bank, 'frontend', [
    'cart_pricing_dedup',
    'api_rate_limiter_window',
  ]);
  assert.equal(picked?.topic_tag, 'async_retry_batch_queue');
});

test('candidate filtering excludes failed attempts, deduplicates best score, and sorts descending', () => {
  const specs = [{ id: 'frontend', name_ar: 'تطوير الواجهات' }];
  const candidates = [
    { id: 'u1', name: 'سارة', major: 'علوم حاسب', city: 'جدة' },
    { id: 'u2', name: 'معين', major: 'تقنية معلومات', city: 'صنعاء' },
    { id: 'u3', name: 'طارق', major: 'نظم معلومات', city: 'الدمام' },
  ];
  const attempts = [
    { id: 'a1', user_id: 'u1', specialization_id: 'frontend', status: 'passed', skill_score: 75, created_at: '2026-11-25T10:00:00Z' },
    { id: 'a2', user_id: 'u1', specialization_id: 'frontend', status: 'passed', skill_score: 92, created_at: '2026-11-26T10:00:00Z' },
    { id: 'a3', user_id: 'u2', specialization_id: 'frontend', status: 'passed', skill_score: 86, created_at: '2026-11-26T12:00:00Z' },
    { id: 'a4', user_id: 'u3', specialization_id: 'frontend', status: 'failed', skill_score: 54, created_at: '2026-11-26T12:00:00Z' },
  ];

  const rows = filterAndSortQualifiedCandidates(attempts, candidates, specs, {
    specializationId: 'all',
    minScore: 70,
    searchQuery: '',
  });

  assert.deepEqual(
    rows.map((r) => [r.candidate.name, r.attempt.skill_score]),
    [
      ['سارة', 92],
      ['معين', 86],
    ]
  );
});

test('computeElapsedSeconds and specialization form validation work deterministically', () => {
  const start = '2026-11-27T10:00:00.000Z';
  assert.equal(computeElapsedSeconds(start, Date.parse('2026-11-27T10:00:42.000Z')), 42);
  assert.equal(computeElapsedSeconds(null), 0);

  const bad = validateSpecializationForm({
    name_ar: 'أ',
    name_en: '',
    description: 'قصير',
    system_prompt: 'قصير',
    rubric_criteria: 'قصير',
    task_format: 'invalid',
  });
  assert.equal(bad.isValid, false);
  assert.ok(bad.errors.name_ar);
  assert.ok(bad.errors.task_format);
});

test('ISS-03: solution validation rejects unmodified or trivially edited starter_code (<20 actual chars)', () => {
  const starter =
    '// اكتب دالة التحقق من النموذج\nfunction validateSignupForm(fields) {\n  return { isValid: false, errors: {} };\n}';

  // Identical to starter code
  const same = validateSolutionSubmission(starter, starter);
  assert.equal(same.isValid, false);
  assert.equal(
    same.error,
    'لم تقم بتعديل الكود الابتدائي بعد؛ أضف حلك العملي أولاً (20 حرفاً إضافية على الأقل)'
  );

  // Only extra spaces/newlines added
  const whitespaceOnly = validateSolutionSubmission(`   \n\n${starter}   \n\n   `, starter);
  assert.equal(whitespaceOnly.isValid, false);
  assert.equal(
    whitespaceOnly.error,
    'لم تقم بتعديل الكود الابتدائي بعد؛ أضف حلك العملي أولاً (20 حرفاً إضافية على الأقل)'
  );

  // Small edit (< 20 actual chars)
  const tinyEdit = validateSolutionSubmission(`${starter}\n// test 123`, starter);
  assert.equal(tinyEdit.isValid, false);

  // Real solution (>= 20 actual added/modified chars)
  const realSolution = `${starter}\nfunction isEmailValid(email) { return /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email); }`;
  const valid = validateSolutionSubmission(realSolution, starter);
  assert.equal(valid.isValid, true);
});

test('ISS-05: fallback task picker diversifies initial tasks across distinct user seeds', () => {
  const bank = [
    { id: 't1', specialization_id: 'frontend', topic_tag: 'accessible_form_validator', is_fallback: true },
    { id: 't2', specialization_id: 'frontend', topic_tag: 'kanban_state_reducer', is_fallback: true },
    { id: 't3', specialization_id: 'frontend', topic_tag: 'sortable_paginated_table_engine', is_fallback: true },
    { id: 't4', specialization_id: 'frontend', topic_tag: 'multi_criteria_catalog_filter', is_fallback: true },
  ];

  const pickedTags = new Set();
  for (let i = 0; i < 20; i++) {
    const picked = pickNonRepeatingFallbackTask(bank, 'frontend', [], { seed: `user-${i}:frontend:0` });
    assert.ok(picked);
    pickedTags.add(picked.topic_tag);
  }
  assert.ok(pickedTags.size >= 3, `Expected diverse first tasks, got ${[...pickedTags].join(', ')}`);
});

