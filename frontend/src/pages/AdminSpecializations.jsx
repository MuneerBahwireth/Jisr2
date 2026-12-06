import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Edit3,
  Eye,
  KeyRound,
  Layers,
  LoaderCircle,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiGet, apiPatch, apiPost, apiPut, setSessionToken } from '../api/client.js';
import { useApp } from '../context/AuthContext.jsx';
import { Button, Modal, PageHead } from '../components/UI.jsx';
import {
  LANGUAGE_MODE_LABELS,
  TASK_FORMAT_LABELS,
  formatDate,
  getSpecColor,
  getSpecIcon,
  stackName,
  trackName,
} from '../utils/helpers.js';

const DEFAULT_TRACK_FORM = {
  id: '',
  name_ar: '',
  name_en: '',
  description: '',
  icon: 'Layers',
  is_active: true,
  sort_order: 50,
};

const DEFAULT_STACK_FORM = {
  id: '',
  track_id: 'track_frontend',
  legacy_specialization_id: 'web',
  name_ar: '',
  name_en: '',
  description: '',
  language_mode: 'javascript',
  icon: 'Code2',
  color: 'blue',
  is_active: true,
  sort_order: 20,
  system_prompt:
    'أنت مقيّم تقني أول معتمد في منصة «جِسر (Jisr)». صمّم مهام تشخيص وبناء عملية دقيقة بنفس لغة وإطار التقنية المختارة، وقيّم حل الخريج بموضوعية صارمة مع التحقق من الفهم في سؤال الدفاع الفوري.',
  rubric_criteria:
    '1. الأسئلة التطبيقية السريعة: 20%.\n2. تشخيص وإصلاح الكود المعطوب: 25%.\n3. بناء الميزة العملية وجودة الكود: 40%.\n4. الدفاع الفوري 60 ثانية: 15%.',
  competency_pool: [
    { title_ar: 'إدارة الحالة والأداء', tag: 'state_performance' },
    { title_ar: 'التحقق ومعالجة الأخطاء', tag: 'validation_error_handling' },
  ],
};

const DEFAULT_SPEC_FORM = {
  id: '',
  name_ar: '',
  name_en: '',
  description: '',
  icon: 'Code2',
  color: 'blue',
  task_format: 'code',
  is_active: true,
  sort_order: 10,
  system_prompt:
    'أنت مقيّم تقني أول معتمد في منصة «جِسر (Jisr)». مهمتك توليد مهام عملية واقعية وتقييم حلول الخريجين بموضوعية صارمة بناءً على الدليل، مع التحقق من الفهم الحقيقي عبر سؤال الدفاع السريع (60 ثانية).',
  rubric_criteria:
    '1. صحة المنطق وتحقيق المتطلبات الوظيفية: 40 درجة.\n2. جودة البنية ونظافة الحل وقابلية الصيانة: 25 درجة.\n3. معالجة الحالات الحدية والأخطاء: 20 درجة.\n4. إثبات الفهم في سؤال الدفاع (60 ثانية): 15 درجة.',
};

const ROLE_LABELS = {
  graduate: 'خريج',
  company: 'شركة',
  admin: 'مشرف',
};

const ATTEMPT_STATUS_LABELS = {
  mcq_in_progress: 'مرحلة الأسئلة',
  in_progress: 'قيد التنفيذ العملي',
  awaiting_defense: 'بانتظار الدفاع',
  passed: 'مجتاز',
  failed: 'لم يجتز',
};

