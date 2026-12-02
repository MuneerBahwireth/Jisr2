import React, { useState } from 'react';
import { ArrowLeft, HelpCircle, Plus, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';
import { Button, PageHead } from '../components/UI.jsx';

const FAQS = [
  [
    'كيف يعمل تقييم الكفاءة العملية في جسر؟',
    'تختار تخصصاً تقنياً مفعّلاً، فيولّد المحرك الذكي مهمة عملية متجددة بمهلة 30 دقيقة داخل محرر محمي يمنع اللصق ويرصد مغادرة التبويب. بعد تسليم حلك، يظهر سؤال دفاع فوري (60 ثانية) حول قرار محدد في حلك نفسه للتحقق من فهمك الحقيقي.',
  ],
  [
    'متى أظهر للشركات وأتأهل للتقديم على الفرص؟',
    'عندما تحقق 70 من 100 فأعلى في التقييم العملي، تتأهل تلقائياً للتقديم على فرص التخصص. وللظهور في لوحة الشركات بملف إثبات الكفاءة، فعّل خيار «أرغب في الظهور للشركات» من ملفك المهني. لا يُعرض بريدك الإلكتروني أبداً.',
  ],
  [
    'ماذا يحدث إذا حصلت على أقل من 70؟',
    'يُصدر المحرك مساراً علاجياً مخصصاً يركّز على ثغرات حلك لمدة بين 3 و14 يوماً، ويُقفل إعادة الاختبار خلال فترة التأهيل. بعد انتهاء المدة يُفتح لك اختبار بمهمة جديدة تماماً غير مكررة.',
  ],
  [
    'ماذا يحدث إذا انقطع الاتصال أثناء الاختبار؟',
    'تُحفظ مسودة حلك تلقائياً على الخادم في Supabase، كما يُحفظ توقيت بدء الاختبار على الخادم. عند العودة يمكنك استئناف محاولتك النشطة مباشرة من صفحة تقييم الكفاءة العملية.',
  ],
  [
    'كيف تحمي المنصة بياناتي ومصداقية التقييم؟',
    'تُحفظ جميع البيانات في Supabase PostgreSQL بقيود RLS صارمة لا تسمح بالوصول المباشر من المتصفح، وكلمات المرور مجزأة بـ scrypt، وملفات البرومبت ومعايير التقييم تُدار على الخادم فقط ولا يمكن تعديلها من المتصفح.',
  ],
];

export function HelpPage() {
  const { go } = useApp();
  const [open, setOpen] = useState(0);

  return (
    <>
      <PageHead
        eyebrow="كل إجابة، خطوة أوضح"
        title="نحن هنا لتسهيل رحلتك"
        description="إجابات سريعة عن الاختبار العملي، الدفاع الفوري، التأهيل، والخصوصية."
      />
      <div className="help-layout">
        <section className="panel faq-list">
          {FAQS.map(([q, a], i) => (
            <article className={open === i ? 'expanded' : ''} key={q}>
              <button
                type="button"
                onClick={() => setOpen(open === i ? -1 : i)}
                aria-expanded={open === i}
              >
                {q}
                <Plus size={19} />
              </button>
              {open === i && <p>{a}</p>}
            </article>
          ))}
        </section>

        <aside className="panel help-aside">
          <HelpCircle size={36} />
          <h3>ابدأ بخطوة واضحة</h3>
          <p>ملفك المهني واختبارك العملي هما نقطة البداية لإثبات كفاءتك أمام الشركات.</p>
          <Button variant="secondary" onClick={() => go('assessments')}>
            ابدأ الاختبار العملي <ArrowLeft size={16} />
          </Button>
          <div className="privacy-note">
            <ShieldCheck size={19} />
            <span>معلوماتك تُعرض بموافقتك، وكفاءتك العملية هي أساس التأهّل.</span>
          </div>
        </aside>
      </div>
    </>
  );
}
