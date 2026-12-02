import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Lightbulb,
  Lock,
  RotateCcw,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';
import { Button, Empty, PageHead, SectionHead } from '../components/UI.jsx';
import {
  TASK_FORMAT_LABELS,
  formatCountdown,
  getIntegrityBadgeClass,
  getSpecColor,
  getSpecIcon,
  getSpecializationAttemptSummary,
  specializationName,
} from '../utils/helpers.js';

/**
 * Graduate Dashboard: Specialization Selection, Retake Lock Countdown,
 * Active Resume, Passed Badges, and Attempt History.
 */
export function GraduateDashboard() {
  const {
    specializations,
    user,
    me,
    go,
    setAuthModal,
    startPracticalAssessment,
    loadingSpecId,
    openAttemptResult,
    aiStatus,
  } = useApp();

  const [nowMs, setNowMs] = useState(() => Date.now());

  const hasAnyLock = (me?.attempts || []).some(
    (a) => a.status === 'failed' && a.locked_until && new Date(a.locked_until).getTime() > nowMs
  );

  useEffect(() => {
    if (!hasAnyLock) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasAnyLock]);

  const completedAttempts = (me?.attempts || []).filter(
    (a) => a.status === 'passed' || a.status === 'failed'
  );

  return (
    <>
      <PageHead
        eyebrow="إثبات الكفاءة العملية (Proof of Competence)"
        title="أثبت مهارتك بالتنفيذ الفعلي"
        description="مهمة عملية متجددة (30 دقيقة) بضوابط منع اللصق، يتبعها سؤال دفاع فوري (60 ثانية) وتقييم معياري عبر Google Gemini."
        action={
          <span className={`badge ${aiStatus.connected ? 'success' : 'neutral'}`}>
            <ShieldCheck size={13} />
            {aiStatus.connected ? `Gemini متصل (${aiStatus.model})` : 'البنك العملي الاحتياطي جاهز'}
          </span>
        }
      />

      <div className="assessment-intro panel">
        <span className="intro-icon">
          <ClipboardCheck size={31} />
        </span>
        <div>
          <h3>مهارتك العملية تتحدث عنك.</h3>
          <p>
            اختر تخصصاً تقنياً مفعّلاً لتوليد مهمة عملية غير مكررة. تحقيق <strong>70 من 100 فأعلى</strong> يؤهلك
            للتقديم على الفرص والظهور للشركات بملف إثبات كفاءة موثق؛ وأقل من 70 يمنحك مساراً علاجياً مخصصاً
            لمدة 3–14 يوماً قبل إعادة المحاولة بمهمة جديدة.
          </p>
          <div className="inline-points">
            <span>
              <Clock size={14} />
              30 دقيقة للمهمة العملية
            </span>
            <span>
              <ShieldCheck size={14} />
              منع اللصق + رصد التبويب
            </span>
            <span>
              <Terminal size={14} />
              دفاع فوري (60 ثانية)
            </span>
            <span>
              <RotateCcw size={14} />
              مهام غير مكررة عند الإعادة
            </span>
          </div>
        </div>
      </div>

      {!specializations.length ? (
        <Empty
          icon={ClipboardCheck}
          title="لا توجد تخصصات مفعّلة حالياً"
          description="ستظهر التخصصات هنا فور تفعيلها من لوحة إدارة التخصصات."
        />
      ) : (
        <div className="assessment-grid">
          {specializations.map((spec) => {
            const Icon = getSpecIcon(spec.icon);
            const summary = getSpecializationAttemptSummary(me?.attempts || [], spec.id, nowMs);
            const countdown = summary.isLocked ? formatCountdown(summary.remainingMs) : null;

            let badge = <span className="badge neutral">جاهز للبدء</span>;
            if (summary.active) {
              badge = (
                <span className="badge info">
                  <Clock size={12} />
                  {summary.active.status === 'awaiting_defense' ? 'بانتظار سؤال الدفاع' : 'محاولة قيد التنفيذ'}
                </span>
              );
            } else if (summary.passed) {
              badge = (
                <span className="badge success">
                  <CheckCircle2 size={12} />
                  مؤهل · {summary.passed.skill_score}/100
                </span>
              );
            } else if (summary.isLocked) {
              badge = (
                <span className="badge warning">
                  <Lock size={12} />
                  مقفل خلال المسار العلاجي
                </span>
              );
            } else if (summary.latest?.status === 'failed') {
              badge = (
                <span className="badge warning">
                  جاهز للإعادة · آخر درجة {summary.latest.skill_score}%
                </span>
              );
            }

            const handleAction = () => {
              if (!user) {
                setAuthModal({ mode: 'register' });
                return;
              }
              if (user.role !== 'graduate') {
                go(user.role === 'admin' ? 'admin' : 'candidates');
                return;
              }
              startPracticalAssessment(spec.id);
            };

            return (
              <article className="assessment-card panel" key={spec.id}>
                <div className="assessment-card-top">
                  <span className={`domain-icon ${getSpecColor(spec)}`}>
                    <Icon size={26} />
                  </span>
                  {badge}
                </div>

                <h3>{spec.name_ar}</h3>
                <p>{spec.description}</p>

                <div className="skill-tags">
                  <span>{TASK_FORMAT_LABELS[spec.task_format] || spec.task_format}</span>
                  <span className="mono">{spec.name_en}</span>
                </div>

                {summary.isLocked && countdown && (
                  <div className="notice warning" style={{ margin: '14px 0 0', padding: '12px 14px' }}>
                    <Lock size={15} />
                    <div>
                      <b style={{ display: 'block', marginBottom: 4 }}>
                        إعادة المحاولة مقفلة حتى{' '}
                        {new Date(summary.lockedUntil).toLocaleDateString('ar-SA', { dateStyle: 'medium' })}
                      </b>
                      <span className="mono tabular-nums" style={{ fontSize: 11 }}>
                        المتبقي: {countdown.days}ي : {String(countdown.hours).padStart(2, '0')}س :{' '}
                        {String(countdown.minutes).padStart(2, '0')}د :{' '}
                        {String(countdown.seconds).padStart(2, '0')}ث
                      </span>
                    </div>
                  </div>
                )}

                <div className="assessment-meta">
                  <span>
                    <Clock size={14} />
                    30 دقيقة + 60 ثانية دفاع
                  </span>
                  <span>
                    <ShieldCheck size={14} />
                    التأهيل ≥ 70/100
                  </span>
                </div>

                <div className="assessment-actions">
                  <Button
                    variant={summary.active ? '' : 'secondary'}
                    loading={loadingSpecId === spec.id}
                    disabled={summary.isLocked}
                    onClick={handleAction}
                  >
                    {!user
                      ? 'ابدأ رحلتك'
                      : summary.isLocked
                        ? 'مقفل خلال التأهيل'
                        : summary.active
                          ? 'استأنف المحاولة'
                          : summary.passed
                            ? 'خض تحدياً جديداً'
                            : summary.latest
                              ? 'أعد الاختبار بمهمة جديدة'
                              : 'ابدأ الاختبار العملي'}
                    {!summary.isLocked && <ArrowLeft size={16} />}
                  </Button>

                  {(summary.passed || summary.latest?.status === 'failed') && (
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => openAttemptResult((summary.passed || summary.latest).id)}
                    >
                      <Eye size={14} />
                      عرض التقرير
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {completedAttempts.length > 0 && (
        <section style={{ marginTop: 28 }}>
          <SectionHead
            title="سجل محاولاتك العملية"
            description="راجع تقارير التقييم التفصيلية، نقاط القوة، والمسارات العلاجية."
          />
          <div className="panel application-list">
            {completedAttempts.map((att) => (
              <article className="application-row" key={att.id}>
                <span className={`company-logo ${att.status === 'passed' ? 'green' : 'orange'}`}>
                  {att.skill_score}
                </span>
                <div>
                  <h3>{att.task_payload?.title || specializationName(att.specialization_id, specializations)}</h3>
                  <p>
                    {specializationName(att.specialization_id, specializations)} ·{' '}
                    {new Date(att.created_at).toLocaleDateString('ar-SA', { dateStyle: 'medium' })} ·{' '}
                    الموثوقية: {att.integrity_level}
                  </p>
                </div>
                <span className={`badge ${getIntegrityBadgeClass(att.integrity_level)}`}>
                  {att.status === 'passed' ? 'مؤهل' : 'مسار علاجي'} · {att.skill_score}%
                </span>
                <Button variant="secondary" onClick={() => openAttemptResult(att.id)}>
                  <Eye size={15} />
                  التقرير
                </Button>
              </article>
            ))}
          </div>
        </section>
      )}

      <div className="notice">
        <Lightbulb size={18} />
        <span>
          إذا لم تجتز المحاولة بدرجة 70 فأعلى، سيولّد المحرك الذكي خطة علاجية مركّزة على ثغرات حلك لمدة
          3–14 يوماً قبل فتح محاولة جديدة بموضوع مختلف تماماً.
        </span>
      </div>
    </>
  );
}
