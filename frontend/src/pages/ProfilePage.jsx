import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, ShieldCheck } from 'lucide-react';
import { apiPut } from '../api/client.js';
import { useApp } from '../context/AuthContext.jsx';
import { AuthGate, Avatar, Button, PageHead } from '../components/UI.jsx';
import { getSpecIcon } from '../utils/helpers.js';

export function ProfilePage() {
  const { user, specializations, setUser, notify, me, go, refreshMe } = useApp();
  const [form, setForm] = useState(user || {});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setForm(user || {});
  }, [user]);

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
          description="أضف تخصصك وتخصصاتك التقنية، وخض الاختبار العملي لتصبح فرصتك القادمة أقرب."
        />
      </>
    );
  }

  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const selectedSpecs = form.specializations || [];

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiPut('/profile', {
        name: form.name || '',
        major: form.major || '',
        city: form.city || '',
        bio: form.bio || '',
        specializations: selectedSpecs,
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
                التخصص الجامعي
                <input
                  required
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
              <h3>التخصصات التقنية التي تطمح إليها</h3>
              <p className="form-hint">اختر تخصصاً أو أكثر من التخصصات المفعّلة في المنصة.</p>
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

            {user.role === 'graduate' &&
              specializations.map((spec) => {
                const best = (me?.attempts || [])
                  .filter(
                    (a) =>
                      a.specialization_id === spec.id &&
                      (a.status === 'passed' || a.status === 'failed')
                  )
                  .sort((a, b) => (b.skill_score || 0) - (a.skill_score || 0))[0];
                return best ? (
                  <div className="score-item" key={spec.id}>
                    <span>{spec.name_ar}</span>
                    <b className={best.skill_score >= 70 ? 'text-green' : 'text-orange'}>
                      {best.skill_score}%
                    </b>
                  </div>
                ) : null;
              })}

            <Button
              variant="secondary"
              onClick={() =>
                go(user.role === 'company' ? 'candidates' : user.role === 'admin' ? 'admin' : 'assessments')
              }
            >
              {user.role === 'company'
                ? 'اكتشف المواهب'
                : user.role === 'admin'
                  ? 'إدارة التخصصات'
                  : 'قيّم مهاراتك عملياً'}
              <ArrowLeft size={16} />
            </Button>
          </section>
        </aside>
      </div>
    </>
  );
}
