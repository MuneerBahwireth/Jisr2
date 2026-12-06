import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bug,
  CheckCheck,
  CheckCircle2,
  CheckSquare,
  Clock,
  Code2,
  EyeOff,
  LoaderCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import { apiPatch, apiPost } from '../api/client.js';
import { useApp } from '../context/AuthContext.jsx';
import { CodeDefenseModal } from '../components/CodeDefenseModal.jsx';
import { Button, Empty } from '../components/UI.jsx';
import { checkBeforeInput, checkBurstInsertion } from '../utils/antiPaste.js';
import {
  LANGUAGE_MODE_FILENAMES,
  PART1_MIN_DELTA,
  PART1_UNMODIFIED_ERROR,
  PART2_MIN_DELTA,
  PART2_UNMODIFIED_ERROR,
  SOLUTION_MIN_DELTA,
  TASK_FORMAT_FILENAMES,
  UNMODIFIED_STARTER_ERROR,
  calculateIntegrityLevel,
  computeSolutionDelta,
  getIntegrityBadgeClass,
  specializationName,
  stackName,
} from '../utils/helpers.js';

const ASSESSMENT_DURATION_SEC = 30 * 60;
const SOLUTION_MIN_LENGTH = 20;
const SOLUTION_MAX_LENGTH = 5000;
const DEFENSE_DURATION_SEC = 60;
const MCQ_PER_QUESTION_SEC = 30;

/**
 * Protected Assessment Workspace (v2.0 4-Stage Flow + Legacy v1 Compatibility):
 * - Phase A (v2): 10-Question Rapid Practical MCQ Gateway (30s strict timer per question, no back button, anti-copy)
 * - Phase B (v2): Tabbed Split-View Workspace — Part 1 (Debugging 25%) + Part 2 (Feature Implementation 40%)
 * - Phase C (v2 & v1): Locked 60-Second Code Defense Modal (15%) -> Deterministic Server Weighted Evaluation
 */
