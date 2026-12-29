import { useEffect, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { Badge, Icon } from '../ui';
import { recordVideoProgress } from '../../lib/videoProgress';
import type { VideoProgress } from '../../lib/videoProgress';
import { isStoragePath, signedAssetUrl } from '../../lib/storage';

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
    let settled = false;
    const script = document.createElement('script');
    const timeout = window.setTimeout(fail, 12000);

    function fail() {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      script.remove();
      apiPromise = null;
      reject(new Error('YouTube player failed to load.'));
    }

    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      const yt = window.YT;
      if (!settled && yt?.Player) {
        settled = true;
        window.clearTimeout(timeout);
        resolve(yt);
      } else {
        fail();
      }
    };

    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = fail;
    document.head.appendChild(script);
  });

  return apiPromise;
}

function youtubeVideoId(url: string | null) {
  if (!url) return null;
  const match = url.match(
    /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/,
  );
  return match ? match[1] : null;
}

function vimeoEmbedUrl(url: string | null) {
  if (!url) return null;
  const match = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  return match ? `https://player.vimeo.com/video/${match[1]}` : null;
}

function loomEmbedUrl(url: string | null) {
  if (!url) return null;
  const match = url.match(/loom\.com\/(?:embed\/|share\/)?([a-zA-Z0-9]{10,})/);
  return match ? `https://www.loom.com/embed/${match[1]}` : null;
}

