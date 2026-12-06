import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, ShieldCheck } from 'lucide-react';
import { apiPut } from '../api/client.js';
import { useApp } from '../context/AuthContext.jsx';
import { AuthGate, Avatar, Button, PageHead } from '../components/UI.jsx';
import { getSpecIcon } from '../utils/helpers.js';

export function ProfilePage() {
  const { user, tracks, stacks, specializations, setUser, notify, me, go, refreshMe } = useApp();
  const [form, setForm] = useState(user || {});
  const [activeTrackId, setActiveTrackId] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setForm(
      user
        ? { ...user, major: user.major === 'غير محدد' ? '' : user.major || '' }
        : {}
    );
    setActiveTrackId(user?.selected_track_id || tracks[0]?.id || '');
  }, [user, tracks]);

  if (!user) {
    return (
      <>
        <PageHead
          eyebrow="قصتك المهنية تبدأ هنا"
          title="ملفك، انعكاس لكفاءتك"
          description="اجمع تخصصك ومهاراتك ودرجاتك الموثقة في مساحة واحدة."
        />
        <AuthGate
          title="عرّف الشركات بإمكاناتك"
          description="أضف تخصصك وتقنياتك العملية، وخض الاختبار العملي لتصبح فرصتك القادمة أقرب."
        />
      </>
    );
  }

  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const hasHierarchicalCatalog = tracks.length > 0 && stacks.length > 0;
  const selectedTrackId = activeTrackId || tracks[0]?.id || '';
  const selectedStacks = form.selected_stack_ids || [];
  const selectedSpecs = form.specializations || [];
  const visibleTrackStacks = stacks.filter((st) => st.track_id === selectedTrackId);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const derivedLegacySpecs = hasHierarchicalCatalog
        ? [
            ...new Set([
              ...selectedSpecs,
              ...selectedStacks
                .map((stId) => stacks.find((s) => s.id === stId)?.legacy_specialization_id)
                .filter(Boolean),
            ]),
          ]
        : selectedSpecs;

      const res = await apiPut('/profile', {
        name: form.name || '',
        major: form.major || '',
        city: form.city || '',
        bio: form.bio || '',
        specializations: derivedLegacySpecs,
        selected_track_id: hasHierarchicalCatalog ? selectedTrackId || null : null,
        selected_stack_ids: hasHierarchicalCatalog ? selectedStacks : [],
        visible: Boolean(form.visible),
        company: form.company || '',
      });
      setUser(res.user);
      await refreshMe();
      notify('تم حفظ ملفك. خطوتك القادمة تنتظرك.');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const bestScoreRows = [];
  if (user.role === 'graduate') {
    const completed = (me?.attempts || []).filter((a) => a.status === 'passed' || a.status === 'failed');
    const seenKeys = new Set();
    for (const st of stacks) {
      const best = completed
        .filter((a) => a.stack_id === st.id)
        .sort((a, b) => (b.skill_score || 0) - (a.skill_score || 0))[0];
      if (best) {
        seenKeys.add(`stack:${st.id}`);
        bestScoreRows.push({ key: `stack:${st.id}`, label: st.name_ar, score: best.skill_score });
      }
    }
    for (const spec of specializations) {
      const best = completed
        .filter((a) => !a.stack_id && a.specialization_id === spec.id)
        .sort((a, b) => (b.skill_score || 0) - (a.skill_score || 0))[0];
      if (best && !seenKeys.has(`spec:${spec.id}`)) {
        bestScoreRows.push({ key: `spec:${spec.id}`, label: spec.name_ar, score: best.skill_score });
      }
    }
  }

  return (
    <>
      <PageHead
        eyebrow="مساحة تحكي قصتك"
        title={user.role === 'company' ? 'ملف شركتك' : user.role === 'admin' ? 'ملف المشرف' : 'ملفك المهني'}
        description="حدّث معلوماتك، ودع كفاءتك العملية تعرّف الآخرين عليك."
      />

      <div className="profile-layout">
        <form className="panel profile-form" onSubmit={save}>
          <div className="profile-identity">
            <Avatar name={user.name} size="lg" />
            <div>
              <h2>{user.name}</h2>
              <p>{user.email}</p>
            </div>
            <span className="badge neutral">
              {user.role === 'admin' ? 'مشرف' : user.role === 'company' ? 'شركة' : 'خريج'}
            </span>
          </div>

          <h3>المعلومات الأساسية</h3>
          <div className="form-grid">
            <label>
              الاسم الكامل
              <input
                required
                maxLength={80}
                value={form.name || ''}
                onChange={(e) => update('name', e.target.value)}
              />
            </label>
            <label>
              المدينة
              <input
                maxLength={80}
                placeholder="مثال: الرياض"
                value={form.city || ''}
                onChange={(e) => update('city', e.target.value)}
              />
            </label>

            {user.role === 'graduate' && (
              <label className="full">
                التخصص الجامعي (اختياري)
                <input
                  maxLength={120}
                  placeholder="مثال: علوم الحاسب"
                  value={form.major || ''}
                  onChange={(e) => update('major', e.target.value)}
                />
              </label>
            )}

            {user.role === 'company' && (
              <label className="full">
                اسم الشركة
                <input
                  required
                  maxLength={120}
                  value={form.company || ''}
                  onChange={(e) => update('company', e.target.value)}
                />
              </label>
            )}

            <label className="full">
              نبذة {user.role === 'company' ? 'عن الشركة' : 'عنك ومشاريعك'}
              <textarea
                rows={4}
                maxLength={1200}
                value={form.bio || ''}
                placeholder="حدّثنا عن اهتماماتك ومشاريعك العملية..."
                onChange={(e) => update('bio', e.target.value)}
              />
              <small>{(form.bio || '').length}/1200</small>
            </label>
          </div>

          {user.role === 'graduate' && (
            <>
              <h3>المسار الرئيسي والتقنيات العملية</h3>
              <p className="form-hint">
                اختر المسار الهندسي الرئيسي ثم حدّد التقنيات الفعلية التي تتقنها وتستهدف اختبارها.
              </p>

              {hasHierarchicalCatalog ? (
                <>
                  <div className="auth-track-tabs" style={{ marginBottom: 12 }}>
                    {tracks.map((tr) => (
                      <button
                        key={tr.id}
                        type="button"
                        className={selectedTrackId === tr.id ? 'active' : ''}
                        onClick={() => {
                          setActiveTrackId(tr.id);
                          update('selected_track_id', tr.id);
                        }}
                      >
                        {tr.name_ar}
                      </button>
                    ))}
                  </div>

                  <div className="domain-choices">
                    {visibleTrackStacks.map((st) => {
                      const Icon = getSpecIcon(st.icon);
                      const checked = selectedStacks.includes(st.id);
                      return (
                        <label key={st.id} className={checked ? 'selected' : ''}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              update(
                                'selected_stack_ids',
                                checked
                                  ? selectedStacks.filter((x) => x !== st.id)
                                  : [...selectedStacks, st.id]
                              )
                            }
                          />
                          <Icon size={20} />
                          {st.name_ar}
                          {checked && <Check size={16} />}
                        </label>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="domain-choices">
                  {specializations.map((spec) => {
                    const Icon = getSpecIcon(spec.icon);
                    const checked = selectedSpecs.includes(spec.id);
                    return (
                      <label key={spec.id} className={checked ? 'selected' : ''}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            update(
                              'specializations',
                              checked
                                ? selectedSpecs.filter((x) => x !== spec.id)
                                : [...selectedSpecs, spec.id]
                            )
                          }
                        />
                        <Icon size={20} />
                        {spec.name_ar}
                        {checked && <Check size={16} />}
                      </label>
                    );
                  })}
                </div>
              )}

              <label className="visibility-choice">
                <input
                  type="checkbox"
                  checked={Boolean(form.visible)}
                  onChange={(e) => update('visible', e.target.checked)}
                />
                <span>
                  <b>أرغب في الظهور للشركات بعد التأهّل (Skill Score ≥ 70)</b>
                  <small>
                    تُعرض بيانات اسمك وتخصصك ومدينتك وملف إثبات الكفاءة للدرجات المجتازة للشركات
                    المسجّلة. لا يُعرض بريدك الإلكتروني مطلقاً.
                  </small>
                </span>
                <ShieldCheck size={22} />
              </label>
            </>
          )}

          <div className="form-footer">
            <span className="muted">
              <ShieldCheck size={15} />
              لا نطلب رقم الهوية أو بيانات حساسة.
            </span>
            <Button type="submit" loading={busy}>
              حفظ التغييرات <Check size={17} />
            </Button>
          </div>
        </form>

        <aside>
          <section className="panel profile-summary">
            <span className="mini-icon green">
              <ShieldCheck size={24} />
            </span>
            <h3>
              {user.role === 'company' ? 'ابنِ فريقاً يصنع الفرق' : 'كفاءات تستحق الظهور'}
            </h3>
            <p>
              {user.role === 'company'
                ? 'استعرض الخريجين المؤهلين وافحص ملفات إثبات الكفاءة الكاملة.'
                : 'كل اختبار عملي تجتازه بدرجة 70 فأعلى يوثّق كفاءتك أمام الشركات.'}
            </p>

            {bestScoreRows.map((row) => (
              <div className="score-item" key={row.key}>
                <span>{row.label}</span>
                <b className={`${row.score >= 70 ? 'text-green' : 'text-orange'} tabular-nums`}>
                  {row.score}%
                </b>
              </div>
            ))}

            <Button
              variant="secondary"
              onClick={() =>
                go(user.role === 'company' ? 'candidates' : user.role === 'admin' ? 'admin' : 'assessments')
              }
            >
              {user.role === 'company'
                ? 'اكتشف المواهب'
                : user.role === 'admin'
                  ? 'إدارة التقنيات'
                  : 'قيّم مهاراتك عملياً'}
              <ArrowLeft size={16} />
            </Button>
          </section>
        </aside>
      </div>
    </>
  );
}
