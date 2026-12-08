import { supabase } from './supabase';

export type VideoState = 'not-watched' | 'watching' | 'watched';

function readMap(userMetadata: Record<string, unknown> | undefined) {
  const stored = userMetadata?.video_progress;
  if (!stored || typeof stored !== 'object') {
    return {} as Record<string, VideoState>;
  }
  return stored as Record<string, VideoState>;
}

/**
 * Video progress lives in the signed-in user's Supabase metadata, so it
 * survives a page reload without needing a new database table.
 */
export async function readVideoState(moduleId: string): Promise<VideoState> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const state = readMap(session?.user?.user_metadata)[moduleId];
  return state === 'watching' || state === 'watched' ? state : 'not-watched';
}

export async function writeVideoState(moduleId: string, state: VideoState) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) return;

  const current = readMap(session.user.user_metadata);
  await supabase.auth.updateUser({
    data: { video_progress: { ...current, [moduleId]: state } },
  });
}
