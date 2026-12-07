import type { HTMLAttributes, ReactNode } from 'react';
import { AlertCircle, Inbox, LoaderCircle } from 'lucide-react';
import { Button } from './button';
import { cn } from '../../lib/utils';
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('card', className)} {...props} />;
}
export function Badge({ children }: { children: ReactNode }) {
  return <span className="badge">{children}</span>;
}
export function Alert({
  children,
  success = false,
}: {
  children: ReactNode;
  success?: boolean;
}) {
  return (
    <div
      role={success ? 'status' : 'alert'}
      className={cn('alert', success && 'alert-success')}
    >
      {children}
    </div>
  );
}
export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span role="status" className="spinner-label">
      <LoaderCircle className="animate-spin" size={18} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
export function Skeleton() {
  return (
    <div className="skeleton motion-safe:animate-pulse" aria-hidden="true" />
  );
}
export function EmptyState({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Card className="empty-state">
      <Inbox size={30} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{children}</p>
    </Card>
  );
}
export function ErrorState({ retry }: { retry: () => void }) {
  return (
    <div className="page-state">
      <AlertCircle size={32} aria-hidden="true" />
      <h1>Unable to load your session</h1>
      <p>Check your connection and try again.</p>
      <Button onClick={retry}>Try again</Button>
    </div>
  );
}
