import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Icon } from '../../components/ui';
import {
  DashboardHeading,
  IconChip,
} from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';
import {
  contentItemCount,
  finalQuizAvailable,
  formatDuration,
  moduleUnlocked,
  resolveModuleDueDate,
} from '../../lib/course';
import { thumbnailUrl } from '../../lib/storage';
import type { CompletionRule } from '../../lib/course';

type Course = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  thumbnail_url: string | null;
  status: string;
  completion_rule: CompletionRule;
};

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

type Quiz = {
  id: string;
  course_id: string;
  module_id: string | null;
  title: string;
  quiz_type: 'module' | 'final';
  passing_score: number | null;
  time_limit_minutes: number | null;
};

type Enrollment = {
  id: string;
  user_id: string;
  course_id: string;
  enrolled_at: string;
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

function formatDate(dateStr: string | null) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function isOverdue(dateStr: string | null) {
  if (!dateStr) return false;
  return new Date(dateStr) < new Date();
}

export function TraineeCourses() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [moduleProgress, setModuleProgress] = useState<ModuleProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [enrollmentRes, courseRes, moduleRes, quizRes, progressRes] =
        await Promise.all([
          supabase
            .from('enrollments')
            .select('id,user_id,course_id,enrolled_at')
            .order('enrolled_at', { ascending: false }),
          supabase.from('courses').select('id,title,description,category,thumbnail_url,status,completion_rule'),
          supabase
            .from('modules')
            .select('id,course_id,title,position,video_url,content,due_date,due_days,duration_minutes,prerequisite_lock,passing_score')
            .order('position', { ascending: true }),
          supabase
            .from('quizzes')
            .select(
              'id,course_id,module_id,title,quiz_type,passing_score,time_limit_minutes',
            ),
          supabase
            .from('module_progress')
            .select('id,user_id,module_id,passed,passed_at,best_score,attempts'),
        ]);

      if (cancelled) return;

      const firstError =
        enrollmentRes.error ??
        courseRes.error ??
        moduleRes.error ??
        quizRes.error ??
        progressRes.error;

      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      setEnrollments((enrollmentRes.data ?? []) as Enrollment[]);
      setCourses((courseRes.data ?? []) as Course[]);
      setModules((moduleRes.data ?? []) as Module[]);
      setQuizzes((quizRes.data ?? []) as Quiz[]);
      setModuleProgress((progressRes.data ?? []) as ModuleProgress[]);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = useMemo(() => {
    return enrollments
      .map((enrollment) => {
        const course = courses.find((item) => item.id === enrollment.course_id);
        if (!course) return null;

        const courseModules = modules
          .filter((module) => module.course_id === course.id)
          .sort((a, b) => a.position - b.position);

        const moduleQuizMap = new Map<string, Quiz>();
        for (const q of quizzes.filter((q) => q.quiz_type === 'module')) {
          if (q.module_id) moduleQuizMap.set(q.module_id, q);
        }

        const finalQuiz = quizzes.find(
          (q) => q.course_id === course.id && q.quiz_type === 'final',
        );

        const modulesWithStatus = courseModules.map((module, idx) => {
          const progress = moduleProgress.find(
            (p) => p.module_id === module.id && p.user_id === enrollment.user_id,
          );
          const passed = progress?.passed ?? false;
          const unlocked = moduleUnlocked(
            courseModules,
            new Set(
              moduleProgress
                .filter((p) => p.user_id === enrollment.user_id && p.passed)
                .map((p) => p.module_id),
            ),
            idx,
          );
          const quiz = moduleQuizMap.get(module.id);
          const dueDate = resolveModuleDueDate(module, enrollment.enrolled_at);
          const due = formatDate(dueDate);
          const overdue = isOverdue(dueDate);

          return {
            module,
            quiz,
            passed,
            unlocked,
            due,
            overdue,
            progress,
          };
        });

        const passedModuleIds = new Set(
          moduleProgress
            .filter((p) => p.user_id === enrollment.user_id && p.passed)
            .map((p) => p.module_id),
        );
        const allPassed =
          courseModules.length > 0 &&
          courseModules.every((m) => passedModuleIds.has(m.id));
        const finalAvailable = finalQuizAvailable(
          course.completion_rule,
          allPassed,
        );
        const finalUnlocked = finalAvailable && Boolean(finalQuiz);

        return {
          course,
          enrolledAt: enrollment.enrolled_at,
          modules: modulesWithStatus,
          contentCount: courseModules.reduce(
            (total, module) => total + contentItemCount(module),
            0,
          ),
          durationMinutes: courseModules.reduce(
            (total, module) => total + (module.duration_minutes ?? 0),
            0,
          ),
          finalQuiz,
          finalUnlocked,
          allPassed,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);
  }, [enrollments, courses, modules, quizzes, moduleProgress]);

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title="My courses"
        mobileTitle="Courses"
        description="Everything you are enrolled on and what comes next."
        mobileDescription="Your enrolled courses"
      />

      {loading ? (
        <Card className="p-6">
          <p className="text-body-m text-muted">Loading courses…</p>
        </Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load courses</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : (
        <>
          {rows.length === 0 ? (
            <Card className="p-6 lg:p-8">
              <div className="flex max-w-lg flex-col items-start gap-3">
                <span className="flex size-12 items-center justify-center rounded-md bg-brand-soft text-brand">
                  <Icon name="book" size={22} />
                </span>
                <h2 className="text-h2 text-ink">No courses yet</h2>
                <p className="text-body-m text-muted">
                  You are not enrolled on any courses. Once your trainer enrols you,
                  your courses will appear here.
                </p>
              </div>
            </Card>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {rows.map((row) => {
                const thumb = thumbnailUrl(row.course.thumbnail_url);
                const duration = formatDuration(row.durationMinutes);
                return (
                <Card
                  key={row.course.id}
                  padding="none"
                  className="flex min-w-0 flex-col gap-4 p-5 lg:p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt=""
                          className="h-10 w-16 shrink-0 rounded-md border border-line object-cover"
                        />
                      ) : (
                        <IconChip icon="book" size={40} iconSize={20} />
                      )}
                      <div className="min-w-0">
                        <h3 className="truncate text-h3 text-ink">
                          {row.course.title}
                        </h3>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-caption text-muted">
                          <span>
                            Enrolled{' '}
                            {new Date(row.enrolledAt).toLocaleDateString('en-GB')}
                          </span>
                          {row.course.category && (
                            <span>· {row.course.category}</span>
                          )}
                          {duration && <span>· {duration}</span>}
                        </p>
                      </div>
                    </div>
                    <Badge tone={row.course.status === 'archived' ? 'warning' : 'success'}>
                      {row.course.status === 'archived' ? 'Archived' : 'Enrolled'}
                    </Badge>
                  </div>

                  {row.course.description && (
                    <p className="text-body-s text-muted">
                      {row.course.description}
                    </p>
                  )}

                  <dl className="grid grid-cols-2 gap-2 rounded-md border border-line bg-subtle p-3 text-center sm:grid-cols-4">
                    <div>
                      <dt className="text-caption text-muted">Modules</dt>
                      <dd className="text-label-m text-ink">{row.modules.length}</dd>
                    </div>
                    <div>
                      <dt className="text-caption text-muted">Content</dt>
                      <dd className="text-label-m text-ink">{row.contentCount}</dd>
                    </div>
                    <div>
                      <dt className="text-caption text-muted">Completed</dt>
                      <dd className="text-label-m text-ink">
                        {row.modules.filter((m) => m.passed).length}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-caption text-muted">Final quiz</dt>
                      <dd className="text-label-m text-ink">
                        {row.finalUnlocked ? 'Unlocked' : 'Locked'}
                      </dd>
                    </div>
                  </dl>

                  {/* Module list */}
                  <div className="flex flex-col gap-2 border-t border-line pt-3">
                    {row.modules.map((m) => (
                      <div
                        key={m.module.id}
                        className={`flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border ${
                          m.unlocked
                            ? 'border-line bg-surface'
                            : 'border-line/50 bg-subtle/50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div
                            className={`flex size-8 items-center justify-center rounded-full text-caption font-semibold shrink-0 ${
                              m.passed
                                ? 'bg-success-soft text-success'
                                : m.unlocked
                                  ? 'bg-brand-soft text-brand'
                                  : 'bg-muted text-muted'
                            }`}
                          >
                            {m.passed ? (
                              <Icon name="check" size={12} />
                            ) : (
                              String(m.module.position)
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className={`truncate text-label-s ${
                              m.unlocked ? 'text-ink' : 'text-muted'
                            }`}>
                              {m.module.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-caption">
                              {m.due && (
                                <span
                                  className={`flex items-center gap-1 ${
                                    m.overdue ? 'text-danger' : 'text-muted'
                                  }`}
                                >
                                  <Icon
                                    name={m.overdue ? 'alert' : 'calendar'}
                                    size={10}
                                  />
                                  Due {m.due}{m.overdue && ' (overdue)'}
                                </span>
                              )}
                              {m.quiz && (
                                <>
                                  <span className="w-full truncate text-caption text-muted sm:hidden">
                                    {m.quiz.title}
                                  </span>
                                  <span className="hidden shrink-0 sm:inline-flex">
                                    <Badge
                                      tone={m.passed ? 'success' : 'neutral'}
                                    >
                                      {m.quiz.title}
                                    </Badge>
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {m.unlocked && !m.passed && (
                            <Link
                              to={`/trainee/courses/${row.course.id}/modules/${m.module.id}`}
                            >
                              <Button size="sm">
                                {m.quiz
                                  ? m.progress?.attempts
                                    ? 'Continue'
                                    : 'Start'
                                  : 'View'}
                              </Button>
                            </Link>
                          )}
                          {m.passed && (
                            <Link
                              to={`/trainee/courses/${row.course.id}/modules/${m.module.id}`}
                              className="text-label-s text-accent hover:underline"
                            >
                              Review
                            </Link>
                          )}
                          {!m.unlocked && (
                            <Badge tone="neutral">
                              Locked
                            </Badge>
                          )}
                        </div>
                      </div>
                    ))}

                    {/* Final quiz card */}
                    {row.finalQuiz && (
                      <div
                        className={`flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border ${
                          row.finalUnlocked
                            ? 'border-line bg-surface'
                            : 'border-line/50 bg-subtle/50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex size-8 items-center justify-center rounded-full text-caption font-semibold bg-warning-soft text-warning shrink-0">
                            <Icon name="award" size={12} />
                          </div>
                          <div>
                            <p className={`text-label-s ${
                              row.finalUnlocked ? 'text-ink' : 'text-muted'
                            }`}>
                              {row.finalQuiz.title}
                            </p>
                            <p className="text-caption text-muted">
                              {row.finalUnlocked
                                ? row.course.completion_rule === 'final'
                                  ? 'Final-only course — ready to start'
                                  : row.course.completion_rule === 'modules'
                                    ? 'All modules complete — optional assessment'
                                    : 'All modules complete — ready to start'
                                : `Complete all ${row.modules.length} modules to unlock`}
                            </p>
                          </div>
                        </div>
                        {row.finalUnlocked ? (
                          <Link
                            to={`/trainee/courses/${row.course.id}/final-quiz`}
                          >
                            <Button size="sm">Start Final Assessment</Button>
                          </Link>
                        ) : (
                          <Badge tone="neutral">
                            Locked
                          </Badge>
                        )}
                      </div>
                    )}
                  </div>
                </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}