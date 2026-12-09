import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Card, Icon, ProgressBar, StatCard } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';

type Course = { id: string; title: string };
type Module = { id: string; course_id: string; title: string; position: number };
type Enrollment = { course_id: string };
type Quiz = { id: string; course_id: string; module_id: string | null; title: string; quiz_type: 'module' | 'final' };
type Attempt = {
  id: string;
  quiz_id: string;
  score: number | null;
  passed: boolean | null;
  completed_at: string | null;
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

type ModuleProgressRow = {
  moduleId: string;
  moduleTitle: string;
  position: number;
  passed: boolean;
  bestScore: number | null;
  attempts: number;
  quizTitle: string | null;
};

export function TraineeProgress() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [moduleProgress, setModuleProgress] = useState<ModuleProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [enrollmentRes, courseRes, moduleRes, quizRes, attemptRes, progressRes] = await Promise.all([
        supabase.from('enrollments').select('course_id'),
        supabase.from('courses').select('id,title'),
        supabase.from('modules').select('id,course_id,title,position').order('position', { ascending: true }),
        supabase.from('quizzes').select('id,course_id,module_id,title,quiz_type'),
        supabase
          .from('quiz_attempts')
          .select('id,quiz_id,score,passed,completed_at'),
        supabase.from('module_progress').select('*'),
      ]);

      if (cancelled) return;

      const firstError =
        enrollmentRes.error ??
        courseRes.error ??
        moduleRes.error ??
        quizRes.error ??
        attemptRes.error ??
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
      setAttempts((attemptRes.data ?? []) as Attempt[]);
      setModuleProgress((progressRes.data ?? []) as ModuleProgress[]);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const completed = useMemo(
    () => attempts.filter((attempt) => attempt.completed_at),
    [attempts],
  );

  const courseRows = useMemo(() => {
    return enrollments
      .map((enrollment) => {
        const course = courses.find((item) => item.id === enrollment.course_id);
        if (!course) return null;

        const courseModules = modules
          .filter((m) => m.course_id === course.id)
          .sort((a, b) => a.position - b.position);

        const courseQuizzes = quizzes.filter((q) => q.course_id === course.id);
        const moduleQuizzes = courseQuizzes.filter((q) => q.quiz_type === 'module');
        const finalQuiz = courseQuizzes.find((q) => q.quiz_type === 'final');

        const courseQuizIds = new Set(courseQuizzes.map((quiz) => quiz.id));
        const courseAttempts = completed.filter((attempt) => courseQuizIds.has(attempt.quiz_id));
        const scored = courseAttempts.filter((attempt) => attempt.score !== null);

        // Module progress
        const userModuleProgress = moduleProgress.filter((p) =>
          courseModules.some((m) => m.id === p.module_id),
        );
        const moduleProgressRows: ModuleProgressRow[] = courseModules.map((module) => {
          const progress = userModuleProgress.find((p) => p.module_id === module.id);
          const quiz = moduleQuizzes.find((q) => q.module_id === module.id);
          return {
            moduleId: module.id,
            moduleTitle: module.title,
            position: module.position,
            passed: progress?.passed ?? false,
            bestScore: progress?.best_score ?? null,
            attempts: progress?.attempts ?? 0,
            quizTitle: quiz?.title ?? null,
          };
        });

        const modulesPassed = moduleProgressRows.filter((m) => m.passed).length;
        const allModulesPassed = modulesPassed === courseModules.length && courseModules.length > 0;
        const finalUnlocked = allModulesPassed && finalQuiz;

        const completion = courseModules.length
          ? Math.min(100, Math.round((modulesPassed / courseModules.length) * 100))
          : 0;

        return {
          course,
          modules: courseModules,
          moduleProgress: moduleProgressRows,
          finalQuiz,
          finalUnlocked,
          quizCount: moduleQuizzes.length,
          attemptCount: courseAttempts.length,
          scored,
          average: scored.length
            ? Math.round(scored.reduce((total, attempt) => total + (attempt.score ?? 0), 0) / scored.length)
            : null,
          completion,
          modulesPassed,
          totalModules: courseModules.length,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);
  }, [enrollments, courses, modules, quizzes, completed, moduleProgress]);

  const scored = completed.filter((attempt) => attempt.score !== null);
  const overallAverage = scored.length
    ? Math.round(scored.reduce((total, attempt) => total + (attempt.score ?? 0), 0) / scored.length)
    : 0;
  const overallPassRate = completed.length
    ? Math.round((completed.filter((attempt) => attempt.passed).length / completed.length) * 100)
    : 0;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title="My progress"
        mobileTitle="Progress"
        description="How your assessments are going across every course."
        mobileDescription="Your assessment progress"
      />

      {loading ? (
        <Card className="p-6">
          <p className="text-body-m text-muted">Loading progress…</p>
        </Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load progress</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : (
        <>
          <section
            className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
            aria-label="Progress metrics"
          >
            <StatCard icon="book" label="Courses" value={String(courseRows.length)} delta="Enrolled" deltaTone="neutral" />
            <StatCard icon="file" label="Completed" value={String(completed.length)} delta="Quizzes passed in" deltaTone="neutral" />
            <StatCard icon="check" label="Pass rate" value={`${overallPassRate}%`} delta="Across all attempts" deltaTone="neutral" />
            <StatCard icon="award" label="Average" value={`${overallAverage}%`} delta="Scored attempts" deltaTone="neutral" />
          </section>

          {courseRows.length === 0 ? (
            <Card className="p-6 lg:p-8">
              <div className="flex max-w-lg flex-col items-start gap-3">
                <span className="flex size-12 items-center justify-center rounded-md bg-brand-soft text-brand">
                  <span className="text-h2">%</span>
                </span>
                <h2 className="text-h2 text-ink">Nothing to track yet</h2>
                <p className="text-body-m text-muted">
                  Enrol on a course and take a quiz to see your progress here.
                </p>
                <Link to="/trainee/courses" className="text-label-s text-accent hover:underline">
                  Go to my courses
                </Link>
              </div>
            </Card>
          ) : (
            <Card padding="none" className="p-5">
              <PanelHeading
                title="Progress by course"
                description="Module completion and final assessment status."
              />
              <div className="mt-4 flex flex-col divide-y divide-line">
                {courseRows.map((row) => (
                  <div key={row.course.id} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-label-s text-ink">{row.course.title}</p>
                      <div className="flex items-center gap-2">
                        {row.finalUnlocked ? (
                          <Link to={`/trainee/courses/${row.course.id}/final-quiz`}>
                            <Badge tone="warning">
                              <Icon name="award" size={10} className="mr-1" />
                              Final Unlocked
                            </Badge>
                          </Link>
                        ) : row.modulesPassed === row.totalModules && row.totalModules > 0 ? (
                          <Badge tone="success">All modules passed</Badge>
                        ) : row.modulesPassed > 0 ? (
                          <Badge tone="warning">{row.modulesPassed} / {row.totalModules} modules</Badge>
                        ) : (
                          <Badge tone="neutral">Not started</Badge>
                        )}
                      </div>
                    </div>
                    <ProgressBar value={row.completion} label={`${row.course.title} progress`} className="w-full" />
                    <p className="text-caption text-muted">
                      {row.modulesPassed} of {row.totalModules} modules passed · {row.attemptCount} attempt{row.attemptCount === 1 ? '' : 's'}
                      {row.average === null ? '' : ` · ${row.average}% average`}
                    </p>

                    {/* Module detail */}
                    <div className="mt-2 pt-2 border-t border-line space-y-1">
                      {row.moduleProgress.map((m) => (
                        <div key={m.moduleId} className="flex items-center justify-between gap-2 text-caption">
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <span className="w-6 shrink-0 text-center text-muted">{m.position}</span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-ink">{m.moduleTitle}</p>
                              {m.quizTitle && (
                                <p className="truncate text-caption text-muted sm:hidden">
                                  {m.quizTitle}
                                </p>
                              )}
                            </div>
                            {m.quizTitle && (
                              <span className="hidden shrink-0 sm:inline-flex">
                                <Badge
                                  tone={m.passed ? 'success' : 'neutral'}
                                  className="text-xs"
                                >
                                  {m.quizTitle}
                                </Badge>
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Badge tone={m.passed ? 'success' : 'neutral'} className="text-xs">
                              {m.passed ? `Passed ${m.bestScore ?? ''}%` : `${m.attempts} attempt${m.attempts === 1 ? '' : 's'}`}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>

                    <Link to="/trainee/courses" className="text-label-s text-accent hover:underline">
                      Continue course
                    </Link>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}