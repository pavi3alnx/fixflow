import {
  NavLink,
  Link,
  Outlet,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { useState } from 'react';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  UserRound,
  X,
} from 'lucide-react';
import { useAuth } from '../../features/auth/hooks/auth-context';
import { roleHomes, roleNames } from '../../routes/paths';
import { Logo } from '../shared/logo';
import { Button } from '../ui/button';

function Navigation({ close }: { close?: () => void }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  return (
    <>
      <nav
        aria-label={`${roleNames[user.role]} navigation`}
        className="side-nav"
      >
        <span className="nav-label">{roleNames[user.role]} workspace</span>
        <NavLink to={roleHomes[user.role]} end onClick={close}>
          <LayoutDashboard size={18} />
          {user.role === 'TECHNICIAN'
            ? 'Field overview'
            : user.role === 'ADMIN'
              ? 'Operations overview'
              : 'Overview'}
        </NavLink>
        <NavLink to="/profile" onClick={close}>
          <UserRound size={18} />
          My profile
        </NavLink>
      </nav>
      <div className="sidebar-bottom">
        <p>{user.fullName}</p>
        <small>{user.department}</small>
        <button
          type="button"
          onClick={() => {
            logout();
            close?.();
            navigate('/login', { replace: true });
          }}
        >
          <LogOut size={18} />
          Sign out
        </button>
      </div>
    </>
  );
}
export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  if (!user) return null;
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <Logo
          subtitle={
            user.role === 'TECHNICIAN'
              ? 'Technician Field'
              : user.role === 'ADMIN'
                ? 'Admin Control'
                : 'Reporter Portal'
          }
        />
        <Navigation />
      </aside>
      <div className="app-workspace">
        <header className="app-header">
          <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
            <Dialog.Trigger asChild>
              <Button
                variant="ghost"
                className="mobile-menu"
                aria-label="Open navigation"
              >
                <Menu size={22} />
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="dialog-overlay" />
              <Dialog.Content className="mobile-sidebar">
                <Dialog.Title className="sr-only">
                  Workspace navigation
                </Dialog.Title>
                <Dialog.Description className="sr-only">
                  Navigate your workspace or sign out.
                </Dialog.Description>
                <Logo />
                <Navigation close={() => setMobileOpen(false)} />
                <Dialog.Close
                  className="dialog-close"
                  aria-label="Close navigation"
                >
                  <X size={22} />
                </Dialog.Close>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <p className="breadcrumb">
            {roleNames[user.role]}
            <span aria-hidden="true">›</span>
            <strong>
              {location.pathname === '/profile' ? 'My profile' : 'Overview'}
            </strong>
          </p>
          <Dropdown.Root>
            <Dropdown.Trigger asChild>
              <Button variant="ghost" className="account-trigger">
                <span className="avatar">{user.fullName.charAt(0)}</span>
                <span className="account-name">{user.fullName}</span>
                <ChevronDown size={16} />
              </Button>
            </Dropdown.Trigger>
            <Dropdown.Portal>
              <Dropdown.Content
                className="account-menu"
                align="end"
                sideOffset={8}
              >
                <Dropdown.Label>{user.email}</Dropdown.Label>
                <Dropdown.Separator />
                <Dropdown.Item asChild>
                  <Link to="/profile">My profile & settings</Link>
                </Dropdown.Item>
                <Dropdown.Item
                  onSelect={() => {
                    logout();
                    navigate('/login', { replace: true });
                  }}
                >
                  Sign out
                </Dropdown.Item>
              </Dropdown.Content>
            </Dropdown.Portal>
          </Dropdown.Root>
        </header>
        <main id="main-content" tabIndex={-1} className="workspace-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
