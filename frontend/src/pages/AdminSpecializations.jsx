import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Edit3,
  LoaderCircle,
  Plus,
  Save,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { apiGet, apiPatch, apiPost, apiPut } from '../api/client.js';
import { useApp } from '../context/AuthContext.jsx';
import { Button, Empty, Modal, PageHead } from '../components/UI.jsx';
import { TASK_FORMAT_LABELS, getSpecColor, getSpecIcon } from '../utils/helpers.js';

const DEFAULT_FORM = {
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

/**
 * Admin Specializations Panel (strictly gated to user.role === 'admin').
 * Connects directly to /api/admin/specializations in Supabase — no localStorage mock DB.
 */
export function AdminSpecializations() {
  const { user, notify, refreshBootstrap, setAuthModal, go } = useApp();
  const [specs, setSpecs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    if (user?.role !== 'admin') return;
    setLoading(true);
    try {
      const res = await apiGet('/admin/specializations');
      setSpecs(res.specializations || []);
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
    return (
      <Empty
        icon={ShieldCheck}
        title="لوحة مخصصة للمشرفين فقط"
        description="إدارة التخصصات وملفات System Prompts ومعايير التقييم متاحة لحسابات المشرفين (admin) فقط."
        action={
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            {!user && (
              <Button onClick={() => setAuthModal({ mode: 'login' })}>
                تسجيل دخول المشرف
              </Button>
            )}
            <Button variant="secondary" onClick={() => go('home')}>
              العودة للرئيسية
            </Button>
          </div>
        }
      />
    );
  }

  const openCreate = () => {
    setEditingId(null);
    setForm(DEFAULT_FORM);
    setError('');
    setModalOpen(true);
  };

  const openEdit = (spec) => {
    setEditingId(spec.id);
    setForm({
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
    setModalOpen(true);
  };

  async function handleToggle(spec) {
    try {
      await apiPatch(`/admin/specializations/${spec.id}/toggle`, {});
      await loadAll();
      await refreshBootstrap();
      notify(
        spec.is_active
          ? `تم تعطيل تخصص «${spec.name_ar}».`
          : `تم تفعيل تخصص «${spec.name_ar}» فورياً في المنصة.`
      );
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload = {
        name_ar: form.name_ar,
        name_en: form.name_en,
        description: form.description,
        icon: form.icon,
        color: form.color || 'blue',
        task_format: form.task_format,
        system_prompt: form.system_prompt,
        rubric_criteria: form.rubric_criteria,
        is_active: Boolean(form.is_active),
        sort_order: Number(form.sort_order) || 100,
      };

      if (editingId) {
        await apiPut(`/admin/specializations/${editingId}`, payload);
        notify(`تم تحديث التخصص والبرومبت لـ «${form.name_ar}».`);
      } else {
        await apiPost('/admin/specializations', {
          ...(form.id.trim() ? { id: form.id.trim() } : {}),
          ...payload,
        });
        notify(`تمت إضافة تخصص «${form.name_ar}» إلى قاعدة البيانات بنجاح.`);
      }

      await loadAll();
      await refreshBootstrap();
      setModalOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const activeCount = specs.filter((s) => s.is_active).length;

  return (
    <>
      <PageHead
        eyebrow="محرك التوجيه الديناميكي (Dynamic Prompt Routing)"
        title="إدارة التخصصات وملفات System Prompts"
        description="تُحفظ التخصصات والبرومبت ومعايير Rubric في Supabase وتُحقن حصراً على الخادم في Google Gemini."
        action={
          <Button onClick={openCreate}>
            <Plus size={17} />
            إضافة تخصص جديد
          </Button>
        }
      />

      <div className="result-count">
        <span>
          إجمالي التخصصات: <b>{specs.length}</b> · المفعّلة حالياً: <b>{activeCount}</b>
        </span>
        <span>
          <SlidersHorizontal size={14} />
          التعديل ينعكس فوراً على الخريجين والـ API
        </span>
      </div>

      {loading ? (
        <div className="loading-state">
          <LoaderCircle className="spin" />
          جارٍ تحميل التخصصات من قاعدة البيانات...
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
                      onClick={() => handleToggle(spec)}
                    >
                      <span />
                    </button>
                  </div>

                  <p style={{ fontSize: 13, lineHeight: 1.9, color: '#617657' }}>{spec.description}</p>

                  <div>
                    <span className="eyebrow">System Prompt (خادمي فقط):</span>
                    <div className="admin-spec-preview">{spec.system_prompt}</div>
                  </div>

                  <div>
                    <span className="eyebrow">معيار التصحيح (Rubric Criteria):</span>
                    <div className="admin-spec-preview">{spec.rubric_criteria}</div>
                  </div>
                </div>

                <div className="admin-spec-footer">
                  <span className={`badge ${spec.is_active ? 'success' : 'warning'}`}>
                    {spec.is_active ? 'مفعّل في بوابة الخريج' : 'مخفي / غير مفعّل'}
                  </span>

                  <Button variant="secondary" onClick={() => openEdit(spec)}>
                    <Edit3 size={15} />
                    تعديل البرومبت والمعيار
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <Modal
          title={editingId ? `تعديل التخصص (${editingId})` : 'إضافة تخصص تقني جديد'}
          close={() => !busy && setModalOpen(false)}
          wide
        >
          <form className="publish-form" onSubmit={handleSave}>
            <div className="form-grid">
              <label>
                اسم التخصص بالعربية
                <input
                  required
                  minLength={3}
                  maxLength={140}
                  value={form.name_ar}
                  onChange={(e) => setForm((f) => ({ ...f, name_ar: e.target.value }))}
                  placeholder="مثال: الأمن السيبراني وتأمين الأنظمة"
                />
              </label>

              <label>
                الاسم بالإنجليزية
                <input
                  required
                  dir="ltr"
                  minLength={2}
                  maxLength={140}
                  value={form.name_en}
                  onChange={(e) => setForm((f) => ({ ...f, name_en: e.target.value }))}
                  placeholder="Cybersecurity Engineering"
                />
              </label>

              {!editingId && (
                <label className="full">
                  معرّف التخصص اختياري (Slug: a-z, 0-9, _)
                  <input
                    dir="ltr"
                    maxLength={64}
                    value={form.id}
                    onChange={(e) => setForm((f) => ({ ...f, id: e.target.value }))}
                    placeholder="يُنشأ تلقائياً إن تُرك فارغاً (مثال: cybersecurity)"
                  />
                </label>
              )}

              <label className="full">
                وصف التخصص
                <input
                  required
                  minLength={10}
                  maxLength={1000}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </label>

              <label>
                نوع المحرر والاختبار (task_format)
                <select
                  value={form.task_format}
                  onChange={(e) => setForm((f) => ({ ...f, task_format: e.target.value }))}
                >
                  {Object.entries(TASK_FORMAT_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                الأيقونة
                <select
                  value={form.icon}
                  onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))}
                >
                  <option value="Code2">Code2 (تطوير الواجهات)</option>
                  <option value="ChartNoAxesCombined">ChartNoAxesCombined (تحليل البيانات)</option>
                  <option value="PenTool">PenTool (تصميم تجربة المستخدم)</option>
                  <option value="Megaphone">Megaphone (التسويق الرقمي)</option>
                  <option value="cpu">CPU (ذكاء اصطناعي)</option>
                  <option value="database">Database (بيانات)</option>
                  <option value="shield">Shield (أمن)</option>
                  <option value="layers">Layers (هندسة نظم)</option>
                </select>
              </label>

              <label className="full">
                تعليمات النظام (System Prompt — تُحقن في Gemini على الخادم)
                <textarea
                  required
                  minLength={30}
                  maxLength={8000}
                  rows={5}
                  value={form.system_prompt}
                  onChange={(e) => setForm((f) => ({ ...f, system_prompt: e.target.value }))}
                />
              </label>

              <label className="full">
                معيار التصحيح (Rubric Criteria — 100 درجة)
                <textarea
                  required
                  minLength={20}
                  maxLength={4000}
                  rows={4}
                  value={form.rubric_criteria}
                  onChange={(e) => setForm((f) => ({ ...f, rubric_criteria: e.target.value }))}
                />
              </label>
            </div>

            <label className="visibility-choice" style={{ marginTop: 18 }}>
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
              />
              <span>
                <b>تفعيل التخصص فور الحفظ</b>
                <small>يظهر التخصص المفعّل مباشرة في بوابة الخريجين وسوق الفرص.</small>
              </span>
            </label>

            {error && (
              <div role="alert" className="form-error">
                <AlertCircle size={17} />
                {error}
              </div>
            )}

            <div className="form-footer">
              <Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>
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
