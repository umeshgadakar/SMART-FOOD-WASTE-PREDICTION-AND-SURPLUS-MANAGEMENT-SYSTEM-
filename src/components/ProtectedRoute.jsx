import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Button from './Button';
import { DashboardSkeleton } from './Skeleton';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, token, initializing } = useAuth();
  const location = useLocation();

  if (initializing) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-8 lg:px-8">
        <DashboardSkeleton />
      </div>
    );
  }

  if (!token || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-2xl border border-copper/30 bg-cream-card p-8 text-center shadow-soft dark:border-stone-800 dark:bg-surface-darkCard">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-copper/30 bg-blush/50 text-maroon dark:bg-blush/20 dark:text-blush">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="font-display text-2xl font-normal text-maroon-heading dark:text-stone-100">
          Manager Access Required
        </h2>
        <p className="mt-1.5 text-sm text-ink-muted dark:text-stone-400">
          Your current account role is{' '}
          <strong className="capitalize text-ink dark:text-stone-200">{user.role}</strong>.
          Only managers can open Analytics, Reports, and Settings.
        </p>
        <Button
          className="mt-5"
          onClick={() => window.history.back()}
          variant="secondary"
        >
          Go Back
        </Button>
      </div>
    );
  }

  return children;
}
