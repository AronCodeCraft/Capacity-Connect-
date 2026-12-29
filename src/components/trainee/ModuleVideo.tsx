import { useCallback, useEffect, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { Badge, Button, Icon } from '../ui';
import { markVideoWatched } from '../../lib/videoProgress';
import type { VideoProgress } from '../../lib/videoProgress';
import { isStoragePath, signedAssetUrl } from '../../lib/storage';

const PLAY_REQUIRED_SECONDS = 5;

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
  return match ? `https://player.vimeo.com/video/${match[1]}?api=1` : null;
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

function WatchedBadge({ completed }: { completed: boolean }) {
  if (!completed) return null;
  return (
    <div className="pointer-events-none absolute top-3 left-3">
      <Badge tone="success">
        <Icon name="check" size={10} className="mr-1" />
        Watched
      </Badge>
    </div>
  );
}

/**
 * Native playback for an MP4/WebM/MOV stored in Supabase Storage or linked
 * directly. Only the first five seconds of actual playback matter.
 */
function HostedVideo({
  url,
  onPlayed,
}: {
  url: string;
  onPlayed: (delta: number) => void;
}) {
  const playheadRef = useRef(0);
  const [failed, setFailed] = useState(false);

  function onTimeUpdate(event: SyntheticEvent<HTMLVideoElement>) {
    const now = event.currentTarget.currentTime;
    const delta = now - playheadRef.current;
    playheadRef.current = now;
    if (delta > 0) onPlayed(delta);
  }

  if (failed) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted">
        <Icon name="alert" size={22} className="text-danger" />
        <p className="text-body-s">This video could not be loaded.</p>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="text-label-s text-accent hover:underline"
        >
          Open video in a new tab
        </a>
      </div>
    );
  }

  return (
    <video
      src={url}
      controls
      playsInline
      preload="metadata"
      className="h-full w-full bg-black"
      onLoadedMetadata={(event) => {
        playheadRef.current = event.currentTarget.currentTime;
      }}
      onTimeUpdate={onTimeUpdate}
      onSeeking={(event) => {
        playheadRef.current = event.currentTarget.currentTime;
      }}
      onError={() => setFailed(true)}
    />
  );
}

/**
 * Plays the module's video. The trainee can mark the video as watched once
 * they have actually played at least five seconds of it.
 */
