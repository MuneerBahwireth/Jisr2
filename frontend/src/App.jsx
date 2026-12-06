import React from 'react';
import { LoaderCircle, RotateCcw } from 'lucide-react';
import { AuthProvider, useApp } from './context/AuthContext.jsx';
import { NotificationsModal, Sidebar, Topbar } from './components/Navbar.jsx';
import { AuthModal } from './components/AuthModal.jsx';
import { OpportunityModal } from './components/OpportunityCard.jsx';
import { Toast } from './components/Toast.jsx';
import { Brand, Button } from './components/UI.jsx';

import { HomePage } from './pages/HomePage.jsx';
import { GraduateDashboard } from './pages/GraduateDashboard.jsx';
import { PracticalAssessment } from './pages/PracticalAssessment.jsx';
import { AttemptResult } from './pages/AttemptResult.jsx';
import { OpportunitiesPage } from './pages/OpportunitiesPage.jsx';
import { ApplicationsPage } from './pages/ApplicationsPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { CandidatesPage, CompanyDashboard } from './pages/CompanyDashboard.jsx';
import { AdminSpecializations } from './pages/AdminSpecializations.jsx';
import { HelpPage } from './pages/HelpPage.jsx';

function Shell() {
  const { bootstrap, bootError, loadInitial, view, go } = useApp();

  if (!bootstrap) {
    return (
      <div className="app-loading">
        <Brand />
        <div>
          {bootError ? (
            <>
              <p>{bootError}</p>
              <Button onClick={loadInitial}>
                أعد المحاولة <RotateCcw size={16} />
              </Button>
            </>
          ) : (
            <>
              <LoaderCircle size={23} className="spin" />
              <p>نقرّبك من خطوتك القادمة...</p>
            </>
          )}
        </div>
      </div>
    );
  }

  let PageComponent = HomePage;
  let pageProps = {};

  switch (view) {
    case 'opportunities':
      PageComponent = OpportunitiesPage;
      break;
    case 'saved':
      PageComponent = OpportunitiesPage;
      pageProps = { savedOnly: true };
      break;
    case 'assessments':
      PageComponent = GraduateDashboard;
      break;
    case 'workspace':
      PageComponent = PracticalAssessment;
      break;
    case 'result':
      PageComponent = AttemptResult;
      break;
    case 'applications':
      PageComponent = ApplicationsPage;
      break;
    case 'profile':
      PageComponent = ProfilePage;
      break;
    case 'candidates':
      PageComponent = CandidatesPage;
      break;
    case 'company':
      PageComponent = CompanyDashboard;
      break;
    case 'admin':
      PageComponent = AdminSpecializations;
      break;
    case 'help':
      PageComponent = HelpPage;
      break;
    default:
      PageComponent = HomePage;
  }

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-shell">
        <Topbar />
        <main key={view}>
          <PageComponent {...pageProps} />
          <footer className="page-footer">
            <span>
              جِسر <span>—</span> من طموحك إلى كفاءتك الموثّقة.
            </span>
            <span>
              <button type="button" className="text-link" onClick={() => go('admin')}>
                بوابة الإدارة
              </button>
              {' · '}
              صُنع لطموح الجيل القادم · فريق AMMA <span className="footer-spark">✳</span>
              <span className="footer-year">2026</span>
            </span>
          </footer>
        </main>
      </div>

      <AuthModal />
      <OpportunityModal />
      <NotificationsModal />
      <Toast />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
