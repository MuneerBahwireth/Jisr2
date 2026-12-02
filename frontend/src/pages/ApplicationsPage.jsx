import React from 'react';
import { ArrowLeft, ArrowUpLeft, Send } from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';
import { AuthGate, Button, Empty, PageHead } from '../components/UI.jsx';
import { STATUS_NAMES } from '../utils/helpers.js';

export function ApplicationsPage() {
  const { me, user, opportunities, openOpportunity, go } = useApp();

  return (
    <>
      <PageHead
        eyebrow="كل طلب، بداية محتملة"
        title="تابع خطواتك القادمة"
        description="فرص تقدّمت لها بعد إثبات كفاءتك، وطموحات بدأت تأخذ شكلها."
      />

      {!user ? (
        <AuthGate
          title="رحلتك تستحق المتابعة"
          description="سجّل حسابك لتقديم طلباتك ومتابعة حالتها من هنا."
          icon={Send}
        />
      ) : !me?.applications?.length ? (
        <Empty
          icon={Send}
          title="أول فرصة لك تنتظر"
          description="بعد اجتياز الاختبار العملي بدرجة 70 فأعلى، تقدّم إلى الفرص المناسبة وتابع طلباتك هنا."
          action={
            <Button onClick={() => go('opportunities')}>
              اكتشف الفرص <ArrowLeft size={16} />
            </Button>
          }
        />
      ) : (
        <div className="panel application-list">
          {me.applications.map((a) => {
            const op = opportunities.find((o) => String(o.id) === a.opportunity_id);
            return (
              <article className="application-row" key={a.id}>
                <span className={`company-logo ${op?.color || 'orange'}`}>{op?.logo || 'ج'}</span>
                <div>
                  <h3>{op?.title || 'فرصة مهنية'}</h3>
                  <p>
                    {op?.company} ·{' '}
                    {new Date(a.created_at).toLocaleDateString('ar-SA', { dateStyle: 'medium' })}
                  </p>
                </div>
                <span
                  className={`badge ${
                    a.status === 'accepted'
                      ? 'success'
                      : a.status === 'rejected'
                        ? 'warning'
                        : 'neutral'
                  }`}
                >
                  {STATUS_NAMES[a.status] || a.status}
                </span>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="عرض الفرصة"
                  onClick={() => op && openOpportunity(op)}
                >
                  <ArrowUpLeft size={20} />
                </button>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
