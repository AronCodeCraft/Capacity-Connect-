import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export type PortalSettings = {
  feedbackFormUrl: string | null;
  supportEmail: string | null;
};

/**
 * Reads public portal configuration from the database (`portal_settings`).
 * The database is the source of truth.
 */
export async function fetchPortalSettings(): Promise<PortalSettings> {
  const { data, error } = await supabase
    .from('portal_settings')
    .select('feedback_form_url,support_email')
    .eq('id', 'default')
    .maybeSingle();

  if (error) {
    console.error('[portalSettings] Failed to read portal_settings', error.message);
    return { feedbackFormUrl: null, supportEmail: null };
  }

  const feedback =
    typeof data?.feedback_form_url === 'string' && data.feedback_form_url.trim()
      ? data.feedback_form_url.trim()
      : null;
  const support =
    typeof data?.support_email === 'string' && data.support_email.trim()
      ? data.support_email.trim()
      : null;

  return { feedbackFormUrl: feedback, supportEmail: support };
}

export function usePortalSettings() {
  const [settings, setSettings] = useState<PortalSettings>({
    feedbackFormUrl: null,
    supportEmail: null,
  });

  useEffect(() => {
    let cancelled = false;

    void fetchPortalSettings().then((next) => {
      if (!cancelled) setSettings(next);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return settings;
}

