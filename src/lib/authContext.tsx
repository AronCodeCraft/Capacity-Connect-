/* oxlint-disable react/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { supabase } from './supabase';
import type { Role } from './navigation';

export type AuthProfile = {
  id: string;
  role: Role;
  fullName: string;
  email: string | null;
  isActive: boolean;
};

export type AuthState =
  | { status: 'loading'; sessionUserId: null; profile: null }
  | { status: 'anonymous'; sessionUserId: null; profile: null }
  | { status: 'authenticated'; sessionUserId: string; profile: AuthProfile }
  | { status: 'error'; sessionUserId: string | null; profile: null; message: string };

type AuthContextValue = {
  state: AuthState;
  refresh: () => Promise<void>;
  prime: (profile: AuthProfile) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const validRoles: Role[] = ['admin', 'trainer', 'trainee'];

function isRole(value: unknown): value is Role {
  return typeof value === 'string' && validRoles.includes(value as Role);
}

function nameFromEmail(email: string | null | undefined) {
  const handle = email?.split('@')[0] ?? '';
  return handle
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(' ');
}

function profileName(fullName: unknown, email: string | null | undefined, role: Role) {
  if (typeof fullName === 'string' && fullName.trim()) return fullName.trim();
  return nameFromEmail(email) || (role === 'admin' ? 'Administrator' : role === 'trainer' ? 'Trainer' : 'Trainee');
}

async function fetchProfile(userId: string, email: string | null | undefined): Promise<{ profile: AuthProfile | null; error: string | null; missing: boolean; inactive: boolean; }> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, full_name, is_active')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.error('[auth] Failed to load profile', { userId, message: error.message, code: error.code, details: error.details });
    return { profile: null, error: error.message || 'Could not load your profile.', missing: false, inactive: false };
  }

  if (!data) {
    return { profile: null, error: null, missing: true, inactive: false };
  }

  if (!isRole(data.role)) {
    console.error('[auth] Profile has invalid role', { userId, role: data.role });
    return { profile: null, error: 'Your account role is invalid. Please contact an administrator.', missing: false, inactive: false };
  }

  const isActive = (data as { is_active?: boolean | null }).is_active !== false;
  if (!isActive) {
    return { profile: null, error: null, missing: false, inactive: true };
  }

  return {
    profile: {
      id: data.id as string,
      role: data.role as Role,
      fullName: profileName((data as { full_name?: string | null }).full_name, email, data.role as Role),
      email: email ?? null,
      isActive: true,
    },
    error: null,
    missing: false,
    inactive: false,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading', sessionUserId: null, profile: null });
  const stateRef = useRef<AuthState>(state);
  const setStateBoth = useCallback((next: AuthState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const setAuthed = useCallback((profile: AuthProfile) => {
    setStateBoth({ status: 'authenticated', sessionUserId: profile.id, profile });
  }, [setStateBoth]);

  const applySession = useCallback(async () => {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) {
      console.error('[auth] getSession failed', error.message);
      setStateBoth({ status: 'anonymous', sessionUserId: null, profile: null });
      return;
    }

    if (!session?.user) {
      setStateBoth({ status: 'anonymous', sessionUserId: null, profile: null });
      return;
    }

    // If we already have this user authenticated, skip refetch (e.g. duplicate init event).
    if (stateRef.current.status === 'authenticated' && stateRef.current.profile.id === session.user.id) {
      return;
    }

    const result = await fetchProfile(session.user.id, session.user.email);
    if (result.profile) {
      setAuthed(result.profile);
      return;
    }

    if (result.inactive) {
      await supabase.auth.signOut({ scope: 'local' });
      setStateBoth({ status: 'anonymous', sessionUserId: null, profile: null });
      return;
    }

    const message = result.missing
      ? 'Signed in, but your profile could not be found. Please contact your administrator.'
      : (result.error || 'Could not load your profile. Please try again.');
    setStateBoth({ status: 'error', sessionUserId: session.user.id, profile: null, message });
  }, [setAuthed, setStateBoth]);

  useEffect(() => {
    let mounted = true;
    void (async () => { if (mounted) await applySession(); })();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (!session?.user) {
        setStateBoth({ status: 'anonymous', sessionUserId: null, profile: null });
        return;
      }

      // Skip redundant fetch when we already primed/resolved this same user.
      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION')
        && stateRef.current.status === 'authenticated'
        && stateRef.current.profile.id === session.user.id) {
        return;
      }

      void (async () => {
        const result = await fetchProfile(session.user.id, session.user.email);
        if (!mounted) return;
        if (result.profile) {
          setAuthed(result.profile);
        } else if (result.inactive) {
          await supabase.auth.signOut({ scope: 'local' });
          if (mounted) setStateBoth({ status: 'anonymous', sessionUserId: null, profile: null });
        } else {
          const message = result.missing
            ? 'Signed in, but your profile could not be found. Please contact your administrator.'
            : (result.error || 'Could not load your profile. Please try again.');
          setStateBoth({ status: 'error', sessionUserId: session.user.id, profile: null, message });
        }
      })();
    });

    return () => { mounted = false; subscription.unsubscribe(); };
  }, [applySession, setAuthed, setStateBoth]);

  const value = useMemo(() => ({ state, refresh: applySession, prime: setAuthed }), [state, applySession, setAuthed]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export function useOptionalAuth() {
  return useContext(AuthContext);
}
