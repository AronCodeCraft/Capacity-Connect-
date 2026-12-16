import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, Icon } from '../../components/ui';
import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';
import { isModuleLocked } from '../../lib/moduleAccess';
import { renderMarkdown } from '../../lib/markdown';
import { fetchVideoProgress } from '../../lib/videoProgress';
import type { VideoProgress } from '../../lib/videoProgress';
import { ModuleVideo } from '../../components/trainee/ModuleVideo';
import { ModuleAttachments } from '../../components/authoring/ModuleAttachments';
import {
  formatDuration,
  formatBytes,
  moduleUnlocked,
  resolveModuleDueDate,
} from '../../lib/course';
import type { ModuleAttachment } from '../../components/authoring/ModuleAttachments';

type Module = {
  id: string;
  course_id: string;
  title: string;
  position: number;
  video_url: string | null;
  content: string | null;
  due_date: string | null;
  due_days: number | null;
  duration_minutes: number | null;
  prerequisite_lock: boolean;
  passing_score: number | null;
};

type SiblingModule = {
  id: string;
  title: string;
  position: number;
  prerequisite_lock: boolean;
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

type AssignmentCta = {
  id: string;
  title: string;
  due_at: string | null;
  status: string;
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

type Enrollment = {
  course_id: string;
  enrolled_at: string | null;
};

function formatDate(dateStr: string | null) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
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
  const [assignment, setAssignment] = useState<AssignmentCta | null>(null);
  const [progress, setProgress] = useState<ModuleProgress | null>(null);
  const [siblings, setSiblings] = useState<SiblingModule[]>([]);
  const [courseProgress, setCourseProgress] = useState<ModuleProgress[]>([]);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [attachments, setAttachments] = useState<ModuleAttachment[]>([]);
  const [questionCount, setQuestionCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [videoProgress, setVideoProgress] = useState<VideoProgress | null>(null);
  const [locked, setLocked] = useState(false);
  const [overdue, setOverdue] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [
        moduleRes,
        courseRes,
        quizRes,
        assignmentRes,
        progressRes,
        siblingRes,
        enrollmentRes,
        storedVideo,
      ] = await Promise.all([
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
          .from('assignments')
          .select('id,title,due_at,status')
          .eq('module_id', moduleId)
          .eq('status', 'published')
          .order('due_at', { ascending: true, nullsFirst: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('module_progress')
          .select('*')
          .eq('module_id', moduleId)
          .maybeSingle(),
        supabase
          .from('modules')
          .select('id,title,position,prerequisite_lock')
          .eq('course_id', courseId)
          .order('position', { ascending: true }),
        supabase
          .from('enrollments')
          .select('course_id,enrolled_at')
          .eq('course_id', courseId)
          .maybeSingle(),
        moduleId
          ? fetchVideoProgress(moduleId)
          : Promise.resolve<VideoProgress | null>(null),
      ]);

      if (cancelled) return;

      const firstError =
        moduleRes.error ??
        courseRes.error ??
        quizRes.error ??
        assignmentRes.error ??
        progressRes.error ??
        siblingRes.error ??
        enrollmentRes.error;

      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      const order = ((siblingRes.data ?? []) as SiblingModule[]).slice();
      const siblingIds = order.map((row) => row.id);

      const [progressRows, attachmentRows] = await Promise.all([
        siblingIds.length
          ? supabase
              .from('module_progress')
              .select('*')
              .in('module_id', siblingIds)
          : Promise.resolve({ data: [], error: null }),
        supabase
          .from('module_attachments')
          .select(
            'id,module_id,title,file_path,external_url,mime_type,size_bytes,position',
          )
          .eq('module_id', moduleId)
          .order('position', { ascending: true }),
      ]);

      if (cancelled) return;

      if (progressRows.error) {
        setError(progressRows.error.message);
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

      const isLocked =
        courseId && moduleId
          ? await isModuleLocked(courseId, moduleId)
          : false;
      if (cancelled) return;

      setModule(moduleRes.data as Module | null);
      setCourse(courseRes.data as Course | null);
      setQuiz(quizRes.data as Quiz | null);
      setAssignment(assignmentRes.data as AssignmentCta | null);
      setProgress(progressRes.data as ModuleProgress | null);
      setSiblings(order);
      setCourseProgress((progressRows.data ?? []) as ModuleProgress[]);
      setEnrollment(enrollmentRes.data as Enrollment | null);
      setAttachments(
        attachmentRows.error
          ? []
          : ((attachmentRows.data ?? []) as ModuleAttachment[]),
      );
      setQuestionCount(quizId ? total : null);
      setLocked(isLocked);
      setVideoProgress(storedVideo);
      const loadedModule = moduleRes.data as Module | null;
      const loadedEnrollment = enrollmentRes.data as Enrollment | null;
      const due = loadedModule
        ? resolveModuleDueDate(loadedModule, loadedEnrollment?.enrolled_at)
        : null;
      setOverdue(due ? new Date(due) < new Date() : false);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [courseId, moduleId]);

  const contentHtml = useMemo(() => renderMarkdown(module?.content), [module?.content]);
  const dueDate = module
    ? resolveModuleDueDate(module, enrollment?.enrolled_at)
    : null;
  const due = formatDate(dueDate);
  const duration = module ? formatDuration(module.duration_minutes) : null;

  const position = module
    ? siblings.findIndex((row) => row.id === module.id)
    : -1;
  const previousModule =
    position > 0 ? siblings[position - 1] : null;
  const nextModule =
    position >= 0 && position < siblings.length - 1
      ? siblings[position + 1]
      : null;
  const passedIds = useMemo(
    () =>
      new Set(
        courseProgress.filter((row) => row.passed).map((row) => row.module_id),
      ),
    [courseProgress],
  );
  const nextUnlocked = nextModule
    ? moduleUnlocked(siblings, passedIds, position + 1)
    : false;

  const attachmentLabel = attachments.length
    ? `${attachments.length} material${attachments.length === 1 ? '' : 's'}`
    : null;
  const attachmentSize = attachments.reduce(
    (total, row) => total + Number(row.size_bytes ?? 0),
    0,
  );
  const sizeLabel = formatBytes(attachmentSize);

  const quizMeta = quiz
    ? [
        quiz.time_limit_minutes ? `${quiz.time_limit_minutes} min` : 'No time limit',
        `${quiz.passing_score ?? module?.passing_score ?? 80}% to pass`,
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
          <Card padding="none" className="overflow-hidden">
            <ModuleVideo
              moduleId={module.id}
              title={module.title}
              videoUrl={module.video_url}
              initial={videoProgress}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line p-4">
              <div className="flex flex-wrap items-center gap-2 text-caption text-muted">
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
                {duration && (
                  <span className="flex items-center gap-1">
                    <Icon name="clock" size={10} />
                    {duration}
                  </span>
                )}
                <Badge tone="neutral">Module {module.position}</Badge>
              </div>
              <Link
                to="/trainee/courses"
                className="text-label-s text-accent hover:underline"
              >
                ← Back to modules
              </Link>
            </div>
          </Card>

          <Card padding="none" className="p-5">
            <h3 className="mb-4 text-h3 text-ink">Module content</h3>
            {module.content?.trim() ? (
              <div
                className="prose prose-sm max-w-none text-ink"
                dangerouslySetInnerHTML={{ __html: contentHtml }}
              />
            ) : (
              <p className="text-body-s text-muted">
                This module has no reading content. Use the video and the module
                quiz to complete it.
              </p>
            )}
          </Card>

          {(attachments.length > 0 ||
            (attachmentLabel && sizeLabel)) && (
            <Card padding="none" className="p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-h3 text-ink">Materials</h3>
                {attachmentLabel && (
                  <span className="text-caption text-muted">
                    {attachmentLabel}
                    {sizeLabel ? ` · ${sizeLabel}` : ''}
                  </span>
                )}
              </div>
              <ModuleAttachments
                moduleId={module.id}
                courseId={courseId ?? ''}
                canEdit={false}
              />
            </Card>
          )}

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
                      {progress?.attempts ? 'Retake quiz' : 'Take quiz'}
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

          {assignment && (
            <Card padding="none" className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-h3 text-ink">{assignment.title}</h3>
                    <Badge tone="brand">Assignment</Badge>
                  </div>
                  <p className="mt-1 text-caption text-muted">
                    {formatDate(assignment.due_at)
                      ? `Due ${formatDate(assignment.due_at)}`
                      : 'No due date'}
                  </p>
                </div>
                <Link to={`/trainee/assignments/${assignment.id}`}>
                  <Button rightIcon={<Icon name="arrowRight" size={18} />}>Open assignment</Button>
                </Link>
              </div>
            </Card>
          )}

          <Card padding="none" className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {previousModule ? (
                <Link
                  to={`/trainee/courses/${courseId}/modules/${previousModule.id}`}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-line bg-surface px-3.5 text-label-s text-ink hover:bg-subtle"
                >
                  ← Previous
                </Link>
              ) : (
                <span className="inline-flex h-10 shrink-0 items-center rounded-md border border-line bg-subtle px-3.5 text-label-s text-muted">
                  ← Previous
                </span>
              )}
              <div className="min-w-0">
                <p className="text-caption text-muted">
                  Module {module.position} of {siblings.length}
                </p>
                <p className="truncate text-label-s text-ink">
                  {previousModule ? previousModule.title : 'Start of the course'}
                </p>
              </div>
            </div>

            <div className="flex min-w-0 flex-1 items-center justify-end gap-3 text-right">
              <div className="min-w-0">
                <p className="text-caption text-muted">
                  {nextModule
                    ? nextUnlocked
                      ? 'Next module'
                      : 'Next module locked'
                    : 'End of the curriculum'}
                </p>
                <p className="truncate text-label-s text-ink">
                  {nextModule ? nextModule.title : 'Final assessment'}
                </p>
              </div>
              {nextModule ? (
                nextUnlocked ? (
                  <Link
                    to={`/trainee/courses/${courseId}/modules/${nextModule.id}`}
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md bg-accent px-3.5 text-label-s text-inverse hover:bg-accent-hover"
                  >
                    Next →
                  </Link>
                ) : (
                  <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-line bg-subtle px-3.5 text-label-s text-muted">
                    <Icon name="lock" size={12} />
                    Locked
                  </span>
                )
              ) : (
                <Link
                  to={`/trainee/courses`}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md bg-accent px-3.5 text-label-s text-inverse hover:bg-accent-hover"
                >
                  Course overview
                </Link>
              )}
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}
