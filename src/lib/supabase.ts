import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase configuration. ' +
    'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local. ' +
    'See .env.example for the expected format.'
  );
}

type SyncStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

function createMemoryStorage(): SyncStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); },
  };
}

function createTabId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getSessionStorage(): SyncStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    // Storage can throw in private/restricted browsing contexts.
    return null;
  }
}

const authStorage: SyncStorage = getSessionStorage() ?? createMemoryStorage();

function getOrCreateTabId(storage: SyncStorage) {
  const key = 'capacity-connect-auth-tab-id';
  try {
    const existing = storage.getItem(key);
    if (existing) return existing;
    const created = createTabId();
    storage.setItem(key, created);
    return created;
  } catch {
    return createTabId();
  }
}

function getProjectRef(url: string) {
  try {
    return new URL(url).hostname.split('.')[0] || 'capacity-connect';
  } catch {
    return 'capacity-connect';
  }
}

// Supabase broadcasts auth events over a BroadcastChannel named after the
// storageKey. A per-tab key keeps those events local, while sessionStorage keeps
// the same key across refreshes within that tab.
const defaultStorageKey = `sb-${getProjectRef(supabaseUrl)}-auth-token`;
const authStorageKey = `${defaultStorageKey}-tab-${getOrCreateTabId(authStorage)}`;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: authStorage,
    storageKey: authStorageKey,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
