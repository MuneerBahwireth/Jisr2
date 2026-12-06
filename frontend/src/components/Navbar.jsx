import React, { useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowUpLeft,
  Bell,
  Bookmark,
  BriefcaseBusiness,
  Building2,
  ChevronDown,
  ChevronLeft,
  ClipboardCheck,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Send,
  SlidersHorizontal,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';
import { Avatar, Brand, Button, Modal } from './UI.jsx';

export function Sidebar() {
  const { user, setAuthModal, logout, me, view, go, menuOpen, setMenuOpen } = useApp();

  const isCompany = user?.role === 'company';
  const isAdmin = user?.role === 'admin';

  const navItems = isCompany
    ? [
        ['home', 'نظرة عامة', LayoutDashboard],
        ['candidates', 'اكتشف المواهب', Users],
        ['company', 'فرص شركتي', BriefcaseBusiness],
        ['profile', 'ملف الشركة', Building2],
      ]
    : isAdmin
      ? [
          ['home', 'نظرة عامة', LayoutDashboard],
          ['admin', 'لوحة الإدارة والتحكم', SlidersHorizontal],
          ['opportunities', 'اكتشف الفرص', BriefcaseBusiness],
          ['profile', 'ملفي', UserRound],
        ]
      : [
          ['home', 'نظرة عامة', LayoutDashboard],
          ['opportunities', 'اكتشف الفرص', BriefcaseBusiness],
          ['assessments', 'تقييم الكفاءة العملية', ClipboardCheck],
          ['profile', 'ملفي المهني', UserRound],
        ];

  const hasActiveAttempt = me?.attempts?.some(
    (a) => a.status === 'in_progress' || a.status === 'awaiting_defense'
  );

  return (
    <>
      <div
        className={`sidebar-scrim ${menuOpen ? 'visible' : ''}`}
        onClick={() => setMenuOpen(false)}
      />
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <button type="button" onClick={() => go('home')} aria-label="جسر الرئيسية">
            <Brand />
          </button>
          <button
            type="button"
            className="icon-button mobile-only"
            onClick={() => setMenuOpen(false)}
            aria-label="إغلاق القائمة"
          >
            <X />
          </button>
        </div>

        <div className="workspace-label">
          <span className="workspace-dot" />
          {isAdmin ? 'لوحة الإدارة' : isCompany ? 'مساحة الشركات' : 'مساحة الخريجين'}
          <ChevronDown size={14} />
        </div>

        <span className="nav-caption">اكتشف إمكاناتك</span>
        <nav>
          {navItems.map(([id, label, Icon]) => (
            <button
              type="button"
              key={id}
              className={`nav-item ${view === id || (id === 'assessments' && (view === 'workspace' || view === 'result')) ? 'active' : ''}`}
              onClick={() => go(id)}
            >
              <Icon size={20} />
              <span>{label}</span>
              {id === 'opportunities' && <span className="nav-badge">جديد</span>}
              {id === 'assessments' && hasActiveAttempt && <span className="tiny-dot" />}
            </button>
          ))}
        </nav>

        {!isCompany && !isAdmin && (
          <>
            <span className="nav-caption second">مساحتك الخاصة</span>
            <nav>
              <button
                type="button"
                className={`nav-item ${view === 'applications' ? 'active' : ''}`}
                onClick={() => go('applications')}
              >
                <Send size={19} />
                <span>طلباتي</span>
                {!!me?.applications?.length && <span className="count">{me.applications.length}</span>}
              </button>
              <button
                type="button"
                className={`nav-item ${view === 'saved' ? 'active' : ''}`}
                onClick={() => go('saved')}
              >
                <Bookmark size={20} />
                <span>الفرص المحفوظة</span>
                {!!me?.bookmarks?.length && <span className="count">{me.bookmarks.length}</span>}
              </button>
            </nav>
          </>
        )}

        <div className="sidebar-bottom">
          {!isCompany && !isAdmin && (
            <div className="company-promo">
              <span className="promo-icon">
                <Building2 size={22} />
                <ArrowUpLeft size={17} />
              </span>
              <h3>الموهبة القادمة لفريقك، هنا.</h3>
              <p>تعرّف على كفاءات أثبتت مهارتها عملياً ودافعت عن حلها.</p>
              <button type="button" onClick={() => go('candidates')}>
                مساحة الشركات <ArrowLeft size={16} />
              </button>
              <span className="promo-arch" />
            </div>
          )}

          {!isAdmin && (
            <button
              type="button"
              className={`nav-item help-nav ${view === 'admin' ? 'active' : ''}`}
              onClick={() => go('admin')}
            >
              <SlidersHorizontal size={19} />
              <span>بوابة الإدارة</span>
              <ArrowUpLeft size={16} />
            </button>
          )}

          <button
            type="button"
            className="nav-item help-nav"
            onClick={() => go('help')}
          >
            <HelpCircle size={19} />
            <span>المساعدة والدعم</span>
            <ArrowUpLeft size={16} />
          </button>

          <div className="sidebar-user">
            <Avatar name={user?.name} />
            <div>
              <b>{user?.name || 'أهلاً بطموحك'}</b>
              <span>
                {user
                  ? user.role === 'admin'
                    ? 'حساب مشرف'
                    : user.role === 'company'
                      ? 'حساب شركة'
                      : 'حساب خريج'
                  : 'كل رحلة تبدأ بخطوة'}
              </span>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label={user ? 'تسجيل الخروج' : 'تسجيل الدخول'}
              onClick={() => (user ? logout() : setAuthModal({ mode: 'login' }))}
            >
              {user ? <LogOut size={17} /> : <ArrowLeft size={17} />}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

const BREADCRUMB_MAP = {
  home: 'نظرة عامة',
  opportunities: 'اكتشف الفرص',
  assessments: 'تقييم الكفاءة العملية',
  workspace: 'بيئة الاختبار العملي',
  result: 'نتيجة التقييم',
  profile: 'ملفي',
  applications: 'طلباتي',
  saved: 'الفرص المحفوظة',
  candidates: 'مساحة الشركات',
  company: 'فرص شركتي',
  admin: 'لوحة الإدارة والتحكم',
  help: 'المساعدة',
};

export function Topbar() {
  const { user, setAuthModal, setNotificationsOpen, setSearch, view, go, setMenuOpen } = useApp();
  const inputRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <header className="topbar">
      <div className="topbar-breadcrumb">
        <button
          type="button"
          className="icon-button mobile-only"
          aria-label="فتح القائمة"
          onClick={() => setMenuOpen(true)}
        >
          <Menu />
        </button>
        <span className="desktop-only">مساحتي</span>
        <ChevronLeft size={14} className="desktop-only" />
        <b>{BREADCRUMB_MAP[view] || 'الرئيسية'}</b>
      </div>

      <form
        className="global-search"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(inputRef.current?.value || '');
          go('opportunities');
        }}
      >
        <Search size={18} />
        <input ref={inputRef} placeholder="ابحث عن فرصتك القادمة..." aria-label="البحث العام" />
        <kbd>⌘ K</kbd>
      </form>

      <div className="topbar-actions">
        <button
          type="button"
          className="notification-button icon-button"
          aria-label="الإشعارات"
          onClick={() => setNotificationsOpen(true)}
        >
          <Bell size={20} />
          <span />
        </button>
        <span className="topbar-divider" />
        {user ? (
          <button type="button" className="topbar-profile" onClick={() => go('profile')}>
            <Avatar name={user.name} size="sm" />
            <ChevronDown size={14} />
          </button>
        ) : (
          <button
            type="button"
            className="topbar-signup"
            onClick={() => setAuthModal({ mode: 'register' })}
          >
            انضم إلى جسر <Plus size={16} />
          </button>
        )}
      </div>
    </header>
  );
}

