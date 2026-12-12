import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import type { Role } from '../../lib/navigation';

const validRoles: Role[] = ['admin', 'trainer', 'trainee'];

function isRole(value: unknown): value is Role {
  return typeof value === 'string' && validRoles.includes(value as Role);
}

type GuardState =
  | { status: 'checking' }
  | { status: 'allowed'; role: Role }
  | { status: 'denied'; deactivated: boolean };

export function RequireRole({ role, children }: { role: Role; children: React.ReactNode }) {
  const [state, setState] = useState<GuardState>({ status: 'checking' });
  const location = useLocation();

  useEffect(() => {
    let cancelled = false;

    async function checkAccess() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (cancelled) return;

      if (!session?.user) {
        setState({ status: 'denied', deactivated: false });
        return;
      }

      const { data: profile, error } = await supabase
        .from('profiles')
        .select('role,is_active')
        .eq('id', session.user.id)
        .maybeSingle();

      if (cancelled) return;

      // Fail closed: an unreadable or missing profile means no access.
      if (error || !profile || !isRole(profile.role)) {
        await supabase.auth.signOut();
        if (!cancelled) setState({ status: 'denied', deactivated: false });
        return;
      }

      if (profile.is_active === false) {
        await supabase.auth.signOut();
        if (!cancelled) setState({ status: 'denied', deactivated: true });
        return;
      }

      setState({ status: 'allowed', role: profile.role });
    }

    void checkAccess();
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.status === 'checking') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas">
        <p className="text-body-m text-muted">Checking your access…</p>
      </div>
    );
  }

  if (state.status === 'denied') {
    return (
      <Navigate
        to={state.deactivated ? '/auth/sign-in?reason=deactivated' : '/auth/sign-in'}
        replace
        state={{ from: location }}
      />
    );
  }

  if (state.role !== role) {
    return <Navigate to={`/${state.role}`} replace />;
  }

  return <>{children}</>;
}
