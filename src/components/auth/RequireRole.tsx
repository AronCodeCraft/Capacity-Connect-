import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import type { Role } from '../../lib/navigation';
import { useEffect, useState } from 'react';

export function RequireRole({ role, children }: { role: Role; children: React.ReactNode }) {
  const [userRole, setUserRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);
  const location = useLocation();

  useEffect(() => {
    const checkRole = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        setLoading(false);
        return;
      }
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', session.user.id)
        .single();
      setUserRole(profile?.role ?? null);
      setLoading(false);
    };
    checkRole();
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas">
        <p className="text-body-m text-muted">Checking your access…</p>
      </div>
    );
  }

  if (!userRole) {
    return <Navigate to="/auth/sign-in" replace state={{ from: location }} />;
  }

  if (userRole !== role) {
    return <Navigate to={`/${userRole}`} replace />;
  }

  return <>{children}</>;
}
