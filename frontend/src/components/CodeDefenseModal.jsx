import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, LoaderCircle, RefreshCw, Send, ShieldCheck } from 'lucide-react';
import { checkBeforeInput, checkBurstInsertion } from '../utils/antiPaste.js';
import { Button, Modal } from './UI.jsx';

const DEFENSE_DURATION_SEC = 60;

/**
 * Locked 60-Second Code Defense Modal (warm light palette).
 * - Countdown starts ONLY AFTER the defense question finishes loading and is rendered.
 * - Enforces multi-layer anti-paste (paste, drop, native beforeinput, and burst-insertion detection).
 * - Never fabricates a fallback evaluation result on network/503 failure; preserves the candidate's
 *   answer, freezes the timer, and provides a clean "إعادة محاولة التقييم" retry button.
 */
export function CodeDefenseModal({
  isLoadingQuestion,
  isEvaluating,
  question,
  targetedHint,
  targetedPart = null,
  usedFallbackQuestion,
  initialRemainingSec = DEFENSE_DURATION_SEC,
  initialAnswer = '',
  evaluationError = null,
  onPasteBlocked,
  onSubmitDefense,
  onRetryEvaluation,
}) {
  const [answer, setAnswer] = useState(initialAnswer);
  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, Math.min(DEFENSE_DURATION_SEC, initialRemainingSec))
  );
  const [error, setError] = useState('');

  const textareaRef = useRef(null);
  const composingRef = useRef(false);
  const submittedRef = useRef(Boolean(evaluationError));
  const answerRef = useRef(answer);
  const onSubmitRef = useRef(onSubmitDefense);
  const onPasteBlockedRef = useRef(onPasteBlocked);

  useEffect(() => {
    answerRef.current = answer;
  }, [answer]);

  useEffect(() => {
    onSubmitRef.current = onSubmitDefense;
  }, [onSubmitDefense]);

  useEffect(() => {
    onPasteBlockedRef.current = onPasteBlocked;
  }, [onPasteBlocked]);

  useEffect(() => {
    if (initialAnswer && !answerRef.current) {
      setAnswer(initialAnswer);
    }
  }, [initialAnswer]);

  // Countdown starts ONLY AFTER question is rendered and stops cleanly while evaluating or on retryable error
  useEffect(() => {
    if (isLoadingQuestion || !question || isEvaluating || evaluationError) return;

    submittedRef.current = false;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          if (!submittedRef.current) {
            submittedRef.current = true;
            onSubmitRef.current({
              defenseAnswer: answerRef.current.trim(),
              wasAutoSubmitted: true,
            });
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isLoadingQuestion, question, isEvaluating, evaluationError]);

  // Native beforeinput guard for mobile keyboard clipboard bars & OS clipboard managers
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;

    const handleBeforeInput = (e) => {
      const check = checkBeforeInput(e, { isComposing: composingRef.current });
      if (check.blocked) {
        e.preventDefault();
        onPasteBlockedRef.current?.(check.reason);
      }
    };

    el.addEventListener('beforeinput', handleBeforeInput);
    return () => el.removeEventListener('beforeinput', handleBeforeInput);
  }, [isLoadingQuestion, isEvaluating, question, evaluationError]);

  const handleAnswerChange = (e) => {
    const nextValue = e.target.value;
    const burst = checkBurstInsertion(answer, nextValue, { isComposing: composingRef.current });
    if (burst.blocked) {
      onPasteBlocked?.('burst');
      return;
    }
    setAnswer(nextValue);
    if (error) setError('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (submittedRef.current || isLoadingQuestion || isEvaluating || !question) return;

    const trimmed = answer.trim();
    if (!trimmed) {
      setError('يرجى كتابة إجابة توضّح منطق حلك قبل التأكيد، أو انتظار انتهاء المهلة.');
      return;
    }
    if (trimmed.length < 5) {
      setError('الإجابة مقتضبة جداً؛ اكتب جملة موجزة توضّح قرارك البرمجي (5 أحرف على الأقل).');
      return;
    }

    setError('');
    submittedRef.current = true;
    onSubmitDefense({
      defenseAnswer: trimmed,
      wasAutoSubmitted: false,
    });
  };

  const radius = 25;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - secondsLeft / DEFENSE_DURATION_SEC);
  const ringStroke = secondsLeft <= 15 ? '#c75d42' : secondsLeft <= 30 ? '#d68059' : '#3d695b';
  const targetedPartLabel =
    targetedPart === 'part1'
      ? 'سؤال حول الجزء الأول: التشخيص والإصلاح'
      : targetedPart === 'part2'
        ? 'سؤال حول الجزء الثاني: البناء العملي'
        : '';

  return (
    <Modal wide locked className="exam-modal">
      <div className="defense-header-bar">
        <div className="defense-header-copy">
          <span className="eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={14} />
            مرحلة التحقق من الأصالة (مقفلة ولا يمكن تجاوزها)
          </span>
          <h2>سؤال الدفاع الفوري عن الحل (60 ثانية)</h2>
        </div>

        <div className="defense-ring" aria-label={`الوقت المتبقي ${secondsLeft} ثانية`}>
          <svg viewBox="0 0 64 64">
            <circle cx="32" cy="32" r={radius} fill="none" stroke="#e4ecda" strokeWidth="5" />
            {!isLoadingQuestion && question && !isEvaluating && !evaluationError && (
              <circle
                cx="32"
                cy="32"
                r={radius}
                fill="none"
                stroke={ringStroke}
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{ transition: 'stroke-dashoffset 0.25s ease' }}
              />
            )}
          </svg>
          <span className="defense-ring-label mono tabular-nums">
            {isLoadingQuestion ? '--' : evaluationError ? 'محفوظ' : `${secondsLeft}s`}
          </span>
        </div>
      </div>

      <div className="defense-body">
        {isLoadingQuestion ? (
          <div className="loading-state" style={{ flexDirection: 'column', textAlign: 'center' }}>
            <LoaderCircle className="spin" size={28} />
            <div>
              <b style={{ display: 'block', color: '#384e37', marginBottom: 6 }}>
                يقرأ المحرك الذكي حلك لتوليد سؤال تحقق مخصص...
              </b>
              <span className="muted">لن يبدأ عداد الـ 60 ثانية إلا بعد ظهور السؤال أمامك مباشرة.</span>
            </div>
          </div>
        ) : isEvaluating ? (
          <div className="loading-state" style={{ flexDirection: 'column', textAlign: 'center' }}>
            <LoaderCircle className="spin" size={28} />
            <div>
              <b style={{ display: 'block', color: '#384e37', marginBottom: 6 }}>
                جارٍ تصحيح الحل وتقييم إجابة الدفاع وفق معيار Rubric...
              </b>
              <span className="muted">يتم الآن إصدار درجة الكفاءة (Skill Score) وتقرير نقاط القوة والفجوات.</span>
            </div>
          </div>
        ) : evaluationError ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div role="alert" className="form-error" style={{ margin: 0 }}>
              <AlertTriangle size={18} />
              <span>{evaluationError}</span>
            </div>

            <div className="defense-question-box">
              <span className="eyebrow">سؤال الدفاع:</span>
              <p style={{ fontSize: 14 }}>{question}</p>
            </div>

            <div className="defense-question-box" style={{ background: '#fcfdf9' }}>
              <span className="eyebrow">إجابتك المحفوظة (لم يُفقد أي جزء من عملك):</span>
              <p style={{ fontSize: 13 }}>{answer || 'لم يُجب ضمن المهلة'}</p>
            </div>

            <div className="editor-footer-row">
              <span className="muted">
                لن تصدر درجة وهمية أو قفل زمني عند انقطاع الاتصال؛ أعد المحاولة لإتمام التقييم الفعلي.
              </span>
              <Button type="button" onClick={onRetryEvaluation}>
                <RefreshCw size={16} />
                إعادة محاولة التقييم
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {usedFallbackQuestion && (
              <div className="notice warning" style={{ margin: 0 }}>
                <AlertTriangle size={16} />
                <span>تم توليد سؤال الدفاع عبر الوضع الاحتياطي المعتمد.</span>
              </div>
            )}

            <div className="defense-question-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="eyebrow">السؤال المخصص لحلك:</span>
                {targetedPartLabel && (
                  <span className="badge info">{targetedPartLabel}</span>
                )}
              </div>
              <p>{question}</p>
              {targetedHint && <span className="defense-hint">محور التقييم: {targetedHint}</span>}
            </div>

            <label>
              إجابتك المباشرة (اللصق والحافظة معطّلان لحماية مصداقية التقييم)
              <textarea
                ref={textareaRef}
                rows={4}
                value={answer}
                maxLength={2000}
                autoFocus
                onCompositionStart={() => {
                  composingRef.current = true;
                }}
                onCompositionEnd={() => {
                  composingRef.current = false;
                }}
                onChange={handleAnswerChange}
                onPaste={(e) => {
                  e.preventDefault();
                  onPasteBlocked?.('paste');
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  onPasteBlocked?.('drop');
                }}
                placeholder="اشرح بإيجاز ووضوح قرارك البرمجي أو التصميمي وكيف يتعامل حلك مع الحالة المذكورة..."
              />
            </label>

            {error && (
              <div role="alert" className="form-error" style={{ margin: 0 }}>
                <AlertCircle size={17} />
                {error}
              </div>
            )}

            <div className="editor-footer-row">
              <span className="muted">عند انتهاء الـ 60 ثانية يُرسل التقييم تلقائياً لحفظ مصداقية الوقت.</span>
              <Button type="submit">
                <Send size={16} />
                تأكيد الإجابة وإصدار التقييم
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
