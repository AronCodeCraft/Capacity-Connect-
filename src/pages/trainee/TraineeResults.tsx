import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Card, StatCard } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';

type Course = { id: string; title: string };
type Quiz = { id: string; course_id: string; title: string; passing_score: number | null };
type Attempt = {
  id: string;
  quiz_id: string;
  score: number | null;
  passed: boolean | null;
  completed_at: string | null;
};

export function TraineeResults() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [attemptRes, quizRes, courseRes] = await Promise.all([
        supabase
          .from('quiz_attempts')
          .select('id,quiz_id,score,passed,completed_at')
          .order('completed_at', { ascending: false }),
        supabase
          .from('quizzes')
          .select('id,course_id,title,passing_score'),
        supabase.from('courses').select('id,title'),
      ]);

      if (cancelled) return;

      const firstError = attemptRes.error ?? quizRes.error ?? courseRes.error;

      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      setAttempts((attemptRes.data ?? []) as Attempt[]);
      setQuizzes((quizRes.data ?? []) as Quiz[]);
      setCourses((courseRes.data ?? []) as Course[]);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = useMemo(
    () =>
      attempts
        .filter((attempt) => attempt.completed_at)
        .map((attempt) => {
          const quiz = quizzes.find((item) => item.id === attempt.quiz_id);
          const course = courses.find((item) => item.id === quiz?.course_id);
          return {
            attempt,
            quizTitle: quiz?.title ?? 'Quiz',
            courseTitle: course?.title ?? 'Course',
            courseId: course?.id ?? null,
          };
        }),
    [attempts, quizzes, courses],
  );

  const scored = rows.filter((row) => row.attempt.score !== null);
  const average = scored.length
    ? Math.round(
        scored.reduce((total, row) => total + (row.attempt.score ?? 0), 0) /
          scored.length,
      )
    : 0;
  const passed = rows.filter((row) => row.attempt.passed).length;
  const passRate = rows.length ? Math.round((passed / rows.length) * 100) : 0;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title="My results"
        mobileTitle="Results"
        description="Every quiz you have taken, with your score and outcome."
        mobileDescription="Your assessment results"
      />

      {loading ? (
        <Card className="p-6">
          <p className="text-body-m text-muted">Loading results…</p>
        </Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load results</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : (
        <>
          <section
            className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
            aria-label="Result metrics"
          >
            <StatCard
              icon="file"
              label="Attempts"
              value={String(rows.length)}
              delta="Quizzes completed"
              deltaTone="neutral"
            />
            <StatCard
              icon="check"
              label="Passed"
              value={String(passed)}
              delta="Successful quizzes"
              deltaTone="neutral"
            />
            <StatCard
              icon="award"
              label="Pass rate"
              value={`${passRate}%`}
              delta="Across all attempts"
              deltaTone="neutral"
            />
            <StatCard
              icon="chart"
              label="Average"
              value={`${average}%`}
              delta="Scored attempts"
              deltaTone="neutral"
            />
          </section>

          {rows.length === 0 ? (
            <Card className="p-6 lg:p-8">
              <div className="flex max-w-lg flex-col items-start gap-3">
                <span className="flex size-12 items-center justify-center rounded-md bg-brand-soft text-brand">
                  <span className="text-h2">%</span>
                </span>
                <h2 className="text-h2 text-ink">No results yet</h2>
                <p className="text-body-m text-muted">
                  Take a quiz from your course and your score will appear here.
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
                title="All results"
                description="Select a result to see your answers."
              />

              <div className="mt-4 hidden overflow-x-auto lg:block">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-line bg-subtle text-eyebrow text-muted uppercase">
                      <th className="px-4 py-2.5 font-normal">Course</th>
                      <th className="px-4 py-2.5 font-normal">Assessment</th>
                      <th className="px-4 py-2.5 font-normal">Score</th>
                      <th className="px-4 py-2.5 font-normal">Outcome</th>
                      <th className="px-4 py-2.5 font-normal">Date</th>
                      <th className="px-4 py-2.5 font-normal">
                        <span className="sr-only">Open</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr
                        key={row.attempt.id}
                        className="border-b border-line last:border-b-0 hover:bg-subtle"
                      >
                        <td className="px-4 py-3.5 text-label-s text-ink">
                          {row.courseTitle}
                        </td>
                        <td className="px-4 py-3.5 text-body-s text-muted">
                          {row.quizTitle}
                        </td>
                        <td className="px-4 py-3.5 text-label-s text-ink">
                          {row.attempt.score === null
                            ? '—'
                            : `${row.attempt.score}%`}
                        </td>
                        <td className="px-4 py-3.5">
                          {row.attempt.passed ? (
                            <Badge tone="success">Passed</Badge>
                          ) : (
                            <Badge tone="warning">Retake</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-caption text-muted">
                          {row.attempt.completed_at
                            ? new Date(
                                row.attempt.completed_at,
                              ).toLocaleDateString('en-GB')
                            : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          {row.courseId ? (
                            <Link
                              to={`/trainee/courses/${row.courseId}/results?attempt=${row.attempt.id}`}
                              className="text-label-s text-accent hover:underline"
                            >
                              View
                            </Link>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-col gap-3 lg:hidden">
                {rows.map((row) => (
                  <div
                    key={row.attempt.id}
                    className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-label-s text-ink">
                          {row.quizTitle}
                        </p>
                        <p className="truncate text-caption text-muted">
                          {row.courseTitle}
                        </p>
                      </div>
                      {row.attempt.passed ? (
                        <Badge tone="success">
                          {row.attempt.score}%
                        </Badge>
                      ) : (
                        <Badge tone="warning">
                          {row.attempt.score === null
                            ? 'No score'
                            : `${row.attempt.score}%`}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-caption text-muted">
                        {row.attempt.completed_at
                          ? new Date(
                              row.attempt.completed_at,
                            ).toLocaleDateString('en-GB')
                          : '—'}
                      </span>
                      {row.courseId ? (
                        <Link
                          to={`/trainee/courses/${row.courseId}/results?attempt=${row.attempt.id}`}
                          className="text-label-s text-accent hover:underline"
                        >
                          View result
                        </Link>
                      ) : null}
                    </div>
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