export function ModuleVideo({
  moduleId,
  title,
  videoUrl,
  initial,
}: ModuleVideoProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const embedIframeRef = useRef<HTMLIFrameElement | null>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const playedRef = useRef(0);

  const [resolved, setResolved] = useState<{
    path: string;
    url: string | null;
  } | null>(null);
  const [playerStatus, setPlayerStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [completed, setCompleted] = useState(initial?.completed ?? false);
  const [canMark, setCanMark] = useState(false);
  const [marking, setMarking] = useState(false);
  const [markError, setMarkError] = useState<string | null>(null);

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
  const hasVideo = Boolean(videoId || embedUrl || hosted);

  const addPlayed = useCallback((delta: number) => {
    if (!Number.isFinite(delta) || delta <= 0 || delta > 3) return;
    playedRef.current += delta;
    if (playedRef.current >= PLAY_REQUIRED_SECONDS) {
      setCanMark((previous) => (previous ? previous : true));
    }
  }, []);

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
    const wrapper = wrapperRef.current;
    if (!videoId || !wrapper) return;

    let cancelled = false;
    let localPlayer: YouTubePlayer | null = null;
    let playTimer: number | null = null;
    const mount: HTMLDivElement = wrapper;
    const playableId = videoId;
    let lastPlayhead = 0;

    function stopTracking() {
      if (playTimer !== null) {
        window.clearInterval(playTimer);
        playTimer = null;
      }
    }

    function startTracking() {
      if (playTimer !== null) return;
      const player = playerRef.current;
      if (player) {
        try {
          lastPlayhead = player.getCurrentTime();
        } catch {
          lastPlayhead = 0;
        }
      }
      playTimer = window.setInterval(() => {
        const current = playerRef.current;
        if (!current || cancelled) return;
        try {
          const now = current.getCurrentTime();
          const delta = now - lastPlayhead;
          lastPlayhead = now;
          if (delta > 0) addPlayed(delta);
        } catch {
          // Ignore transient player errors while loading.
        }
      }, 250);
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
              setPlayerStatus('ready');
            },
            onStateChange: (event) => {
              if (cancelled) return;
              if (event.data === YT.PlayerState.PLAYING) {
                startTracking();
              } else {
                stopTracking();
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
      stopTracking();
      try {
        localPlayer?.destroy();
      } catch {
        // Player was already torn down.
      }
      playerRef.current = null;
      mount.replaceChildren();
    };
  }, [addPlayed, videoId]);

  // Vimeo and Loom embeds expose playback events over postMessage.
  useEffect(() => {
    if (!embedUrl) return;
    const iframe = embedIframeRef.current;
    if (!iframe) return;

    const isVimeo = embedUrl.startsWith('https://player.vimeo.com');
    const origin = isVimeo ? 'https://player.vimeo.com' : 'https://www.loom.com';
    let cancelled = false;
    let ticker: number | null = null;

    function postListeners() {
      const target = iframe?.contentWindow;
      if (!target) return;
      if (isVimeo) {
        for (const value of ['play', 'pause', 'ended']) {
          target.postMessage(
            JSON.stringify({ method: 'addEventListener', value }),
            origin,
          );
        }
      } else {
        for (const value of ['play', 'pause', 'ended']) {
          target.postMessage(
            { method: 'AddEventListener', value, context: 'player.js' },
            origin,
          );
        }
      }
    }

    function startTicker() {
      if (cancelled || ticker !== null) return;
      ticker = window.setInterval(() => addPlayed(0.25), 250);
    }

    function stopTicker() {
      if (ticker !== null) {
        window.clearInterval(ticker);
        ticker = null;
      }
    }

    function onMessage(event: MessageEvent) {
      if (event.origin !== origin) return;
      let payload: unknown = event.data;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }
      if (!payload || typeof payload !== 'object') return;
      const name = (payload as Record<string, unknown>).event;
      if (name === 'ready') {
        postListeners();
      } else if (name === 'play') {
        startTicker();
      } else if (name === 'pause' || name === 'ended') {
        stopTicker();
      }
    }

    window.addEventListener('message', onMessage);
    iframe.addEventListener('load', postListeners);
    postListeners();

    return () => {
      cancelled = true;
      stopTicker();
      window.removeEventListener('message', onMessage);
      iframe.removeEventListener('load', postListeners);
    };
  }, [addPlayed, embedUrl]);

  async function handleMarkWatched() {
    if (completed || !canMark || marking) return;
    setMarking(true);
    setMarkError(null);
    try {
      const saved = await markVideoWatched(moduleId);
      setCompleted(saved.completed);
      setCanMark(true);
    } catch (error) {
      setMarkError(
        error instanceof Error
          ? error.message
          : 'Could not mark this video as watched. Please try again.',
      );
    } finally {
      setMarking(false);
    }
  }

  const status =
    resolveFailed
      ? 'error'
      : resolving || (videoId && playerStatus === 'loading')
        ? 'loading'
        : !videoId && !embedUrl && !hosted
          ? 'none'
          : 'ready';

  return (
    <div>
      <div className="aspect-video relative bg-muted">
        {videoId && <div ref={wrapperRef} className="h-full w-full" />}

        {hosted && activeUrl && (
          <HostedVideo key={activeUrl} url={activeUrl} onPlayed={addPlayed} />
        )}

        {embedUrl && (
          <iframe
            ref={embedIframeRef}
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

        <WatchedBadge completed={completed} />

        <span className="sr-only">{title}</span>
      </div>

      {hasVideo && (
        <div className="flex flex-col gap-2 border-t border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {markError ? (
              <p className="text-body-s text-danger" role="alert">{markError}</p>
            ) : (
              <p className="text-caption text-muted">
                {completed
                  ? 'This video is marked as watched.'
                  : canMark
                    ? 'Video watched — you can now mark it as watched.'
                    : `Play the video for at least ${PLAY_REQUIRED_SECONDS} seconds to unlock marking it as watched.`}
              </p>
            )}
          </div>
          <Button
            size="sm"
            onClick={() => void handleMarkWatched()}
            disabled={completed || !canMark || marking}
            leftIcon={<Icon name={completed ? 'check' : 'eye'} size={14} />}
          >
            {completed ? 'Marked as watched' : marking ? 'Saving…' : 'Mark as watched'}
          </Button>
        </div>
      )}
    </div>
  );
}
