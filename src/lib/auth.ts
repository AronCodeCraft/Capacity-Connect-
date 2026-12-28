import { supabase } from './supabase';
import type { Role } from './navigation';

export type AuthProfileData = {
  id: string;
  role: Role;
  fullName: string;
  email: string | null;
  isActive: boolean;
};

export type SignInResult =
  | { ok: true; profile: AuthProfileData }
  | { ok: false; reason: 'invalid-credentials'; message?: string }
  | { ok: false; reason: 'email-not-confirmed'; message?: string }
  | { ok: false; reason: 'account-deactivated' }
  | { ok: false; reason: 'missing-profile' }
  | { ok: false; reason: 'invalid-role' }
  | { ok: false; reason: 'profile-error'; message: string }
  | { ok: false; reason: 'config-error'; message: string }
  | { ok: false; reason: 'unknown'; message: string };

export type PasswordResetResult =
  | { ok: true }
  | { ok: false; message: string };

const validRoles: Role[] = ['admin', 'trainer', 'trainee'];

function normalizeRole(role: unknown): Role | null {
  if (typeof role === 'string' && validRoles.includes(role as Role)) {
    return role as Role;
  }
  return null;
}

function missingIsActiveColumn(message: string) {
  return /column .*is_active.* does not exist/i.test(message) || (message.includes('is_active') && message.includes('does not exist'));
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

type ProfileAccess =
  | { ok: true; profile: AuthProfileData }
  | { ok: false; reason: 'missing-profile' | 'invalid-role' | 'profile-error'; message: string };

/**
 * Reads the authoritative role and activation state for a user. Fails closed
 * for missing/invalid profiles, but surfaces real DB/RLS/schema errors so the UI
 * doesn't misreport them as bad credentials.
 */
async function loadProfileAccess(userId: string, email: string | null | undefined): Promise<ProfileAccess> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, full_name, is_active')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    // Backward-compatible fallback if is_active hasn't been migrated yet.
    if (missingIsActiveColumn(error.message)) {
      const fallback = await supabase
        .from('profiles')
        .select('id, role, full_name')
        .eq('id', userId)
        .maybeSingle();
      if (fallback.error) {
        console.error('[auth] profile lookup failed (fallback)', { userId, message: fallback.error.message, code: fallback.error.code });
        return { ok: false, reason: 'profile-error', message: fallback.error.message };
      }
      if (!fallback.data) return { ok: false, reason: 'missing-profile', message: 'No profile row found for this user.' };
      const role = normalizeRole((fallback.data as { role: unknown }).role);
      if (!role) return { ok: false, reason: 'invalid-role', message: 'Profile role is invalid.' };
      const row = fallback.data as { id: string; role: Role; full_name?: string | null };
      return { ok: true, profile: { id: row.id, role, fullName: profileName(row.full_name, email, role), email: email ?? null, isActive: true } };
    }

    console.error('[auth] profile lookup failed', { userId, message: error.message, code: error.code, details: error.details, hint: error.hint });
    return { ok: false, reason: 'profile-error', message: error.message };
  }

  if (!data) return { ok: false, reason: 'missing-profile', message: 'No profile row found for this user.' };

  const role = normalizeRole((data as { role: unknown }).role);
  if (!role) return { ok: false, reason: 'invalid-role', message: 'Profile role is invalid.' };

  const row = data as { id: string; role: Role; full_name?: string | null; is_active?: boolean | null };
  const isActive = row.is_active !== false;
  return { ok: true, profile: { id: row.id, role, fullName: profileName(row.full_name, email, role), email: email ?? null, isActive } };
}

export async function signIn(email: string, password: string): Promise<SignInResult> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return { ok: false, reason: 'config-error', message: 'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.' };
  }

  const normalizedEmail = email.trim().toLowerCase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error) {
    console.error('[auth] signInWithPassword failed', { message: error.message, status: (error as { status?: number }).status });
    const msg = error.message.toLowerCase();
    // Keep the friendly copy in the UI, but pass the raw provider message
    // through as a detail line so a wrong password, an unknown account or a
    // rate limit can be told apart without opening the browser console.
    const detail = error.message || 'Supabase rejected the sign-in request.';
    if (msg.includes('invalid login credentials') || msg.includes('invalid_credentials')) {
      return { ok: false, reason: 'invalid-credentials', message: detail };
    }
    if (msg.includes('email not confirmed') || msg.includes('email_not_confirmed')) {
      return { ok: false, reason: 'email-not-confirmed', message: detail };
    }
    return { ok: false, reason: 'unknown', message: detail };
  }

  if (!data.user) {
    return { ok: false, reason: 'unknown', message: 'No user was returned by the authentication service.' };
  }

  const access = await loadProfileAccess(data.user.id, data.user.email);

  if (!access.ok) {
    // Only sign out for definitive "no access" states. Keep the session for
    // transient profile lookup errors so the issue is diagnosable (and so a
    // refresh/retry doesn't look like bad credentials).
    if (access.reason === 'missing-profile' || access.reason === 'invalid-role') {
      await supabase.auth.signOut({ scope: 'local' });
      return { ok: false, reason: access.reason };
    }
    return { ok: false, reason: 'profile-error', message: access.message };
  }

  if (!access.profile.isActive) {
    await supabase.auth.signOut({ scope: 'local' });
    return { ok: false, reason: 'account-deactivated' };
  }

  return { ok: true, profile: access.profile };
}

/**
 * Sends a Supabase recovery link. Supabase intentionally returns success for
 * unknown addresses too, so callers must keep the "if this email matches an
 * account" wording and never claim the address exists.
 */
export async function requestPasswordReset(email: string): Promise<PasswordResetResult> {
  const redirectTo = `${window.location.origin}/auth/set-new-password`;

  const { error } = await supabase.auth.resetPasswordForEmail(
    email.trim().toLowerCase(),
    { redirectTo },
  );

  if (error) {
    console.error('[auth] password reset request failed', {
      message: error.message,
      status: (error as { status?: number }).status,
    });
    return { ok: false, message: error.message || 'Could not send the reset link.' };
  }

  return { ok: true };
}

/**
 * Starts the Microsoft (Azure AD) OAuth flow, but only after confirming the
 * provider is enabled on the Supabase project.
 */
export async function signInWithMicrosoft(): Promise<{ ok: boolean; message?: string }> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return { ok: false, message: 'Supabase is not configured.' };
  }

  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey },
    });
    const settings = (await response.json()) as { external?: Record<string, boolean> };

    if (!settings.external?.azure) {
      return {
        ok: false,
        message: 'Microsoft sign-in is not enabled for this workspace. Use your work email and password instead.',
      };
    }
  } catch (err) {
    console.error('[auth] Could not check Microsoft SSO settings', err);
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

export async function signOut(): Promise<void> {
  try {
    // Explicit sign-out cleanup: clear SW runtime caches and unregister SWs so
    // stale app shells / cached responses never collide across user sessions.
    if ('serviceWorker' in navigator) {
      try {
        navigator.serviceWorker.controller?.postMessage({ type: 'CLEAR_RUNTIME_CACHES' });
      } catch {
        /* ignore */
      }
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('capacity-')).map((k) => caches.delete(k)));
    }
  } catch (err) {
    console.warn('[auth] cache/SW cleanup during sign-out failed (non-fatal)', err);
  }

  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) {
    console.warn('[auth] signOut error (local session cleared anyway)', error.message);
  }
}
