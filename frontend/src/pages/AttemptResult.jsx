import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  Lock,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { apiPut } from '../api/client.js';
import { useApp } from '../context/AuthContext.jsx';
import { Button, Empty, PageHead } from '../components/UI.jsx';
import {
  formatCountdown,
  getIntegrityBadgeClass,
  specializationName,
} from '../utils/helpers.js';

/**
 * Attempt Result & Remedial Plan Page (ported from Jisr-main/src/components/ResultScreen.tsx,
 * styled strictly in JISR Frontend's warm light design system).
 */
export function AttemptResult() {
  const { activeResult, me, user, setUser, specializations, go, notify, refreshMe } = useApp();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [enablingVisibility, setEnablingVisibility] = useState(false);

  const attempt =
    activeResult ||
    (me?.attempts || []).find((a) => a.status === 'passed' || a.status === 'failed') ||
    null;

  const isPassed = attempt?.status === 'passed';
  const remainingMs =
    !isPassed && attempt?.locked_until
      ? Math.max(0, new Date(attempt.locked_until).getTime() - nowMs)
      : 0;
  const isLocked = !isPassed && remainingMs > 0;

  useEffect(() => {
    if (!isLocked) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isLocked]);

  if (!attempt) {
    return (
      <Empty
        icon={Award}
        title="لا توجد نتيجة تقييم لعرضها بعد"
        description="أكمل اختباراً عملياً أولاً لعرض درجة الكفاءة (Skill Score) وتقرير نقاط القوة والفجوات."
        action={
          <Button onClick={() => go('assessments')}>
            <ArrowRight size={16} />
            الانتقال لتقييم الكفاءة العملية
          </Button>
        }
      />
    );
  }

  const countdown = formatCountdown(remainingMs);
  const specTitle = specializationName(attempt.specialization_id, specializations);

  async function enableVisibilityNow() {
    if (!user) return;
    setEnablingVisibility(true);
    try {
      const res = await apiPut('/profile', {
        name: user.name || '',
        major: user.major || '',
        city: user.city || '',
        bio: user.bio || '',
        specializations: user.specializations?.length
          ? user.specializations
          : [attempt.specialization_id],
        visible: true,
        company: user.company || '',
      });
      setUser(res.user);
      await refreshMe();
      notify('تم تفعيل ظهور ملف إثبات الكفاءة للشركات بنجاح.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setEnablingVisibility(false);
    }
  }

  return (
    <div className="result-page">
      <PageHead
        eyebrow="تقرير إثبات الكفاءة العملية"
        title={isPassed ? 'كفاءتك العملية تستحق أن تُرى!' : 'كل محاولة تبني خبرة أعمق'}
        description={`${specTitle} · ${attempt.task_payload?.title || ''}`}
        action={
          <Button variant="secondary" onClick={() => go('assessments')}>
            <ArrowRight size={16} />
            العودة للتقييمات
          </Button>
        }
      />

      {attempt.source === 'fallback' && (
        <div className="notice warning" style={{ margin: 0 }}>
          <AlertTriangle size={16} />
          <span>
            أُنجزت هذه المحاولة ضمن الوضع الاحتياطي المعتمد مع تطبيق كامل قواعد عتبة التأهيل (70) ومؤشر الموثوقية.
          </span>
        </div>
      )}

      {/* Top Score & Outcome Summary */}
      <section className="panel result-summary-card">
        <div className="result-summary-main">
          <div className={`result-circle ${isPassed ? 'qualified' : ''}`} style={{ margin: 0 }}>
            <b className="tabular-nums">{attempt.skill_score}</b>
            <small>من 100</small>
          </div>

          <div className="result-summary-copy">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <span className={`badge ${isPassed ? 'success' : 'warning'}`}>
                {isPassed ? (
                  <>
                    <Award size={14} />
                    مؤهل للشركات والفرص (Skill Score ≥ 70)
                  </>
                ) : (
                  <>
                    <BookOpen size={14} />
                    يحتاج مساراً علاجياً (Skill Score &lt; 70)
                  </>
                )}
              </span>

              <span className={`badge ${getIntegrityBadgeClass(attempt.integrity_level)}`}>
                <ShieldCheck size={13} />
                الموثوقية: {attempt.integrity_level}
              </span>
            </div>

            <h2>{user?.name}</h2>
            <p>
              المهمة: <strong>{attempt.task_payload?.title}</strong> · زمن الدفاع:{' '}
              <strong>{attempt.defense_time_used_sec ?? 0} ثانية</strong> · مغادرات التبويب:{' '}
              {attempt.tab_switches_count} · محاولات اللصق: {attempt.paste_attempts_blocked}
            </p>
          </div>
        </div>

        <div className="result-summary-actions">
          {isPassed ? (
            <>
              <Button onClick={() => go('opportunities')}>
                اكتشف الفرص وتقدّم الآن <ArrowLeft size={16} />
              </Button>
              {!user?.visible ? (
                <Button variant="secondary" loading={enablingVisibility} onClick={enableVisibilityNow}>
                  <Eye size={16} />
                  فعّل الظهور للشركات الآن
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => go('profile')}>
                  <ShieldCheck size={16} />
                  ملفك ظاهر للشركات
                </Button>
              )}
            </>
          ) : (
            <Button variant="secondary" onClick={() => go('assessments')}>
              العودة لصفحة التقييمات
            </Button>
          )}
        </div>
      </section>

      {/* Passed Celebration Banner OR Failed Lock + Remedial Plan */}
      {isPassed ? (
        <div className="notice" style={{ margin: 0 }}>
          <ShieldCheck size={18} />
          <span>
            اجتزت الاختبار العملي وسؤال الدفاع بدرجة <strong>{attempt.skill_score}/100</strong>. يمكنك الآن
            التقديم المباشر على فرص «{specTitle}» داخل المنصة.
            {!user?.visible
              ? ' تذكير: فعّل خيار الظهور للشركات ليتمكن مسؤولو التوظيف من استعراض ملف إثبات كفاءتك.'
              : ' ملف إثبات الكفاءة الخاص بك ظاهر الآن للشركات المسجّلة دون كشف بريدك الإلكتروني.'}
          </span>
        </div>
      ) : (
        <>
          <section className="lock-banner">
            <div>
              <h3>
                <Lock size={17} />
                {isLocked
                  ? `القفل التلقائي لإعادة الاختبار مفعّل (${attempt.remedial_days} أيام للتأهيل)`
                  : 'انتهت مدة القفل الزمني — يمكنك الآن خوض محاولة جديدة'}
              </h3>
              <p>
                لضمان جودة التأهيل وسد الفجوات، يُقفل إعادة الاختبار في «{specTitle}» حتى تاريخ{' '}
                <strong>
                  {attempt.locked_until
                    ? new Date(attempt.locked_until).toLocaleString('ar-SA', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })
                    : '—'}
                </strong>
                . عند الإعادة سيولّد النظام مهمة جديدة تماماً لا تكرر موضوع{' '}
                <span className="mono">#{attempt.topic_tag}</span>.
              </p>
            </div>

            {isLocked && (
              <div className="lock-countdown mono tabular-nums">
                <Clock size={15} />
                <span>
                  {countdown.days}ي : {String(countdown.hours).padStart(2, '0')}س :{' '}
                  {String(countdown.minutes).padStart(2, '0')}د :{' '}
                  {String(countdown.seconds).padStart(2, '0')}ث
                </span>
              </div>
            )}
          </section>

          {!!attempt.remedial_plan?.length && (
            <section className="panel detail-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h3>
                    <BookOpen size={17} />
                    المسار العلاجي المخصص لسد الفجوات
                  </h3>
                  <p className="muted" style={{ marginTop: 4 }}>
                    خطة عملية مركّزة لمدة {attempt.remedial_days} أيام تستهدف ثغرات حلك تحديداً.
                  </p>
                </div>
                <span className="badge warning">المدة الموصى بها: {attempt.remedial_days} أيام</span>
              </div>

              <div className="remedial-grid">
                {attempt.remedial_plan.map((step, idx) => (
                  <article className="remedial-card" key={idx}>
                    <div>
                      <span className="badge neutral">{step.day_range}</span>
                      <h4>{step.topic}</h4>
                      <p style={{ marginTop: 6 }}>{step.action_task}</p>
                    </div>
                    <span className="remedial-resource">المرجع المقترح: {step.resource_hint}</span>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Strengths & Gaps */}
      <div className="two-col-grid">
        <section className="panel detail-panel">
          <h3>
            <CheckCircle2 size={17} />
            نقاط القوة المرصودة
          </h3>
          <ul className="detail-list">
            {(attempt.strengths || []).map((item, idx) => (
              <li key={idx}>• {item}</li>
            ))}
          </ul>
        </section>

        <section className="panel detail-panel warning-title">
          <h3>
            <XCircle size={17} />
            الثغرات ومجالات التحسين
          </h3>
          {attempt.gaps?.length ? (
            <ul className="detail-list">
              {attempt.gaps.map((item, idx) => (
                <li key={idx}>• {item}</li>
              ))}
            </ul>
          ) : (
            <p className="muted">لم تُرصد ثغرات جوهرية؛ الحل متكامل ويعالج الحالات الحدية بكفاءة.</p>
          )}
        </section>
      </div>

      {/* Code Review & Defense Assessment */}
      <div className="two-col-grid">
        <section className="panel detail-panel">
          <h3>ملاحظات مراجعة الحل العملي</h3>
          <p style={{ fontSize: 13, lineHeight: 2, color: '#54694c' }}>
            {attempt.code_review_notes || '—'}
          </p>
        </section>

        <section className="panel detail-panel">
          <h3>تقييم سؤال الدفاع الفوري (60 ثانية)</h3>
          <p style={{ fontSize: 13, lineHeight: 2, color: '#54694c' }}>
            {attempt.defense_assessment || '—'}
          </p>
        </section>
      </div>
    </div>
  );
}
