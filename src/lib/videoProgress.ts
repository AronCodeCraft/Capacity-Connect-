import { supabase } from './supabase';

export type VideoProgress = {
  moduleId: string;
  watchedSeconds: number;
  durationSeconds: number | null;
  percent: number;
  completed: boolean;
};

type VideoProgressRow = {
  module_id: string;
  watched_seconds: number | string | null;
  duration_seconds: number | string | null;
  percent: number | string | null;
  completed: boolean | null;
};

function toNumber(value: number | string | null | undefined, fallback = 0) {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function fromRow(row: VideoProgressRow): VideoProgress {
  const duration = toNumber(row.duration_seconds, 0);
  return {
    moduleId: row.module_id,
    watchedSeconds: toNumber(row.watched_seconds, 0),
    durationSeconds: duration > 0 ? duration : null,
    percent: toNumber(row.percent, 0),
    completed: row.completed === true,
  };
}

/**
 * Reads the signed-in trainee's saved watch progress for a module.
 * Missing rows (or a not-yet-migrated database) mean "not watched".
 */
export async function fetchVideoProgress(
  moduleId: string,
): Promise<VideoProgress | null> {
  const { data, error } = await supabase
    .from('module_video_progress')
    .select('module_id,watched_seconds,duration_seconds,percent,completed')
    .eq('module_id', moduleId)
    .maybeSingle();

  if (error || !data) return null;
  return fromRow(data as VideoProgressRow);
}

/**
 * Sends a real watch heartbeat. The database clamps the values, keeps
 * the highest progress and marks the module watched at 90%.
 */
export async function recordVideoProgress(
  moduleId: string,
  watchedSeconds: number,
  durationSeconds: number,
): Promise<VideoProgress | null> {
  const { data, error } = await supabase.rpc('record_video_progress', {
    p_module_id: moduleId,
    p_watched_seconds: Math.max(0, watchedSeconds),
    p_duration_seconds: Math.max(0, durationSeconds),
  });

  if (error || !data) return null;

  const result = data as {
    module_id: string;
    watched_seconds: number | string;
    duration_seconds: number | string | null;
    percent: number | string;
    completed: boolean;
  };

  return fromRow(result);
}
