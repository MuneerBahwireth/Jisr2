import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiGet, apiPost, clearSessionToken } from '../api/client.js';

const AuthContext = createContext(null);

export function useApp() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useApp must be used inside AuthProvider');
  return ctx;
}

const VIEW_TITLES = {
  home: 'مساحتك المهنية',
  opportunities: 'اكتشف الفرص',
  assessments: 'تقييم الكفاءة العملية',
  workspace: 'بيئة الاختبار العملي',
  result: 'نتيجة التقييم',
  paths: 'مساراتي العلاجية',
  profile: 'ملفي المهني',
  applications: 'طلباتي',
  saved: 'الفرص المحفوظة',
  candidates: 'اكتشف المواهب',
  company: 'فرص شركتي',
  admin: 'لوحة الإدارة والتحكم',
  help: 'المساعدة والدعم',
};

export function AuthProvider({ children }) {
  const [bootstrap, setBootstrap] = useState(null);
  const [user, setUser] = useState(null);
  const [me, setMe] = useState(null);
  const [bootError, setBootError] = useState('');
  const [view, setView] = useState(() => window.location.hash.slice(1) || 'home');
  const [authModal, setAuthModal] = useState(null);
  const [selectedOpportunity, setSelectedOpportunity] = useState(null);
  const [activeAttempt, setActiveAttempt] = useState(null);
  const [activeResult, setActiveResult] = useState(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [loadingSpecId, setLoadingSpecId] = useState('');
  const [toast, setToast] = useState(null);

  const toastTimer = useRef(null);

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 5500);
  }, []);

  const dismissToast = useCallback(() => {
    window.clearTimeout(toastTimer.current);
    setToast(null);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    const data = await apiGet('/bootstrap');
    setBootstrap(data);
    return data;
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiGet('/me');
      setMe(data);
      setUser(data.user);
      return data;
    } catch (err) {
      setMe(null);
      throw err;
    }
  }, []);

  const loadInitial = useCallback(async () => {
    setBootError('');
    try {
      const b = await refreshBootstrap();
      setUser(b.user);
      if (b.user) {
        await refreshMe();
      }
    } catch (err) {
      setBootError(err.message);
    }
  }, [refreshBootstrap, refreshMe]);

  useEffect(() => {
    void loadInitial();
    const onHash = () => {
      setView(window.location.hash.slice(1) || 'home');
      setMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [loadInitial]);

  useEffect(() => {
    document.title = `${VIEW_TITLES[view] || 'الرئيسية'} | جِسر`;
  }, [view]);

  const go = useCallback(
    (targetView) => {
      if (targetView === view) {
        setMenuOpen(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      window.location.hash = targetView;
    },
    [view]
  );

  const logout = useCallback(async () => {
    try {
      await apiPost('/auth/logout', {});
      clearSessionToken();
      setUser(null);
      setMe(null);
      setActiveAttempt(null);
      setActiveResult(null);
      go('home');
      notify('تم تسجيل الخروج. نلقاك في خطوة جديدة.');
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [go, notify]);

  const toggleSave = useCallback(
    async (opportunityId) => {
      if (!user) {
        setAuthModal({ mode: 'register' });
        return;
      }
      if (user.role !== 'graduate') {
        notify('حفظ الفرص متاح لحسابات الخريجين.', 'error');
        return;
      }
      try {
        const res = await apiPost(`/bookmarks/${opportunityId}`, {});
        await refreshMe();
        notify(res.saved ? 'حُفظت الفرصة في قائمتك.' : 'أُزيلت الفرصة من المحفوظات.');
      } catch (err) {
        notify(err.message, 'error');
      }
    },
    [user, refreshMe, notify]
  );

  const startStackAssessment = useCallback(
    async (stackId) => {
      if (!user) {
        setAuthModal({ mode: 'register' });
        return;
      }
      if (user.role !== 'graduate') {
        notify('الاختبار العملي مخصص لحسابات الخريجين.', 'error');
        return;
      }
      if (loadingSpecId) return;

      setLoadingSpecId(stackId);
      try {
        const res = await apiPost('/assessment/start', { stack_id: stackId });
        setActiveAttempt(res.attempt);
        await refreshMe();
        if (res.resumed) {
          notify('تم استئناف جلستك التقييمية النشطة من حيث توقفت.');
        } else {
          notify('بدأت الجلسة التقييمية: 10 أسئلة تطبيقية سريعة ثم المحرر العملي والدفاع الفوري.');
        }
        go('workspace');
      } catch (err) {
        notify(err.message, 'error');
      } finally {
        setLoadingSpecId('');
      }
    },
    [user, loadingSpecId, refreshMe, notify, go]
  );

  const startPracticalAssessment = useCallback(
    async (specializationId) => {
      if (!user) {
        setAuthModal({ mode: 'register' });
        return;
      }
      if (user.role !== 'graduate') {
        notify('الاختبار العملي مخصص لحسابات الخريجين.', 'error');
        return;
      }
      if (loadingSpecId) return;

      setLoadingSpecId(specializationId);
      try {
        const res = await apiPost('/attempts', { specializationId });
        setActiveAttempt(res.attempt);
        await refreshMe();
        if (res.resumed) {
          notify('تم استئناف محاولتك النشطة من حيث توقفت.');
        } else if (res.usedFallback) {
          notify('تم تجهيز مهمة عملية غير مكررة من البنك الاحتياطي المعتمد.');
        } else {
          notify('تم توليد مهمة عملية متجددة عبر Google Gemini.');
        }
        go('workspace');
      } catch (err) {
        notify(err.message, 'error');
      } finally {
        setLoadingSpecId('');
      }
    },
    [user, loadingSpecId, refreshMe, notify, go]
  );

  const openAttemptResult = useCallback(
    async (attemptId) => {
      try {
        const res = await apiGet(`/attempts/${attemptId}/result`);
        setActiveResult(res.result);
        go('result');
      } catch (err) {
        notify(err.message, 'error');
      }
    },
    [go, notify]
  );

  const value = {
    bootstrap,
    tracks: bootstrap?.tracks || [],
    stacks: bootstrap?.stacks || [],
    specializations: bootstrap?.specializations || [],
    opportunities: bootstrap?.opportunities || [],
    aiStatus: bootstrap?.ai || { provider: 'gemini', connected: false, model: '' },
    user,
    setUser,
    me,
    bootError,
    loadInitial,
    refreshBootstrap,
    refreshMe,
    view,
    go,
    authModal,
    setAuthModal,
    selectedOpportunity,
    openOpportunity: setSelectedOpportunity,
    activeAttempt,
    setActiveAttempt,
    activeResult,
    setActiveResult,
    notificationsOpen,
    setNotificationsOpen,
    menuOpen,
    setMenuOpen,
    search,
    setSearch,
    loadingSpecId,
    toast,
    notify,
    dismissToast,
    logout,
    toggleSave,
    startStackAssessment,
    startPracticalAssessment,
    openAttemptResult,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
