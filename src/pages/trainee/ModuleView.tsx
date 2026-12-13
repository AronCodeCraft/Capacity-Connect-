import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, Icon } from '../../components/ui';
import {
  DashboardHeading,
} from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';
import { isModuleLocked } from '../../lib/moduleAccess';
import { renderMarkdown } from '../../lib/markdown';
import { fetchVideoProgress } from '../../lib/videoProgress';
import type { VideoProgress } from '../../lib/videoProgress';
import { ModuleVideo } from '../../components/trainee/ModuleVideo';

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
  const [questionCount, setQuestionCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [videoProgress, setVideoProgress] = useState<VideoProgress | null>(null);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [moduleRes, courseRes, quizRes, progressRes, storedVideo] =
        await Promise.all([
          supabase.from('modules').select('*').eq('id', moduleId).maybeSingle(),
          supabase.from('courses').select('id,title').eq('id', courseId).maybeSingle(),
          supabase
            .from('quizzes')
            .select('*')
            .eq('module_id', moduleId)
            .eq('quiz_type', 'module')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from('module_progress')
            .select('*')
            .eq('module_id', moduleId)
            .maybeSingle(),
          moduleId
            ? fetchVideoProgress(moduleId)
            : Promise.resolve<VideoProgress | null>(null),
        ]);

      if (cancelled) return;

      const firstError =
        moduleRes.error ?? courseRes.error ?? quizRes.error ?? progressRes.error;

      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      const quizId = (quizRes.data as Quiz | null)?.id ?? null;
      let total = 0;
      if (quizId) {
        const { count } = await supabase
          .from('questions')
          .select('id', { count: 'exact', head: true })
          .eq('quiz_id', quizId);
        if (cancelled) return;
        total = count ?? 0;
      }

      const locked = courseId && moduleId
        ? await isModuleLocked(courseId, moduleId)
        : false;
      if (cancelled) return;

      setModule(moduleRes.data as Module | null);
      setCourse(courseRes.data as Course | null);
      setQuiz(quizRes.data as Quiz | null);
      setProgress(progressRes.data as ModuleProgress | null);
      setQuestionCount(quizId ? total : null);
      setLocked(locked);
      setVideoProgress(storedVideo);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [courseId, moduleId]);

  const contentHtml = useMemo(() => renderMarkdown(module?.content), [module?.content]);
  const due = module ? formatDate(module.due_date) : null;
  const overdue = module && module.due_date && new Date(module.due_date) < new Date();
  const quizMeta = quiz
    ? [
        quiz.time_limit_minutes ? `${quiz.time_limit_minutes} min` : 'No time limit',
        `${quiz.passing_score ?? 80}% to pass`,
        questionCount === null
          ? null
          : `${questionCount} question${questionCount === 1 ? '' : 's'}`,
      ]
        .filter(Boolean)
        .join(' · ')
    : null;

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
            <ModuleVideo
              moduleId={module.id}
              title={module.title}
              videoUrl={module.video_url}
              initial={videoProgress}
            />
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
                  <p className="mt-1 text-caption text-muted">{quizMeta}</p>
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