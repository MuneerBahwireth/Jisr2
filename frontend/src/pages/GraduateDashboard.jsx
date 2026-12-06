import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Layers,
  Lightbulb,
  Lock,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';
import { Button, Empty, PageHead, SectionHead } from '../components/UI.jsx';
import {
  LANGUAGE_MODE_LABELS,
  TASK_FORMAT_LABELS,
  formatCountdown,
  getIntegrityBadgeClass,
  getSpecColor,
  getSpecIcon,
  getSpecializationAttemptSummary,
  getStackAttemptSummary,
  specializationName,
  stackName,
} from '../utils/helpers.js';

/**
 * Graduate Dashboard (v2.0 Cascaded Two-Tier Selector):
 * Step 1: Select Parent Track (Frontend / Backend / Data & AI / UI-UX)
 * Step 2: Select Specific Tech Stack (React, Laravel, Node.js, Python Data, etc.)
 * Displays 4-stage session overview, competency rotation preview, active resume, passed score, and retake lock countdown.
 */
export function GraduateDashboard() {
  const {
    tracks,
    stacks,
    specializations,
    user,
    me,
    go,
    setAuthModal,
    startStackAssessment,
    startPracticalAssessment,
    loadingSpecId,
    openAttemptResult,
    aiStatus,
  } = useApp();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedTrackId, setSelectedTrackId] = useState('');

  const hasHierarchicalCatalog = tracks.length > 0 && stacks.length > 0;
  const activeTrackId =
    selectedTrackId ||
    (user?.selected_track_id && tracks.some((t) => t.id === user.selected_track_id)
      ? user.selected_track_id
      : tracks[0]?.id || '');

  useEffect(() => {
    if (!selectedTrackId && activeTrackId) {
      setSelectedTrackId(activeTrackId);
    }
  }, [activeTrackId, selectedTrackId]);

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

  const visibleStacks = hasHierarchicalCatalog
    ? stacks.filter((st) => st.track_id === activeTrackId)
    : [];

  return (
    <>
      <PageHead
        eyebrow="إثبات الكفاءة العملية (Proof of Competence v2.0)"
        title="اختر مسارك ثم تقنيتك الفعلية"
        description="جلسة تقييم متكاملة (35 دقيقة) تتضمن 10 أسئلة تطبيقية سريعة، تشخيص وإصلاح كود معطوب، بناء ميزة عملية، ودفاع فوري لمدة 60 ثانية."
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
          <h3>تقييم دقيق بتقنيتك الفعلية وبأوزان حتمية شفافة.</h3>
          <p>
            تحقيق <strong>70 من 100 فأعلى</strong> يؤهلك للتقديم على الفرص والظهور للشركات بملف إثبات كفاءة
            مفصّل عبر 4 محاور؛ وأقل من 70 يمنحك مساراً علاجياً مخصصاً لمدة 3–14 يوماً قبل إعادة المحاولة
            بكفاءات جديدة غير مكررة.
          </p>
          <div className="inline-points">
            <span>
              <Zap size={14} />
              10 أسئلة تطبيقية سريعة (20%)
            </span>
            <span>
              <Terminal size={14} />
              تشخيص وإصلاح أخطاء (25%)
            </span>
            <span>
              <Layers size={14} />
              بناء ميزة عملية (40%)
            </span>
            <span>
              <Clock size={14} />
              دفاع فوري 60 ثانية (15%)
            </span>
            <span>
              <RotateCcw size={14} />
              مصفوفة كفاءات متجددة
            </span>
          </div>
        </div>
      </div>

      {hasHierarchicalCatalog ? (
        <>
          <section className="track-selector-section" aria-label="اختيار المسار الرئيسي">
            <div className="track-selector-head">
              <span className="eyebrow">الخطوة 1 · اختر المسار الهندسي الرئيسي</span>
              <span className="muted">كل مسار يضم تقنيات متخصصة بلغة برمجة ومصفوفة كفاءات مستقلة</span>
            </div>

            <div className="track-selector-grid" role="tablist" aria-label="المسارات الرئيسية">
              {tracks.map((tr) => {
                const Icon = getSpecIcon(tr.icon);
                const count = stacks.filter((st) => st.track_id === tr.id).length;
                const isSelected = activeTrackId === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`track-card panel ${isSelected ? 'active' : ''}`}
                    onClick={() => setSelectedTrackId(tr.id)}
                  >
                    <div className="track-card-top">
                      <span className={`domain-icon ${tr.color || 'blue'}`}>
                        <Icon size={21} />
                      </span>
                      <span className="track-count tabular-nums">{count} تقنيات</span>
                    </div>
                    <strong>{tr.name_ar}</strong>
                    <small>{tr.description}</small>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="stack-selector-section" aria-label="اختيار التقنية الفرعية">
            <div className="track-selector-head">
              <span className="eyebrow">
                الخطوة 2 · اختر التقنية الفعلية ضمن «{tracks.find((t) => t.id === activeTrackId)?.name_ar}»
              </span>
            </div>

            {!visibleStacks.length ? (
              <Empty
                icon={ClipboardCheck}
                title="لا توجد تقنيات مفعّلة في هذا المسار حالياً"
                description="يمكن للمشرف تفعيل أو إضافة تقنيات جديدة في هذا المسار من لوحة إدارة التقنيات."
              />
            ) : (
              <div className="assessment-grid">
                {visibleStacks.map((st) => {
                  const Icon = getSpecIcon(st.icon);
                  const summary = getStackAttemptSummary(me?.attempts || [], st.id, nowMs);
                  const countdown = summary.isLocked ? formatCountdown(summary.remainingMs) : null;
                  const competenciesPreview = (st.competency_pool || [])
                    .slice(0, 3)
                    .map((c) => c.title_ar)
                    .join(' · ');

                  let badge = <span className="badge neutral">جاهز للبدء</span>;
                  if (summary.active) {
                    const activeLabel =
                      summary.active.status === 'mcq_in_progress'
                        ? 'في مرحلة الأسئلة السريعة'
                        : summary.active.status === 'awaiting_defense'
                          ? 'بانتظار سؤال الدفاع'
                          : 'في المحرر العملي';
                    badge = (
                      <span className="badge info">
                        <Clock size={12} />
                        {activeLabel}
                      </span>
                    );
                  } else if (summary.passed) {
                    badge = (
                      <span className="badge success tabular-nums">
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
                      <span className="badge warning tabular-nums">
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
                    startStackAssessment(st.id);
                  };

                  return (
                    <article className="assessment-card panel" key={st.id}>
                      <div className="assessment-card-top">
                        <span className={`domain-icon ${st.color || 'blue'}`}>
                          <Icon size={24} />
                        </span>
                        {badge}
                      </div>

                      <h3>{st.name_ar}</h3>
                      <p>{st.description}</p>

                      <div className="stack-meta-line">
                        <span>{LANGUAGE_MODE_LABELS[st.language_mode] || st.language_mode}</span>
                        <span>·</span>
                        <span className="mono">{st.name_en}</span>
                      </div>

                      {competenciesPreview && (
                        <p className="stack-competency-preview">
                          <b>الكفاءات المختبرة:</b> {competenciesPreview}
                        </p>
                      )}

                      {summary.isLocked && countdown && (
                        <div className="notice warning" style={{ margin: '12px 0 0', padding: '10px 12px' }}>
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
                          10 أسئلة (5 د) · عملي (30 د) · دفاع (60ث)
                        </span>
                        <span>
                          <ShieldCheck size={14} />
                          التأهيل ≥ 70
                        </span>
                      </div>

                      <div className="assessment-actions">
                        <Button
                          variant={summary.active ? '' : 'secondary'}
                          loading={loadingSpecId === st.id}
                          disabled={summary.isLocked}
                          onClick={handleAction}
                        >
                          {!user
                            ? 'ابدأ رحلتك'
                            : summary.isLocked
                              ? 'مقفل خلال التأهيل'
                              : summary.active
                                ? 'استأنف الجلسة'
                                : summary.passed
                                  ? 'خض تحدياً جديداً'
                                  : summary.latest
                                    ? 'أعد الاختبار بكفاءات جديدة'
                                    : 'ابدأ اختبار الكفاءة'}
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
          </section>
        </>
      ) : !specializations.length ? (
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
            return (
              <article className="assessment-card panel" key={spec.id}>
                <div className="assessment-card-top">
                  <span className={`domain-icon ${getSpecColor(spec)}`}>
                    <Icon size={26} />
                  </span>
                  <span className="badge neutral">جاهز للبدء</span>
                </div>
                <h3>{spec.name_ar}</h3>
                <p>{spec.description}</p>
                <div className="skill-tags">
                  <span>{TASK_FORMAT_LABELS[spec.task_format] || spec.task_format}</span>
                </div>
                <div className="assessment-actions">
                  <Button
                    variant="secondary"
                    loading={loadingSpecId === spec.id}
                    disabled={summary.isLocked}
                    onClick={() => startPracticalAssessment(spec.id)}
                  >
                    ابدأ الاختبار العملي
                    <ArrowLeft size={16} />
                  </Button>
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
            description="راجع تقارير التقييم التفصيلية وتفصيل الأوزان الأربعة والمسارات العلاجية."
          />
          <div className="panel application-list">
            {completedAttempts.map((att) => {
              const title =
                att.part2_task_payload?.title ||
                att.task_payload?.title ||
                stackName(att.stack_id, stacks, att.specialization_id, specializations);
              const label = stackName(att.stack_id, stacks, att.specialization_id, specializations);
              return (
                <article className="application-row" key={att.id}>
                  <span className={`company-logo tabular-nums ${att.status === 'passed' ? 'green' : 'orange'}`}>
                    {att.skill_score}
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <p>
                      {label} · {new Date(att.created_at).toLocaleDateString('ar-SA', { dateStyle: 'medium' })} ·{' '}
                      الموثوقية: {att.integrity_level}
                      {att.scores_breakdown && typeof att.mcq_correct_count === 'number'
                        ? ` · الأسئلة السريعة: ${att.mcq_correct_count}/10`
                        : ''}
                    </p>
                  </div>
                  <span className={`badge ${getIntegrityBadgeClass(att.integrity_level)} tabular-nums`}>
                    {att.status === 'passed' ? 'مؤهل' : 'مسار علاجي'} · {att.skill_score}%
                  </span>
                  <Button variant="secondary" onClick={() => openAttemptResult(att.id)}>
                    <Eye size={15} />
                    التقرير
                  </Button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <div className="notice">
        <Lightbulb size={18} />
        <span>
          إذا لم تجتز المحاولة بدرجة 70 فأعلى، سيولّد المحرك الذكي خطة علاجية مركّزة على ثغرات حلك لمدة
          3–14 يوماً قبل فتح محاولة جديدة بكفاءات مختلفة تماماً من مصفوفة التقنية.
        </span>
      </div>
    </>
  );
}
