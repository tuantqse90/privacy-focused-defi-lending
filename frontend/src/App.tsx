import React, { Suspense } from 'react';
import { Layout } from './components/Layout.js';
import { useAppStore } from './store/useAppStore.js';
import { ToastProvider } from './context/ToastContext.js';
import { Spinner } from './components/Spinner.js';
import { OnboardingOverlay } from './components/onboarding/OnboardingOverlay.js';

const DashboardPage = React.lazy(() =>
  import('./pages/DashboardPage.js').then((m) => ({ default: m.DashboardPage })),
);
const DepositPage = React.lazy(() =>
  import('./pages/DepositPage.js').then((m) => ({ default: m.DepositPage })),
);
const BorrowPage = React.lazy(() =>
  import('./pages/BorrowPage.js').then((m) => ({ default: m.BorrowPage })),
);
const RepayPage = React.lazy(() =>
  import('./pages/RepayPage.js').then((m) => ({ default: m.RepayPage })),
);
const WithdrawPage = React.lazy(() =>
  import('./pages/WithdrawPage.js').then((m) => ({ default: m.WithdrawPage })),
);
const SettingsPage = React.lazy(() =>
  import('./pages/SettingsPage.js').then((m) => ({ default: m.SettingsPage })),
);
const ExplorerPage = React.lazy(() =>
  import('./pages/ExplorerPage.js').then((m) => ({ default: m.ExplorerPage })),
);
const DocsPage = React.lazy(() =>
  import('./pages/DocsPage.js').then((m) => ({ default: m.DocsPage })),
);

function PageRouter() {
  const { currentPage } = useAppStore();

  switch (currentPage) {
    case 'deposit':
      return <DepositPage />;
    case 'borrow':
      return <BorrowPage />;
    case 'repay':
      return <RepayPage />;
    case 'withdraw':
      return <WithdrawPage />;
    case 'explorer':
      return <ExplorerPage />;
    case 'docs':
      return <DocsPage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <DashboardPage />;
  }
}

export function App() {
  return (
    <ToastProvider>
      <OnboardingOverlay />
      <Layout>
        <Suspense fallback={<div style={{ textAlign: 'center', padding: '2rem' }}><Spinner /></div>}>
          <PageRouter />
        </Suspense>
      </Layout>
    </ToastProvider>
  );
}
