import { supabase } from './supabase';
import type { Role } from './navigation';

export type SignInResult =
  | { ok: true; role: Role }
  | { ok: false; reason: 'invalid-credentials' }
  | { ok: false; reason: 'email-not-confirmed' }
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

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', data.user.id)
    .single();

  if (profileError || !profile) {
    await supabase.auth.signOut();
    return { ok: false, reason: 'missing-profile' };
  }

  const role = normalizeRole(profile.role);
  if (!role) {
    await supabase.auth.signOut();
    return { ok: false, reason: 'invalid-role' };
  }

  return { ok: true, role };
}

/**
 * Starts the Microsoft (Azure AD) OAuth flow. If the provider has not been
 * enabled on the Supabase project, the SDK returns an error instead of
 * redirecting, so the page can explain that in plain language.
 */
export async function signInWithMicrosoft(): Promise<{
  ok: boolean;
  message?: string;
}> {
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

export async function getSessionRole(): Promise<Role | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', session.user.id)
    .single();

  if (!profile) return null;
  return normalizeRole(profile.role);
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
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      .single();
    callback(normalizeRole(profile?.role ?? null));
  });
}