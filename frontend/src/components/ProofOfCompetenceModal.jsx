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
import { getIntegrityBadgeClass, specializationName } from '../utils/helpers.js';
import { Button, Modal } from './UI.jsx';

/**
 * Proof of Competence Modal for Company Portal (ported from Jisr-main/src/components/ProofOfCompetenceModal.tsx,
 * styled in JISR Frontend's warm light palette).
 */
export function ProofOfCompetenceModal({ graduateId, attemptId, onClose, onShortlistChanged }) {
  const { specializations, notify } = useApp();
  const [proof, setProof] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [roleNeed, setRoleNeed] = useState('');
  const [generatingFit, setGeneratingFit] = useState(false);
  const [togglingShortlist, setTogglingShortlist] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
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

  const codeLines = (proof?.attempt?.submitted_solution || '').split('\n');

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
                {specializationName(proof.attempt.specialization_id, specializations)} · #
                {proof.attempt.topic_tag}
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
                <strong className="tabular-nums">{proof.attempt.skill_score} / 100</strong>
              </div>
              <div className="proof-metric-box">
                <small>مؤشر الموثوقية (Integrity)</small>
                <div>
                  <span className={`badge ${getIntegrityBadgeClass(proof.attempt.integrity_level)}`}>
                    <ShieldCheck size={13} />
                    {proof.attempt.integrity_level}
                  </span>
                </div>
                <small style={{ marginTop: 4 }}>
                  تبويب: {proof.attempt.tab_switches_count} · لصق مرفوض: {proof.attempt.paste_attempts_blocked}
                </small>
              </div>
              <div className="proof-metric-box">
                <small>الدفاع الفوري عن الكود</small>
                <strong className="tabular-nums">{proof.attempt.defense_time_used_sec ?? 0} ثانية</strong>
                <small>ضمن مهلة التحقق (60 ثانية)</small>
              </div>
            </div>

            {/* AI Fit Summary Box */}
            <section className="fit-summary-box">
              <h3>
                <Sparkles size={16} />
                ملخص ملاءمة المرشح للوظيفة (AI Fit Summary)
              </h3>

              {proof.attempt.ai_fit_summary ? (
                <>
                  <p>{proof.attempt.ai_fit_summary}</p>
                  {proof.attempt.recommended_interview_focus && (
                    <p style={{ fontSize: 12, color: '#6b7f5e', borderTop: '1px solid #e1ecd4', paddingTop: 10 }}>
                      <b>محور مقترح للمقابلة الفنية:</b> {proof.attempt.recommended_interview_focus}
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
                  placeholder="مثال: مطور Full-Stack React/Node لمنصة تجارة إلكترونية..."
                  aria-label="متطلب الوظيفة المحدد"
                />
                <Button type="submit" variant="secondary" loading={generatingFit}>
                  <RefreshCw size={15} />
                  {proof.attempt.ai_fit_summary ? 'تحديث الملخص' : 'توليد ملخص الملاءمة'}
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
                  {(proof.attempt.strengths || []).map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              </div>

              <div className="panel detail-panel warning-title">
                <h3>
                  <XCircle size={16} />
                  الثغرات ومجالات التحسين
                </h3>
                {proof.attempt.gaps?.length ? (
                  <ul className="detail-list">
                    {proof.attempt.gaps.map((item, idx) => (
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
              <h3>
                <MessageSquare size={16} />
                إثبات الفهم — سؤال الدفاع (60 ثانية) وإجابة المرشح
              </h3>
              <p style={{ fontSize: 13, color: '#5c754c', lineHeight: 1.9 }}>
                <b>السؤال:</b> {proof.attempt.defense_question}
              </p>
              <div className="defense-question-box" style={{ padding: 14 }}>
                <span className="eyebrow">إجابة المرشح:</span>
                <p style={{ fontSize: 13 }}>{proof.attempt.defense_answer}</p>
              </div>
              {proof.attempt.defense_assessment && (
                <p style={{ fontSize: 12, color: '#6b7f5e' }}>
                  <b>تقييم المقيّم:</b> {proof.attempt.defense_assessment}
                </p>
              )}
            </section>

            {/* Submitted Solution Code Viewer */}
            <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <h3 style={{ fontSize: 14, color: '#3d695b', display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Code2 size={16} />
                  عينة الحل العملي المُسلّم ({proof.attempt.task_payload?.title})
                </h3>
              </div>
              <div className="code-viewer">
                <div className="code-gutter" aria-hidden="true">
                  {codeLines.map((_, idx) => (
                    <div key={idx + 1}>{idx + 1}</div>
                  ))}
                </div>
                <pre>
                  <code>{proof.attempt.submitted_solution}</code>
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
