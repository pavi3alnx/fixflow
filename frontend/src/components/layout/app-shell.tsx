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
import { ChevronDown, LogOut, Menu, UserRound, X } from 'lucide-react';
import { useAuth } from '../../features/auth/hooks/auth-context';
import { roleHomes, roleNames } from '../../routes/paths';
import { Logo } from '../shared/logo';
import { Button } from '../ui/button';
import overviewIcon from '../../assets/reporter/overview.svg';
import newRequestIcon from '../../assets/reporter/new-request.svg';
import requestsIcon from '../../assets/reporter/requests.svg';
import notificationsIcon from '../../assets/reporter/notifications.svg';
import { useUnreadCount } from '../../features/notifications/hooks/use-notifications';

const operationIcons = import.meta.glob<string>(
  '../../assets/operations/*.svg',
  { eager: true, query: '?url', import: 'default' },
);
function OperationIcon({
  role,
  name,
}: {
  role: 'ADMIN' | 'TECHNICIAN';
  name: string;
}) {
  const prefix = role === 'ADMIN' ? 'admin' : 'tech';
  const icon = name === 'users' ? 'technicians' : name;
  const size = role === 'ADMIN' ? 18 : 20;
  return (
    <img
      src={operationIcons[`../../assets/operations/${prefix}-${icon}.svg`]}
      alt=""
      width={size}
      height={size}
    />
  );
}
function UnreadBadge() {
  const count = useUnreadCount();
  return count.data?.unreadCount ? (
    <span
      className="unread-badge"
      aria-label={`${count.data.unreadCount} unread notifications`}
    >
      {count.data.unreadCount}
    </span>
  ) : null;
}

function Navigation({ close }: { close?: () => void }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  if (!user) return null;
  return (
    <>
      <nav
        aria-label={`${roleNames[user.role]} navigation`}
        className="side-nav"
      >
        <span className="nav-label">{roleNames[user.role]} workspace</span>
        <NavLink to={roleHomes[user.role]} end onClick={close}>
          {user.role === 'REPORTER' ? (
            <img src={overviewIcon} alt="" width={20} height={20} />
          ) : (
            <OperationIcon
              role={user.role as 'ADMIN' | 'TECHNICIAN'}
              name="overview"
            />
          )}
          {user.role === 'TECHNICIAN'
            ? 'Field overview'
            : user.role === 'ADMIN'
              ? 'Operations overview'
              : 'Overview'}
        </NavLink>
        {user.role === 'REPORTER' && (
          <>
            <NavLink to="/reporter/requests/new" onClick={close}>
              <img src={newRequestIcon} alt="" width={20} height={20} />
              Report an Issue
            </NavLink>
            <NavLink
              to="/reporter/requests"
              end={location.pathname === '/reporter/requests/new'}
              onClick={close}
            >
              <img src={requestsIcon} alt="" width={20} height={20} />
              My Requests
            </NavLink>
            <NavLink to="/reporter/notifications" onClick={close}>
              <img src={notificationsIcon} alt="" width={20} height={20} />
              Notifications
              <UnreadBadge />
            </NavLink>
          </>
        )}
        {user.role !== 'REPORTER' &&
          (user.role === 'TECHNICIAN'
            ? [
                ['assigned', 'Assigned tasks'],
                ['active', 'Active work'],
                ['history', 'Work history'],
                ['notifications', 'Notifications'],
              ]
            : [
                ['requests', 'All requests'],
                ['verification', 'Verification queue'],
                ['assignments', 'Assignment queue'],
                ['technicians', 'Technicians'],
                ['users', 'Users'],
                ['locations', 'Locations'],
                ['categories', 'Categories'],
                ['analytics', 'Analytics'],
                ['notifications', 'Notifications'],
              ]
          ).map(([path, label]) => (
            <NavLink
              key={path}
              to={`${roleHomes[user.role]}/${path}`}
              onClick={close}
            >
              <OperationIcon
                role={user.role as 'ADMIN' | 'TECHNICIAN'}
                name={path}
              />
              {label}
              {path === 'notifications' && <UnreadBadge />}
            </NavLink>
          ))}
        <NavLink to="/profile" onClick={close}>
          {user.role === 'REPORTER' ? (
            <UserRound size={18} />
          ) : (
            <OperationIcon role={user.role} name="profile" />
          )}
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
              {location.pathname === '/profile'
                ? 'My profile'
                : location.pathname.endsWith('/new')
                  ? 'Report an Issue'
                  : location.pathname.endsWith('/edit')
                    ? 'Edit Request'
                    : location.pathname.includes('/requests')
                      ? user.role === 'REPORTER'
                        ? 'My Requests'
                        : 'Maintenance requests'
                      : location.pathname.endsWith('/analytics')
                        ? 'Analytics'
                        : location.pathname.endsWith('/notifications')
                          ? 'Notifications'
                          : 'Overview'}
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
