import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export type PortalSettings = {
  feedbackFormUrl: string | null;
  supportEmail: string | null;
};

const envFeedbackUrl =
  (import.meta.env.VITE_FEEDBACK_FORM_URL as string | undefined)?.trim() || null;

/**
 * Reads the public portal configuration. Falls back to the build-time
 * environment value for the feedback form so the app keeps working before the
 * `portal_settings` migration has been applied.
 */
export async function fetchPortalSettings(): Promise<PortalSettings> {
  const { data, error } = await supabase
    .from('portal_settings')
    .select('feedback_form_url,support_email')
    .eq('id', 'default')
    .maybeSingle();

  if (error) {
    return { feedbackFormUrl: envFeedbackUrl, supportEmail: null };
  }

  const feedback =
    typeof data?.feedback_form_url === 'string' && data.feedback_form_url.trim()
      ? data.feedback_form_url.trim()
      : envFeedbackUrl;

  return {
    feedbackFormUrl: feedback,
    supportEmail:
      typeof data?.support_email === 'string' && data.support_email.trim()
        ? data.support_email.trim()
        : null,
  };
}

export function usePortalSettings() {
  const [settings, setSettings] = useState<PortalSettings>({
    feedbackFormUrl: envFeedbackUrl,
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
