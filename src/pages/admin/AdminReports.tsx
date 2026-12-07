import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, StatCard } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';

type Course = { id: string; title: string };
type Quiz = { id: string; course_id: string; title: string };
type Enrollment = { user_id: string; course_id: string };
type Attempt = {
  id: string;
  quiz_id: string;
  user_id: string;
  score: number | null;
  passed: boolean | null;
  completed_at: string | null;
};
type Profile = { id: string; full_name: string | null };
type Module = { id: string; course_id: string };
type ModuleProgress = { user_id: string; module_id: string; passed: boolean };

const BUCKETS = [
  { label: '0–39', min: 0, max: 39 },
  { label: '40–59', min: 40, max: 59 },
  { label: '60–79', min: 60, max: 79 },
  { label: '80–100', min: 80, max: 100 },
];

export function AdminReports() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [moduleProgress, setModuleProgress] = useState<ModuleProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [courseRes, quizRes, enrollmentRes, attemptRes, profileRes, moduleRes, progressRes] =
        await Promise.all([
          supabase.from('courses').select('id,title').order('title'),
          supabase.from('quizzes').select('id,course_id,title'),
          supabase.from('enrollments').select('user_id,course_id'),
          supabase
            .from('quiz_attempts')
            .select('id,quiz_id,user_id,score,passed,completed_at'),
          supabase.from('profiles').select('id,full_name'),
          supabase.from('modules').select('id,course_id'),
          supabase.from('module_progress').select('user_id,module_id,passed'),
        ]);

      if (cancelled) return;

      const firstError =
        courseRes.error ??
        quizRes.error ??
        enrollmentRes.error ??
        attemptRes.error ??
        profileRes.error ??
        moduleRes.error ??
        progressRes.error;

      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      setCourses((courseRes.data ?? []) as Course[]);
      setQuizzes((quizRes.data ?? []) as Quiz[]);
      setEnrollments((enrollmentRes.data ?? []) as Enrollment[]);
      setAttempts((attemptRes.data ?? []) as Attempt[]);
      setProfiles((profileRes.data ?? []) as Profile[]);
      setModules((moduleRes.data ?? []) as Module[]);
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

  const scored = useMemo(
    () => completed.filter((attempt) => attempt.score !== null),
    [completed],
  );

  const averageScore = scored.length
    ? Math.round(
        scored.reduce((total, attempt) => total + (attempt.score ?? 0), 0) /
          scored.length,
      )
    : 0;

  const passRate = completed.length
    ? Math.round(
        (completed.filter((attempt) => attempt.passed).length /
          completed.length) *
          100,
      )
    : 0;

  const enrollmentCount = useMemo(
    () => new Set(enrollments.map((e) => `${e.user_id}:${e.course_id}`)).size,
    [enrollments],
  );

  const buckets = useMemo(
    () =>
      BUCKETS.map((bucket) => ({
        ...bucket,
        count: scored.filter(
          (attempt) =>
            (attempt.score ?? 0) >= bucket.min &&
            (attempt.score ?? 0) <= bucket.max,
        ).length,
      })),
    [scored],
  );

  const bucketMax = Math.max(1, ...buckets.map((bucket) => bucket.count));

  const courseRows = useMemo(
    () =>
      courses.map((course) => {
        const courseQuizIds = new Set(
          quizzes.filter((quiz) => quiz.course_id === course.id).map((q) => q.id),
        );
        const courseAttempts = completed.filter((attempt) =>
          courseQuizIds.has(attempt.quiz_id),
        );
        const courseScored = courseAttempts.filter((a) => a.score !== null);
        const enrolledUsers = new Set(
          enrollments
            .filter((enrollment) => enrollment.course_id === course.id)
            .map((enrollment) => enrollment.user_id),
        );
        const courseModuleIds = modules
          .filter((module) => module.course_id === course.id)
          .map((module) => module.id);

        let completion = 0;
        if (enrolledUsers.size > 0 && courseModuleIds.length > 0) {
          let sum = 0;
          for (const userId of enrolledUsers) {
            const passedModules = courseModuleIds.filter((moduleId) =>
              moduleProgress.some(
                (row) =>
                  row.user_id === userId &&
                  row.module_id === moduleId &&
                  row.passed,
              ),
            ).length;
            sum += (passedModules / courseModuleIds.length) * 100;
          }
          completion = Math.round(sum / enrolledUsers.size);
        }

        return {
          course,
          enrolled: enrolledUsers.size,
          attempts: courseAttempts.length,
          average: courseScored.length
            ? Math.round(
                courseScored.reduce((t, a) => t + (a.score ?? 0), 0) /
                  courseScored.length,
              )
            : null,
          passRate: courseAttempts.length
            ? Math.round(
                (courseAttempts.filter((a) => a.passed).length /
                  courseAttempts.length) *
                  100,
              )
            : null,
          completion,
        };
      }),
    [courses, quizzes, enrollments, completed, modules, moduleProgress],
  );

  function exportCsv() {
    const nameFor = (id: string) =>
      profiles.find((profile) => profile.id === id)?.full_name?.trim() ??
      id.slice(0, 8);
    const quizTitle = (id: string) =>
      quizzes.find((quiz) => quiz.id === id)?.title ?? 'Quiz';
    const courseTitle = (quizId: string) => {
      const quiz = quizzes.find((item) => item.id === quizId);
      return courses.find((course) => course.id === quiz?.course_id)?.title ?? '';
    };

    const header = ['Trainee', 'Course', 'Quiz', 'Score', 'Passed', 'Completed'];
    const lines = completed.map((attempt) => [
      nameFor(attempt.user_id),
      courseTitle(attempt.quiz_id),
      quizTitle(attempt.quiz_id),
      attempt.score === null ? '' : String(attempt.score),
      attempt.passed ? 'Yes' : 'No',
      attempt.completed_at
        ? new Date(attempt.completed_at).toISOString()
        : '',
    ]);

    const csv = [header, ...lines]
      .map((row) =>
        row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','),
      )
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'capacity-connect-results.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Admin workspace"
        title="Reports"
        mobileTitle="Reports"
        description="Completion, pass rates and assessment results across the portal."
        mobileDescription="Portal performance"
        actions={
          <Button variant="secondary" onClick={exportCsv} disabled={!completed.length}>
            Export CSV
          </Button>
        }
      />

      {loading ? (
        <Card className="p-6">
          <p className="text-body-m text-muted">Loading reports…</p>
        </Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load reports</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : (
        <>
          <section
            className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
            aria-label="Portal metrics"
          >
            <StatCard
              icon="users"
              label="Enrollments"
              value={String(enrollmentCount)}
              delta="Learner places"
              deltaTone="neutral"
            />
            <StatCard
              icon="file"
              label="Attempts"
              value={String(completed.length)}
              delta="Completed quizzes"
              deltaTone="neutral"
            />
            <StatCard
              icon="check"
              label="Pass rate"
              value={`${passRate}%`}
              delta="Completed attempts"
              deltaTone="neutral"
            />
            <StatCard
              icon="award"
              label="Average score"
              value={`${averageScore}%`}
              delta="Scored attempts"
              deltaTone="neutral"
            />
          </section>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card padding="none" className="p-5">
              <PanelHeading
                title="Course performance"
                description="Completion and results for every course."
              />
              {courseRows.length === 0 ? (
                <p className="py-8 text-center text-body-s text-muted">
                  No courses to report on yet.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-line bg-subtle text-eyebrow text-muted uppercase">
                        <th className="px-3 py-2.5 font-normal">Course</th>
                        <th className="px-3 py-2.5 font-normal">Enrolled</th>
                        <th className="px-3 py-2.5 font-normal">Attempts</th>
                        <th className="px-3 py-2.5 font-normal">Average</th>
                        <th className="px-3 py-2.5 font-normal">Pass rate</th>
                        <th className="px-3 py-2.5 font-normal">Completion</th>
                      </tr>
                    </thead>
                    <tbody>
                      {courseRows.map((row) => (
                        <tr
                          key={row.course.id}
                          className="border-b border-line last:border-b-0 hover:bg-subtle"
                        >
                          <td className="px-3 py-3.5 text-label-s text-ink">
                            {row.course.title}
                          </td>
                          <td className="px-3 py-3.5 text-body-s text-muted">
                            {row.enrolled}
                          </td>
                          <td className="px-3 py-3.5 text-body-s text-muted">
                            {row.attempts}
                          </td>
                          <td className="px-3 py-3.5 text-body-s text-muted">
                            {row.average === null ? '—' : `${row.average}%`}
                          </td>
                          <td className="px-3 py-3.5">
                            {row.passRate === null ? (
                              <span className="text-caption text-muted">—</span>
                            ) : (
                              <Badge
                                tone={row.passRate >= 70 ? 'success' : 'warning'}
                              >
                                {row.passRate}%
                              </Badge>
                            )}
                          </td>
                          <td className="px-3 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className="h-1.5 w-[84px] overflow-hidden rounded-pill bg-subtle">
                                <span
                                  className="block h-full rounded-pill bg-accent"
                                  style={{ width: `${row.completion}%` }}
                                />
                              </span>
                              <span className="text-caption text-muted">
                                {row.completion}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card padding="none" className="p-5">
              <PanelHeading
                title="Score distribution"
                description="Completed attempts by score band."
              />
              <div className="mt-5 flex flex-col gap-4">
                {buckets.map((bucket) => (
                  <div key={bucket.label} className="flex items-center gap-3">
                    <span className="w-14 shrink-0 text-caption text-muted">
                      {bucket.label}
                    </span>
                    <span className="h-2.5 flex-1 overflow-hidden rounded-pill bg-subtle">
                      <span
                        className="block h-full rounded-pill bg-accent"
                        style={{
                          width: `${Math.round((bucket.count / bucketMax) * 100)}%`,
                        }}
                      />
                    </span>
                    <span className="w-6 shrink-0 text-right text-label-s text-ink">
                      {bucket.count}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
