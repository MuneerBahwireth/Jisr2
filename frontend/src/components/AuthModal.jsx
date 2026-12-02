import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { apiPost, setSessionToken } from '../api/client.js';
import { useApp } from '../context/AuthContext.jsx';
import { Brand, Button, Modal } from './UI.jsx';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthModal() {
  const {
    authModal,
    setAuthModal,
    bootstrap,
    specializations,
    setUser,
    refreshBootstrap,
    refreshMe,
    notify,
    go,
  } = useApp();

  const [mode, setMode] = useState('register');
  const [role, setRole] = useState('graduate');
  const [chosenSpecs, setChosenSpecs] = useState([]);
  const [emailInput, setEmailInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimPassword, setClaimPassword] = useState('');
  const [claimError, setClaimError] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);

  const adminDemo = bootstrap?.adminDemo || null;

  useEffect(() => {
    if (!authModal) return;
    setMode(authModal.mode || 'register');
    setRole(authModal.role || 'graduate');
    setChosenSpecs([]);
    setEmailInput('');
    setError('');
    setFieldErrors({});
    setClaimOpen(false);
    setClaimPassword('');
    setClaimError('');
  }, [authModal]);

  if (!authModal) return null;

  const close = () => {
    if (!busy && !claimBusy) setAuthModal(null);
  };

  const clearFieldError = (field) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  function validateForm(fields) {
    const errors = {};
    const email = String(fields.email || '').trim();
    const password = String(fields.password || '');

    if (mode === 'register') {
      const name = String(fields.name || '').trim();
      if (name.length < 2) {
        errors.name = 'يرجى إدخال الاسم الكامل (حرفين على الأقل).';
      }
      if (role === 'company') {
        const company = String(fields.company || '').trim();
        if (company.length < 2) {
          errors.company = 'يرجى إدخال اسم الشركة (حرفين على الأقل).';
        }
      }
      if (role === 'graduate') {
        const major = String(fields.major || '').trim();
        if (major.length < 2) {
          errors.major = 'يرجى إدخال التخصص الجامعي.';
        }
        if (chosenSpecs.length === 0) {
          errors.specializations = 'يرجى اختيار تخصص تقني واحد على الأقل قبل إنشاء الحساب.';
        }
      }
    }

    if (!email) {
      errors.email = 'يرجى إدخال البريد الإلكتروني.';
    } else if (!EMAIL_PATTERN.test(email)) {
      errors.email = 'يرجى إدخال بريد إلكتروني صحيح (مثال: name@example.com).';
    }

    if (!password) {
      errors.password = 'يرجى إدخال كلمة المرور.';
    } else if (mode === 'register' && password.length < 8) {
      errors.password = 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.';
    }

    return errors;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    const validationErrors = validateForm(fields);
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      return;
    }

    setFieldErrors({});
    setBusy(true);

    try {
      const payload =
        mode === 'register'
          ? {
              ...fields,
              role,
              specializations: role === 'graduate' ? chosenSpecs : [],
            }
          : {
              email: fields.email,
              password: fields.password,
            };

      const res = await apiPost(`/auth/${mode === 'register' ? 'register' : 'login'}`, payload);
      if (res.sessionToken) {
        setSessionToken(res.sessionToken);
      }
      setUser(res.user);
      await refreshMe();
      setAuthModal(null);
      notify(mode === 'register' ? 'أهلاً بك في جسر. رحلتك بدأت!' : 'أهلاً بعودتك. لنكمل الرحلة.');

      if (res.user.role === 'admin') go('admin');
      else if (res.user.role === 'company') go('candidates');
      else go('home');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleClaimAdmin(e) {
    e.preventDefault();
    setClaimError('');
    if (claimPassword.length < 8) {
      setClaimError('كلمة مرور المشرف يجب أن تكون 8 أحرف على الأقل.');
      return;
    }

    setClaimBusy(true);
    try {
      const res = await apiPost('/auth/claim-admin', { password: claimPassword });
      if (res.sessionToken) {
        setSessionToken(res.sessionToken);
      }
      setUser(res.user);
      await Promise.all([refreshBootstrap(), refreshMe()]);
      setAuthModal(null);
      notify('تم تفعيل حساب المشرف التجريبي بنجاح.');
      go('admin');
    } catch (err) {
      setClaimError(err.message);
    } finally {
      setClaimBusy(false);
    }
  }

  return (
    <Modal
      title={mode === 'register' ? 'لنبدأ رحلتك في جِسر' : 'أهلاً بعودتك'}
      close={close}
      className="auth-modal"
    >
      <div className="auth-intro">
        <Brand small />
        <p>
          {mode === 'register'
            ? 'خطوة بسيطة اليوم، وكفاءة عملية موثقة غداً.'
            : 'طموحك ينتظرك. لِنكمل ما بدأناه.'}
        </p>
      </div>

      <div className="auth-tabs">
        <button
          type="button"
          className={mode === 'register' ? 'active' : ''}
          onClick={() => {
            setMode('register');
            setError('');
            setFieldErrors({});
          }}
        >
          إنشاء حساب
        </button>
        <button
          type="button"
          className={mode === 'login' ? 'active' : ''}
          onClick={() => {
            setMode('login');
            setError('');
            setFieldErrors({});
          }}
        >
          تسجيل الدخول
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        {mode === 'register' && (
          <>
            <div className="role-choice">
              <button
                type="button"
                className={role === 'graduate' ? 'selected' : ''}
                onClick={() => {
                  setRole('graduate');
                  setFieldErrors({});
                }}
              >
                <GraduationCap size={21} />
                <span>
                  أنا خريج
                  <small>أُثبت كفاءتي</small>
                </span>
                {role === 'graduate' && <CheckCircle2 size={17} />}
              </button>
              <button
                type="button"
                className={role === 'company' ? 'selected' : ''}
                onClick={() => {
                  setRole('company');
                  setFieldErrors({});
                }}
              >
                <Building2 size={21} />
                <span>
                  أنا شركة
                  <small>أكتشف المواهب</small>
                </span>
                {role === 'company' && <CheckCircle2 size={17} />}
              </button>
            </div>

            <label>
              الاسم الكامل
              <input
                name="name"
                autoComplete="name"
                placeholder="كيف نناديك؟"
                maxLength={80}
                aria-invalid={Boolean(fieldErrors.name)}
                onChange={() => clearFieldError('name')}
              />
              {fieldErrors.name && (
                <span className="field-error" role="alert">
                  {fieldErrors.name}
                </span>
              )}
            </label>

            {role === 'company' && (
              <label>
                اسم الشركة
                <input
                  name="company"
                  maxLength={120}
                  placeholder="اسم شركتك"
                  aria-invalid={Boolean(fieldErrors.company)}
                  onChange={() => clearFieldError('company')}
                />
                {fieldErrors.company && (
                  <span className="field-error" role="alert">
                    {fieldErrors.company}
                  </span>
                )}
              </label>
            )}
          </>
        )}

        <label>
          البريد الإلكتروني
          <input
            name="email"
            type="email"
            dir="ltr"
            autoComplete="email"
            placeholder="you@example.com"
            maxLength={160}
            value={emailInput}
            aria-invalid={Boolean(fieldErrors.email)}
            onChange={(e) => {
              setEmailInput(e.target.value);
              clearFieldError('email');
            }}
          />
          {fieldErrors.email && (
            <span className="field-error" role="alert">
              {fieldErrors.email}
            </span>
          )}
        </label>

        <label>
          كلمة المرور
          <div className="password-field">
            <input
              name="password"
              type={showPassword ? 'text' : 'password'}
              dir="ltr"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              placeholder={mode === 'register' ? '8 أحرف على الأقل' : 'أدخل كلمة مرورك'}
              maxLength={128}
              aria-invalid={Boolean(fieldErrors.password)}
              onChange={() => clearFieldError('password')}
            />
            <button
              className="icon-button"
              type="button"
              aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {fieldErrors.password && (
            <span className="field-error" role="alert">
              {fieldErrors.password}
            </span>
          )}
        </label>

        {mode === 'register' && role === 'graduate' && (
          <>
            <label>
              التخصص الجامعي
              <input
                name="major"
                placeholder="مثال: علوم الحاسب"
                maxLength={120}
                aria-invalid={Boolean(fieldErrors.major)}
                onChange={() => clearFieldError('major')}
              />
              {fieldErrors.major && (
                <span className="field-error" role="alert">
                  {fieldErrors.major}
                </span>
              )}
            </label>

            <label className="label-only">
              تخصصاتك التقنية <small>اختر تخصصاً واحداً على الأقل</small>
            </label>

            <div className="auth-domain-choices">
              {specializations.map((spec) => {
                const selected = chosenSpecs.includes(spec.id);
                return (
                  <label className={selected ? 'selected' : ''} key={spec.id}>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => {
                        clearFieldError('specializations');
                        setChosenSpecs((prev) =>
                          prev.includes(spec.id)
                            ? prev.filter((x) => x !== spec.id)
                            : [...prev, spec.id]
                        );
                      }}
                    />
                    {spec.name_ar}
                    {selected && <Check size={13} />}
                  </label>
                );
              })}
            </div>
            {fieldErrors.specializations && (
              <span className="field-error" role="alert" style={{ marginTop: 6 }}>
                {fieldErrors.specializations}
              </span>
            )}
          </>
        )}

        {error && (
          <div role="alert" className="form-error">
            <AlertCircle size={17} />
            {error}
          </div>
        )}

        <Button type="submit" loading={busy} className="full-button">
          {mode === 'register' ? 'ابدأ رحلتك' : 'دخول إلى مساحتك'}
          <ArrowLeft size={17} />
        </Button>

        {mode === 'login' && adminDemo && (
          <div className="admin-demo-hint">
            <div className="admin-demo-hint-head">
              <KeyRound size={14} />
              <span>
                بوابة لجنة التحكيم (لوحة <code>#admin</code>):{' '}
                <strong dir="ltr">{adminDemo.email}</strong>
              </span>
            </div>

            {adminDemo.claimRequired ? (
              !claimOpen ? (
                <button
                  type="button"
                  className="text-link admin-demo-action"
                  onClick={() => setClaimOpen(true)}
                >
                  تفعيل حساب المشرف التجريبي لأول مرة ←
                </button>
              ) : (
                <div className="admin-claim-box">
                  <input
                    type="password"
                    dir="ltr"
                    value={claimPassword}
                    onChange={(e) => {
                      setClaimPassword(e.target.value);
                      setClaimError('');
                    }}
                    placeholder="عيّن كلمة مرور المشرف (8 أحرف على الأقل)"
                    maxLength={128}
                  />
                  {claimError && (
                    <span className="field-error" role="alert">
                      {claimError}
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="secondary"
                    loading={claimBusy}
                    onClick={handleClaimAdmin}
                    className="full-button"
                  >
                    تفعيل ودخول لوحة #admin
                  </Button>
                </div>
              )
            ) : (
              <button
                type="button"
                className="text-link admin-demo-action"
                onClick={() => {
                  setEmailInput(adminDemo.email);
                  clearFieldError('email');
                }}
              >
                تعبئة بريد المشرف ({adminDemo.email})
              </button>
            )}
          </div>
        )}

        <p className="auth-privacy">
          <ShieldCheck size={14} />
          نحفظ بياناتك للملف والتقييم والفرص. لا نطلب رقم الهوية.
        </p>
      </form>
    </Modal>
  );
}

