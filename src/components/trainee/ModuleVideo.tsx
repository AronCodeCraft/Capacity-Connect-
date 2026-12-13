import { useEffect, useRef, useState } from 'react';
import { Badge, Icon } from '../ui';
import { recordVideoProgress } from '../../lib/videoProgress';
import type { VideoProgress } from '../../lib/videoProgress';

type YouTubePlayer = {
  getCurrentTime: () => number;
  getDuration: () => number;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  destroy: () => void;
  addEventListener: (
    event: string,
    listener: (payload: { target: YouTubePlayer; data?: number }) => void,
  ) => void;
};

type YouTubeNamespace = {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YouTubePlayer }) => void;
        onStateChange?: (event: { target: YouTubePlayer; data: number }) => void;
      };
    },
  ) => YouTubePlayer;
  PlayerState: { PLAYING: number; ENDED: number; PAUSED: number };
};

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YouTubeNamespace> | null = null;

function loadYouTubeApi(): Promise<YouTubeNamespace> {
  const existing = window.YT;
  if (existing?.Player) return Promise.resolve(existing);
  if (apiPromise) return apiPromise;

  apiPromise = new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      const yt = window.YT;
      if (yt?.Player) resolve(yt);
      else reject(new Error('YouTube player failed to load.'));
    };

    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => reject(new Error('YouTube player failed to load.'));
    document.head.appendChild(script);
  });

  return apiPromise;
}

function youtubeVideoId(url: string | null) {
  if (!url) return null;
  const match = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/,
  );
  return match ? match[1] : null;
}

type ModuleVideoProps = {
  moduleId: string;
  title: string;
  videoUrl: string | null;
  initial: VideoProgress | null;
};

const HEARTBEAT_MS = 5000;
const COMMIT_EVERY_SECONDS = 3;

/**
 * Real YouTube playback tracking. The player reports watch-time heartbeats;
 * the database clamps them, keeps the best result and marks the module
 * watched at 90% of the video length.
 */
