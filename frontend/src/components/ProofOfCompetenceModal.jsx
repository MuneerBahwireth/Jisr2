import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  Code2,
  LoaderCircle,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { apiGet, apiPost } from '../api/client.js';
import { useApp } from '../context/AuthContext.jsx';
import { getIntegrityBadgeClass, stackName } from '../utils/helpers.js';
import { Button, Modal } from './UI.jsx';

/**
 * Proof of Competence Modal for Company Portal (v2.0 4-Axis + Dual Code Viewer + Legacy Fallback).
 */
export function ProofOfCompetenceModal({ graduateId, attemptId, onClose, onShortlistChanged }) {
  const { stacks, specializations, notify } = useApp();
  const [proof, setProof] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [roleNeed, setRoleNeed] = useState('');
  const [generatingFit, setGeneratingFit] = useState(false);
  const [togglingShortlist, setTogglingShortlist] = useState(false);
  const [codeTab, setCodeTab] = useState('part1');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setCodeTab('part1');
    apiGet(`/candidates/${graduateId}/proof/${attemptId}`)
      .then((data) => {
        if (active) setProof(data);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [graduateId, attemptId]);

  async function handleGenerateFit(e) {
    e.preventDefault();
    if (!proof) return;
    setGeneratingFit(true);
    try {
      const res = await apiPost(`/candidates/${graduateId}/fit-summary`, {
        attemptId: proof.attempt.id,
        roleNeed,
      });
      setProof((prev) =>
        prev
          ? {
              ...prev,
              attempt: {
                ...prev.attempt,
                ai_fit_summary: res.fit_summary,
                recommended_interview_focus: res.recommended_interview_focus,
              },
            }
          : prev
      );
      notify(
        res.usedFallback
          ? 'تم توليد ملخص الملاءمة (الوضع الاحتياطي).'
          : 'تم توليد ملخص الملاءمة التنفيذي عبر Google Gemini.'
      );
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setGeneratingFit(false);
    }
  }

  async function handleToggleShortlist() {
    if (!proof) return;
    setTogglingShortlist(true);
    try {
      const res = await apiPost('/shortlist', {
        graduateId: proof.candidate.id,
        specializationId: proof.attempt.specialization_id,
      });
      setProof((prev) => (prev ? { ...prev, shortlisted: res.shortlisted } : prev));
      onShortlistChanged?.();
      notify(res.shortlisted ? 'أُضيف المرشح إلى قائمتك المختصرة.' : 'أُزيل المرشح من قائمتك المختصرة.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setTogglingShortlist(false);
    }
  }

  const att = proof?.attempt || null;
  const hasMultiPartCode = Boolean(att?.part1_submitted_code || att?.part2_submitted_code);
  const displayedCode = hasMultiPartCode
    ? codeTab === 'part1'
      ? att?.part1_submitted_code || ''
      : att?.part2_submitted_code || ''
    : att?.submitted_solution || '';
  const codeLines = displayedCode.split('\n');
  const breakdown = att?.scores_breakdown || null;
  const specLabel = att
    ? stackName(att.stack_id, stacks, att.specialization_id, specializations)
    : '';
  const targetedPartLabel =
    att?.targeted_part_for_defense === 'part1'
      ? 'الجزء الأول: التشخيص والإصلاح'
      : att?.targeted_part_for_defense === 'part2'
        ? 'الجزء الثاني: البناء العملي'
        : '';

  return (
    <Modal title="ملف إثبات الكفاءة الموثّق (Proof of Competence)" close={onClose} wide>
      {loading ? (
        <div className="loading-state">
          <LoaderCircle className="spin" />
          جارٍ تحميل ملف إثبات الكفاءة...
        </div>
      ) : error || !proof ? (
        <div className="proof-body">
          <div className="form-error" role="alert">
            <AlertCircle size={17} />
            {error || 'تعذّر تحميل ملف المرشح.'}
          </div>
        </div>
      ) : (
        <>
          <div className="proof-body">
            <div>
              <span className="eyebrow">
                {specLabel} · #{att.topic_tag}
              </span>
              <h2 style={{ fontSize: 22, color: '#2c3d31', marginTop: 4 }}>{proof.candidate.name}</h2>
              <p className="muted" style={{ marginTop: 4 }}>
                {proof.candidate.major}
                {proof.candidate.city ? ` · ${proof.candidate.city}` : ''}
              </p>
            </div>

            <div className="proof-metrics">
              <div className="proof-metric-box">
                <small>الدرجة الموثّقة (Skill Score)</small>
                <strong className="tabular-nums">{att.skill_score} / 100</strong>
                {typeof att.mcq_correct_count === 'number' && (
                  <small className="tabular-nums">الأسئلة السريعة: {att.mcq_correct_count}/10</small>
                )}
              </div>
              <div className="proof-metric-box">
                <small>مؤشر الموثوقية (Integrity)</small>
                <div>
                  <span className={`badge ${getIntegrityBadgeClass(att.integrity_level)}`}>
                    <ShieldCheck size={13} />
                    {att.integrity_level}
                  </span>
                </div>
                <small style={{ marginTop: 4 }}>
                  تبويب: {att.tab_switches_count} · لصق مرفوض: {att.paste_attempts_blocked}
                </small>
              </div>
              <div className="proof-metric-box">
                <small>الدفاع الفوري عن الكود</small>
                <strong className="tabular-nums">{att.defense_time_used_sec ?? 0} ثانية</strong>
                <small>ضمن مهلة التحقق (60 ثانية)</small>
              </div>
            </div>

            {breakdown && (
              <section className="panel detail-panel breakdown-panel" style={{ padding: 16 }}>
                <h3 style={{ marginBottom: 10 }}>تفصيل المحاور الأربعة الموزونة</h3>
                <div className="breakdown-bars compact">
                  {[
                    {
                      key: 'mcq',
                      label: 'الأسئلة التطبيقية (20%)',
                      raw: breakdown.mcq?.raw ?? att.mcq_score ?? 0,
                      extra:
                        typeof att.mcq_correct_count === 'number'
                          ? `${att.mcq_correct_count}/10`
                          : null,
                    },
                    { key: 'debugging', label: 'التشخيص والإصلاح (25%)', raw: breakdown.debugging?.raw ?? 0 },
                    { key: 'implementation', label: 'البناء العملي (40%)', raw: breakdown.implementation?.raw ?? 0 },
                    { key: 'defense', label: 'الدفاع الفوري (15%)', raw: breakdown.defense?.raw ?? 0 },
                  ].map((axis) => (
                    <div className="breakdown-row" key={axis.key}>
                      <div className="breakdown-row-head">
                        <span>{axis.label}</span>
                        <span className="mono tabular-nums">
                          {axis.extra ? `${axis.extra} · ` : ''}
                          <strong>{axis.raw}%</strong>
                        </span>
                      </div>
                      <div className="breakdown-track" aria-hidden="true">
                        <div
                          className={`breakdown-fill ${axis.raw >= 70 ? 'good' : axis.raw >= 50 ? 'mid' : 'low'}`}
                          style={{ width: `${Math.max(4, Math.min(100, axis.raw))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* AI Fit Summary Box */}
            <section className="fit-summary-box">
              <h3>
                <Sparkles size={16} />
                ملخص ملاءمة المرشح للوظيفة (AI Fit Summary)
              </h3>

              {att.ai_fit_summary ? (
                <>
                  <p>{att.ai_fit_summary}</p>
                  {att.recommended_interview_focus && (
                    <p style={{ fontSize: 12, color: '#6b7f5e', borderTop: '1px solid #e1ecd4', paddingTop: 10 }}>
                      <b>محور مقترح للمقابلة الفنية:</b> {att.recommended_interview_focus}
                    </p>
                  )}
                </>
              ) : (
                <p style={{ color: '#7c916b' }}>
                  لم يُولّد ملخص ملاءمة تنفيذي بعد. يمكنك إدخال متطلب الوظيفة (اختياري) وتوليده فورياً عبر Google Gemini.
                </p>
              )}

              <form className="fit-summary-form" onSubmit={handleGenerateFit}>
                <input
                  value={roleNeed}
                  maxLength={300}
                  onChange={(e) => setRoleNeed(e.target.value)}
                  placeholder="مثال: مطور React / Laravel لمنصة تجارة إلكترونية..."
                  aria-label="متطلب الوظيفة المحدد"
                />
                <Button type="submit" variant="secondary" loading={generatingFit}>
                  <RefreshCw size={15} />
                  {att.ai_fit_summary ? 'تحديث الملخص' : 'توليد ملخص الملاءمة'}
                </Button>
              </form>
            </section>

            {/* Strengths & Gaps */}
            <div className="two-col-grid">
              <div className="panel detail-panel">
                <h3>
                  <CheckCircle2 size={16} />
                  نقاط القوة المرصودة
                </h3>
                <ul className="detail-list">
                  {(att.strengths || []).map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              </div>

              <div className="panel detail-panel warning-title">
                <h3>
                  <XCircle size={16} />
                  الثغرات ومجالات التحسين
                </h3>
                {att.gaps?.length ? (
                  <ul className="detail-list">
                    {att.gaps.map((item, idx) => (
                      <li key={idx}>• {item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">لم تُرصد ثغرات جوهرية.</p>
                )}
              </div>
            </div>

            {/* 60-Second Defense Q&A */}
            <section className="panel detail-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h3>
                  <MessageSquare size={16} />
                  إثبات الفهم — سؤال الدفاع (60 ثانية) وإجابة المرشح
                </h3>
                {targetedPartLabel && <span className="badge info">{targetedPartLabel}</span>}
              </div>
              <p style={{ fontSize: 13, color: '#5c754c', lineHeight: 1.9 }}>
                <b>السؤال:</b> {att.defense_question}
              </p>
              <div className="defense-question-box" style={{ padding: 14 }}>
                <span className="eyebrow">إجابة المرشح:</span>
                <p style={{ fontSize: 13 }}>{att.defense_answer}</p>
              </div>
              {att.defense_assessment && (
                <p style={{ fontSize: 12, color: '#6b7f5e' }}>
                  <b>تقييم المقيّم:</b> {att.defense_assessment}
                </p>
              )}
            </section>

            {/* Submitted Solution Code Viewer (Dual Part 1 / Part 2 OR Legacy) */}
            <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: 14, color: '#3d695b', display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Code2 size={16} />
                  عينة الحل العملي المُسلّم ({att.part2_task_payload?.title || att.task_payload?.title})
                </h3>

                {hasMultiPartCode && (
                  <div className="proof-code-tabs" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={codeTab === 'part1'}
                      className={codeTab === 'part1' ? 'active' : ''}
                      onClick={() => setCodeTab('part1')}
                    >
                      الجزء 1: التشخيص والإصلاح
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={codeTab === 'part2'}
                      className={codeTab === 'part2' ? 'active' : ''}
                      onClick={() => setCodeTab('part2')}
                    >
                      الجزء 2: البناء العملي
                    </button>
                  </div>
                )}
              </div>

              {hasMultiPartCode && codeTab === 'part1' && att.part1_explanation && (
                <div className="defense-question-box" style={{ padding: 12 }}>
                  <span className="eyebrow">تبرير المرشح للإصلاح:</span>
                  <p style={{ fontSize: 13 }}>{att.part1_explanation}</p>
                </div>
              )}

              <div className="code-viewer">
                <div className="code-gutter" aria-hidden="true">
                  {codeLines.map((_, idx) => (
                    <div key={idx + 1}>{idx + 1}</div>
                  ))}
                </div>
                <pre>
                  <code>{displayedCode}</code>
                </pre>
              </div>
            </section>
          </div>

          <div className="op-detail-footer">
            <Button variant="secondary" onClick={onClose}>
              إغلاق
            </Button>
            <Button
              variant={proof.shortlisted ? 'secondary' : ''}
              loading={togglingShortlist}
              onClick={handleToggleShortlist}
            >
              <Bookmark size={16} fill={proof.shortlisted ? 'currentColor' : 'none'} />
              {proof.shortlisted ? 'في قائمتك المختصرة (إزالة)' : 'إضافة المرشح للقائمة المختصرة'}
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
