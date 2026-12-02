import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCheck,
  CheckSquare,
  Clock,
  EyeOff,
  LoaderCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { apiPatch, apiPost } from '../api/client.js';
import { useApp } from '../context/AuthContext.jsx';
import { CodeDefenseModal } from '../components/CodeDefenseModal.jsx';
import { Button, Empty } from '../components/UI.jsx';
import { checkBeforeInput, checkBurstInsertion } from '../utils/antiPaste.js';
import {
  SOLUTION_MIN_DELTA,
  TASK_FORMAT_FILENAMES,
  UNMODIFIED_STARTER_ERROR,
  calculateIntegrityLevel,
  computeSolutionDelta,
  getIntegrityBadgeClass,
  specializationName,
} from '../utils/helpers.js';

const ASSESSMENT_DURATION_SEC = 30 * 60;
const SOLUTION_MIN_LENGTH = 20;
const SOLUTION_MAX_LENGTH = 5000;
const DEFENSE_DURATION_SEC = 60;

/**
 * Protected Practical Workspace (warm light palette):
 * - Server-synced 30-min countdown (started_at)
 * - Multi-layer anti-paste: onPaste + onDrop + native beforeinput + burst-insertion detection (>10 chars)
 * - Tab-switch tracking via visibilitychange
 * - Clean retry flow when Gemini/network fails during evaluation (never fabricates fake scores)
 */
