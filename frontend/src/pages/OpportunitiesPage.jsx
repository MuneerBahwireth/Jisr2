import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  Lightbulb,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';
import { OpportunityCard } from '../components/OpportunityCard.jsx';
import { Button, Empty, PageHead } from '../components/UI.jsx';
import { specializationName } from '../utils/helpers.js';

export function OpportunitiesPage({ savedOnly = false }) {
  const { opportunities, specializations, search, setSearch, me, user, setAuthModal, go } = useApp();
  const [specFilter, setSpecFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('');

  const filtered = opportunities.filter((o) => {
    if (savedOnly && !me?.bookmarks?.includes(String(o.id))) return false;
    if (specFilter && o.specialization_id !== specFilter) return false;
    if (typeFilter && o.type !== typeFilter) return false;
    if (modeFilter && o.mode !== modeFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      const hay = [
        o.title,
        o.company,
        ...(o.tags || []),
        o.location,
        specializationName(o.specialization_id, specializations),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <>
      <PageHead
        eyebrow="خبرتك تبدأ بفرصة"
        title={savedOnly ? 'فرص تستحق أن تعود إليها' : 'اكتشف فرصتك القادمة'}
        description={
          savedOnly
            ? 'كل الفرص التي لفتت انتباهك، في مكان واحد.'
            : 'تدريب، مشاريع عملية، ووظائف مبتدئة تناسب كفاءتك العملية الموثقة.'
        }
      />

      <div className="op-banner">
        <div>
          <span className="mini-icon orange">
            <Lightbulb size={21} />
          </span>
          <span>
            <b>الفرصة المناسبة تبدأ بإثبات كفاءتك العملية.</b>
            <small>اجتز الاختبار العملي لتخصصك بدرجة 70 فأعلى لتتمكن من التقديم.</small>
          </span>
        </div>
        <button type="button" className="text-link" onClick={() => go('assessments')}>
          ابدأ الاختبار العملي <ArrowLeft size={16} />
        </button>
      </div>

      <div className="filter-bar">
        <label className="field-search">
          <Search size={18} />
          <input
            aria-label="البحث عن فرصة"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="المسمى، الشركة، أو المهارة..."
          />
          {search && (
            <button
              type="button"
              className="icon-button"
              aria-label="مسح البحث"
              onClick={() => setSearch('')}
            >
              <X size={15} />
            </button>
          )}
        </label>

        <select aria-label="التخصص" value={specFilter} onChange={(e) => setSpecFilter(e.target.value)}>
          <option value="">كل التخصصات</option>
          {specializations.map((spec) => (
            <option key={spec.id} value={spec.id}>
              {spec.name_ar}
            </option>
          ))}
        </select>

        <select aria-label="نوع الفرصة" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="">كل أنواع الفرص</option>
          {['تدريب تعاوني', 'مشروع عملي', 'تدريب مهني', 'وظيفة مبتدئة'].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>

        <select aria-label="نمط العمل" value={modeFilter} onChange={(e) => setModeFilter(e.target.value)}>
          <option value="">نمط العمل</option>
          {['عن بُعد', 'هجين', 'حضوري'].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>

      <div className="result-count">
        <span>
          <b>{filtered.length}</b> فرصة {savedOnly ? 'محفوظة' : 'بانتظارك'}
        </span>
        <span>
          <SlidersHorizontal size={14} />
          الأحدث أولاً
        </span>
      </div>

      {savedOnly && !user ? (
        <Empty
          icon={Bookmark}
          title="احتفظ بما يلهمك"
          description="أنشئ حسابك واحفظ الفرص المناسبة لتعود إليها في الوقت الذي يناسبك."
          action={
            <Button onClick={() => setAuthModal({ mode: 'register' })}>
              أنشئ حسابك <ArrowLeft size={16} />
            </Button>
          }
        />
      ) : filtered.length ? (
        <div className="opportunity-grid">
          {filtered.map((op) => (
            <OpportunityCard op={op} key={op.id} />
          ))}
        </div>
      ) : (
        <Empty
          icon={Search}
          title={savedOnly ? 'لم تحفظ أي فرص بعد' : 'لم نجد فرصة بهذه المواصفات'}
          description={
            savedOnly
              ? 'تصفّح الفرص واضغط على علامة الحفظ لتجميع اختياراتك هنا.'
              : 'جرّب كلمة بحث مختلفة أو وسّع خيارات التصفية.'
          }
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setSearch('');
                setSpecFilter('');
                setTypeFilter('');
                setModeFilter('');
              }}
            >
              إعادة ضبط الفلاتر <RotateCcw size={15} />
            </Button>
          }
        />
      )}

      <div className="notice subtle">
        <AlertCircle size={17} />
        <span>
          الفرص التوضيحية الأولية أمثلة تجريبية لا تُرسل إلى جهات خارجية. فرص الشركات المسجّلة تُنشر
          وتستقبل الطلبات فعلياً داخل المنصة.
        </span>
      </div>
    </>
  );
}
