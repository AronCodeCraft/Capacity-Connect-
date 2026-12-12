import { supabase } from './supabase';
import type { Role } from './navigation';

export type SignInResult =
  | { ok: true; role: Role }
  | { ok: false; reason: 'invalid-credentials' }
  | { ok: false; reason: 'email-not-confirmed' }
  | { ok: false; reason: 'account-deactivated' }
  | { ok: false; reason: 'missing-profile' }
  | { ok: false; reason: 'invalid-role' }
  | { ok: false; reason: 'config-error'; message: string }
  | { ok: false; reason: 'unknown'; message: string };

const validRoles: Role[] = ['admin', 'trainer', 'trainee'];

function normalizeRole(role: unknown): Role | null {
  if (typeof role === 'string' && validRoles.includes(role as Role)) {
    return role as Role;
  }
  return null;
}

type ProfileAccess = { role: Role; isActive: boolean };

/**
 * Reads the authoritative role and activation state for a user. Returns null
 * when the profile is missing, unreadable or has an unexpected role, so every
 * caller can fail closed.
 */
async function loadProfileAccess(userId: string): Promise<ProfileAccess | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('role,is_active')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) return null;

  const role = normalizeRole(data.role);
  if (!role) return null;

  return { role, isActive: data.is_active !== false };
}

export async function signIn(email: string, password: string): Promise<SignInResult> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return { ok: false, reason: 'config-error', message: 'Supabase not configured' };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) {
    if (error.message.includes('Invalid login credentials') || error.message.includes('invalid_credentials')) {
      return { ok: false, reason: 'invalid-credentials' };
    }
    if (error.message.includes('Email not confirmed') || error.message.includes('email_not_confirmed')) {
      return { ok: false, reason: 'email-not-confirmed' };
    }
    return { ok: false, reason: 'unknown', message: error.message };
  }

  if (!data.user) {
    return { ok: false, reason: 'unknown', message: 'No user returned' };
  }

  const access = await loadProfileAccess(data.user.id);

  if (!access) {
    await supabase.auth.signOut();
    return { ok: false, reason: 'missing-profile' };
  }

  if (!access.isActive) {
    await supabase.auth.signOut();
    return { ok: false, reason: 'account-deactivated' };
  }

  return { ok: true, role: access.role };
}

/**
 * Starts the Microsoft (Azure AD) OAuth flow, but only after confirming the
 * provider is enabled on the Supabase project. Without this check the SDK
 * navigates away to a raw "provider is not enabled" error page.
 */
export async function signInWithMicrosoft(): Promise<{
  ok: boolean;
  message?: string;
}> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return { ok: false, message: 'Supabase is not configured.' };
  }

  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey },
    });
    const settings = (await response.json()) as {
      external?: Record<string, boolean>;
    };

    if (!settings.external?.azure) {
      return {
        ok: false,
        message:
          'Microsoft sign-in is not enabled for this workspace. Use your work email and password instead.',
      };
    }
  } catch {
    return {
      ok: false,
      message: 'Could not check Microsoft sign-in availability. Please try again.',
    };
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'azure',
    options: {
      redirectTo: `${window.location.origin}/auth/sign-in`,
    },
  });

  if (error) {
    return { ok: false, message: error.message };
  }

  return { ok: true };
}

/**
 * Resolves the signed-in user's role from the database. Deactivated accounts
 * and missing/invalid profiles are signed out and reported as null so callers
 * never grant access on a stale session.
 */
export async function getSessionRole(): Promise<Role | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) return null;

  const access = await loadProfileAccess(session.user.id);
  if (!access || !access.isActive) {
    await supabase.auth.signOut();
    return null;
  }

  return access.role;
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}

export function onAuthStateChange(callback: (role: Role | null) => void) {
  return supabase.auth.onAuthStateChange(async (_event, session) => {
    if (!session?.user) {
      callback(null);
      return;
    }

    const access = await loadProfileAccess(session.user.id);
    if (!access || !access.isActive) {
      await supabase.auth.signOut();
      callback(null);
      return;
    }

    callback(access.role);
  });
}
