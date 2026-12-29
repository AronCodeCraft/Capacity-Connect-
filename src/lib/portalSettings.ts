import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export type PortalSettings = {
  feedbackFormUrl: string | null;
  supportEmail: string | null;
};

// Keep the feedback link visible even if the portal_settings row has not been
// seeded yet or the read is temporarily unavailable (e.g. migration pending).
const DEFAULT_FEEDBACK_FORM_URL = 'https://forms.gle/vwhHLds9CNvapKnHA';

const envFeedbackUrl =
  (import.meta.env.VITE_FEEDBACK_FORM_URL as string | undefined)?.trim() || null;

const fallbackFeedbackUrl = envFeedbackUrl ?? DEFAULT_FEEDBACK_FORM_URL;

/**
 * Reads public portal configuration from the database (`portal_settings`).
 * The database is the source of truth; the environment/default feedback URL is
 * only used when the database value is missing or unreadable.
 */
export async function fetchPortalSettings(): Promise<PortalSettings> {
  const { data, error } = await supabase
    .from('portal_settings')
    .select('feedback_form_url,support_email')
    .eq('id', 'default')
    .maybeSingle();

  if (error) {
    console.error('[portalSettings] Failed to read portal_settings', error.message);
    return { feedbackFormUrl: fallbackFeedbackUrl, supportEmail: null };
  }

  const feedback =
    typeof data?.feedback_form_url === 'string' && data.feedback_form_url.trim()
      ? data.feedback_form_url.trim()
      : fallbackFeedbackUrl;
  const support =
    typeof data?.support_email === 'string' && data.support_email.trim()
      ? data.support_email.trim()
      : null;

  return { feedbackFormUrl: feedback, supportEmail: support };
}

export function usePortalSettings() {
  const [settings, setSettings] = useState<PortalSettings>({
    feedbackFormUrl: fallbackFeedbackUrl,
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

