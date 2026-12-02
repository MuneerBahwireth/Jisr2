import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BriefcaseBusiness,
  Building2,
  CheckCheck,
  CheckCircle2,
  Eye,
  LoaderCircle,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiGet, apiPatch, apiPost } from '../api/client.js';
import { useApp } from '../context/AuthContext.jsx';
import { ProofOfCompetenceModal } from '../components/ProofOfCompetenceModal.jsx';
import { Avatar, Button, Empty, Modal, PageHead, SectionHead } from '../components/UI.jsx';
import {
  STATUS_NAMES,
  getIntegrityBadgeClass,
  specializationName,
} from '../utils/helpers.js';

export function CandidatesPage() {
  const { user, specializations, setAuthModal, go, notify } = useApp();
  const [specId, setSpecId] = useState('');
  const [q, setQ] = useState('');
  const [min, setMin] = useState('70');
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [onlySaved, setOnlySaved] = useState(false);
  const [openedProof, setOpenedProof] = useState(null);

  const loadCandidates = useCallback(async () => {
    if (user?.role !== 'company') return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ specializationId: specId, q, min });
      const res = await apiGet(`/candidates?${params.toString()}`);
      setCandidates(res.candidates || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [user?.role, specId, q, min]);

  useEffect(() => {
    const timer = window.setTimeout(loadCandidates, 200);
    return () => window.clearTimeout(timer);
  }, [loadCandidates]);

  async function toggleShortlist(c) {
    try {
      await apiPost('/shortlist', {
        graduateId: c.id,
        specializationId: c.specialization_id,
      });
      await loadCandidates();
      notify(c.shortlisted ? 'أُزيل المرشح من قائمتك.' : 'أُضيف المرشح إلى قائمتك المختصرة.');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const visibleCandidates = candidates.filter((c) => !onlySaved || c.shortlisted);

  return (
    <>
      <PageHead
        eyebrow="أشخاص يصنعون فرقاً"
        title="الموهبة القادمة لفريقك، هنا"
        description="مرشحون أثبتوا كفاءتهم بمهمة عملية ودفاع فوري (Skill Score ≥ 70) ووافقوا على الظهور للشركات."
        action={
          user?.role === 'company' ? (
            <Button onClick={() => go('company')}>
              <Plus size={17} />
              أضف فرصة
            </Button>
          ) : null
        }
      />

      <div className="company-hero">
        <div>
          <span className="eyebrow">قرار توظيف مبني على الدليل</span>
          <h2>
            إمكانات جديدة.
            <br />
            كفاءة عملية يمكنك فحصها.
          </h2>
          <p>
            افحص الحل العملي وإجابة سؤال الدفاع ومؤشر الموثوقية، وولّد ملخص ملاءمة تنفيذي عبر Google Gemini.
          </p>
          {!user && (
            <Button onClick={() => setAuthModal({ mode: 'register', role: 'company' })}>
              انضم كشركة <ArrowLeft size={17} />
            </Button>
          )}
        </div>
        <div className="talent-visual">
          <div className="talent-card">
            <span className="talent-card-icon">
              <Users size={30} />
            </span>
            <b>إثبات الكفاءة</b>
            <span>مهمة عملية + دفاع 60 ثانية</span>
            <div className="talent-bars">
              <i />
              <i />
              <i />
            </div>
            <span className="badge success">
              <ShieldCheck size={14} />
              درجة التأهيل ≥ 70
            </span>
          </div>
          <span className="talent-orbit one" />
          <span className="talent-orbit two" />
        </div>
      </div>

      {user?.role === 'company' ? (
        <>
          <div className="filter-bar">
            <label className="field-search">
              <Search size={17} />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="البحث عن مرشح"
                placeholder="الاسم، التخصص الجامعي، المدينة، أو المهمة..."
              />
            </label>

            <select
              aria-label="تخصص المرشحين"
              value={specId}
              onChange={(e) => setSpecId(e.target.value)}
            >
              <option value="">كل التخصصات</option>
              {specializations.map((spec) => (
                <option key={spec.id} value={spec.id}>
                  {spec.name_ar}
                </option>
              ))}
            </select>

            <select
              aria-label="الحد الأدنى للدرجة"
              value={min}
              onChange={(e) => setMin(e.target.value)}
            >
              {[70, 80, 90, 95].map((n) => (
                <option value={n} key={n}>
                  {n} فأعلى
                </option>
              ))}
            </select>

            <button
              type="button"
              className={`btn ${onlySaved ? '' : 'secondary'}`}
              onClick={() => setOnlySaved((s) => !s)}
            >
              <Bookmark size={16} />
              قائمتي المختصرة
            </button>
          </div>

          <div className="result-count">
            <span>{visibleCandidates.length} مرشح مؤهل</span>
            <span>الأعلى درجة أولاً</span>
          </div>

          {loading ? (
            <div className="loading-state">
              <LoaderCircle className="spin" />
              نبحث عن الكفاءات المؤهلة...
            </div>
          ) : error ? (
            <Empty
              title="تعذّر تحميل المرشحين"
              description={error}
              action={<Button onClick={loadCandidates}>أعد المحاولة</Button>}
            />
          ) : visibleCandidates.length ? (
            <div className="candidate-grid">
              {visibleCandidates.map((c) => (
                <article key={`${c.id}-${c.specialization_id}`} className="candidate-card panel">
                  <div className="candidate-top">
                    <Avatar name={c.name} size="lg" />
                    <b className="candidate-score tabular-nums">
                      {c.skill_score}
                      <small>/100</small>
                    </b>
                  </div>

                  <h3>{c.name}</h3>
                  <p>
                    {c.major}
                    {c.city ? ` · ${c.city}` : ''}
                  </p>

                  <div className="candidate-meta-row">
                    <span className="badge success">
                      <CheckCircle2 size={13} />
                      {specializationName(c.specialization_id, specializations)}
                    </span>
                    <span className={`badge ${getIntegrityBadgeClass(c.integrity_level)}`}>
                      <ShieldCheck size={12} />
                      {c.integrity_level}
                    </span>
                  </div>

                  <p className="candidate-bio">
                    {c.bio || c.task_title || 'خريج أثبت كفاءته العملية ويبحث عن بداية مهنية تصنع فرقاً.'}
                  </p>

                  <div className="candidate-actions">
                    <Button
                      onClick={() =>
                        setOpenedProof({ graduateId: c.id, attemptId: c.attempt_id })
                      }
                    >
                      <Eye size={16} />
                      ملف إثبات الكفاءة وملخص الملاءمة
                    </Button>

                    <Button
                      variant={c.shortlisted ? '' : 'secondary'}
                      onClick={() => toggleShortlist(c)}
                    >
                      <Bookmark size={16} fill={c.shortlisted ? 'currentColor' : 'none'} />
                      {c.shortlisted ? 'في قائمتك المختصرة' : 'أضف إلى القائمة المختصرة'}
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty
              icon={Users}
              title="مساحة تنتظر الكفاءات"
              description="ستظهر ملفات الخريجين بعد اجتياز اختباراتهم العملية بدرجة 70 فأعلى وموافقتهم على الظهور."
            />
          )}

          {openedProof && (
            <ProofOfCompetenceModal
              graduateId={openedProof.graduateId}
              attemptId={openedProof.attemptId}
              onClose={() => setOpenedProof(null)}
              onShortlistChanged={loadCandidates}
            />
          )}
        </>
      ) : (
        <div className="company-cta panel">
          <ShieldCheck size={27} />
          <div>
            <h3>{user ? 'أنت الآن في مساحة الشركات' : 'رؤية أوضح تبدأ بحساب شركة'}</h3>
            <p>
              {user
                ? 'لعرض المرشحين وملفات إثبات الكفاءة، استخدم حساب شركة مستقل.'
                : 'أنشئ حساب شركة لتصفح ملفات الخريجين المؤهلين ونشر فرص فريقك.'}
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() =>
              user ? go('opportunities') : setAuthModal({ mode: 'register', role: 'company' })
            }
          >
            {user ? 'اكتشف الفرص' : 'إنشاء حساب شركة'}
            <ArrowLeft size={16} />
          </Button>
        </div>
      )}
    </>
  );
}

function PublishOpportunityForm({ onSubmit, busy }) {
  const { specializations } = useApp();

  return (
    <form onSubmit={onSubmit} className="publish-form">
      <p className="form-hint">اكتب تفاصيل واضحة تساعد الخريج المؤهل على معرفة ما سينجزه في الفرصة.</p>
      <div className="form-grid">
        <label className="full">
          عنوان الفرصة
          <input
            name="title"
            placeholder="مثال: متدرب تطوير ويب Full-Stack"
            required
            minLength={3}
            maxLength={120}
          />
        </label>

        <label>
          التخصص التقني المطلوب
          <select name="specializationId" required>
            {specializations.map((spec) => (
              <option key={spec.id} value={spec.id}>
                {spec.name_ar}
              </option>
            ))}
          </select>
        </label>

        <label>
          نوع الفرصة
          <select name="type">
            {['تدريب تعاوني', 'مشروع عملي', 'تدريب مهني', 'وظيفة مبتدئة'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>

        <label>
          المدينة
          <input name="location" placeholder="الرياض، أو عن بُعد" required maxLength={80} />
        </label>

        <label>
          نمط العمل
          <select name="mode">
            {['حضوري', 'هجين', 'عن بُعد'].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>

        <label className="full">
          المدة
          <input name="duration" required maxLength={80} placeholder="مثال: 3 أشهر" />
        </label>

        <label className="full">
          وصف الفرصة
          <textarea
            name="description"
            required
            minLength={10}
            rows={4}
            maxLength={2500}
            placeholder="عرّف بالمشروع والمهام وما سيكتسبه الخريج..."
          />
        </label>

        <label className="full">
          المتطلبات
          <textarea
            name="requirements"
            rows={3}
            maxLength={1200}
            placeholder="اكتب كل متطلب في سطر مستقل"
          />
        </label>
      </div>

      <div className="form-footer">
        <span className="muted">ستظهر الفرصة فور النشر للخريجين المجتازين لهذا التخصص.</span>
        <Button type="submit" loading={busy}>
          نشر الفرصة <Send size={16} />
        </Button>
      </div>
    </form>
  );
}

export function CompanyDashboard() {
  const { user, go, notify, refreshBootstrap } = useApp();
  const [data, setData] = useState({ opportunities: [], applications: [] });
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadCompany = useCallback(async () => {
    if (user?.role !== 'company') return;
    try {
      setData(await apiGet('/company'));
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [user?.role, notify]);

  useEffect(() => {
    void loadCompany();
  }, [loadCompany]);

  async function handleCreate(e) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    try {
      await apiPost('/opportunities', form);
      await loadCompany();
      await refreshBootstrap();
      setModalOpen(false);
      notify('نُشرت فرصتك، ويمكن للخريجين المؤهلين التقدّم لها.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusChange(appId, status) {
    try {
      await apiPatch(`/company/applications/${appId}`, { status });
      await loadCompany();
      notify('تم تحديث حالة الطلب.');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  return (
    <>
      <PageHead
        eyebrow="خبرة تبدأ، وفريق ينمو"
        title="فرص شركتي"
        description="انشر الفرص، واستقبل طلبات الخريجين المؤهلين، وتابع المرشحين."
        action={
          user?.role === 'company' ? (
            <Button onClick={() => setModalOpen(true)}>
              <Plus size={17} />
              نشر فرصة جديدة
            </Button>
          ) : null
        }
      />

      {user?.role !== 'company' ? (
        <Empty
          icon={Building2}
          title="مساحة مخصصة للشركات"
          description="تعرّف على كفاءات موثقة وانشر فرص فريقك القادم."
          action={
            <Button onClick={() => go('candidates')}>
              انتقل لمساحة الشركات <ArrowLeft size={17} />
            </Button>
          }
        />
      ) : loading ? (
        <div className="loading-state">
          <LoaderCircle className="spin" />
        </div>
      ) : (
        <>
          <div className="company-metrics">
            <div className="panel">
              <BriefcaseBusiness />
              <b>{data.opportunities.length}</b>
              <span>فرص منشورة</span>
            </div>
            <div className="panel">
              <Send />
              <b>{data.applications.length}</b>
              <span>طلبات مستلمة</span>
            </div>
            <div className="panel">
              <CheckCheck />
              <b>{data.applications.filter((a) => a.status === 'accepted').length}</b>
              <span>مرشحون مقبولون</span>
            </div>
          </div>

          <SectionHead title="الفرص التي نشرتها" />
          {!data.opportunities.length ? (
            <Empty
              title="افتح باباً لخبرة جديدة"
              description="انشر أول فرصة تدريب أو مشروع عملي لتصل إلى الخريجين المؤهلين."
              action={
                <Button onClick={() => setModalOpen(true)}>
                  <Plus size={17} />
                  نشر فرصة
                </Button>
              }
            />
          ) : (
            <div className="panel application-list">
              {data.opportunities.map((o) => (
                <article className="application-row" key={o.id}>
                  <span className="company-logo green">
                    <BriefcaseBusiness size={23} />
                  </span>
                  <div>
                    <h3>{o.title}</h3>
                    <p>
                      {o.location} · {o.type}
                    </p>
                  </div>
                  <span className="badge success">
                    {data.applications.filter((a) => a.opportunity_id === o.id).length} طلب
                  </span>
                </article>
              ))}
            </div>
          )}

          <SectionHead title="طلبات الخريجين" />
          {!data.applications.length ? (
            <div className="panel muted-block">
              ستظهر طلبات الخريجين المؤهلين هنا بعد التقدّم لفرصك.
            </div>
          ) : (
            <div className="panel application-list">
              {data.applications.map((a) => (
                <article className="application-row" key={a.id}>
                  <Avatar name={a.name} />
                  <div>
                    <h3>{a.name}</h3>
                    <p>
                      {a.major} · {data.opportunities.find((o) => o.id === a.opportunity_id)?.title}
                    </p>
                    {a.note && <p className="application-note">{a.note}</p>}
                  </div>
                  <select
                    aria-label={`حالة طلب ${a.name}`}
                    value={a.status}
                    onChange={(e) => handleStatusChange(a.id, e.target.value)}
                  >
                    {['pending', 'shortlisted', 'accepted', 'rejected'].map((s) => (
                      <option key={s} value={s}>
                        {STATUS_NAMES[s]}
                      </option>
                    ))}
                  </select>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {modalOpen && (
        <Modal title="فرصة جديدة، بداية جديدة" close={() => !busy && setModalOpen(false)} wide>
          <PublishOpportunityForm onSubmit={handleCreate} busy={busy} />
        </Modal>
      )}
    </>
  );
}