export function PracticalAssessment() {
  const {
    activeAttempt,
    setActiveAttempt,
    setActiveResult,
    stacks,
    specializations,
    user,
    go,
    notify,
    refreshMe,
  } = useApp();

  const attempt = activeAttempt;
  const isV2 = Boolean(attempt?.is_v2_multipart || attempt?.stack_id);

  const stack = useMemo(
    () => stacks.find((s) => s.id === attempt?.stack_id),
    [stacks, attempt?.stack_id]
  );
  const spec = useMemo(
    () => specializations.find((s) => s.id === attempt?.specialization_id),
    [specializations, attempt?.specialization_id]
  );

  // Shared telemetry state
  const [pasteAttempts, setPasteAttempts] = useState(() => attempt?.paste_attempts_blocked || 0);
  const [tabSwitches, setTabSwitches] = useState(() => attempt?.tab_switches_count || 0);
  const [saveState, setSaveState] = useState('saved');
  const [validationError, setValidationError] = useState('');

  // Phase A (MCQ Gateway) state
  const mcqQuestions = useMemo(() => attempt?.mcq_questions || [], [attempt?.mcq_questions]);
  const [mcqIndex, setMcqIndex] = useState(0);
  const [mcqSelected, setMcqSelected] = useState(null);
  const [mcqSecondsLeft, setMcqSecondsLeft] = useState(MCQ_PER_QUESTION_SEC);
  const [mcqAnswers, setMcqAnswers] = useState([]);
  const [submittingMcq, setSubmittingMcq] = useState(false);
  const mcqAdvancingRef = useRef(false);

  // Phase B (v2 Multi-Part) state
  const [activeTab, setActiveTab] = useState('part1'); // 'part1' | 'part2'
  const [part1Code, setPart1Code] = useState(
    () => attempt?.part1_submitted_code || attempt?.part1_task_payload?.buggy_code || ''
  );
  const [part1Explanation, setPart1Explanation] = useState(() => attempt?.part1_explanation || '');
  const [part2Code, setPart2Code] = useState(
    () => attempt?.part2_submitted_code || attempt?.part2_task_payload?.starter_code || ''
  );

  // Legacy v1 single-part state
  const [solution, setSolution] = useState(
    () => attempt?.submitted_solution || attempt?.task_payload?.starter_code || ''
  );

  const editorRef = useRef(null);
  const explanationRef = useRef(null);
  const composingRef = useRef(false);
  const firstMountRef = useRef(true);
  const defenseTriggeredRef = useRef(Boolean(attempt?.status === 'awaiting_defense'));

  const computeRemainingAssessmentSec = useCallback(() => {
    const startRef = isV2 ? attempt?.mcq_completed_at || attempt?.started_at : attempt?.started_at;
    if (!startRef) return ASSESSMENT_DURATION_SEC;
    const elapsed = Math.floor((Date.now() - new Date(startRef).getTime()) / 1000);
    return Math.max(0, ASSESSMENT_DURATION_SEC - Math.max(0, elapsed));
  }, [attempt?.mcq_completed_at, attempt?.started_at, isV2]);

  const [secondsLeft, setSecondsLeft] = useState(computeRemainingAssessmentSec);

  const buildInitialDefenseState = useCallback((att) => {
    if (att?.status === 'awaiting_defense' && att?.defense_question) {
      const hasSavedAnswer = Boolean(att.defense_answer);
      const elapsed = att.defense_started_at
        ? Math.floor((Date.now() - new Date(att.defense_started_at).getTime()) / 1000)
        : 0;
      return {
        open: true,
        isLoadingQuestion: false,
        isEvaluating: false,
        question: att.defense_question,
        targetedHint: att.targeted_logic_hint || '',
        targetedPart: att.targeted_part_for_defense || null,
        usedFallbackQuestion: false,
        initialRemainingSec: hasSavedAnswer ? 0 : Math.max(1, DEFENSE_DURATION_SEC - Math.max(0, elapsed)),
        initialAnswer: att.defense_answer || '',
        lastSubmission: hasSavedAnswer
          ? { defenseAnswer: att.defense_answer, wasAutoSubmitted: false }
          : null,
        evaluationError: hasSavedAnswer
          ? 'تم حفظ إجابتك مسبقاً ولم يكتمل التقييم بعد. اضغط «إعادة محاولة التقييم» لإصدار النتيجة.'
          : null,
      };
    }
    return null;
  }, []);

  const [defenseState, setDefenseState] = useState(() => buildInitialDefenseState(attempt));

  const solutionRef = useRef(solution);
  const part1Ref = useRef(part1Code);
  const part1ExpRef = useRef(part1Explanation);
  const part2Ref = useRef(part2Code);
  const pasteRef = useRef(pasteAttempts);
  const tabRef = useRef(tabSwitches);
  const mcqSelectedRef = useRef(mcqSelected);
  const mcqSecondsRef = useRef(mcqSecondsLeft);
  const mcqAnswersRef = useRef(mcqAnswers);

  useEffect(() => {
    solutionRef.current = solution;
  }, [solution]);
  useEffect(() => {
    part1Ref.current = part1Code;
  }, [part1Code]);
  useEffect(() => {
    part1ExpRef.current = part1Explanation;
  }, [part1Explanation]);
  useEffect(() => {
    part2Ref.current = part2Code;
  }, [part2Code]);
  useEffect(() => {
    pasteRef.current = pasteAttempts;
  }, [pasteAttempts]);
  useEffect(() => {
    tabRef.current = tabSwitches;
  }, [tabSwitches]);
  useEffect(() => {
    mcqSelectedRef.current = mcqSelected;
  }, [mcqSelected]);
  useEffect(() => {
    mcqSecondsRef.current = mcqSecondsLeft;
  }, [mcqSecondsLeft]);
  useEffect(() => {
    mcqAnswersRef.current = mcqAnswers;
  }, [mcqAnswers]);

  const recordBlockedPaste = useCallback(
    (sourceLabel = 'paste') => {
      setPasteAttempts((prev) => {
        const next = prev + 1;
        const msg =
          sourceLabel === 'burst'
            ? `تم رصد وإلغاء إدخال نص مجمّع من الحافظة/لوحة المفاتيح (محاولة #${next}). اكتب حلك يدوياً.`
            : `تم منع اللصق (Anti-Paste) — محاولة رقم ${next}. اكتب حلك بنفسك.`;
        notify(msg, 'warning');
        return next;
      });
    },
    [notify]
  );

  // Sync local editor state when attempt ID changes
  useEffect(() => {
    if (!attempt) return;
    setSolution(attempt.submitted_solution || attempt.task_payload?.starter_code || '');
    setPart1Code(attempt.part1_submitted_code || attempt.part1_task_payload?.buggy_code || '');
    setPart1Explanation(attempt.part1_explanation || '');
    setPart2Code(attempt.part2_submitted_code || attempt.part2_task_payload?.starter_code || '');
    setPasteAttempts(attempt.paste_attempts_blocked || 0);
    setTabSwitches(attempt.tab_switches_count || 0);
    setMcqIndex(0);
    setMcqSelected(null);
    setMcqSecondsLeft(MCQ_PER_QUESTION_SEC);
    setMcqAnswers([]);
    setSubmittingMcq(false);
    mcqAdvancingRef.current = false;
    setActiveTab('part1');
    setValidationError('');
    setSecondsLeft(computeRemainingAssessmentSec());
    firstMountRef.current = true;
    defenseTriggeredRef.current = attempt.status === 'awaiting_defense';
    setDefenseState(buildInitialDefenseState(attempt));
  }, [attempt?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Populate Part 1 & Part 2 starter/buggy code once MCQ finishes and practical tasks arrive
  useEffect(() => {
    if (!attempt || !isV2 || attempt.status !== 'in_progress') return;
    setPart1Code((prev) => prev || attempt.part1_submitted_code || attempt.part1_task_payload?.buggy_code || '');
    setPart2Code((prev) => prev || attempt.part2_submitted_code || attempt.part2_task_payload?.starter_code || '');
    setSecondsLeft(computeRemainingAssessmentSec());
  }, [attempt?.status, attempt?.part1_task_payload, attempt?.part2_task_payload, isV2, computeRemainingAssessmentSec]);

  // Native beforeinput guard on active code editor & explanation textarea
  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return;
    const targets = [editorRef.current, explanationRef.current].filter(Boolean);
    if (!targets.length) return;

    const handleBeforeInput = (e) => {
      const check = checkBeforeInput(e, { isComposing: composingRef.current });
      if (check.blocked) {
        e.preventDefault();
        recordBlockedPaste(check.reason);
      }
    };

    targets.forEach((el) => el.addEventListener('beforeinput', handleBeforeInput));
    return () => targets.forEach((el) => el.removeEventListener('beforeinput', handleBeforeInput));
  }, [attempt?.id, attempt?.status, activeTab, recordBlockedPaste]);

  // Track tab switches across BOTH Phase A (MCQ) and Phase B (Practical Workspace)
  useEffect(() => {
    if (!attempt || (attempt.status !== 'mcq_in_progress' && attempt.status !== 'in_progress')) return;

    const handleVisibility = () => {
      if (document.hidden) {
        setTabSwitches((prev) => {
          const next = prev + 1;
          notify(`تم رصد مغادرة تبويب الاختبار رقم ${next} وتسجيلها في مؤشر الموثوقية.`, 'warning');
          return next;
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [attempt?.id, attempt?.status, notify]);

  // Submit completed MCQ answers to backend
  const finalizeMcqStage = useCallback(
    async (finalAnswers) => {
      if (!attempt || submittingMcq) return;
      setSubmittingMcq(true);
      setValidationError('');
      try {
        const res = await apiPost(`/assessment/${attempt.id}/mcq-submit`, {
          answers: finalAnswers,
          tabSwitchesCount: tabRef.current,
          pasteAttemptsBlocked: pasteRef.current,
        });
        setActiveAttempt(res.attempt);
        setPart1Code(res.attempt.part1_submitted_code || res.attempt.part1_task_payload?.buggy_code || '');
        setPart2Code(res.attempt.part2_submitted_code || res.attempt.part2_task_payload?.starter_code || '');
        setPart1Explanation(res.attempt.part1_explanation || '');
        setActiveTab('part1');
        setSecondsLeft(ASSESSMENT_DURATION_SEC);
        firstMountRef.current = true;
        await refreshMe();
        notify(
          `أجبت على ${res.mcq_correct_count}/${res.mcq_total} إجابات صحيحة (${res.mcq_score}%) — انتقل الآن للمحرر العملي.`
        );
      } catch (err) {
        setValidationError(err.message);
        notify(err.message, 'error');
        mcqAdvancingRef.current = false;
      } finally {
        setSubmittingMcq(false);
      }
    },
    [attempt, submittingMcq, setActiveAttempt, refreshMe, notify]
  );

  // Advance MCQ question (on user submit OR 30s timeout)
  const advanceMcqQuestion = useCallback(
    (timedOut = false) => {
      if (mcqAdvancingRef.current || submittingMcq) return;
      const currentQ = mcqQuestions[mcqIndex];
      if (!currentQ) return;

      mcqAdvancingRef.current = true;
      const chosenIndex = timedOut
        ? mcqSelectedRef.current !== null
          ? mcqSelectedRef.current
          : null
        : mcqSelectedRef.current;

      const timeSpent = Math.min(
        MCQ_PER_QUESTION_SEC,
        Math.max(1, MCQ_PER_QUESTION_SEC - mcqSecondsRef.current)
      );

      const nextAnswers = [
        ...mcqAnswersRef.current,
        {
          question_id: currentQ.id,
          selected_index: chosenIndex,
          time_spent_sec: timeSpent,
        },
      ];
      setMcqAnswers(nextAnswers);

      if (mcqIndex + 1 >= mcqQuestions.length) {
        void finalizeMcqStage(nextAnswers);
      } else {
        setMcqIndex((prev) => prev + 1);
        setMcqSelected(null);
        setMcqSecondsLeft(MCQ_PER_QUESTION_SEC);
        window.setTimeout(() => {
          mcqAdvancingRef.current = false;
        }, 50);
      }
    },
    [mcqIndex, mcqQuestions, submittingMcq, finalizeMcqStage]
  );

  // Strict 30-second countdown timer per MCQ question
  useEffect(() => {
    if (!attempt || attempt.status !== 'mcq_in_progress' || submittingMcq || !mcqQuestions.length) return;

    const timer = window.setInterval(() => {
      setMcqSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          advanceMcqQuestion(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [attempt?.id, attempt?.status, mcqIndex, submittingMcq, mcqQuestions.length, advanceMcqQuestion]);

  // Debounced auto-save to PATCH /api/attempts/:id/draft
  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress' || defenseState?.open) return;
    if (firstMountRef.current) {
      firstMountRef.current = false;
      return;
    }

    const timer = window.setTimeout(async () => {
      setSaveState('saving');
      try {
        const draftBody = isV2
          ? {
              part1_submitted_code: part1Code,
              part1_explanation: part1Explanation,
              part2_submitted_code: part2Code,
              pasteAttemptsBlocked: pasteAttempts,
              tabSwitchesCount: tabSwitches,
            }
          : {
              submittedSolution: solution,
              pasteAttemptsBlocked: pasteAttempts,
              tabSwitchesCount: tabSwitches,
            };
        await apiPatch(`/attempts/${attempt.id}/draft`, draftBody);
        setSaveState('saved');
      } catch {
        setSaveState('failed');
      }
    }, 650);

    return () => window.clearTimeout(timer);
  }, [
    attempt,
    isV2,
    solution,
    part1Code,
    part1Explanation,
    part2Code,
    pasteAttempts,
    tabSwitches,
    defenseState?.open,
  ]);

  // Trigger defense question flow (v2 multi-part OR legacy v1)
  const triggerDefenseFlow = useCallback(
    async (payload) => {
      if (!attempt || defenseTriggeredRef.current) return;
      defenseTriggeredRef.current = true;
      setValidationError('');

      setDefenseState({
        open: true,
        isLoadingQuestion: true,
        isEvaluating: false,
        question: null,
        targetedHint: '',
        targetedPart: null,
        usedFallbackQuestion: false,
        initialRemainingSec: DEFENSE_DURATION_SEC,
        initialAnswer: '',
        lastSubmission: null,
        evaluationError: null,
      });

      try {
        const res = isV2
          ? await apiPost('/assessment/defense', {
              attempt_id: attempt.id,
              part1_submitted_code: payload.part1_submitted_code,
              part1_explanation: payload.part1_explanation,
              part2_submitted_code: payload.part2_submitted_code,
              pasteAttemptsBlocked: pasteRef.current,
              tabSwitchesCount: tabRef.current,
            })
          : await apiPost(`/attempts/${attempt.id}/defense-question`, {
              submittedSolution: payload.submittedSolution,
              pasteAttemptsBlocked: pasteRef.current,
              tabSwitchesCount: tabRef.current,
            });

        setActiveAttempt(res.attempt);
        setDefenseState({
          open: true,
          isLoadingQuestion: false,
          isEvaluating: false,
          question: res.attempt.defense_question,
          targetedHint: res.attempt.targeted_logic_hint || '',
          targetedPart: res.attempt.targeted_part_for_defense || null,
          usedFallbackQuestion: Boolean(res.usedFallback),
          initialRemainingSec: DEFENSE_DURATION_SEC,
          initialAnswer: '',
          lastSubmission: null,
          evaluationError: null,
        });
      } catch (err) {
        defenseTriggeredRef.current = false;
        setDefenseState(null);
        setValidationError(err.message);
        notify(err.message, 'error');
      }
    },
    [attempt, isV2, setActiveAttempt, notify]
  );

  // Server-synced 30-minute countdown during practical stage
  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress' || defenseState?.open) return;

    const timer = window.setInterval(() => {
      const remaining = computeRemainingAssessmentSec();
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(timer);
        if (isV2) {
          const p1 = part1Ref.current || '';
          const p2 = part2Ref.current || '';
          void triggerDefenseFlow({
            part1_submitted_code: `${p1}\n// [انتهى وقت الاختبار التلقائي]`,
            part1_explanation: part1ExpRef.current || 'انتهى وقت الاختبار التلقائي.',
            part2_submitted_code: `${p2}\n// [انتهى وقت الاختبار التلقائي - الجزء الثاني]`,
          });
        } else {
          const currentSol = solutionRef.current;
          const safeSol =
            currentSol.trim().length >= SOLUTION_MIN_LENGTH
              ? currentSol
              : `${currentSol}\n// [انتهى وقت الاختبار التلقائي]`;
          void triggerDefenseFlow({ submittedSolution: safeSol });
        }
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [attempt, isV2, defenseState?.open, computeRemainingAssessmentSec, triggerDefenseFlow]);

  if (!attempt) {
    return (
      <Empty
        icon={Terminal}
        title="لا توجد جلسة تقييم مفتوحة حالياً"
        description="اختر مسارك وتقنيتك الفعلية من صفحة تقييم الكفاءة العملية لبدء جلسة جديدة أو استئناف جلستك النشطة."
        action={
          <Button onClick={() => go('assessments')}>
            <ArrowRight size={16} />
            العودة لاختيار التقنية
          </Button>
        }
      />
    );
  }

  const integrityLevel = calculateIntegrityLevel(tabSwitches, pasteAttempts);
  const stackTitle = stackName(attempt.stack_id, stacks, attempt.specialization_id, specializations);
  const formattedTimer = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(
    secondsLeft % 60
  ).padStart(2, '0')}`;

  // =========================================================================
  // PHASE A (v2): 10-Question Practical MCQ Gateway
  // =========================================================================
  if (isV2 && attempt.status === 'mcq_in_progress') {
    const currentQ = mcqQuestions[mcqIndex];
    const totalQ = mcqQuestions.length || 10;
    const progressPct = Math.round(((mcqIndex + 1) / totalQ) * 100);
    const timerUrgent = mcqSecondsLeft <= 10;

    return (
      <div className="practical-shell mcq-shell">
        <div className="panel practical-topbar">
          <div className="practical-identity">
            <b>{user?.name}</b>
            <span className="sep">·</span>
            <span>{stackTitle}</span>
            <span className="sep">·</span>
            <span className="muted">المرحلة 1 من 4: الأسئلة التطبيقية السريعة (20%)</span>
          </div>

          <div className="practical-telemetry">
            <div
              className={`timer-pill mono tabular-nums ${timerUrgent ? 'urgent' : ''}`}
              aria-label={`الوقت المتبقي للسؤال ${mcqSecondsLeft} ثانية`}
            >
              <Clock size={15} />
              <span>00:{String(mcqSecondsLeft).padStart(2, '0')}</span>
            </div>

            <span className="telemetry-item tabular-nums" title="رصد مغادرة التبويب">
              <EyeOff size={15} />
              مغادرة التبويب: <strong>{tabSwitches}</strong>
            </span>

            <span className={`badge ${getIntegrityBadgeClass(integrityLevel)}`}>
              <ShieldCheck size={13} />
              الموثوقية: {integrityLevel}
            </span>
          </div>
        </div>

        <section
          className="panel mcq-card"
          onCopy={(e) => {
            e.preventDefault();
            notify('نسخ الأسئلة معطّل لحماية مصداقية الاختبار.', 'warning');
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {submittingMcq ? (
            <div className="loading-state" style={{ flexDirection: 'column', textAlign: 'center', padding: '48px 16px' }}>
              <LoaderCircle className="spin" size={30} />
              <div>
                <b style={{ display: 'block', color: '#384e37', marginBottom: 6 }}>
                  جارٍ تصحيح إجاباتك وتجهيز بيئة الاختبار العملي (التشخيص + البناء)...
                </b>
                <span className="muted">لحظات قليلة وتنتقل مباشرة إلى المحرر العملي لتقنية {stackTitle}.</span>
              </div>
            </div>
          ) : currentQ ? (
            <>
              <div className="mcq-progress-header">
                <div className="mcq-progress-meta">
                  <span className="eyebrow">
                    <Zap size={13} style={{ display: 'inline', verticalAlign: '-2px', marginLeft: 4 }} />
                    السؤال {mcqIndex + 1} من {totalQ}
                  </span>
                  <span className="muted">لا يمكن الرجوع للسؤال السابق · ينتقل تلقائياً عند 00:00</span>
                </div>
                <div className="mcq-progress-bar" aria-hidden="true">
                  <div style={{ width: `${progressPct}%` }} />
                </div>
              </div>

              <h2 className="mcq-question-text">{currentQ.question_text || currentQ.question_ar}</h2>

              {currentQ.code_snippet && (
                <pre className="mcq-code-snippet" dir="ltr">
                  <code>{currentQ.code_snippet}</code>
                </pre>
              )}

              <div className="mcq-options-grid" role="radiogroup" aria-label="خيارات الإجابة">
                {(currentQ.options || []).map((opt, idx) => {
                  const isChosen = mcqSelected === idx;
                  const letter = ['أ', 'ب', 'ج', 'د'][idx] || String(idx + 1);
                  return (
                    <button
                      key={idx}
                      type="button"
                      role="radio"
                      aria-checked={isChosen}
                      className={`mcq-option-btn ${isChosen ? 'selected' : ''}`}
                      onClick={() => setMcqSelected(idx)}
                    >
                      <span className="mcq-option-letter">{letter}</span>
                      <span className="mcq-option-text">{opt}</span>
                      {isChosen && <CheckCircle2 size={17} className="mcq-option-check" />}
                    </button>
                  );
                })}
              </div>

              {validationError && (
                <div role="alert" className="form-error" style={{ margin: 0 }}>
                  <AlertCircle size={17} />
                  {validationError}
                </div>
              )}

              <div className="mcq-footer">
                <span className="muted">
                  الوقت المتبقي لهذا السؤال:{' '}
                  <strong className={`mono tabular-nums ${timerUrgent ? 'text-orange' : ''}`}>
                    {mcqSecondsLeft} ثانية
                  </strong>
                </span>
                <Button
                  type="button"
                  disabled={mcqSelected === null}
                  onClick={() => advanceMcqQuestion(false)}
                >
                  {mcqIndex + 1 >= totalQ
                    ? 'إنهاء الأسئلة والانتقال للمحرر العملي'
                    : 'السؤال التالي'}
                  <ArrowLeft size={16} />
                </Button>
              </div>
            </>
          ) : (
            <Empty
              icon={Zap}
              title="تعذّر تحميل الأسئلة التطبيقية"
              description="أعد الدخول إلى الجلسة من صفحة التقييمات."
              action={<Button onClick={() => go('assessments')}>العودة للتقييمات</Button>}
            />
          )}
        </section>
      </div>
    );
  }

  // =========================================================================
  // PHASE B & C: Practical Workspace (v2 Tabbed Split-View OR Legacy v1)
  // =========================================================================
  const handleDefenseSubmit = async ({ defenseAnswer, wasAutoSubmitted }) => {
    setDefenseState((prev) =>
      prev
        ? {
            ...prev,
            isEvaluating: true,
            evaluationError: null,
            initialAnswer: defenseAnswer,
            lastSubmission: { defenseAnswer, wasAutoSubmitted },
          }
        : null
    );

    try {
      const res = isV2
        ? await apiPost('/assessment/evaluate', {
            attempt_id: attempt.id,
            defenseAnswer,
            wasAutoSubmitted,
          })
        : await apiPost(`/attempts/${attempt.id}/submit`, {
            defenseAnswer,
            wasAutoSubmitted,
          });
      setDefenseState(null);
      setActiveAttempt(null);
      setActiveResult(res.result);
      await refreshMe();
      notify(
        res.result.status === 'passed'
          ? `تهانينا! حققت درجة كفاءة ${res.result.skill_score}/100.`
          : `صدر تقييمك (${res.result.skill_score}/100) مع مسار علاجي مخصص.`
      );
      go('result');
    } catch (err) {
      const isRetryable = err.status === 503 || err.data?.retryable || !err.status;
      const errorMsg = isRetryable
        ? err.message ||
          'تعذر الاتصال بمحرك التقييم حالياً. إجابتك محفوظة ويمكنك إعادة محاولة التقييم دون فقدان عملك.'
        : err.message;

      setDefenseState((prev) =>
        prev
          ? {
              ...prev,
              isEvaluating: false,
              evaluationError: errorMsg,
            }
          : null
      );
      notify(errorMsg, 'error');
    }
  };

  const handleRetryEvaluation = () => {
    const payload = defenseState?.lastSubmission || {
      defenseAnswer: defenseState?.initialAnswer || '',
      wasAutoSubmitted: false,
    };
    void handleDefenseSubmit(payload);
  };

  const handleTabIndent = (value, setter) => (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = `${value.slice(0, start)}  ${value.slice(end)}`;
      setter(updated);
      window.requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  // --- V2 TABBED SPLIT-VIEW WORKSPACE ---
  if (isV2) {
    const part1Task = attempt.part1_task_payload || {};
    const part2Task = attempt.part2_task_payload || {};
    const part1Delta = computeSolutionDelta(part1Code, part1Task.buggy_code || '');
    const part2Delta = computeSolutionDelta(part2Code, part2Task.starter_code || '');
    const part1Ready = part1Delta >= PART1_MIN_DELTA;
    const part2Ready = part2Delta >= PART2_MIN_DELTA;

    const currentCode = activeTab === 'part1' ? part1Code : part2Code;
    const setCurrentCode = activeTab === 'part1' ? setPart1Code : setPart2Code;
    const currentLineCount = Math.max(16, currentCode.split('\n').length);
    const currentTrimmedLen = currentCode.trim().length;
    const filenames = LANGUAGE_MODE_FILENAMES[stack?.language_mode] || {
      part1: 'debug_fix.js',
      part2: 'feature.js',
    };

    const handleCodeChange = (e) => {
      const nextValue = e.target.value;
      const burst = checkBurstInsertion(currentCode, nextValue, { isComposing: composingRef.current });
      if (burst.blocked) {
        recordBlockedPaste('burst');
        return;
      }
      setCurrentCode(nextValue);
      if (validationError) setValidationError('');
    };

    const handleExplanationChange = (e) => {
      const nextValue = e.target.value;
      const burst = checkBurstInsertion(part1Explanation, nextValue, { isComposing: composingRef.current });
      if (burst.blocked) {
        recordBlockedPaste('burst');
        return;
      }
      setPart1Explanation(nextValue);
    };

    const handleV2Submit = () => {
      if (!part1Ready) {
        setActiveTab('part1');
        setValidationError(PART1_UNMODIFIED_ERROR);
        return;
      }
      if (!part2Ready) {
        setActiveTab('part2');
        setValidationError(PART2_UNMODIFIED_ERROR);
        return;
      }
      if (part1Code.length > SOLUTION_MAX_LENGTH || part2Code.length > SOLUTION_MAX_LENGTH) {
        setValidationError(`تجاوز الحل الحد الأقصى (${SOLUTION_MAX_LENGTH} حرف). يرجى اختصاره.`);
        return;
      }
      void triggerDefenseFlow({
        part1_submitted_code: part1Code,
        part1_explanation: part1Explanation.trim(),
        part2_submitted_code: part2Code,
      });
    };

    return (
      <div className="practical-shell">
        <div className="panel practical-topbar">
          <div className="practical-identity">
            <b>{user?.name}</b>
            <span className="sep">·</span>
            <span>{stackTitle}</span>
            {typeof attempt.mcq_correct_count === 'number' && (
              <>
                <span className="sep">·</span>
                <span className="badge success tabular-nums">
                  الأسئلة السريعة: {attempt.mcq_correct_count}/10
                </span>
              </>
            )}
          </div>

          <div className="practical-telemetry">
            <div
              className={`timer-pill mono tabular-nums ${secondsLeft <= 300 ? 'urgent' : ''}`}
              aria-label="الوقت المتبقي للاختبار"
            >
              <Clock size={15} />
              <span>{formattedTimer}</span>
            </div>

            <span className="telemetry-item tabular-nums" title="منع اللصق وحافظة لوحة المفاتيح مفعّل">
              <ShieldAlert size={15} />
              لصق مرفوض: <strong>{pasteAttempts}</strong>
            </span>

            <span className="telemetry-item tabular-nums" title="رصد مغادرة التبويب">
              <EyeOff size={15} />
              مغادرة التبويب: <strong>{tabSwitches}</strong>
            </span>

            <span className={`badge ${getIntegrityBadgeClass(integrityLevel)}`}>
              <ShieldCheck size={13} />
              الموثوقية: {integrityLevel}
            </span>
          </div>
        </div>

        {/* Tab Switcher between Part 1 (Debugging) and Part 2 (Feature Implementation) */}
        <div className="v2-part-tabs" role="tablist" aria-label="أجزاء الاختبار العملي">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'part1'}
            className={`v2-part-tab ${activeTab === 'part1' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('part1');
              setValidationError('');
            }}
          >
            <Bug size={16} />
            <span>الجزء الأول: التشخيص والإصلاح (25%)</span>
            {part1Ready ? (
              <span className="part-status-ready">تم التعديل ✓</span>
            ) : (
              <span className="part-status-pending">بانتظار الإصلاح</span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'part2'}
            className={`v2-part-tab ${activeTab === 'part2' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('part2');
              setValidationError('');
            }}
          >
            <Code2 size={16} />
            <span>الجزء الثاني: البناء العملي (40%)</span>
            {part2Ready ? (
              <span className="part-status-ready">تم التعديل ✓</span>
            ) : (
              <span className="part-status-pending">بانتظار البناء</span>
            )}
          </button>
        </div>

        <div className="practical-grid">
          <aside className="panel task-brief-panel">
            {activeTab === 'part1' ? (
              <div className="task-brief-head">
                <div className="task-brief-meta">
                  <span>التشخيص وإصلاح الأخطاء (25%)</span>
                  {part1Task.competency_tag && (
                    <span className="mono">#{part1Task.competency_tag}</span>
                  )}
                </div>
                <h2>{part1Task.title || 'تشخيص وإصلاح الكود المعطوب'}</h2>
                <p className="task-brief-desc">{part1Task.description}</p>

                {!!part1Task.hints?.length && (
                  <div className="task-requirements">
                    <h3>
                      <Bug size={16} />
                      أعراض الخلل المرصودة
                    </h3>
                    <ol>
                      {part1Task.hints.map((hint, idx) => (
                        <li key={idx}>
                          <span className="task-req-num mono">{String(idx + 1).padStart(2, '0')}</span>
                          <span>{hint}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            ) : (
              <div className="task-brief-head">
                <div className="task-brief-meta">
                  <span>البناء العملي (40%)</span>
                  {part2Task.competency_tag && (
                    <span className="mono">#{part2Task.competency_tag}</span>
                  )}
                </div>
                <h2>{part2Task.title || 'بناء الميزة العملية'}</h2>
                <p className="task-brief-desc">{part2Task.description}</p>

                {!!part2Task.requirements?.length && (
                  <div className="task-requirements">
                    <h3>
                      <CheckSquare size={16} />
                      المتطلبات الواجب تحقيقها
                    </h3>
                    <ol>
                      {part2Task.requirements.map((req, idx) => (
                        <li key={idx}>
                          <span className="task-req-num mono">{String(idx + 1).padStart(2, '0')}</span>
                          <span>{req}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            )}

            <div className="task-brief-footer">
              <span>النسخ واللصق وحافظة لوحة المفاتيح معطّلة لحماية مصداقية الدرجة</span>
              <button type="button" className="text-link" onClick={() => go('assessments')}>
                حفظ والعودة لاحقاً
              </button>
            </div>
          </aside>

          <section className="panel editor-panel">
            <div className="editor-header">
              <div className="editor-title">
                <Terminal size={16} />
                <span className="mono">{activeTab === 'part1' ? filenames.part1 : filenames.part2}</span>
                <span>· محرر محمي (Multi-Layer Anti-Paste)</span>
              </div>

              <div className="editor-status">
                <span className={saveState === 'failed' ? 'text-orange' : 'muted'}>
                  {saveState === 'saving' ? (
                    <>
                      <LoaderCircle size={13} className="spin" /> جارٍ الحفظ...
                    </>
                  ) : saveState === 'failed' ? (
                    <>
                      <AlertCircle size={13} /> تعذّر الحفظ التلقائي
                    </>
                  ) : (
                    <>
                      <CheckCheck size={14} /> حُفظت المسودة تلقائياً
                    </>
                  )}
                </span>

                <span className="mono tabular-nums" style={{ color: '#3d695b' }}>
                  {currentTrimmedLen} / {SOLUTION_MAX_LENGTH}
                </span>
              </div>
            </div>

            <div className="code-surface">
              <div className="code-gutter" aria-hidden="true">
                {Array.from({ length: currentLineCount }, (_, idx) => (
                  <div key={idx + 1}>{idx + 1}</div>
                ))}
              </div>

              <textarea
                ref={editorRef}
                id={`practical-code-editor-${activeTab}`}
                aria-label={activeTab === 'part1' ? 'محرر الجزء الأول للتشخيص والإصلاح' : 'محرر الجزء الثاني للبناء العملي'}
                className="code-textarea"
                value={currentCode}
                onCompositionStart={() => {
                  composingRef.current = true;
                }}
                onCompositionEnd={() => {
                  composingRef.current = false;
                }}
                onChange={handleCodeChange}
                onPaste={(e) => {
                  e.preventDefault();
                  recordBlockedPaste('paste');
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  recordBlockedPaste('drop');
                }}
                onKeyDown={handleTabIndent(currentCode, setCurrentCode)}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                placeholder="// اكتب حلك العملي هنا..."
              />
            </div>

            {activeTab === 'part1' && (
              <div className="part1-explanation-box">
                <label>
                  تبرير مقتضب للإصلاح (اذكر السبب الجذري للخلل وماذا عدّلت)
                  <textarea
                    ref={explanationRef}
                    rows={2}
                    maxLength={1000}
                    value={part1Explanation}
                    onCompositionStart={() => {
                      composingRef.current = true;
                    }}
                    onCompositionEnd={() => {
                      composingRef.current = false;
                    }}
                    onChange={handleExplanationChange}
                    onPaste={(e) => {
                      e.preventDefault();
                      recordBlockedPaste('paste');
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      recordBlockedPaste('drop');
                    }}
                    placeholder="مثال: كان هناك استعلام N+1 داخل الحلقة، وأصلحته عبر eager loading مع التحقق من الصلاحيات..."
                  />
                </label>
              </div>
            )}

            <div className="editor-footer">
              {validationError && (
                <div role="alert" className="form-error" style={{ margin: 0 }}>
                  <AlertCircle size={17} />
                  {validationError}
                </div>
              )}

              <div className="editor-footer-row">
                <span className="muted">
                  {activeTab === 'part1' && !part2Ready
                    ? 'بعد إصلاح الجزء الأول، انتقل لتبويب الجزء الثاني لإكمال البناء العملي.'
                    : 'عند التسليم سيظهر سؤال دفاع مباشر لمدة 60 ثانية حول كودك.'}
                </span>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {activeTab === 'part1' && (
                    <Button variant="secondary" type="button" onClick={() => setActiveTab('part2')}>
                      انتقل للجزء الثاني (البناء)
                      <ArrowLeft size={15} />
                    </Button>
                  )}
                  <Button type="button" onClick={handleV2Submit}>
                    <Send size={16} />
                    تسليم الجزأين والانتقال للدفاع الفوري
                  </Button>
                </div>
              </div>
            </div>
          </section>
        </div>

        {defenseState?.open && (
          <CodeDefenseModal
            isLoadingQuestion={defenseState.isLoadingQuestion}
            isEvaluating={defenseState.isEvaluating}
            question={defenseState.question}
            targetedHint={defenseState.targetedHint}
            targetedPart={defenseState.targetedPart}
            usedFallbackQuestion={defenseState.usedFallbackQuestion}
            initialRemainingSec={defenseState.initialRemainingSec}
            initialAnswer={defenseState.initialAnswer}
            evaluationError={defenseState.evaluationError}
            onPasteBlocked={(reason) => {
              setPasteAttempts((prev) => prev + 1);
              notify(
                reason === 'burst'
                  ? 'تم منع إدخال نص مجمّع من الحافظة في نافذة الدفاع. اكتب شرحك يدوياً.'
                  : 'اللصق معطّل في نافذة الدفاع. اشرح قرارك البرمجي بلغتك الخاصة.',
                'warning'
              );
            }}
            onSubmitDefense={handleDefenseSubmit}
            onRetryEvaluation={handleRetryEvaluation}
          />
        )}
      </div>
    );
  }

  // --- LEGACY V1 SINGLE-PART WORKSPACE (Preserved for existing v1 attempts) ---
  const task = attempt.task_payload || {};
  const lineCount = Math.max(16, solution.split('\n').length);
  const trimmedLen = solution.trim().length;

  const handleSolutionChange = (e) => {
    const nextValue = e.target.value;
    const burst = checkBurstInsertion(solution, nextValue, { isComposing: composingRef.current });
    if (burst.blocked) {
      recordBlockedPaste('burst');
      return;
    }
    setSolution(nextValue);
    if (validationError) setValidationError('');
  };

  const handleManualSubmit = () => {
    if (trimmedLen === 0) {
      setValidationError('لا يمكن تسليم حل فارغ. يرجى كتابة حلك العملي داخل المحرر أولاً.');
      return;
    }
    if (trimmedLen < SOLUTION_MIN_LENGTH) {
      setValidationError(
        `الحل قصير جداً (${trimmedLen} حرف). الحد الأدنى المسموح به هو ${SOLUTION_MIN_LENGTH} حرفاً على الأقل.`
      );
      return;
    }
    if (solution.length > SOLUTION_MAX_LENGTH) {
      setValidationError(`تجاوز الحل الحد الأقصى (${SOLUTION_MAX_LENGTH} حرف). يرجى اختصاره.`);
      return;
    }
    const starterCode = task.starter_code || '';
    if (starterCode.trim().length > 0 && computeSolutionDelta(solution, starterCode) < SOLUTION_MIN_DELTA) {
      setValidationError(UNMODIFIED_STARTER_ERROR);
      return;
    }
    void triggerDefenseFlow({ submittedSolution: solution });
  };

  return (
    <div className="practical-shell">
      <div className="panel practical-topbar">
        <div className="practical-identity">
          <b>{user?.name}</b>
          <span className="sep">·</span>
          <span>{specializationName(attempt.specialization_id, specializations)}</span>
          <span className="sep">·</span>
          <span className="mono" style={{ fontSize: 11, color: '#829972' }}>
            #{attempt.topic_tag}
          </span>
        </div>

        <div className="practical-telemetry">
          <div
            className={`timer-pill mono tabular-nums ${secondsLeft <= 300 ? 'urgent' : ''}`}
            aria-label="الوقت المتبقي للاختبار"
          >
            <Clock size={15} />
            <span>{formattedTimer}</span>
          </div>

          <span className="telemetry-item tabular-nums" title="منع اللصق وحافظة لوحة المفاتيح مفعّل">
            <ShieldAlert size={15} />
            لصق مرفوض: <strong>{pasteAttempts}</strong>
          </span>

          <span className="telemetry-item tabular-nums" title="رصد مغادرة التبويب">
            <EyeOff size={15} />
            مغادرة التبويب: <strong>{tabSwitches}</strong>
          </span>

          <span className={`badge ${getIntegrityBadgeClass(integrityLevel)}`}>
            <ShieldCheck size={13} />
            الموثوقية: {integrityLevel}
          </span>
        </div>
      </div>

      {attempt.source === 'fallback' && (
        <div className="notice warning" style={{ margin: 0 }}>
          <AlertTriangle size={16} />
          <span>
            الوضع الاحتياطي نشط: تم اختيار مهمة عملية غير مكررة من بنك المهام المعتمد لضمان استمرارية الاختبار.
          </span>
        </div>
      )}

      <div className="practical-grid">
        <aside className="panel task-brief-panel">
          <div className="task-brief-head">
            <div className="task-brief-meta">
              <span>المستوى: {task.difficulty || 'Junior'}</span>
              <span className="mono">#{attempt.topic_tag}</span>
            </div>

            <h2>{task.title}</h2>
            <p className="task-brief-desc">{task.description}</p>

            {!!task.requirements?.length && (
              <div className="task-requirements">
                <h3>
                  <CheckSquare size={16} />
                  المتطلبات الواجب تحقيقها
                </h3>
                <ol>
                  {task.requirements.map((req, idx) => (
                    <li key={idx}>
                      <span className="task-req-num mono">{String(idx + 1).padStart(2, '0')}</span>
                      <span>{req}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          <div className="task-brief-footer">
            <span>النسخ واللصق وحافظة لوحة المفاتيح معطّلة لحماية مصداقية الدرجة</span>
            <button type="button" className="text-link" onClick={() => go('assessments')}>
              حفظ والعودة لاحقاً
            </button>
          </div>
        </aside>

        <section className="panel editor-panel">
          <div className="editor-header">
            <div className="editor-title">
              <Terminal size={16} />
              <span className="mono">{TASK_FORMAT_FILENAMES[spec?.task_format] || 'solution.js'}</span>
              <span>· محرر محمي (Multi-Layer Anti-Paste)</span>
            </div>

            <div className="editor-status">
              <span className={saveState === 'failed' ? 'text-orange' : 'muted'}>
                {saveState === 'saving' ? (
                  <>
                    <LoaderCircle size={13} className="spin" /> جارٍ الحفظ...
                  </>
                ) : saveState === 'failed' ? (
                  <>
                    <AlertCircle size={13} /> تعذّر الحفظ التلقائي
                  </>
                ) : (
                  <>
                    <CheckCheck size={14} /> حُفظت المسودة تلقائياً
                  </>
                )}
              </span>

              <span
                className="mono tabular-nums"
                style={{ color: trimmedLen < SOLUTION_MIN_LENGTH ? '#b67a44' : '#3d695b' }}
              >
                {trimmedLen} / {SOLUTION_MAX_LENGTH}
              </span>
            </div>
          </div>

          <div className="code-surface">
            <div className="code-gutter" aria-hidden="true">
              {Array.from({ length: lineCount }, (_, idx) => (
                <div key={idx + 1}>{idx + 1}</div>
              ))}
            </div>

            <textarea
              ref={editorRef}
              id="practical-code-editor"
              aria-label="محرر الحل العملي"
              className="code-textarea"
              value={solution}
              onCompositionStart={() => {
                composingRef.current = true;
              }}
              onCompositionEnd={() => {
                composingRef.current = false;
              }}
              onChange={handleSolutionChange}
              onPaste={(e) => {
                e.preventDefault();
                recordBlockedPaste('paste');
              }}
              onDrop={(e) => {
                e.preventDefault();
                recordBlockedPaste('drop');
              }}
              onKeyDown={handleTabIndent(solution, setSolution)}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              placeholder="// اكتب حلك العملي هنا..."
            />
          </div>

          <div className="editor-footer">
            {validationError && (
              <div role="alert" className="form-error" style={{ margin: 0 }}>
                <AlertCircle size={17} />
                {validationError}
              </div>
            )}

            <div className="editor-footer-row">
              <span className="muted">
                عند التسليم سيظهر سؤال دفاع مباشر لمدة 60 ثانية للتحقق من فهمك للحل.
              </span>
              <Button onClick={handleManualSubmit}>
                <Send size={16} />
                تسليم الحل والانتقال لسؤال الدفاع
              </Button>
            </div>
          </div>
        </section>
      </div>

      {defenseState?.open && (
        <CodeDefenseModal
          isLoadingQuestion={defenseState.isLoadingQuestion}
          isEvaluating={defenseState.isEvaluating}
          question={defenseState.question}
          targetedHint={defenseState.targetedHint}
          usedFallbackQuestion={defenseState.usedFallbackQuestion}
          initialRemainingSec={defenseState.initialRemainingSec}
          initialAnswer={defenseState.initialAnswer}
          evaluationError={defenseState.evaluationError}
          onPasteBlocked={(reason) => {
            setPasteAttempts((prev) => prev + 1);
            notify(
              reason === 'burst'
                ? 'تم منع إدخال نص مجمّع من الحافظة في نافذة الدفاع. اكتب شرحك يدوياً.'
                : 'اللصق معطّل في نافذة الدفاع. اشرح قرارك البرمجي بلغتك الخاصة.',
              'warning'
            );
          }}
          onSubmitDefense={handleDefenseSubmit}
          onRetryEvaluation={handleRetryEvaluation}
        />
      )}
    </div>
  );
}