export function NotificationsModal() {
  const { notificationsOpen, setNotificationsOpen, me, go } = useApp();
  if (!notificationsOpen) return null;

  const hasCompleted = me?.attempts?.some((a) => a.status === 'passed' || a.status === 'failed');

  return (
    <Modal title="آخر خطواتك" close={() => setNotificationsOpen(false)}>
      <div className="notification-panel">
        {hasCompleted ? (
          <>
            <span className="mini-icon green">
              <ClipboardCheck />
            </span>
            <h3>نتائج تقييماتك جاهزة</h3>
            <p>يمكنك مراجعة درجة الكفاءة العملية وخطة التحسين أو التقديم للفرص المؤهلة في أي وقت.</p>
            <Button
              onClick={() => {
                setNotificationsOpen(false);
                go('assessments');
              }}
            >
              راجع تقييماتك <ArrowLeft size={15} />
            </Button>
          </>
        ) : (
          <>
            <span className="mini-icon orange">
              <Bell />
            </span>
            <h3>مساحة لخطواتك القادمة</h3>
            <p>لا توجد إشعارات جديدة. ابدأ باختبار عملي في تخصصك لتثبت مهارتك وتفتح أبواب الفرص.</p>
            <Button
              onClick={() => {
                setNotificationsOpen(false);
                go('assessments');
              }}
            >
              ابدأ تقييم مهاراتك <ArrowLeft size={15} />
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
