import { useMemo } from 'react';
import { useAuth } from './authContext';
import type { Role } from './navigation';
import type { CurrentProfile } from './profileContext';

export function initialsFor(name: string, fallback = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback.slice(0, 2).toUpperCase() || 'CC';
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function roleLabel(role: Role) {
  switch (role) {
    case 'admin':
      return 'Portal administrator';
    case 'trainer':
      return 'Trainer';
    case 'trainee':
      return 'Trainee';
  }
}

export function firstName(fullName: string | null | undefined, fallback: string) {
  const first = fullName?.trim().split(/\s+/)[0];
  return first || fallback;
}

/**
 * Turns an email handle such as `aron` or `alex.raj` into a readable name
 * when the profile has no full name yet.
 */
export function nameFromEmail(email: string | null | undefined) {
  const handle = email?.split('@')[0] ?? '';
  return handle
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * Picks the best human-readable name for a user: stored full name, then a
 * readable name derived from their email, then the provided fallback.
 */
export function displayName(
  fullName: string | null | undefined,
  email: string | null | undefined,
  fallback: string,
) {
  if (fullName?.trim()) return fullName.trim();
  return nameFromEmail(email) || fallback;
}

/**
 * Returns the signed-in user's profile from the shared AuthContext (no extra
 * network round-trips). This preserves the existing hook name used by AppShell.
 */
export function useCurrentProfile(role: Role): CurrentProfile | null {
  const { state } = useAuth();

  return useMemo(() => {
    if (state.status !== 'authenticated') return null;
    const p = state.profile;
    const fullName = p.fullName || nameFromEmail(p.email) || roleLabel(role);
    return {
      id: p.id,
      role: p.role,
      fullName,
      email: p.email,
      initials: initialsFor(fullName, p.email ?? ''),
    };
  }, [state, role]);
}
