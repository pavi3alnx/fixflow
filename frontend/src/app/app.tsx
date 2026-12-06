import { Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { Toaster } from 'sonner';
import { LoginPage } from '../features/auth/pages/login-page';
import { RegisterPage } from '../features/auth/pages/register-page';
import { VerifyPage } from '../features/auth/pages/verify-page';
import { ProtectedRoute, PublicRoute } from '../routes/guards';
import { AppShell } from '../components/layout/app-shell';
import { LandingPage, ProfilePage, StatusPage, WorkspacePage } from './pages';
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
              <Route path="/reporter" element={<WorkspacePage />} />
            </Route>
            <Route element={<ProtectedRoute role="TECHNICIAN" />}>
              <Route path="/technician" element={<WorkspacePage />} />
            </Route>
            <Route element={<ProtectedRoute role="ADMIN" />}>
              <Route path="/admin" element={<WorkspacePage />} />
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
