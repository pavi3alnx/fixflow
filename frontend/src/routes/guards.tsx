import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth/hooks/auth-context';
import type { Role } from '../features/auth/types';
import { roleHomes } from './paths';
import { ErrorState, Skeleton, Spinner } from '../components/ui/feedback';
export function ProtectedRoute({ role }: { role?: Role }) {
  const auth = useAuth();
  const location = useLocation();
  if (auth.status === 'initializing')
    return (
      <div className="page-state">
        <Spinner label="Checking your session" />
        <Skeleton />
      </div>
    );
  if (auth.status === 'error') return <ErrorState retry={auth.retry} />;
  if (!auth.user)
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (role && auth.user.role !== role)
    return <Navigate to="/unauthorized" replace />;
  return <Outlet />;
}
export function PublicRoute() {
  const auth = useAuth();
  if (auth.status === 'initializing')
    return (
      <div className="page-state">
        <Spinner label="Checking your session" />
      </div>
    );
  if (auth.status === 'error') return <ErrorState retry={auth.retry} />;
  return auth.user ? (
    <Navigate to={roleHomes[auth.user.role]} replace />
  ) : (
    <Outlet />
  );
}
