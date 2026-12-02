import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpLeft,
  Bookmark,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { apiPost } from '../api/client.js';
import { useApp } from '../context/AuthContext.jsx';
import { specializationName } from '../utils/helpers.js';
import { Button, Modal } from './UI.jsx';

export function OpportunityCard({ op, compact = false }) {
  const { openOpportunity, toggleSave, me } = useApp();
  const saved = me?.bookmarks?.includes(String(op.id));

  return (
    <article className={`opportunity-card ${compact ? 'compact' : ''}`}>
      <div className="op-card-top">
        <div className="company-identity">
          <span className={`company-logo ${op.color || 'blue'}`}>{op.logo || op.company?.[0] || 'ج'}</span>
          <div>
            <b>{op.company}</b>
            <span>{op.companyEn || op.company_en || 'شركة على جسر'}</span>
          </div>
        </div>
        <button
          type="button"
          className={`icon-button save-button ${saved ? 'is-saved' : ''}`}
          aria-label={saved ? 'إلغاء حفظ الفرصة' : 'حفظ الفرصة'}
          onClick={() => toggleSave(op.id)}
        >
          <Bookmark size={19} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>

      <button type="button" className="op-title" onClick={() => openOpportunity(op)}>
        {op.title}
      </button>

      <div className="op-location">
        <span>
          <MapPin size={13} />
          {op.location}
        </span>
        <i />
        <span>{op.mode}</span>
      </div>

      <div className="skill-tags">
        {(op.tags || []).slice(0, 3).map((tag) => (
          <span key={tag}>{tag}</span>
        ))}
      </div>

      <div className="op-card-bottom">
        <span className={`type-badge ${op.type === 'مشروع عملي' ? 'project' : ''}`}>{op.type}</span>
        <button type="button" onClick={() => openOpportunity(op)} aria-label={`تفاصيل ${op.title}`}>
          <ArrowUpLeft size={20} />
        </button>
      </div>
    </article>
  );
}

export function OpportunityModal() {
  const {
    selectedOpportunity: op,
    openOpportunity,
    user,
    specializations,
    me,
    setAuthModal,
    go,
    notify,
    refreshMe,
    toggleSave,
  } = useApp();

  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!op) return null;

  const close = () => {
    setNote('');
    setError('');
    openOpportunity(null);
  };

  const applied = me?.applications?.some((a) => a.opportunity_id === String(op.id));
  const qualified = me?.attempts?.some(
    (a) => a.specialization_id === op.specialization_id && a.status === 'passed' && a.skill_score >= 70
  );

  async function handleApply() {
    if (!user) {
      close();
      setAuthModal({ mode: 'register' });
      return;
    }
    if (!qualified) {
      close();
      go('assessments');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await apiPost('/applications', { opportunityId: String(op.id), note });
      await refreshMe();
      notify(
        res.demo
          ? 'تم حفظ طلبك التجريبي. لم يُرسل إلى جهة خارجية.'
          : 'تم إرسال طلبك إلى الشركة داخل المنصة.'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="فرصة جديدة لخبرتك" close={close} wide>
      <div className="op-detail-head">
        <span className={`company-logo large ${op.color || 'blue'}`}>{op.logo || op.company?.[0] || 'ج'}</span>
        <div>
          <span className="muted">
            {op.company} · {specializationName(op.specialization_id, specializations)}
          </span>
          <h2>{op.title}</h2>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label="حفظ الفرصة"
          onClick={() => toggleSave(op.id)}
        >
          <Bookmark
            size={21}
            fill={me?.bookmarks?.includes(String(op.id)) ? 'currentColor' : 'none'}
          />
        </button>
      </div>

      <div className="op-detail-meta">
        <span>
          <MapPin size={16} />
          {op.location}
        </span>
        <span>
          <BriefcaseBusiness size={16} />
          {op.type}
        </span>
        <span>
          <Clock size={16} />
          {op.duration}
        </span>
        <span>{op.mode}</span>
      </div>

      {op.demo && (
        <div className="notice warning">
          <AlertCircle size={17} />
          <span>
            فرصة توضيحية لتجربة المنصة. هذه الشركة والفرصة بيانات تجريبية، ولن يُرسل طلبك لأي جهة خارجية.
          </span>
        </div>
      )}

      <div className="op-detail-body">
        <h3>عن الفرصة</h3>
        <p>{op.description}</p>

        {!!op.requirements?.length && (
          <>
            <h3>ما نبحث عنه</h3>
            <ul>
              {op.requirements.map((req) => (
                <li key={req}>
                  <CheckCircle2 size={16} />
                  {req}
                </li>
              ))}
            </ul>
          </>
        )}

        {!!op.tags?.length && (
          <>
            <h3>مهارات تفتح لك الباب</h3>
            <div className="skill-tags">
              {op.tags.map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
          </>
        )}

        {user?.role === 'graduate' && !applied && qualified && (
          <label>
            لماذا تناسبك هذه الفرصة؟ <small>(اختياري)</small>
            <textarea
              rows={3}
              value={note}
              maxLength={1200}
              onChange={(e) => setNote(e.target.value)}
              placeholder="شاركنا باهتمامك أو بمشروع عملي أنجزته..."
            />
          </label>
        )}

        {error && (
          <div role="alert" className="form-error">
            <AlertCircle size={17} />
            {error}
          </div>
        )}
      </div>

      <div className="op-detail-footer">
        <span>
          <ShieldCheck size={18} />
          {applied
            ? 'طلبك محفوظ في مساحة طلباتي'
            : qualified
              ? 'اجتزت الاختبار العملي لهذا التخصص بدرجة 70 فأعلى'
              : 'التقديم يتطلب اجتياز الاختبار العملي للتخصص بدرجة 70 فأعلى'}
        </span>

        {user?.role === 'company' || user?.role === 'admin' ? (
          <Button variant="secondary" onClick={close}>
            إغلاق
          </Button>
        ) : (
          <Button loading={busy} disabled={applied} onClick={handleApply}>
            {applied ? (
              <>
                <Check size={16} />
                تم التقديم
              </>
            ) : !user ? (
              'سجّل حسابك للتقديم'
            ) : qualified ? (
              op.demo ? 'جرّب التقديم' : 'تقدّم للفرصة'
            ) : (
              'ابدأ الاختبار العملي'
            )}
            {!applied && <ArrowLeft size={16} />}
          </Button>
        )}
      </div>
    </Modal>
  );
}