export function ModuleVideo({
  moduleId,
  title,
  videoUrl,
  initial,
}: ModuleVideoProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const destroyedRef = useRef(false);
  const watchedRef = useRef(initial?.watchedSeconds ?? 0);
  const lastPlayheadRef = useRef(0);
  const lastSentRef = useRef(initial?.watchedSeconds ?? 0);
  const durationRef = useRef(initial?.durationSeconds ?? 0);
  const timerRef = useRef<number | null>(null);

  const videoId = youtubeVideoId(videoUrl);

  const [progress, setProgress] = useState<VideoProgress | null>(initial);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error' | 'none'>(
    videoId ? 'loading' : 'none',
  );

  useEffect(() => {
    destroyedRef.current = false;
    watchedRef.current = initial?.watchedSeconds ?? 0;
    lastSentRef.current = initial?.watchedSeconds ?? 0;
    durationRef.current = initial?.durationSeconds ?? 0;
    lastPlayheadRef.current = 0;

    const wrapper = wrapperRef.current;
    if (!videoId) return;
    if (!wrapper) return;

    let cancelled = false;
    let localPlayer: YouTubePlayer | null = null;
    const mount: HTMLDivElement = wrapper;
    const playableId = videoId;

    async function commit(force: boolean) {
      const player = playerRef.current;
      if (!player || destroyedRef.current) return;

      let playhead = 0;
      let duration = durationRef.current;
      try {
        playhead = player.getCurrentTime();
        const reported = player.getDuration();
        if (Number.isFinite(reported) && reported > 0) duration = reported;
      } catch {
        return;
      }

      const delta = playhead - lastPlayheadRef.current;
      if (delta > 0 && delta < 30) {
        watchedRef.current += delta;
      }
      lastPlayheadRef.current = playhead;

      if (!Number.isFinite(duration) || duration <= 0) return;

      const watched = Math.min(watchedRef.current, duration);
      if (!force && watched - lastSentRef.current < COMMIT_EVERY_SECONDS) return;
      lastSentRef.current = watched;

      const saved = await recordVideoProgress(moduleId, watched, duration);
      if (saved && !destroyedRef.current) setProgress(saved);
    }

    function startHeartbeat() {
      if (timerRef.current !== null) return;
      timerRef.current = window.setInterval(() => {
        void commit(false);
      }, HEARTBEAT_MS);
    }

    function stopHeartbeat() {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }

    async function createPlayer() {
      try {
        const YT = await loadYouTubeApi();
        if (cancelled || !mount.isConnected) return;

        // The player replaces its host node, so mount it on a detached child
        // that React does not track.
        const host = document.createElement('div');
        host.className = 'h-full w-full';
        mount.appendChild(host);

        const player = new YT.Player(host, {
          videoId: playableId,
          width: '100%',
          height: '100%',
          playerVars: {
            origin: window.location.origin,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
          },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              playerRef.current = event.target;
              try {
                durationRef.current = event.target.getDuration();
              } catch {
                durationRef.current = 0;
              }
              const saved = watchedRef.current;
              const duration = durationRef.current;
              // Resume near the last watched second so returning trainees
              // continue where they left off.
              if (
                Number.isFinite(duration) &&
                duration > 0 &&
                saved > 5 &&
                saved < duration - 5
              ) {
                event.target.seekTo(saved, true);
              }
              setStatus('ready');
            },
            onStateChange: (event) => {
              if (cancelled) return;
              const state = event.data;
              if (state === YT.PlayerState.PLAYING) {
                lastPlayheadRef.current = event.target.getCurrentTime();
                startHeartbeat();
              } else if (
                state === YT.PlayerState.PAUSED ||
                state === YT.PlayerState.ENDED
              ) {
                stopHeartbeat();
                void commit(true);
              }
            },
          },
        });
        playerRef.current = player;
        localPlayer = player;
      } catch {
        if (!cancelled) setStatus('error');
      }
    }

    void createPlayer();

    return () => {
      cancelled = true;
      destroyedRef.current = true;
      stopHeartbeat();
      try {
        localPlayer?.destroy();
      } catch {
        // Player was already torn down.
      }
      playerRef.current = null;
      mount.replaceChildren();
    };
  }, [initial, moduleId, videoId]);

  const watchedPercent = progress
    ? Math.min(100, Math.max(0, Math.round(progress.percent)))
    : 0;
  const completed = progress?.completed ?? false;

  const badge = completed
    ? { tone: 'success' as const, label: 'Watched', icon: 'check' as const }
    : watchedPercent > 0
      ? {
          tone: 'warning' as const,
          label: `Watching · ${watchedPercent}%`,
          icon: 'play' as const,
        }
      : {
          tone: 'neutral' as const,
          label: 'Not watched',
          icon: 'clock' as const,
        };

  return (
    <div className="aspect-video relative bg-muted">
      <div ref={wrapperRef} className="h-full w-full" />

      {status === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted">
          <p className="text-body-s text-muted">Loading video…</p>
        </div>
      )}

      {status === 'none' && (
        <div className="flex h-full items-center justify-center text-muted">
          <p>No video available for this module</p>
        </div>
      )}

      {status === 'error' && (
        <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted">
          <Icon name="alert" size={22} className="text-danger" />
          <p className="text-body-s">This video could not be loaded.</p>
          {videoUrl && (
            <a
              href={videoUrl}
              target="_blank"
              rel="noreferrer"
              className="text-label-s text-accent hover:underline"
            >
              Open on YouTube
            </a>
          )}
        </div>
      )}

      {status === 'ready' && (
        <div className="pointer-events-none absolute top-3 left-3">
          <Badge tone={badge.tone}>
            <Icon name={badge.icon} size={10} className="mr-1" />
            {badge.label}
          </Badge>
        </div>
      )}

      {status === 'ready' && watchedPercent > 0 && (
        <div className="pointer-events-none absolute bottom-3 right-3">
          <Badge tone={completed ? 'success' : 'warning'}>
            {completed && <Icon name="check" size={10} className="mr-1" />}
            {watchedPercent}% watched
          </Badge>
        </div>
      )}

      <span className="sr-only">{title}</span>
    </div>
  );
}
