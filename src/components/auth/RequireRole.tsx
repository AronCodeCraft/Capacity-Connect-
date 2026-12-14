import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Role } from '../../lib/navigation';
import { useAuth } from '../../lib/authContext';

export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { state } = useAuth();
  const location = useLocation();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (state.status !== 'loading') return;
    const id = window.setTimeout(() => setTimedOut(true), 8000);
    return () => window.clearTimeout(id);
  }, [state.status]);

  if (state.status === 'loading') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas">
        <div className="flex flex-col items-center gap-2">
          <p className="text-body-m text-muted">Checking your access...</p>
          {timedOut && (
            <p className="text-caption text-faint">This is taking longer than usual. Check your connection.</p>
          )}
        </div>
      </div>
    );
  }

  if (state.status === 'anonymous') {
    return <Navigate to="/auth/sign-in" replace state={{ from: location }} />;
  }

  if (state.status === 'error') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas px-6">
        <div className="max-w-md rounded-lg border border-line bg-surface p-6 text-center">
          <p className="text-label-m text-ink">We couldn&apos;t load your account</p>
          <p className="mt-2 text-body-s text-muted">{state.message}</p>
          <a href="/auth/sign-in" className="mt-4 inline-block text-label-s text-brand underline">Back to sign in</a>
        </div>
      </div>
    );
  }

  if (state.profile.role !== role) {
    return <Navigate to={`/${state.profile.role}`} replace />;
  }

  return <>{children}</>;
}