function isDirectVideoUrl(url: string | null) {
  if (!url || isStoragePath(url)) return false;
  try {
    const parsed = new URL(url);
    return /\.(mp4|webm|mov)$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

type ModuleVideoProps = {
  moduleId: string;
  title: string;
  videoUrl: string | null;
  initial: VideoProgress | null;
};

const HEARTBEAT_MS = 5000;
const COMMIT_EVERY_SECONDS = 3;

function WatchedBadge({ progress }: { progress: VideoProgress | null }) {
  const percent = progress
    ? Math.min(100, Math.max(0, Math.round(progress.percent)))
    : 0;
  const completed = progress?.completed ?? false;

  const badge = completed
    ? { tone: 'success' as const, label: 'Watched', icon: 'check' as const }
    : percent > 0
      ? {
          tone: 'warning' as const,
          label: `Watching · ${percent}%`,
          icon: 'play' as const,
        }
      : {
          tone: 'neutral' as const,
          label: 'Not watched',
          icon: 'clock' as const,
        };

  return (
    <>
      <div className="pointer-events-none absolute top-3 left-3">
        <Badge tone={badge.tone}>
          <Icon name={badge.icon} size={10} className="mr-1" />
          {badge.label}
        </Badge>
      </div>
      {percent > 0 && (
        <div className="pointer-events-none absolute bottom-3 right-3">
          <Badge tone={completed ? 'success' : 'warning'}>
            {completed && <Icon name="check" size={10} className="mr-1" />}
            {percent}% watched
          </Badge>
        </div>
      )}
    </>
  );
}

/**
 * Native playback for an MP4/WebM/MOV stored in Supabase Storage. Watch time
 * is reported through the same server-checked RPC used by YouTube so the 90%
 * watched rule applies to every video source.
 */
function HostedVideo({
  moduleId,
  url,
  initial,
}: {
  moduleId: string;
  url: string;
  initial: VideoProgress | null;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const watchedRef = useRef(initial?.watchedSeconds ?? 0);
  const playheadRef = useRef(0);
  const durationRef = useRef(initial?.durationSeconds ?? 0);
  const lastSentRef = useRef(initial?.watchedSeconds ?? 0);
  const [progress, setProgress] = useState<VideoProgress | null>(initial);
  const [failed, setFailed] = useState(false);

  async function commit(watched: number, duration: number) {
    if (!Number.isFinite(duration) || duration <= 0) return;
    const saved = await recordVideoProgress(moduleId, watched, duration);
    if (saved) setProgress(saved);
  }

  function onTimeUpdate(event: SyntheticEvent<HTMLVideoElement>) {
    const video = event.currentTarget;
    const now = video.currentTime;
    const delta = now - playheadRef.current;
    if (delta > 0 && delta < 30) watchedRef.current += delta;
    playheadRef.current = now;

    if (Number.isFinite(video.duration) && video.duration > 0) {
      durationRef.current = video.duration;
    }

    const watched = Math.min(watchedRef.current, durationRef.current);
    if (watched - lastSentRef.current < COMMIT_EVERY_SECONDS) return;
    lastSentRef.current = watched;
    void commit(watched, durationRef.current);
  }

  function onLoadedMetadata(event: SyntheticEvent<HTMLVideoElement>) {
    const video = event.currentTarget;
    if (Number.isFinite(video.duration) && video.duration > 0) {
      durationRef.current = video.duration;
      const saved = watchedRef.current;
      if (saved > 5 && saved < video.duration - 5) video.currentTime = saved;
    }
  }

  if (failed) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted">
        <Icon name="alert" size={22} className="text-danger" />
        <p className="text-body-s">This video could not be loaded.</p>
        <a href={url} target="_blank" rel="noreferrer" className="text-label-s text-accent hover:underline">
          Open video in a new tab
        </a>
      </div>
    );
  }

  return (
    <>
      <video
        ref={videoRef}
        src={url}
        controls
        playsInline
        preload="metadata"
        className="h-full w-full bg-black"
        onLoadedMetadata={onLoadedMetadata}
        onTimeUpdate={onTimeUpdate}
        onEnded={() => {
          const duration = durationRef.current;
          if (!Number.isFinite(duration) || duration <= 0) return;

          // Video ended - mark as fully watched (trainee's choice)
          watchedRef.current = duration;
          playheadRef.current = duration;
          lastSentRef.current = duration;
          void commit(duration, duration);
        }}
        onError={() => setFailed(true)}
      />
      {progress && <WatchedBadge progress={progress} />}
    </>
  );
}

/**
 * Plays the module's video: YouTube with real watch-time tracking, uploaded
 * files in a native player with the same tracking, or a Vimeo/Loom embed.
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

  const [resolved, setResolved] = useState<{
    path: string;
    url: string | null;
  } | null>(null);
  const [playerStatus, setPlayerStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [progress, setProgress] = useState<VideoProgress | null>(initial);

  const stored = isStoragePath(videoUrl);
  const resolvedUrl =
    !stored || !videoUrl
      ? null
      : resolved?.path === videoUrl
        ? resolved.url
        : null;
  const resolveFailed =
    stored && Boolean(videoUrl) && resolved?.path === videoUrl && !resolved?.url;
  const resolving = stored && Boolean(videoUrl) && resolved?.path !== videoUrl;
  const activeUrl = stored ? resolvedUrl : videoUrl;
  const videoId = youtubeVideoId(activeUrl);
  const embedUrl = vimeoEmbedUrl(activeUrl) ?? loomEmbedUrl(activeUrl);
  const hosted = Boolean(activeUrl) && (stored || isDirectVideoUrl(videoUrl));

  useEffect(() => {
    if (!videoUrl || !isStoragePath(videoUrl)) return;

    let cancelled = false;
    const path = videoUrl;

    void signedAssetUrl(path).then((url) => {
      if (!cancelled) setResolved({ path, url });
    });

    return () => {
      cancelled = true;
    };
  }, [videoUrl]);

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
      if (delta > 0 && delta < 30) watchedRef.current += delta;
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
              if (
                Number.isFinite(duration) &&
                duration > 0 &&
                saved > 5 &&
                saved < duration - 5
              ) {
                event.target.seekTo(saved, true);
              }
              setPlayerStatus('ready');
            },
            onStateChange: (event) => {
              if (cancelled) return;
              const state = event.data;
              if (state === YT.PlayerState.PLAYING) {
                lastPlayheadRef.current = event.target.getCurrentTime();
                startHeartbeat();
              } else if (state === YT.PlayerState.PAUSED) {
                stopHeartbeat();
                void commit(true);
              } else if (state === YT.PlayerState.ENDED) {
                // Video ended - mark as fully watched immediately (trainee's choice)
                stopHeartbeat();
                const duration = durationRef.current;
                if (Number.isFinite(duration) && duration > 0) {
                  watchedRef.current = duration;
                  lastSentRef.current = duration;
                  void commit(true);
                }
              }
            },
          },
        });
        playerRef.current = player;
        localPlayer = player;
      } catch {
        if (!cancelled) setPlayerStatus('error');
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

  const status =
    resolveFailed || playerStatus === 'error'
      ? 'error'
      : resolving || (videoId && playerStatus === 'loading')
        ? 'loading'
        : !videoId && !embedUrl && !hosted
          ? 'none'
          : 'ready';

  return (
    <div className="aspect-video relative bg-muted">
      {videoId && <div ref={wrapperRef} className="h-full w-full" />}

      {hosted && activeUrl && (
        <HostedVideo moduleId={moduleId} url={activeUrl} initial={initial} />
      )}

      {embedUrl && (
        <iframe
          src={embedUrl}
          title={title}
          className="h-full w-full"
          allow="autoplay; fullscreen; picture-in-picture"
          allowFullScreen
        />
      )}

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

      {videoId && playerStatus === 'error' && (
        <iframe
          src={`https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`}
          title={title}
          className="absolute inset-0 h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      )}

      {status === 'error' && !videoId && (
        <div className="absolute inset-0 flex h-full flex-col items-center justify-center gap-2 bg-muted text-center text-muted">
          <Icon name="alert" size={22} className="text-danger" />
          <p className="text-body-s">This video could not be loaded.</p>
          {activeUrl && (
            <a
              href={activeUrl}
              target="_blank"
              rel="noreferrer"
              className="text-label-s text-accent hover:underline"
            >
              Open video in a new tab
            </a>
          )}
        </div>
      )}

      {videoId && playerStatus === 'ready' && progress && (
        <WatchedBadge progress={progress} />
      )}

      <span className="sr-only">{title}</span>
    </div>
  );
}