export function PracticalAssessment() {
  const {
    activeAttempt,
    setActiveAttempt,
    setActiveResult,
    specializations,
    user,
    go,
    notify,
    refreshMe,
  } = useApp();

  const attempt = activeAttempt;
  const spec = useMemo(
    () => specializations.find((s) => s.id === attempt?.specialization_id),
    [specializations, attempt?.specialization_id]
  );

  const [solution, setSolution] = useState(
    () => attempt?.submitted_solution || attempt?.task_payload?.starter_code || ''
  );
  const [pasteAttempts, setPasteAttempts] = useState(() => attempt?.paste_attempts_blocked || 0);
  const [tabSwitches, setTabSwitches] = useState(() => attempt?.tab_switches_count || 0);
  const [saveState, setSaveState] = useState('saved'); // 'saved' | 'saving' | 'failed'
  const [validationError, setValidationError] = useState('');

  const editorRef = useRef(null);
  const composingRef = useRef(false);

  const computeRemainingAssessmentSec = useCallback(() => {
    if (!attempt?.started_at) return ASSESSMENT_DURATION_SEC;
    const elapsed = Math.floor((Date.now() - new Date(attempt.started_at).getTime()) / 1000);
    return Math.max(0, ASSESSMENT_DURATION_SEC - Math.max(0, elapsed));
  }, [attempt?.started_at]);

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
  const pasteRef = useRef(pasteAttempts);
  const tabRef = useRef(tabSwitches);
  const firstMountRef = useRef(true);
  const defenseTriggeredRef = useRef(Boolean(attempt?.status === 'awaiting_defense'));

  useEffect(() => {
    solutionRef.current = solution;
  }, [solution]);
  useEffect(() => {
    pasteRef.current = pasteAttempts;
  }, [pasteAttempts]);
  useEffect(() => {
    tabRef.current = tabSwitches;
  }, [tabSwitches]);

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

  // Reset local editor state when attempt ID changes
  useEffect(() => {
    if (!attempt) return;
    setSolution(attempt.submitted_solution || attempt.task_payload?.starter_code || '');
    setPasteAttempts(attempt.paste_attempts_blocked || 0);
    setTabSwitches(attempt.tab_switches_count || 0);
    setSecondsLeft(computeRemainingAssessmentSec());
    firstMountRef.current = true;
    defenseTriggeredRef.current = attempt.status === 'awaiting_defense';
    setDefenseState(buildInitialDefenseState(attempt));
  }, [attempt?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Native beforeinput guard on code editor (blocks mobile keyboard clipboard & Win+V paste bursts)
  useEffect(() => {
    const el = editorRef.current;
    if (!el || !attempt || attempt.status !== 'in_progress') return;

    const handleBeforeInput = (e) => {
      const check = checkBeforeInput(e, { isComposing: composingRef.current });
      if (check.blocked) {
        e.preventDefault();
        recordBlockedPaste(check.reason);
      }
    };

    el.addEventListener('beforeinput', handleBeforeInput);
    return () => el.removeEventListener('beforeinput', handleBeforeInput);
  }, [attempt?.id, attempt?.status, recordBlockedPaste]);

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
        await apiPatch(`/attempts/${attempt.id}/draft`, {
          submittedSolution: solution,
          pasteAttemptsBlocked: pasteAttempts,
          tabSwitchesCount: tabSwitches,
        });
        setSaveState('saved');
      } catch {
        setSaveState('failed');
      }
    }, 600);

    return () => window.clearTimeout(timer);
  }, [attempt, solution, pasteAttempts, tabSwitches, defenseState?.open]);

  // Trigger defense question flow
  const triggerDefenseFlow = useCallback(
    async (solText) => {
      if (!attempt || defenseTriggeredRef.current) return;
      defenseTriggeredRef.current = true;
      setValidationError('');

      setDefenseState({
        open: true,
        isLoadingQuestion: true,
        isEvaluating: false,
        question: null,
        targetedHint: '',
        usedFallbackQuestion: false,
        initialRemainingSec: DEFENSE_DURATION_SEC,
        initialAnswer: '',
        lastSubmission: null,
        evaluationError: null,
      });

      try {
        const res = await apiPost(`/attempts/${attempt.id}/defense-question`, {
          submittedSolution: solText,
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
    [attempt, setActiveAttempt, notify]
  );

  // Server-synced 30-minute countdown
  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress' || defenseState?.open) return;

    const timer = window.setInterval(() => {
      const remaining = computeRemainingAssessmentSec();
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(timer);
        const currentSol = solutionRef.current;
        const safeSol =
          currentSol.trim().length >= SOLUTION_MIN_LENGTH
            ? currentSol
            : `${currentSol}\n// [انتهى وقت الاختبار التلقائي]`;
        void triggerDefenseFlow(safeSol);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [attempt, defenseState?.open, computeRemainingAssessmentSec, triggerDefenseFlow]);

  // Track tab switches via visibilitychange
  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return;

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
  }, [attempt, notify]);

  if (!attempt) {
    return (
      <Empty
        icon={Terminal}
        title="لا توجد محاولة عملية مفتوحة حالياً"
        description="اختر تخصصاً تقنياً من صفحة تقييم الكفاءة العملية لبدء محاولة جديدة أو استئناف محاولتك النشطة."
        action={
          <Button onClick={() => go('assessments')}>
            <ArrowRight size={16} />
            العودة لاختيار التخصص
          </Button>
        }
      />
    );
  }

  const task = attempt.task_payload || {};
  const integrityLevel = calculateIntegrityLevel(tabSwitches, pasteAttempts);
  const lineCount = Math.max(16, solution.split('\n').length);
  const trimmedLen = solution.trim().length;
  const formattedTimer = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(
    secondsLeft % 60
  ).padStart(2, '0')}`;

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

  const handleKeyDown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = `${solution.slice(0, start)}  ${solution.slice(end)}`;
      setSolution(updated);
      window.requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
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
    void triggerDefenseFlow(solution);
  };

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
      const res = await apiPost(`/attempts/${attempt.id}/submit`, {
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
      // Never fabricate a synthetic local evaluation result on 503 or network disconnect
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
              <span className="mono">
                {TASK_FORMAT_FILENAMES[spec?.task_format] || 'solution.js'}
              </span>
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
              onKeyDown={handleKeyDown}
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
