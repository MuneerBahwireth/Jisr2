import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpLeft,
  BriefcaseBusiness,
  Building2,
  Check,
  ChevronLeft,
  ClipboardCheck,
  Compass,
  Flag,
  Plus,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { apiGet } from '../api/client.js';
import { useApp } from '../context/AuthContext.jsx';
import { OpportunityCard } from '../components/OpportunityCard.jsx';
import { Button, HeroArt, PageHead, SectionHead } from '../components/UI.jsx';
import { getSpecColor, getSpecIcon } from '../utils/helpers.js';

function Journey() {
  const { user, me, go, setAuthModal } = useApp();
  const hasAttempt = me?.attempts?.some((a) => a.status === 'passed' || a.status === 'failed');
  const qualified = me?.attempts?.some((a) => a.status === 'passed' && a.skill_score >= 70);

  const steps = [
    {
      title: 'عرّفنا عليك',
      text: 'أنشئ حسابك في ثوانٍ، ثم اختر مسارك وتقنيتك عند بدء التقييم أو من ملفك.',
      done: Boolean(user),
      action: () => (user ? go('profile') : setAuthModal({ mode: 'register' })),
    },
    {
      title: 'أثبت كفاءتك عملياً',
      text: 'نفّذ مهمة عملية في 30 دقيقة ودافع عن حلك في 60 ثانية.',
      done: Boolean(hasAttempt),
      action: () => go('assessments'),
    },
    {
      title: 'اصنع خبرتك الأولى',
      text: 'احصل على درجة ≥ 70 وتقدّم للفرص واظهر للشركات.',
      done: Boolean(qualified),
      action: () => go('opportunities'),
    },
  ];

  return (
    <section className="journey panel">
      <div className="journey-header">
        <span className="mini-icon green">
          <Flag size={17} />
        </span>
        <span>من هنا تبدأ رحلتك</span>
        <span className="mini-pill">3 خطوات</span>
      </div>
      <h3>طموحك يستحق طريقاً واضحاً.</h3>
      <div className="journey-steps">
        {steps.map((step, i) => (
          <button
            type="button"
            className={`journey-step ${step.done ? 'done' : ''}`}
            key={step.title}
            onClick={step.action}
          >
            <span className="step-number">{step.done ? <Check size={14} /> : `0${i + 1}`}</span>
            <span>
              <b>{step.title}</b>
              <small>{step.text}</small>
            </span>
            <ChevronLeft size={15} />
          </button>
        ))}
      </div>
      <div className="journey-footer">
        <ShieldCheck size={17} />
        <span>كفاءتك العملية هي جواز عبورك، ابدأ بإثباتها.</span>
      </div>
    </section>
  );
}

