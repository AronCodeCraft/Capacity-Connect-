import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, Icon } from '../../components/ui';
import {
  DashboardHeading,
} from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';
import { isModuleLocked } from '../../lib/moduleAccess';
import { renderMarkdown } from '../../lib/markdown';
import { readVideoState, writeVideoState } from '../../lib/videoProgress';
import type { VideoState } from '../../lib/videoProgress';

type Module = {
  id: string;
  course_id: string;
  title: string;
  position: number;
  video_url: string | null;
  content: string | null;
  due_date: string | null;
  passing_score: number | null;
};

type Quiz = {
  id: string;
  course_id: string;
  module_id: string | null;
  title: string;
  quiz_type: 'module' | 'final';
  passing_score: number | null;
  time_limit_minutes: number | null;
};

type ModuleProgress = {
  id: string;
  user_id: string;
  module_id: string;
  passed: boolean;
  passed_at: string | null;
  best_score: number | null;
  attempts: number;
};

type Course = {
  id: string;
  title: string;
};

function youtubeEmbedUrl(url: string | null) {
  if (!url) return null;
  const m = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/,
  );
  return m ? `https://www.youtube.com/embed/${m[1]}` : null;
}

function formatDate(dateStr: string | null) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function ModuleView() {
  const { courseId, moduleId } = useParams<{ courseId: string; moduleId: string }>();
  const [module, setModule] = useState<Module | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [progress, setProgress] = useState<ModuleProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [videoState, setVideoState] = useState<VideoState>('not-watched');
  const [videoStarted, setVideoStarted] = useState(false);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [moduleRes, courseRes, quizRes, progressRes, storedVideoState] =
        await Promise.all([
          supabase.from('modules').select('*').eq('id', moduleId).maybeSingle(),
          supabase.from('courses').select('id,title').eq('id', courseId).maybeSingle(),
          supabase
            .from('quizzes')
            .select('*')
            .eq('module_id', moduleId)
            .eq('quiz_type', 'module')
            .maybeSingle(),
          supabase
            .from('module_progress')
            .select('*')
            .eq('module_id', moduleId)
            .maybeSingle(),
          moduleId
            ? readVideoState(moduleId)
            : Promise.resolve<VideoState>('not-watched'),
        ]);

      if (cancelled) return;

      const firstError =
        moduleRes.error ?? courseRes.error ?? quizRes.error ?? progressRes.error;

      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      const locked = courseId && moduleId
        ? await isModuleLocked(courseId, moduleId)
        : false;
      if (cancelled) return;

      setModule(moduleRes.data as Module | null);
      setCourse(courseRes.data as Course | null);
      setQuiz(quizRes.data as Quiz | null);
      setProgress(progressRes.data as ModuleProgress | null);
      setLocked(locked);
      setVideoState(storedVideoState);
      setVideoStarted(storedVideoState !== 'not-watched');
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [courseId, moduleId]);

  const embedUrl = module ? youtubeEmbedUrl(module.video_url) : null;
  const contentHtml = useMemo(() => renderMarkdown(module?.content), [module?.content]);
  const due = module ? formatDate(module.due_date) : null;
  const overdue = module && module.due_date && new Date(module.due_date) < new Date();

  const getVideoBadge = () => {
    switch (videoState) {
      case 'not-watched':
        return { tone: 'neutral' as const, label: 'Not Watched', icon: 'clock' as const };
      case 'watching':
        return { tone: 'warning' as const, label: 'Watching...', icon: 'play' as const };
      case 'watched':
        return { tone: 'success' as const, label: 'Watched', icon: 'check' as const };
    }
  };

  const handleVideoClick = () => {
    if (videoState !== 'not-watched' || !moduleId) return;

    setVideoState('watching');
    setVideoStarted(true);
    void writeVideoState(moduleId, 'watching');

    // Demo behaviour: mark the video watched shortly after it starts.
    setTimeout(() => {
      setVideoState('watched');
      void writeVideoState(moduleId, 'watched');
    }, 3000);
  };

  const handleMarkWatched = () => {
    setVideoState('watched');
    if (moduleId) void writeVideoState(moduleId, 'watched');
  };

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title={module?.title ?? 'Module'}
        mobileTitle="Module"
        description={course?.title ?? ''}
        mobileDescription={course?.title ?? ''}
      />

      {loading ? (
        <Card className="p-6">
          <p className="text-body-m text-muted">Loading module…</p>
        </Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load module</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : locked ? (
        <Card className="p-6">
          <p className="text-label-m text-ink">This module is locked</p>
          <p className="mt-1 text-body-s text-muted">
            Pass the previous module quiz to open this module.
          </p>
          <Link
            to="/trainee/courses"
            className="mt-3 inline-block text-label-s text-accent hover:underline"
          >
            ← Back to modules
          </Link>
        </Card>
      ) : module ? (
        <>
          {/* Video section */}
          <Card padding="none" className="overflow-hidden">
            <div className="aspect-video bg-muted relative">
              {embedUrl ? (
                <div className="w-full h-full relative" onClick={handleVideoClick}>
                  <iframe
                    src={embedUrl}
                    title={module.title}
                    className="w-full h-full"
                    frameBorder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  />
                  {!videoStarted && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 z-10 cursor-pointer">
                      <div className="bg-white/90 rounded-xl p-6 text-center max-w-xs mx-4">
                        <Icon name="play" size={32} className="mx-auto mb-2 text-accent" />
                        <p className="text-label-m text-ink">Click to start watching</p>
                        <p className="text-caption text-muted mt-1">Video will be marked as watched after you start</p>
                      </div>
                    </div>
                  )}
                  {videoState === 'watching' && (
                    <div className="absolute top-3 left-3">
                      <Badge tone="warning" className="text-xs">
                        <Icon name="play" size={10} className="mr-1 animate-pulse" />
                        Watching...
                      </Badge>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex h-full items-center justify-center text-muted">
                  <p>No video available for this module</p>
                </div>
              )}
              {videoState === 'watched' && (
                <div className="absolute bottom-3 right-3">
                  <Badge tone="success">
                    <Icon name="check" size={10} className="mr-1" />
                    Watched
                  </Badge>
                </div>
              )}
              {videoState === 'watching' && (
                <div className="absolute bottom-3 left-3">
                  <Button size="sm" variant="secondary" onClick={handleMarkWatched}>
                    <Icon name="check" size={12} className="mr-1" />
                    Mark as Watched
                  </Button>
                </div>
              )}
            </div>
            <div className="p-4 border-t border-line flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-caption text-muted">
                {due && (
                  <span
                    className={`flex items-center gap-1 ${
                      overdue ? 'text-danger' : 'text-muted'
                    }`}
                  >
                    <Icon name={overdue ? 'alert' : 'calendar'} size={10} />
                    Due {due}{overdue && ' (overdue)'}
                  </span>
                )}
                <Badge tone="neutral">
                  Module {module.position}
                </Badge>
                <Badge tone={getVideoBadge().tone}>
                  <Icon name={getVideoBadge().icon} size={10} className="mr-1" />
                  {getVideoBadge().label}
                </Badge>
              </div>
              <Link
                to="/trainee/courses"
                className="text-label-s text-accent hover:underline"
              >
                ← Back to modules
              </Link>
            </div>
          </Card>

          {/* Content section */}
          <Card padding="none" className="p-5">
            <h3 className="text-h3 text-ink mb-4">Module Content</h3>
            <div
              className="prose prose-sm max-w-none text-ink"
              dangerouslySetInnerHTML={{ __html: contentHtml }}
            />
          </Card>

          {/* Quiz section */}
          {quiz && (
            <Card padding="none" className="p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-h3 text-ink">{quiz.title}</h3>
                  <p className="mt-1 text-caption text-muted">
                    {quiz.time_limit_minutes} minutes · {quiz.passing_score}% to pass · 10 questions
                  </p>
                </div>
                {progress?.passed ? (
                  <Badge tone="success">
                    <Icon name="check" size={10} className="mr-1" />
                    Passed — {progress.best_score}%
                  </Badge>
                ) : (
                  <Link to={`/trainee/courses/${courseId}/modules/${moduleId}/quiz`}>
                    <Button size="md" rightIcon={<Icon name="arrowRight" size={18} />}>
                      {progress?.attempts ? 'Retake Quiz' : 'Take Quiz'}
                    </Button>
                  </Link>
                )}
              </div>

              {progress && !progress.passed && progress.attempts > 0 && (
                <p className="mt-3 text-body-s text-muted">
                  Previous attempt: {progress.best_score}% ·{' '}
                  {progress.attempts} attempt{progress.attempts > 1 ? 's' : ''}
                </p>
              )}
            </Card>
          )}

          {/* Module navigation */}
          <div className="flex justify-between">
            <Link
              to="/trainee/courses"
              className="text-label-s text-accent hover:underline"
            >
              ← All modules
            </Link>
          </div>
        </>
      ) : null}
    </div>
  );
}