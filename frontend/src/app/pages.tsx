import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { AuthLayout } from '../components/layout/auth-layout';
import { Button } from '../components/ui/button';
import { Alert, Badge, Card, EmptyState } from '../components/ui/feedback';
import { Dialog } from '../components/ui/dialog';
import { useAuth } from '../features/auth/hooks/auth-context';
import { roleHomes, roleNames } from '../routes/paths';

export function LandingPage() {
  const { user } = useAuth();
  return (
    <AuthLayout mode="landing">
      <div className="landing-content">
        <Badge>CAMPUS MAINTENANCE WORKSPACE</Badge>
        <h1>A better way to care for your campus.</h1>
        <p>
          One place for your campus community to report maintenance issues,
          coordinate repairs, and track resolution.
        </p>
        <div className="landing-actions">
          <Button asChild>
            <Link to={user ? roleHomes[user.role] : '/login'}>
              {user ? 'Open workspace' : 'Sign in to FixFlow'}
              <ArrowRight size={18} />
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/register">Create Reporter Account</Link>
          </Button>
        </div>
        <p className="hint">
          <ShieldCheck size={18} />
          Verified university accounts. Access based on your campus role.
        </p>
      </div>
    </AuthLayout>
  );
}
export function WorkspacePage() {
  const { user } = useAuth();
  if (!user) return null;
  const intro =
    user.role === 'REPORTER'
      ? 'Your campus maintenance workspace.'
      : user.role === 'TECHNICIAN'
        ? 'Your field operations workspace.'
        : 'Your campus facilities operations workspace.';
  return (
    <>
      <header className="page-heading">
        <Badge>{roleNames[user.role].toUpperCase()}</Badge>
        <h1>Welcome, {user.fullName.split(' ')[0]}</h1>
        <p>{intro}</p>
      </header>
      <EmptyState title="Your workspace is ready">
        You are signed in as {roleNames[user.role].toLowerCase()}. Maintenance
        tools will be available in a future release.
      </EmptyState>
      <Card className="workspace-note">
        <h2>Your account</h2>
        <p>Review your university identity and session settings.</p>
        <Button asChild variant="outline">
          <Link to="/profile">
            View my profile
            <ArrowRight size={18} />
          </Link>
        </Button>
      </Card>
    </>
  );
}
export function ProfilePage() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <>
      <header className="page-heading">
        <h1>My profile & settings</h1>
        <p>Your verified FixFlow account information.</p>
      </header>
      <Card className="profile-card">
        <h2>Account details</h2>
        <dl>
          {[
            ['Full name', user.fullName],
            ['Email', user.email],
            ['Department', user.department],
            ['Workspace role', roleNames[user.role]],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <Alert success>
          Account details are managed by your university. Contact campus IT if
          they need updating.
        </Alert>
      </Card>
      <Card className="profile-card">
        <h2>Session & privacy</h2>
        <p>
          Your access token is kept in memory and cleared when you sign out or
          reload this page. FixFlow does not provide session refresh or password
          changes here.
        </p>
        <Dialog
          title="About your session"
          description="FixFlow uses short-lived access tokens."
          trigger={<Button variant="outline">View session details</Button>}
        >
          <p>
            Sign in again after your session expires. If an administrator
            suspends or deactivates an account, the API rejects its existing
            token. Signing out clears this browser session and its cached user
            data.
          </p>
        </Dialog>
      </Card>
    </>
  );
}
export function StatusPage({
  unauthorized = false,
}: {
  unauthorized?: boolean;
}) {
  const { user } = useAuth();
  return (
    <main id="main-content" className="page-state">
      <Badge>{unauthorized ? '403' : '404'}</Badge>
      <h1>
        {unauthorized ? 'This workspace is restricted' : 'Page not found'}
      </h1>
      <p>
        {unauthorized
          ? 'Your account does not have access to this role’s workspace.'
          : 'The page may have moved or the address may be incorrect.'}
      </p>
      <Button asChild>
        <Link to={user ? roleHomes[user.role] : '/login'}>
          {user ? 'Return to my workspace' : 'Go to sign in'}
        </Link>
      </Button>
    </main>
  );
}
