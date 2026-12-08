import { useEffect, useState } from 'react';
import { supabase } from './supabase';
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
 * Reads the signed-in user's profile once per shell mount so the sidebar and
 * header show the real account instead of a hardcoded demo identity.
 */
export function useCurrentProfile(role: Role): CurrentProfile | null {
  const [profile, setProfile] = useState<CurrentProfile | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (cancelled || !session?.user) return;

      const { data } = await supabase
        .from('profiles')
        .select('full_name, role')
        .eq('id', session.user.id)
        .maybeSingle();

      if (cancelled) return;

      const name =
        data?.full_name?.trim() ||
        nameFromEmail(session.user.email) ||
        roleLabel(role);

      setProfile({
        id: session.user.id,
        role: (data?.role as Role | undefined) ?? role,
        fullName: name,
        email: session.user.email ?? null,
        initials: initialsFor(name, session.user.email ?? ''),
      });
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [role]);

  return profile;
}
