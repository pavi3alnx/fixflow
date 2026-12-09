import { Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { Toaster } from 'sonner';
import { LoginPage } from '../features/auth/pages/login-page';
import { RegisterPage } from '../features/auth/pages/register-page';
import { VerifyPage } from '../features/auth/pages/verify-page';
import { ProtectedRoute, PublicRoute } from '../routes/guards';
import { AppShell } from '../components/layout/app-shell';
import { LandingPage, ProfilePage, StatusPage } from './pages';
import { DashboardPage } from '../features/reporter/pages/dashboard-page';
import { MyRequestsPage } from '../features/reporter/pages/my-requests-page';
import { RequestFormPage } from '../features/reporter/pages/request-form-page';
import { RequestDetailsPage } from '../features/reporter/pages/request-details-page';
import { NotificationsPage } from '../features/notifications/components/notifications-page';
import '../styles/reporter.css';
import '../styles/operations.css';
import '../styles/analytics.css';
import { AnalyticsPage } from '../features/analytics/pages/analytics-page';
import { OperationsDashboard } from '../features/admin/pages/operations-dashboard';
import { OperationsRequestList } from '../features/requests/components/operations-request-list';
import { OperationsDetails } from '../features/requests/components/operations-details';
import { WorkHistoryPage } from '../features/technician/pages/work-history-page';
import {
  AccountsPage,
  AccountDetailsPage,
} from '../features/admin/pages/accounts-page';
import { CatalogPage } from '../features/admin/pages/catalog-page';
function RouteFocus() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = `${pathname === '/login' ? 'Sign in' : pathname === '/register' ? 'Create account' : pathname === '/verify-email' ? 'Verify email' : 'Campus Maintenance'} · FixFlow`;
    document.querySelector<HTMLElement>('main')?.focus();
  }, [pathname]);
  return null;
}
export function App() {
  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <RouteFocus />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route element={<PublicRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyPage />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route path="/profile" element={<ProfilePage />} />
            <Route element={<ProtectedRoute role="REPORTER" />}>
              <Route path="/reporter/analytics" element={<AnalyticsPage />} />
              <Route path="/reporter" element={<DashboardPage />} />
              <Route path="/reporter/requests" element={<MyRequestsPage />} />
              <Route
                path="/reporter/requests/new"
                element={<RequestFormPage />}
              />
              <Route
                path="/reporter/requests/:id"
                element={<RequestDetailsPage />}
              />
              <Route
                path="/reporter/requests/:id/edit"
                element={<RequestFormPage edit />}
              />
              <Route
                path="/reporter/notifications"
                element={<NotificationsPage />}
              />
            </Route>
            <Route element={<ProtectedRoute role="TECHNICIAN" />}>
              <Route path="/technician/analytics" element={<AnalyticsPage />} />
              <Route
                path="/technician"
                element={<OperationsDashboard role="technician" />}
              />
              <Route
                path="/technician/requests"
                element={<OperationsRequestList role="technician" />}
              />
              <Route
                path="/technician/assigned"
                element={
                  <OperationsRequestList role="technician" queue="assigned" />
                }
              />
              <Route
                path="/technician/active"
                element={
                  <OperationsRequestList role="technician" queue="active" />
                }
              />
              <Route
                path="/technician/requests/:id"
                element={<OperationsDetails role="technician" />}
              />
              <Route path="/technician/history" element={<WorkHistoryPage />} />
              <Route
                path="/technician/notifications"
                element={<NotificationsPage />}
              />
            </Route>
            <Route element={<ProtectedRoute role="ADMIN" />}>
              <Route path="/admin/analytics" element={<AnalyticsPage />} />
              <Route
                path="/admin"
                element={<OperationsDashboard role="admin" />}
              />
              <Route
                path="/admin/requests"
                element={<OperationsRequestList role="admin" />}
              />
              <Route
                path="/admin/verification"
                element={
                  <OperationsRequestList role="admin" queue="verification" />
                }
              />
              <Route
                path="/admin/assignments"
                element={
                  <OperationsRequestList role="admin" queue="assignments" />
                }
              />
              <Route
                path="/admin/requests/:id"
                element={<OperationsDetails role="admin" />}
              />
              <Route
                path="/admin/technicians"
                element={<AccountsPage kind="technicians" />}
              />
              <Route
                path="/admin/technicians/:id"
                element={<AccountDetailsPage kind="technicians" />}
              />
              <Route
                path="/admin/users"
                element={<AccountsPage kind="users" />}
              />
              <Route
                path="/admin/users/:id"
                element={<AccountDetailsPage kind="users" />}
              />
              <Route path="/admin/locations" element={<CatalogPage />} />
              <Route
                path="/admin/categories"
                element={<CatalogPage categories />}
              />
              <Route
                path="/admin/notifications"
                element={<NotificationsPage />}
              />
            </Route>
          </Route>
          <Route path="/unauthorized" element={<StatusPage unauthorized />} />
        </Route>
        <Route path="*" element={<StatusPage />} />
      </Routes>
      <Toaster position="bottom-right" richColors />
    </>
  );
}