function CompanyOverview() {
  const { user, go, notify } = useApp();
  const [data, setData] = useState(null);

  useEffect(() => {
    Promise.all([apiGet('/company'), apiGet('/candidates')])
      .then(([company, talents]) => setData({ ...company, candidates: talents.candidates }))
      .catch((err) => notify(err.message, 'error'));
  }, [notify]);

  return (
    <>
      <PageHead
        eyebrow="فريقك القادم يبدأ بخطوة"
        title={`أهلاً، ${user.name.split(' ')[0]} 👋`}
        description={`مساحة ${user.company} لاكتشاف الكفاءات الموثّقة وبناء فرص جديدة.`}
        action={
          <Button onClick={() => go('company')}>
            <Plus size={16} />
            نشر فرصة
          </Button>
        }
      />

      <div className="company-hero company-overview-hero">
        <div>
          <span className="eyebrow">من إمكانات اليوم إلى فريق الغد</span>
          <h2>
            ابنِ فريقاً يؤمن
            <br />
            بما يمكن أن يكون.
          </h2>
          <p>
            تعرّف على خريجين أثبتوا مهارتهم بمهام عملية ودفاع فوري عن الكود.
            <br />
            فرصتكم القادمة تبدأ من هنا.
          </p>
          <Button onClick={() => go('candidates')}>
            اكتشف المواهب <ArrowLeft size={16} />
          </Button>
        </div>
        <div className="talent-visual">
          <div className="talent-card">
            <span className="talent-card-icon">
              <Users size={30} />
            </span>
            <b>الكفاءة أولاً</b>
            <span>إثبات عملي + دفاع 60 ثانية</span>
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

      <div className="company-metrics">
        {[
          { icon: BriefcaseBusiness, count: data?.opportunities?.length, label: 'فرص منشورة' },
          { icon: Send, count: data?.applications?.length, label: 'طلبات مستلمة' },
          { icon: Users, count: data?.candidates?.length, label: 'ملفات كفاءة مؤهلة' },
        ].map(({ icon: Icon, count, label }) => (
          <div className="panel" key={label}>
            <Icon />
            <b>{count ?? '—'}</b>
            <span>{label}</span>
          </div>
        ))}
      </div>

      <SectionHead title="خطوات بسيطة، وفريق أقوى" description="اكتشف الإمكانات، وافتح أبواب التجربة." />
      <div className="company-quick-grid">
        {[
          {
            icon: Users,
            title: 'استعرض ملفات إثبات الكفاءة',
            text: 'افحص الحل العملي، إجابة الدفاع، مؤشر الموثوقية، وولّد ملخص ملاءمة عبر Gemini.',
            view: 'candidates',
            action: 'استعرض المرشحين',
          },
          {
            icon: BriefcaseBusiness,
            title: 'شارك فرصة للخبرة',
            text: 'انشر تدريباً أو مشروعاً عملياً، واستقبل طلبات الخريجين المجتازين.',
            view: 'company',
            action: 'إدارة الفرص',
          },
          {
            icon: Building2,
            title: 'عرّفنا بشركتك',
            text: 'حدّث بيانات شركتك ورؤيتكم حتى يتعرّف الخريجون على بيئة العمل.',
            view: 'profile',
            action: 'تحديث الملف',
          },
        ].map(({ icon: Icon, ...item }) => (
          <article className="panel" key={item.view}>
            <span className="mini-icon green">
              <Icon size={21} />
            </span>
            <h3>{item.title}</h3>
            <p>{item.text}</p>
            <button type="button" className="text-link" onClick={() => go(item.view)}>
              {item.action}
              <ArrowLeft size={15} />
            </button>
          </article>
        ))}
      </div>
    </>
  );
}