function AdminAccessGate() {
  const {
    user,
    bootstrap,
    setUser,
    refreshBootstrap,
    refreshMe,
    logout,
    notify,
    go,
  } = useApp();

  const adminPortal = bootstrap?.adminPortal || {};
  const adminDemo = bootstrap?.adminDemo || null;
  const claimRequired = Boolean(adminPortal.claimRequired ?? adminDemo?.claimRequired);
  const accessKeyConfigured = Boolean(adminPortal.accessKeyConfigured);
  const demoEmail = adminPortal.demoEmail || adminDemo?.email || '';

  const [loginEmail, setLoginEmail] = useState(demoEmail);
  const [loginPassword, setLoginPassword] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [claimConfirm, setClaimConfirm] = useState('');
  const [accessKey, setAccessKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [gateError, setGateError] = useState('');

  async function handleAdminLogin(e) {
    e.preventDefault();
    setGateError('');
    if (!loginEmail.trim() || !loginPassword) {
      setGateError('يرجى إدخال البريد الإلكتروني وكلمة المرور.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiPost('/auth/login', {
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (res.sessionToken) {
        setSessionToken(res.sessionToken);
      }
      setUser(res.user);
      await Promise.all([refreshBootstrap(), refreshMe()]);
      if (res.user?.role !== 'admin') {
        setGateError('تم تسجيل الدخول، لكن هذا الحساب لا يملك صلاحية الإدارة (admin).');
      } else {
        notify('مرحباً بك في لوحة الإدارة والتحكم.');
      }
    } catch (err) {
      setGateError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleClaimFirstAdmin(e) {
    e.preventDefault();
    setGateError('');
    if (claimPassword.length < 8) {
      setGateError('كلمة مرور المشرف يجب أن تتكون من 8 أحرف على الأقل.');
      return;
    }
    if (claimPassword !== claimConfirm) {
      setGateError('كلمتا المرور غير متطابقتين.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiPost('/auth/claim-admin', { password: claimPassword });
      if (res.sessionToken) {
        setSessionToken(res.sessionToken);
      }
      setUser(res.user);
      await Promise.all([refreshBootstrap(), refreshMe()]);
      notify('تم تفعيل حساب المشرف الأول وفتح لوحة الإدارة.');
    } catch (err) {
      setGateError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAuthorizeWithKey(e) {
    e.preventDefault();
    setGateError('');
    if (accessKey.length < 8) {
      setGateError('أدخل مفتاح التفويض الإداري (8 أحرف على الأقل).');
      return;
    }
    setBusy(true);
    try {
      const res = await apiPost('/admin/authorize', { accessKey });
      setUser(res.user);
      await Promise.all([refreshBootstrap(), refreshMe()]);
      notify('تم التحقق من التفويض ومنح صلاحية الإدارة.');
    } catch (err) {
      setGateError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-gate-wrap">
      <div className="panel admin-gate-card">
        <div className="admin-gate-head">
          <span className="admin-gate-icon">
            <ShieldCheck size={24} />
          </span>
          <div>
            <h2>بوابة الإدارة والتحكم — للمصرح لهم فقط</h2>
            <p>
              إدارة المستخدمين والصلاحيات، وربط المسارات والتقنيات بتعليمات النظام (System Prompts) ومصفوفات الكفاءات مقتصرة على حسابات المشرفين المصرح لهم.
            </p>
          </div>
        </div>

        {user && (
          <div className="admin-gate-current">
            <div>
              <strong>الحساب الحالي:</strong> {user.name} (<span dir="ltr">{user.email}</span>) ·{' '}
              <span className={`admin-role-badge ${user.role}`}>
                {ROLE_LABELS[user.role] || user.role}
              </span>
            </div>
            <Button variant="secondary" onClick={logout}>
              <LogOut size={15} />
              تسجيل الخروج للتبديل
            </Button>
          </div>
        )}

        {claimRequired ? (
          <form className="admin-gate-form" onSubmit={handleClaimFirstAdmin} noValidate>
            <div className="admin-demo-hint" style={{ marginTop: 0 }}>
              <div className="admin-demo-hint-head">
                <KeyRound size={15} />
                <span>
                  لم يُفعَّل حساب مشرف رئيسي في قاعدة البيانات بعد. يمكنك تفعيل الحساب المعتمد{' '}
                  <strong dir="ltr">{demoEmail || 'admin@jisr.app'}</strong> الآن لمرة واحدة فقط:
                </span>
              </div>
            </div>

            <label>
              تعيين كلمة مرور المشرف الأول
              <input
                type="password"
                dir="ltr"
                value={claimPassword}
                onChange={(e) => setClaimPassword(e.target.value)}
                placeholder="8 أحرف على الأقل"
                maxLength={128}
              />
            </label>
            <label>
              تأكيد كلمة المرور
              <input
                type="password"
                dir="ltr"
                value={claimConfirm}
                onChange={(e) => setClaimConfirm(e.target.value)}
                placeholder="أعد إدخال كلمة المرور"
                maxLength={128}
              />
            </label>

            {gateError && (
              <div role="alert" className="form-error">
                <AlertCircle size={17} />
                {gateError}
              </div>
            )}

            <Button type="submit" loading={busy} className="full-button">
              <ShieldCheck size={17} />
              تفعيل حساب المشرف الأول وفتح لوحة الإدارة
            </Button>
          </form>
        ) : user && accessKeyConfigured ? (
          <form className="admin-gate-form" onSubmit={handleAuthorizeWithKey} noValidate>
            <label>
              مفتاح التفويض الإداري (Admin Access Key)
              <input
                type="password"
                dir="ltr"
                value={accessKey}
                onChange={(e) => setAccessKey(e.target.value)}
                placeholder="أدخل مفتاح التفويض الإداري المعتمد"
                maxLength={128}
              />
            </label>

            {gateError && (
              <div role="alert" className="form-error">
                <AlertCircle size={17} />
                {gateError}
              </div>
            )}

            <Button type="submit" loading={busy} className="full-button">
              <KeyRound size={17} />
              التحقق وفتح لوحة الإدارة
            </Button>
          </form>
        ) : !user ? (
          <form className="admin-gate-form" onSubmit={handleAdminLogin} noValidate>
            <label>
              البريد الإلكتروني للمشرف
              <input
                type="email"
                dir="ltr"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@jisr.app"
                maxLength={160}
              />
            </label>
            <label>
              كلمة المرور
              <input
                type="password"
                dir="ltr"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="أدخل كلمة مرور المشرف"
                maxLength={128}
              />
            </label>

            {demoEmail && (
              <button
                type="button"
                className="text-link admin-demo-action"
                onClick={() => setLoginEmail(demoEmail)}
              >
                استخدام بريد المشرف المعتمد ({demoEmail})
              </button>
            )}

            {gateError && (
              <div role="alert" className="form-error">
                <AlertCircle size={17} />
                {gateError}
              </div>
            )}

            <Button type="submit" loading={busy} className="full-button">
              <Lock size={16} />
              دخول بوابة الإدارة
            </Button>
          </form>
        ) : (
          <div className="form-error" role="alert">
            <Lock size={17} />
            حسابك الحالي ({ROLE_LABELS[user.role] || user.role}) غير مصرح له بالوصول للوحة الإدارة. يجب تسجيل الدخول بحساب مشرف معتمد أو ترقيتك من قِبل أحد المشرفين.
          </div>
        )}

        <div className="admin-gate-divider">
          <span>أو</span>
        </div>

        <Button variant="secondary" onClick={() => go('home')}>
          <ArrowLeft size={15} />
          العودة إلى الصفحة الرئيسية
        </Button>
      </div>
    </div>
  );
}

/**
 * Full Admin Console:
 * 1. Users & Roles Management (view all users, assessment metrics, and role permissions)
 * 2. Hierarchical Tracks, Tech Stacks & Linked System Prompts + Competency Pools
 * 3. Legacy v1 Specializations & Prompts
 * Strictly gated to authorized admin accounts (user.role === 'admin').
 */
export function AdminSpecializations() {
  const { user, notify, refreshBootstrap } = useApp();
  const [adminTab, setAdminTab] = useState('users'); // 'users' | 'stacks' | 'legacy'
  const [tracks, setTracks] = useState([]);
  const [stacks, setStacks] = useState([]);
  const [specs, setSpecs] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [summary, setSummary] = useState(null);

  const [filterTrackId, setFilterTrackId] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [selectedUserDetail, setSelectedUserDetail] = useState(null);
  const [updatingRoleUserId, setUpdatingRoleUserId] = useState('');
  const [loading, setLoading] = useState(true);

  // Track Modal state
  const [editingTrackId, setEditingTrackId] = useState(null);
  const [trackModalOpen, setTrackModalOpen] = useState(false);
  const [trackForm, setTrackForm] = useState(DEFAULT_TRACK_FORM);

  // Stack Modal state
  const [editingStackId, setEditingStackId] = useState(null);
  const [stackModalOpen, setStackModalOpen] = useState(false);
  const [stackForm, setStackForm] = useState(DEFAULT_STACK_FORM);
  const [newCompTitle, setNewCompTitle] = useState('');
  const [newCompTag, setNewCompTag] = useState('');

  // Legacy Spec Modal state
  const [editingSpecId, setEditingSpecId] = useState(null);
  const [specModalOpen, setSpecModalOpen] = useState(false);
  const [specForm, setSpecForm] = useState(DEFAULT_SPEC_FORM);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadUsers = useCallback(
    async (roleFilter = userRoleFilter, query = userSearch) => {
      if (user?.role !== 'admin') return;
      const params = new URLSearchParams();
      if (roleFilter && roleFilter !== 'all') params.set('role', roleFilter);
      if (query.trim()) params.set('q', query.trim());
      const res = await apiGet(`/admin/users${params.toString() ? `?${params.toString()}` : ''}`);
      setUsersList(res.users || []);
      setSummary(res.summary || null);
    },
    [user?.role, userRoleFilter, userSearch]
  );

  const loadAll = useCallback(async () => {
    if (user?.role !== 'admin') return;
    setLoading(true);
    try {
      const [stacksRes, specsRes, usersRes] = await Promise.all([
        apiGet('/admin/stacks'),
        apiGet('/admin/specializations'),
        apiGet('/admin/users'),
      ]);
      setTracks(stacksRes.tracks || []);
      setStacks(stacksRes.stacks || []);
      setSpecs(specsRes.specializations || []);
      setUsersList(usersRes.users || []);
      setSummary(usersRes.summary || null);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [user?.role, notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (user?.role !== 'admin') {
    return <AdminAccessGate />;
  }

  // ---- Users & Roles Handlers ----
  async function handleFilterUsers(e) {
    if (e) e.preventDefault();
    try {
      await loadUsers(userRoleFilter, userSearch);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleChangeUserRole(targetUser, nextRole) {
    if (!targetUser || targetUser.role === nextRole) return;
    setUpdatingRoleUserId(targetUser.id);
    try {
      await apiPatch(`/admin/users/${targetUser.id}/role`, { role: nextRole });
      notify(`تم تحديث صلاحية «${targetUser.name}» إلى ${ROLE_LABELS[nextRole] || nextRole}.`);
      await loadUsers(userRoleFilter, userSearch);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setUpdatingRoleUserId('');
    }
  }

  // ---- Track CRUD handlers ----
  const openCreateTrack = () => {
    setEditingTrackId(null);
    setTrackForm({ ...DEFAULT_TRACK_FORM });
    setError('');
    setTrackModalOpen(true);
  };

  const openEditTrack = (tr) => {
    setEditingTrackId(tr.id);
    setTrackForm({
      id: tr.id,
      name_ar: tr.name_ar || '',
      name_en: tr.name_en || '',
      description: tr.description || '',
      icon: tr.icon || 'Layers',
      is_active: Boolean(tr.is_active),
      sort_order: tr.sort_order ?? 50,
    });
    setError('');
    setTrackModalOpen(true);
  };

  async function handleToggleTrack(tr) {
    try {
      await apiPatch(`/admin/tracks/${tr.id}/toggle`, {});
      await loadAll();
      await refreshBootstrap();
      notify(tr.is_active ? `تم تعطيل مسار «${tr.name_ar}».` : `تم تفعيل مسار «${tr.name_ar}».`);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleSaveTrack(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload = {
        name_ar: trackForm.name_ar,
        name_en: trackForm.name_en,
        description: trackForm.description,
        icon: trackForm.icon || 'Layers',
        is_active: Boolean(trackForm.is_active),
        sort_order: Number(trackForm.sort_order) || 50,
      };
      if (editingTrackId) {
        await apiPut(`/admin/tracks/${editingTrackId}`, payload);
        notify(`تم تحديث المسار الرئيسي «${trackForm.name_ar}».`);
      } else {
        await apiPost('/admin/tracks', {
          ...(trackForm.id.trim() ? { id: trackForm.id.trim() } : {}),
          ...payload,
        });
        notify(`تمت إضافة المسار الرئيسي «${trackForm.name_ar}».`);
      }
      await loadAll();
      await refreshBootstrap();
      setTrackModalOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // ---- Stack CRUD handlers ----
  const openCreateStack = () => {
    setEditingStackId(null);
    setStackForm({
      ...DEFAULT_STACK_FORM,
      track_id: filterTrackId || tracks[0]?.id || 'track_frontend',
      competency_pool: DEFAULT_STACK_FORM.competency_pool.map((c) => ({ ...c })),
    });
    setNewCompTitle('');
    setNewCompTag('');
    setError('');
    setStackModalOpen(true);
  };

  const openEditStack = (st) => {
    setEditingStackId(st.id);
    setStackForm({
      id: st.id,
      track_id: st.track_id,
      legacy_specialization_id: st.legacy_specialization_id || 'web',
      name_ar: st.name_ar,
      name_en: st.name_en,
      description: st.description,
      language_mode: st.language_mode || 'javascript',
      icon: st.icon || 'Code2',
      color: st.color || 'blue',
      is_active: Boolean(st.is_active),
      sort_order: st.sort_order ?? 100,
      system_prompt: st.system_prompt || '',
      rubric_criteria: st.rubric_criteria || '',
      competency_pool: (st.competency_pool || []).map((c) => ({
        title_ar: c.title_ar,
        tag: c.tag,
      })),
    });
    setNewCompTitle('');
    setNewCompTag('');
    setError('');
    setStackModalOpen(true);
  };

  const addCompetency = () => {
    const title = newCompTitle.trim();
    const rawTag = newCompTag
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (title.length < 2) {
      setError('أدخل عنوان الكفاءة بالعربية (حرفين على الأقل).');
      return;
    }
    if (!/^[a-z0-9_]{2,64}$/.test(rawTag)) {
      setError('وسم الكفاءة يجب أن يكون بأحرف إنجليزية صغيرة وشرطة سفلية فقط (مثال: state_management).');
      return;
    }
    if (stackForm.competency_pool.some((c) => c.tag === rawTag)) {
      setError('هذا الوسم موجود بالفعل داخل مصفوفة الكفاءات.');
      return;
    }
    setError('');
    setStackForm((f) => ({
      ...f,
      competency_pool: [...f.competency_pool, { title_ar: title, tag: rawTag }],
    }));
    setNewCompTitle('');
    setNewCompTag('');
  };

  const removeCompetency = (tag) => {
    setStackForm((f) => ({
      ...f,
      competency_pool: f.competency_pool.filter((c) => c.tag !== tag),
    }));
  };

  async function handleToggleStack(st) {
    try {
      await apiPatch(`/admin/stacks/${st.id}/toggle`, {});
      await loadAll();
      await refreshBootstrap();
      notify(
        st.is_active
          ? `تم تعطيل تقنية «${st.name_ar}».`
          : `تم تفعيل تقنية «${st.name_ar}» فورياً في بوابة الخريج.`
      );
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleSaveStack(e) {
    e.preventDefault();
    setError('');
    if (stackForm.competency_pool.length < 2) {
      setError('يجب إضافة كفاءتين تقنيتين على الأقل في مصفوفة الكفاءات.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        track_id: stackForm.track_id,
        legacy_specialization_id: stackForm.legacy_specialization_id || 'web',
        name_ar: stackForm.name_ar,
        name_en: stackForm.name_en,
        description: stackForm.description,
        language_mode: stackForm.language_mode,
        icon: stackForm.icon,
        color: stackForm.color || 'blue',
        system_prompt: stackForm.system_prompt,
        rubric_criteria: stackForm.rubric_criteria,
        competency_pool: stackForm.competency_pool,
        is_active: Boolean(stackForm.is_active),
        sort_order: Number(stackForm.sort_order) || 100,
      };

      if (editingStackId) {
        await apiPut(`/admin/stacks/${editingStackId}`, payload);
        notify(`تم تحديث تقنية «${stackForm.name_ar}» وربطها بالبرومبت.`);
      } else {
        await apiPost('/admin/stacks', {
          ...(stackForm.id.trim() ? { id: stackForm.id.trim() } : {}),
          ...payload,
        });
        notify(`تمت إضافة تقنية «${stackForm.name_ar}» بنجاح وأصبحت جاهزة للاختبار فوراً.`);
      }

      await loadAll();
      await refreshBootstrap();
      setStackModalOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // ---- Legacy Specialization CRUD handlers ----
  const openCreateSpec = () => {
    setEditingSpecId(null);
    setSpecForm(DEFAULT_SPEC_FORM);
    setError('');
    setSpecModalOpen(true);
  };

  const openEditSpec = (spec) => {
    setEditingSpecId(spec.id);
    setSpecForm({
      id: spec.id,
      name_ar: spec.name_ar,
      name_en: spec.name_en,
      description: spec.description,
      icon: spec.icon || 'Code2',
      color: spec.color || 'blue',
      task_format: spec.task_format,
      is_active: Boolean(spec.is_active),
      sort_order: spec.sort_order ?? 100,
      system_prompt: spec.system_prompt,
      rubric_criteria: spec.rubric_criteria,
    });
    setError('');
    setSpecModalOpen(true);
  };

  async function handleToggleSpec(spec) {
    try {
      await apiPatch(`/admin/specializations/${spec.id}/toggle`, {});
      await loadAll();
      await refreshBootstrap();
      notify(spec.is_active ? `تم تعطيل «${spec.name_ar}».` : `تم تفعيل «${spec.name_ar}».`);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleSaveSpec(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload = {
        name_ar: specForm.name_ar,
        name_en: specForm.name_en,
        description: specForm.description,
        icon: specForm.icon,
        color: specForm.color || 'blue',
        task_format: specForm.task_format,
        system_prompt: specForm.system_prompt,
        rubric_criteria: specForm.rubric_criteria,
        is_active: Boolean(specForm.is_active),
        sort_order: Number(specForm.sort_order) || 100,
      };
      if (editingSpecId) {
        await apiPut(`/admin/specializations/${editingSpecId}`, payload);
        notify(`تم تحديث التخصص والبرومبت لـ «${specForm.name_ar}».`);
      } else {
        await apiPost('/admin/specializations', {
          ...(specForm.id.trim() ? { id: specForm.id.trim() } : {}),
          ...payload,
        });
        notify(`تمت إضافة تخصص «${specForm.name_ar}».`);
      }
      await loadAll();
      await refreshBootstrap();
      setSpecModalOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const visibleStacks = filterTrackId
    ? stacks.filter((st) => st.track_id === filterTrackId)
    : stacks;
  const activeStackCount = stacks.filter((s) => s.is_active).length;

  return (
    <>
      <PageHead
        eyebrow="بوابة الإدارة والتحكم — صلاحيات مصرح لها"
        title="لوحة إدارة المنصة والمسارات والبرومبت"
        description="متابعة حسابات المستخدمين وإدارة الصلاحيات، وبناء المسارات الرئيسية وربط كل تقنية فرعية بتعليمات النظام (System Prompt) ومصفوفة كفاءاتها."
        action={
          adminTab === 'users' ? (
            <Button variant="secondary" onClick={loadAll}>
              <RefreshCw size={16} />
              تحديث البيانات
            </Button>
          ) : adminTab === 'stacks' ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button variant="secondary" onClick={openCreateTrack}>
                <Plus size={16} />
                مسار رئيسي جديد
              </Button>
              <Button onClick={openCreateStack}>
                <Plus size={17} />
                إضافة تقنية وبرومبت
              </Button>
            </div>
          ) : (
            <Button onClick={openCreateSpec}>
              <Plus size={17} />
              إضافة تخصص (النظام السابق)
            </Button>
          )
        }
      />

      {summary && (
        <div className="admin-kpi-grid">
          <div className="panel admin-kpi-card">
            <span>إجمالي المستخدمين</span>
            <strong>{summary.total_users}</strong>
            <small>
              {summary.graduates_count} خريج · {summary.companies_count} شركة · {summary.admins_count} مشرف
            </small>
          </div>
          <div className="panel admin-kpi-card">
            <span>التقييمات العملية</span>
            <strong>{summary.total_attempts}</strong>
            <small>
              اجتاز: {summary.passed_attempts} ({summary.pass_rate}%)
            </small>
          </div>
          <div className="panel admin-kpi-card">
            <span>المسارات الرئيسية</span>
            <strong>{tracks.length}</strong>
            <small>المفعّل: {summary.active_tracks}</small>
          </div>
          <div className="panel admin-kpi-card">
            <span>التقنيات والبرومبت</span>
            <strong>{stacks.length}</strong>
            <small>المفعّل: {summary.active_stacks}</small>
          </div>
        </div>
      )}

      <div className="admin-view-tabs" role="tablist" aria-label="أقسام لوحة المشرف">
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === 'users'}
          className={adminTab === 'users' ? 'active' : ''}
          onClick={() => setAdminTab('users')}
        >
          <Users size={15} />
          المستخدمون والصلاحيات ({summary?.total_users ?? usersList.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === 'stacks'}
          className={adminTab === 'stacks' ? 'active' : ''}
          onClick={() => setAdminTab('stacks')}
        >
          <Layers size={15} />
          المسارات والتقنيات والبرومبت ({stacks.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === 'legacy'}
          className={adminTab === 'legacy' ? 'active' : ''}
          onClick={() => setAdminTab('legacy')}
        >
          <SlidersHorizontal size={15} />
          التخصصات العامة (v1 · {specs.length})
        </button>
      </div>

      {adminTab === 'users' ? (
        <>
          <form className="admin-users-toolbar" onSubmit={handleFilterUsers}>
            <div className="admin-users-search">
              <Search size={16} />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="ابحث بالاسم، البريد الإلكتروني، الشركة، أو التخصص..."
              />
            </div>

            <select
              aria-label="تصفية حسب نوع الحساب"
              value={userRoleFilter}
              onChange={(e) => {
                const next = e.target.value;
                setUserRoleFilter(next);
                void loadUsers(next, userSearch);
              }}
            >
              <option value="all">كل الحسابات</option>
              <option value="graduate">الخريجون</option>
              <option value="company">الشركات</option>
              <option value="admin">المشرفون</option>
            </select>

            <Button type="submit" variant="secondary">
              بحث وتصفية
            </Button>
          </form>

          {loading ? (
            <div className="loading-state">
              <LoaderCircle className="spin" />
              جارٍ تحميل المستخدمين...
            </div>
          ) : usersList.length === 0 ? (
            <div className="panel" style={{ padding: 28, textAlign: 'center', color: '#5f735b' }}>
              لا يوجد مستخدمون مطابقون لخيارات البحث الحالية.
            </div>
          ) : (
            <div className="admin-users-table-wrap">
              <table className="admin-users-table">
                <thead>
                  <tr>
                    <th>المستخدم</th>
                    <th>الصلاحية</th>
                    <th>المسار والتقنيات</th>
                    <th>التقييمات والأداء</th>
                    <th>تاريخ الانضمام</th>
                    <th>إجراءات الإدارة</th>
                  </tr>
                </thead>
                <tbody>
                  {usersList.map((u) => {
                    const isSelf = u.id === user.id;
                    return (
                      <tr key={u.id}>
                        <td>
                          <div className="admin-user-cell">
                            <b>
                              {u.name} {isSelf && <small>(أنت)</small>}
                            </b>
                            <small dir="ltr" style={{ textAlign: 'right' }}>
                              {u.email}
                            </small>
                            {(u.company || u.major || u.city) && (
                              <small>
                                {[u.company, u.major, u.city].filter(Boolean).join(' · ')}
                              </small>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className={`admin-role-badge ${u.role}`}>
                            {u.role === 'admin' && <UserCheck size={12} />}
                            {ROLE_LABELS[u.role] || u.role}
                          </span>
                        </td>
                        <td>
                          {u.role === 'graduate' ? (
                            <div className="admin-user-cell">
                              <span>
                                {u.selected_track_id ? trackName(u.selected_track_id, tracks) : '—'}
                              </span>
                              <small>
                                {u.selected_stack_ids?.length
                                  ? u.selected_stack_ids
                                      .map((sid) => stackName(sid, stacks))
                                      .join(' · ')
                                  : u.specializations?.join(' · ') || 'لم يُحدد'}
                              </small>
                            </div>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td>
                          <div className="admin-user-cell">
                            <span>
                              المحاولات: <b>{u.stats?.attempts_count ?? 0}</b> · المجتازة:{' '}
                              <b>{u.stats?.passed_count ?? 0}</b>
                            </span>
                            <small>
                              أفضل درجة:{' '}
                              {u.stats?.best_score !== null && u.stats?.best_score !== undefined
                                ? `${u.stats.best_score}/100`
                                : 'لا توجد'}
                            </small>
                          </div>
                        </td>
                        <td>{formatDate(u.created_at)}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <select
                              aria-label={`تغيير صلاحية ${u.name}`}
                              className="admin-role-select"
                              value={u.role}
                              disabled={isSelf || updatingRoleUserId === u.id}
                              onChange={(e) => handleChangeUserRole(u, e.target.value)}
                            >
                              <option value="graduate">خريج</option>
                              <option value="company">شركة</option>
                              <option value="admin">مشرف</option>
                            </select>

                            <Button
                              variant="secondary"
                              onClick={() => setSelectedUserDetail(u)}
                            >
                              <Eye size={14} />
                              التفاصيل
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : adminTab === 'stacks' ? (
        <>
          <div className="panel admin-tracks-strip">
            <div className="admin-tracks-strip-head">
              <div>
                <h3>المسارات الرئيسية (Tracks — {tracks.length})</h3>
                <small className="muted">
                  كل مسار رئيسي يضم تحته تقنيات فرعية مرتبطة ببرومبت مخصص ومصفوفة كفاءات.
                </small>
              </div>
              <Button variant="secondary" onClick={openCreateTrack}>
                <Plus size={15} />
                إضافة مسار رئيسي
              </Button>
            </div>
            <div className="admin-tracks-grid">
              {tracks.map((tr) => {
                const count = stacks.filter((s) => s.track_id === tr.id).length;
                return (
                  <div
                    className={`admin-track-pill-card ${tr.is_active ? '' : 'inactive'}`}
                    key={tr.id}
                  >
                    <div className="admin-track-pill-top">
                      <div>
                        <strong>{tr.name_ar}</strong>
                        <small dir="ltr">
                          {tr.id} · {count} تقنيات
                        </small>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={tr.is_active}
                        aria-label={`تبديل حالة المسار ${tr.name_ar}`}
                        className={`switch-btn ${tr.is_active ? 'active' : ''}`}
                        onClick={() => handleToggleTrack(tr)}
                      >
                        <span />
                      </button>
                    </div>
                    <div className="admin-track-pill-actions">
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => setFilterTrackId(filterTrackId === tr.id ? '' : tr.id)}
                      >
                        {filterTrackId === tr.id ? 'عرض الكل' : 'عرض تقنيات المسار'}
                      </button>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => openEditTrack(tr)}
                      >
                        تعديل المسار
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="result-count" style={{ flexWrap: 'wrap', gap: 10 }}>
            <span>
              إجمالي التقنيات المرتبطة: <b>{stacks.length}</b> · المفعّلة حالياً: <b>{activeStackCount}</b>
            </span>
            <select
              aria-label="تصفية حسب المسار الرئيسي"
              value={filterTrackId}
              onChange={(e) => setFilterTrackId(e.target.value)}
              style={{ maxWidth: 260 }}
            >
              <option value="">كل المسارات الرئيسية ({tracks.length})</option>
              {tracks.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.name_ar}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="loading-state">
              <LoaderCircle className="spin" />
              جارٍ تحميل التقنيات ومصفوفات الكفاءات...
            </div>
          ) : (
            <div className="admin-spec-grid">
              {visibleStacks.map((st) => {
                const Icon = getSpecIcon(st.icon);
                return (
                  <article className="panel admin-spec-card" key={st.id}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <div className="admin-spec-top">
                        <div className="admin-spec-title">
                          <span className={`domain-icon ${st.color || 'blue'}`}>
                            <Icon size={22} />
                          </span>
                          <div>
                            <h3>{st.name_ar}</h3>
                            <span className="muted mono" style={{ fontSize: 11 }}>
                              {st.id} · {st.language_mode} · {trackName(st.track_id, tracks)}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={st.is_active}
                          aria-label={`تبديل حالة التفعيل لتقنية ${st.name_ar}`}
                          className={`switch-btn ${st.is_active ? 'active' : ''}`}
                          onClick={() => handleToggleStack(st)}
                        >
                          <span />
                        </button>
                      </div>

                      <p style={{ fontSize: 13, lineHeight: 1.9, color: '#617657' }}>{st.description}</p>

                      <div>
                        <span className="eyebrow">
                          مصفوفة الكفاءات الدوّارة ({(st.competency_pool || []).length}):
                        </span>
                        <div className="competency-tags-list">
                          {(st.competency_pool || []).map((comp) => (
                            <span className="competency-chip" key={comp.tag}>
                              {comp.title_ar}
                              <code dir="ltr">#{comp.tag}</code>
                            </span>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="eyebrow">System Prompt (خادمي فقط):</span>
                        <div className="admin-spec-preview">{st.system_prompt}</div>
                      </div>
                    </div>

                    <div className="admin-spec-footer">
                      <span className={`badge ${st.is_active ? 'success' : 'warning'}`}>
                        {st.is_active ? 'مفعّلة في بوابة الخريج' : 'مخفية / غير مفعّلة'}
                      </span>

                      <Button variant="secondary" onClick={() => openEditStack(st)}>
                        <Edit3 size={15} />
                        تعديل التقنية والبرومبت
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="result-count">
            <span>
              إجمالي التخصصات العامة: <b>{specs.length}</b> · المفعّلة:{' '}
              <b>{specs.filter((s) => s.is_active).length}</b>
            </span>
          </div>

          {loading ? (
            <div className="loading-state">
              <LoaderCircle className="spin" />
              جارٍ التحميل...
            </div>
          ) : (
            <div className="admin-spec-grid">
              {specs.map((spec) => {
                const Icon = getSpecIcon(spec.icon);
                return (
                  <article className="panel admin-spec-card" key={spec.id}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <div className="admin-spec-top">
                        <div className="admin-spec-title">
                          <span className={`domain-icon ${getSpecColor(spec)}`}>
                            <Icon size={22} />
                          </span>
                          <div>
                            <h3>{spec.name_ar}</h3>
                            <span className="muted mono" style={{ fontSize: 11 }}>
                              {spec.id} · {spec.task_format}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={spec.is_active}
                          aria-label={`تبديل حالة التفعيل لتخصص ${spec.name_ar}`}
                          className={`switch-btn ${spec.is_active ? 'active' : ''}`}
                          onClick={() => handleToggleSpec(spec)}
                        >
                          <span />
                        </button>
                      </div>

                      <p style={{ fontSize: 13, lineHeight: 1.9, color: '#617657' }}>{spec.description}</p>
                      <div>
                        <span className="eyebrow">System Prompt (خادمي فقط):</span>
                        <div className="admin-spec-preview">{spec.system_prompt}</div>
                      </div>
                    </div>

                    <div className="admin-spec-footer">
                      <span className={`badge ${spec.is_active ? 'success' : 'warning'}`}>
                        {spec.is_active ? 'مفعّل' : 'مخفي'}
                      </span>
                      <Button variant="secondary" onClick={() => openEditSpec(spec)}>
                        <Edit3 size={15} />
                        تعديل البرومبت
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* User Detail Modal */}
      {selectedUserDetail && (
        <Modal
          title={`تفاصيل المستخدم: ${selectedUserDetail.name}`}
          close={() => setSelectedUserDetail(null)}
          wide
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="admin-gate-current">
              <div>
                <b>البريد:</b> <span dir="ltr">{selectedUserDetail.email}</span>
              </div>
              <span className={`admin-role-badge ${selectedUserDetail.role}`}>
                {ROLE_LABELS[selectedUserDetail.role] || selectedUserDetail.role}
              </span>
            </div>

            <div className="form-grid">
              <div>
                <span className="eyebrow">التخصص الجامعي / الشركة</span>
                <p>{selectedUserDetail.company || selectedUserDetail.major || 'غير محدد'}</p>
              </div>
              <div>
                <span className="eyebrow">المدينة</span>
                <p>{selectedUserDetail.city || 'غير محددة'}</p>
              </div>
              <div>
                <span className="eyebrow">المسار الرئيسي</span>
                <p>
                  {selectedUserDetail.selected_track_id
                    ? trackName(selectedUserDetail.selected_track_id, tracks)
                    : 'غير محدد'}
                </p>
              </div>
              <div>
                <span className="eyebrow">التقنيات المختارة</span>
                <p>
                  {selectedUserDetail.selected_stack_ids?.length
                    ? selectedUserDetail.selected_stack_ids.map((id) => stackName(id, stacks)).join(' · ')
                    : 'لا توجد'}
                </p>
              </div>
            </div>

            <div>
              <span className="eyebrow">
                آخر المحاولات والتقييمات ({selectedUserDetail.recent_attempts?.length || 0})
              </span>
              {selectedUserDetail.recent_attempts?.length ? (
                <div className="admin-attempts-mini">
                  {selectedUserDetail.recent_attempts.map((att) => (
                    <div className="admin-attempt-mini-row" key={att.id}>
                      <div>
                        <b>{att.stack_id ? stackName(att.stack_id, stacks) : att.specialization_id}</b>{' '}
                        <small className="muted">({formatDate(att.created_at)})</small>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className={`badge ${att.status === 'passed' ? 'success' : att.status === 'failed' ? 'danger' : 'warning'}`}>
                          {ATTEMPT_STATUS_LABELS[att.status] || att.status}
                        </span>
                        {att.skill_score !== null && att.skill_score !== undefined && (
                          <b>{att.skill_score}/100</b>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">لم يبدأ هذا المستخدم أي تقييم عملي بعد.</p>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Track Create/Edit Modal */}
      {trackModalOpen && (
        <Modal
          title={editingTrackId ? `تعديل المسار (${editingTrackId})` : 'إضافة مسار رئيسي جديد'}
          close={() => !busy && setTrackModalOpen(false)}
        >
          <form className="publish-form" onSubmit={handleSaveTrack}>
            <div className="form-grid">
              <label>
                اسم المسار بالعربية
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={trackForm.name_ar}
                  onChange={(e) => setTrackForm((f) => ({ ...f, name_ar: e.target.value }))}
                  placeholder="مثال: تطوير تطبيقات الجوال"
                />
              </label>
              <label>
                الاسم بالإنجليزية
                <input
                  required
                  dir="ltr"
                  minLength={2}
                  maxLength={120}
                  value={trackForm.name_en}
                  onChange={(e) => setTrackForm((f) => ({ ...f, name_en: e.target.value }))}
                  placeholder="Mobile Development"
                />
              </label>
              {!editingTrackId && (
                <label className="full">
                  معرّف المسار اختياري (a-z, 0-9, _)
                  <input
                    dir="ltr"
                    maxLength={64}
                    value={trackForm.id}
                    onChange={(e) => setTrackForm((f) => ({ ...f, id: e.target.value }))}
                    placeholder="يُنشأ تلقائياً (مثال: track_mobile)"
                  />
                </label>
              )}
              <label className="full">
                وصف المسار
                <input
                  required
                  minLength={5}
                  maxLength={600}
                  value={trackForm.description}
                  onChange={(e) => setTrackForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="وصف مختصر للتقنيات التي يضمها هذا المسار..."
                />
              </label>
            </div>

            {error && (
              <div role="alert" className="form-error">
                <AlertCircle size={17} />
                {error}
              </div>
            )}

            <div className="form-footer">
              <Button variant="secondary" type="button" onClick={() => setTrackModalOpen(false)}>
                إلغاء
              </Button>
              <Button type="submit" loading={busy}>
                <Save size={16} />
                حفظ المسار
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Stack Create/Edit Modal */}
      {stackModalOpen && (
        <Modal
          title={editingStackId ? `تعديل التقنية (${editingStackId})` : 'إضافة تقنية فرعية جديدة (Tech Stack)'}
          close={() => !busy && setStackModalOpen(false)}
          wide
        >
          <form className="publish-form" onSubmit={handleSaveStack}>
            <div className="form-grid">
              <label>
                المسار الرئيسي (Track)
                <select
                  value={stackForm.track_id}
                  onChange={(e) => setStackForm((f) => ({ ...f, track_id: e.target.value }))}
                >
                  {tracks.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.name_ar}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                لغة المحرر والتقييم (language_mode)
                <select
                  value={stackForm.language_mode}
                  onChange={(e) => setStackForm((f) => ({ ...f, language_mode: e.target.value }))}
                >
                  {Object.entries(LANGUAGE_MODE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label} ({k})
                    </option>
                  ))}
                </select>
              </label>

              <label>
                اسم التقنية بالعربية
                <input
                  required
                  minLength={2}
                  maxLength={140}
                  value={stackForm.name_ar}
                  onChange={(e) => setStackForm((f) => ({ ...f, name_ar: e.target.value }))}
                  placeholder="مثال: تطوير تطبيقات Flutter"
                />
              </label>

              <label>
                الاسم بالإنجليزية
                <input
                  required
                  dir="ltr"
                  minLength={2}
                  maxLength={140}
                  value={stackForm.name_en}
                  onChange={(e) => setStackForm((f) => ({ ...f, name_en: e.target.value }))}
                  placeholder="Flutter Mobile Development"
                />
              </label>

              {!editingStackId && (
                <label className="full">
                  معرّف التقنية اختياري (Slug: a-z, 0-9, _)
                  <input
                    dir="ltr"
                    maxLength={64}
                    value={stackForm.id}
                    onChange={(e) => setStackForm((f) => ({ ...f, id: e.target.value }))}
                    placeholder="يُنشأ تلقائياً إن تُرك فارغاً (مثال: stack_flutter)"
                  />
                </label>
              )}

              <label className="full">
                وصف التقنية
                <input
                  required
                  minLength={10}
                  maxLength={1000}
                  value={stackForm.description}
                  onChange={(e) => setStackForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="وصف واضح للمهارات العملية المختبرة في هذه التقنية..."
                />
              </label>

              {/* Competency Pool Interactive Editor */}
              <div className="full competency-editor-box">
                <span className="eyebrow">
                  مصفوفة الكفاءات الدوّارة (Competency Pool — أضف كفاءتين على الأقل)
                </span>
                <div className="competency-tags-list" style={{ marginTop: 8 }}>
                  {stackForm.competency_pool.map((comp) => (
                    <span className="competency-chip editable" key={comp.tag}>
                      {comp.title_ar}
                      <code dir="ltr">#{comp.tag}</code>
                      <button
                        type="button"
                        aria-label={`حذف كفاءة ${comp.title_ar}`}
                        onClick={() => removeCompetency(comp.tag)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </span>
                  ))}
                </div>

                <div className="competency-add-row">
                  <input
                    value={newCompTitle}
                    onChange={(e) => setNewCompTitle(e.target.value)}
                    placeholder="عنوان الكفاءة بالعربية (مثال: إدارة الحالة BLoC)"
                    maxLength={160}
                  />
                  <input
                    dir="ltr"
                    value={newCompTag}
                    onChange={(e) => setNewCompTag(e.target.value)}
                    placeholder="snake_case tag (e.g. bloc_state)"
                    maxLength={64}
                  />
                  <Button type="button" variant="secondary" onClick={addCompetency}>
                    <Plus size={15} />
                    إضافة
                  </Button>
                </div>
              </div>

              <label className="full">
                تعليمات النظام (System Prompt — تُحقن في Gemini على الخادم)
                <textarea
                  required
                  minLength={25}
                  maxLength={8000}
                  rows={4}
                  value={stackForm.system_prompt}
                  onChange={(e) => setStackForm((f) => ({ ...f, system_prompt: e.target.value }))}
                />
              </label>

              <label className="full">
                معيار التصحيح (Rubric Criteria)
                <textarea
                  required
                  minLength={15}
                  maxLength={4000}
                  rows={3}
                  value={stackForm.rubric_criteria}
                  onChange={(e) => setStackForm((f) => ({ ...f, rubric_criteria: e.target.value }))}
                />
              </label>
            </div>

            <label className="visibility-choice" style={{ marginTop: 18 }}>
              <input
                type="checkbox"
                checked={stackForm.is_active}
                onChange={(e) => setStackForm((f) => ({ ...f, is_active: e.target.checked }))}
              />
              <span>
                <b>تفعيل التقنية فور الحفظ</b>
                <small>تظهر التقنية مباشرة للخريجين والشركات وتعمل مع محرك التقييم رباعي المحاور.</small>
              </span>
            </label>

            {error && (
              <div role="alert" className="form-error">
                <AlertCircle size={17} />
                {error}
              </div>
            )}

            <div className="form-footer">
              <Button variant="secondary" type="button" onClick={() => setStackModalOpen(false)}>
                إلغاء
              </Button>
              <Button type="submit" loading={busy}>
                <Save size={16} />
                حفظ التقنية
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Legacy Specialization Modal */}
      {specModalOpen && (
        <Modal
          title={editingSpecId ? `تعديل التخصص (${editingSpecId})` : 'إضافة تخصص عام (v1)'}
          close={() => !busy && setSpecModalOpen(false)}
          wide
        >
          <form className="publish-form" onSubmit={handleSaveSpec}>
            <div className="form-grid">
              <label>
                اسم التخصص بالعربية
                <input
                  required
                  minLength={3}
                  maxLength={140}
                  value={specForm.name_ar}
                  onChange={(e) => setSpecForm((f) => ({ ...f, name_ar: e.target.value }))}
                />
              </label>
              <label>
                الاسم بالإنجليزية
                <input
                  required
                  dir="ltr"
                  minLength={2}
                  maxLength={140}
                  value={specForm.name_en}
                  onChange={(e) => setSpecForm((f) => ({ ...f, name_en: e.target.value }))}
                />
              </label>
              <label className="full">
                وصف التخصص
                <input
                  required
                  minLength={10}
                  maxLength={1000}
                  value={specForm.description}
                  onChange={(e) => setSpecForm((f) => ({ ...f, description: e.target.value }))}
                />
              </label>
              <label className="full">
                نوع المحرر (task_format)
                <select
                  value={specForm.task_format}
                  onChange={(e) => setSpecForm((f) => ({ ...f, task_format: e.target.value }))}
                >
                  {Object.entries(TASK_FORMAT_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="full">
                System Prompt
                <textarea
                  required
                  minLength={30}
                  maxLength={8000}
                  rows={4}
                  value={specForm.system_prompt}
                  onChange={(e) => setSpecForm((f) => ({ ...f, system_prompt: e.target.value }))}
                />
              </label>
              <label className="full">
                Rubric Criteria
                <textarea
                  required
                  minLength={20}
                  maxLength={4000}
                  rows={3}
                  value={specForm.rubric_criteria}
                  onChange={(e) => setSpecForm((f) => ({ ...f, rubric_criteria: e.target.value }))}
                />
              </label>
            </div>

            {error && (
              <div role="alert" className="form-error">
                <AlertCircle size={17} />
                {error}
              </div>
            )}

            <div className="form-footer">
              <Button variant="secondary" type="button" onClick={() => setSpecModalOpen(false)}>
                إلغاء
              </Button>
              <Button type="submit" loading={busy}>
                <Save size={16} />
                حفظ التخصص
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
