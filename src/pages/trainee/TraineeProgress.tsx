import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Card, ProgressBar, StatCard } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';

type Course = { id: string; title: string };
type Enrollment = { course_id: string };
type Quiz = { id: string; course_id: string; title: string };
type Attempt = {
  id: string;
  quiz_id: string;
  score: number | null;
  passed: boolean | null;
  completed_at: string | null;
};

export function TraineeProgress() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [enrollmentRes, courseRes, quizRes, attemptRes] = await Promise.all([
        supabase.from('enrollments').select('course_id'),
        supabase.from('courses').select('id,title'),
        supabase.from('quizzes').select('id,course_id,title'),
        supabase
          .from('quiz_attempts')
          .select('id,quiz_id,score,passed,completed_at'),
      ]);

      if (cancelled) return;

      const firstError =
        enrollmentRes.error ??
        courseRes.error ??
        quizRes.error ??
        attemptRes.error;

      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      setEnrollments((enrollmentRes.data ?? []) as Enrollment[]);
      setCourses((courseRes.data ?? []) as Course[]);
      setQuizzes((quizRes.data ?? []) as Quiz[]);
      setAttempts((attemptRes.data ?? []) as Attempt[]);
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

  const courseRows = useMemo(
    () =>
      enrollments
        .map((enrollment) => {
          const course = courses.find((item) => item.id === enrollment.course_id);
          if (!course) return null;

          const courseQuizzes = quizzes.filter(
            (quiz) => quiz.course_id === course.id,
          );
          const courseQuizIds = new Set(courseQuizzes.map((quiz) => quiz.id));
          const courseAttempts = completed.filter((attempt) =>
            courseQuizIds.has(attempt.quiz_id),
          );
          const scored = courseAttempts.filter((attempt) => attempt.score !== null);
          const passed = new Set(
            courseAttempts
              .filter((attempt) => attempt.passed)
              .map((attempt) => attempt.quiz_id),
          ).size;

          const completion = courseQuizzes.length
            ? Math.min(100, Math.round((passed / courseQuizzes.length) * 100))
            : 0;

          return {
            course,
            quizCount: courseQuizzes.length,
            attemptCount: courseAttempts.length,
            passed,
            completion,
            average: scored.length
              ? Math.round(
                  scored.reduce(
                    (total, attempt) => total + (attempt.score ?? 0),
                    0,
                  ) / scored.length,
                )
              : null,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null),
    [enrollments, courses, quizzes, completed],
  );

  const scored = completed.filter((attempt) => attempt.score !== null);
  const overallAverage = scored.length
    ? Math.round(
        scored.reduce((total, attempt) => total + (attempt.score ?? 0), 0) /
          scored.length,
      )
    : 0;
  const overallPassRate = completed.length
    ? Math.round(
        (completed.filter((attempt) => attempt.passed).length /
          completed.length) *
          100,
      )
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
            <StatCard
              icon="book"
              label="Courses"
              value={String(courseRows.length)}
              delta="Enrolled"
              deltaTone="neutral"
            />
            <StatCard
              icon="file"
              label="Completed"
              value={String(completed.length)}
              delta="Quizzes passed in"
              deltaTone="neutral"
            />
            <StatCard
              icon="check"
              label="Pass rate"
              value={`${overallPassRate}%`}
              delta="Across all attempts"
              deltaTone="neutral"
            />
            <StatCard
              icon="award"
              label="Average"
              value={`${overallAverage}%`}
              delta="Scored attempts"
              deltaTone="neutral"
            />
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
                <Link
                  to="/trainee/courses"
                  className="text-label-s text-accent hover:underline"
                >
                  Go to my courses
                </Link>
              </div>
            </Card>
          ) : (
            <Card padding="none" className="p-5">
              <PanelHeading
                title="Progress by course"
                description="Passed quizzes as a share of each course's quizzes."
              />
              <div className="mt-4 flex flex-col divide-y divide-line">
                {courseRows.map((row) => (
                  <div
                    key={row.course.id}
                    className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-label-s text-ink">{row.course.title}</p>
                      {row.quizCount === 0 ? (
                        <Badge tone="neutral">No quizzes</Badge>
                      ) : row.passed >= row.quizCount ? (
                        <Badge tone="success">Complete</Badge>
                      ) : row.attemptCount === 0 ? (
                        <Badge tone="neutral">Not started</Badge>
                      ) : (
                        <Badge tone="warning">In progress</Badge>
                      )}
                    </div>
                    <ProgressBar
                      value={row.completion}
                      label={`${row.course.title} progress`}
                      className="w-full"
                    />
                    <p className="text-caption text-muted">
                      {row.passed} of {row.quizCount} quizzes passed ·{' '}
                      {row.attemptCount} attempt{row.attemptCount === 1 ? '' : 's'}
                      {row.average === null ? '' : ` · ${row.average}% average`}
                    </p>
                    <Link
                      to={`/trainee/courses/${row.course.id}/materials`}
                      className="text-label-s text-accent hover:underline"
                    >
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