export function HomePage() {
  const { user, me, specializations, opportunities, go, setAuthModal } = useApp();

  if (user?.role === 'company') return <CompanyOverview />;

  const completedAttempts = (me?.attempts || []).filter(
    (a) => a.status === 'passed' || a.status === 'failed'
  );

  return (
    <>
      <PageHead
        eyebrow="كل يوم، بداية جديدة"
        title={user ? `أهلاً، ${user.name.split(' ')[0]} 👋` : 'أهلاً بك في جِسر 👋'}
        description="مساحة تستبدل شرط الخبرة السابقة بدرجة كفاءة عملية موثقة (Skill Score)."
        action={
          user?.role === 'admin' ? (
            <Button onClick={() => go('admin')}>
              <SlidersHorizontal size={16} />
              إدارة التخصصات
            </Button>
          ) : (
            <span className="date-display">
              <span className="tiny-dot" />
              خطوة اليوم، تصنع الغد
            </span>
          )
        }
      />

      <section className="hero">
        <div className="hero-content">
          <span className="hero-eyebrow">
            <span />
            من التعلّم إلى إثبات الكفاءة
          </span>
          <h2>
            لديك الطموح.
            <br />
            لنُثبت معه <span>الكفاءة.</span>
            <svg viewBox="0 0 145 10" aria-hidden="true">
              <path
                d="M3 7c43-6 93-7 139-2"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          </h2>
          <p>
            خُض مهمة عملية متجددة خلال 30 دقيقة، ودافع عن منطق حلك في 60 ثانية،
            <br className="desktop-only" /> لتحصل على ملف إثبات كفاءة يفتح لك أبواب الشركات والفرص.
          </p>
          <div className="hero-buttons">
            <Button onClick={() => go('assessments')}>
              ابدأ الاختبار العملي <ClipboardCheck size={17} />
            </Button>
            <Button variant="hero-secondary" onClick={() => go('opportunities')}>
              اكتشف الفرص <ArrowLeft size={17} />
            </Button>
          </div>
          <div className="hero-note">
            <span className="check-circle">
              <Check size={10} />
            </span>
            مهام عملية متجددة · منع اللصق · دفاع 60 ثانية · عتبة تأهيل 70/100
          </div>
        </div>
        <HeroArt />
        <span className="hero-grain" />
      </section>

      <div className="stats-grid">
        {[
          {
            icon: BriefcaseBusiness,
            color: 'orange',
            value: opportunities.length,
            label: 'فرصة لاستكشافها',
            note: 'تدريب، مشاريع، وبدايات مهنية',
          },
          {
            icon: Compass,
            color: 'blue',
            value: specializations.length,
            label: 'تخصصات مفعّلة',
            note: 'تُدار ديناميكياً من قاعدة البيانات',
          },
          {
            icon: Target,
            color: 'purple',
            value: user ? completedAttempts.length : '70',
            suffix: user ? '' : '%',
            label: user ? 'تقييم عملي أكملته' : 'درجة التأهل للشركات',
            note: user ? 'كل محاولة تبني ملف كفاءتك' : 'مهارتك العملية تفتح لك الأبواب',
          },
          {
            icon: TrendingUp,
            color: 'green',
            value: user ? me?.applications?.length || 0 : '30',
            suffix: user ? '' : 'د',
            label: user ? 'طلبات أرسلتها' : 'مدة المهمة العملية',
            note: user ? 'تابع تطوّر رحلتك' : 'متبوعة بسؤال دفاع 60 ثانية',
          },
        ].map(({ icon: Icon, ...stat }, i) => (
          <div className="stat-card" key={i}>
            <span className={`stat-icon ${stat.color}`}>
              <Icon size={22} />
            </span>
            <div>
              <span className="stat-label">{stat.label}</span>
              <b>
                {stat.value}
                <small>{stat.suffix}</small>
              </b>
              <span className="stat-note">{stat.note}</span>
            </div>
            <span className="stat-decoration">↗</span>
          </div>
        ))}
      </div>

      <div className="home-columns">
        <section className="opportunities-section">
          <SectionHead
            title="فرصتك القادمة، أقرب مما تتخيّل"
            description="تجارب عملية تفتح لك باب البداية بعد إثبات كفاءتك."
            action={
              <button type="button" className="text-link" onClick={() => go('opportunities')}>
                كل الفرص <ArrowLeft size={15} />
              </button>
            }
          />
          <div className="home-op-grid">
            {opportunities.slice(0, 2).map((op) => (
              <OpportunityCard key={op.id} op={op} compact />
            ))}
          </div>
          <div className="data-note">
            <span className="tiny-dot" />
            الفرص التوضيحية تحمل علامة «تجريبية» في تفاصيلها.
          </div>
        </section>
        <Journey />
      </div>

      <section className="domain-section">
        <SectionHead
          title="اكتشف التخصص الذي يشبهك"
          description="اختر تخصصك التقني المفعّل وابدأ إثبات كفاءتك العملية."
          action={
            <button type="button" className="text-link" onClick={() => go('assessments')}>
              تصفّح التخصصات <ArrowLeft size={15} />
            </button>
          }
        />
        <div className="domain-grid">
          {specializations.map((spec) => {
            const Icon = getSpecIcon(spec.icon);
            return (
              <button
                type="button"
                className="domain-card"
                key={spec.id}
                onClick={() => go('assessments')}
              >
                <span className={`domain-icon ${getSpecColor(spec)}`}>
                  <Icon size={23} />
                </span>
                <span>
                  <b>{spec.name_ar}</b>
                  <small>{spec.name_en}</small>
                </span>
                <ArrowUpLeft size={18} />
              </button>
            );
          })}
        </div>
      </section>

      <div className="bottom-banner">
        <span>
          <Sparkles size={19} />
          <b>البداية لا تحتاج خبرة، تحتاج إثبات كفاءة.</b>
          <span>وجِسر هنا ليقرّبك من فرصتك.</span>
        </span>
        <button
          type="button"
          onClick={() => (user ? go('profile') : setAuthModal({ mode: 'register' }))}
        >
          {user ? 'أكمل ملفك المهني' : 'ابدأ رحلتك الآن'}
          <ArrowLeft size={16} />
        </button>
      </div>
    </>
  );
}
