import React from 'react';
import { Layout } from './components/Layout.js';
import { DashboardPage } from './pages/DashboardPage.js';
import { DepositPage } from './pages/DepositPage.js';
import { BorrowPage } from './pages/BorrowPage.js';
import { RepayPage } from './pages/RepayPage.js';
import { WithdrawPage } from './pages/WithdrawPage.js';
import { SettingsPage } from './pages/SettingsPage.js';
import { useAppStore } from './store/useAppStore.js';
import { ToastProvider } from './context/ToastContext.js';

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
    case 'settings':
      return <SettingsPage />;
    default:
      return <DashboardPage />;
  }
}

export function App() {
  return (
    <ToastProvider>
      <Layout>
        <PageRouter />
      </Layout>
    </ToastProvider>
  );
}
