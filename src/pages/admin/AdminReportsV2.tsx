import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, StatCard, Tabs } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { DateRangePicker } from '../../components/analytics/DateRangePicker';
import { TrendChart, type TrendDataPoint } from '../../components/analytics/TrendChart';
import { supabase } from '../../lib/supabase';
import { formatDateDisplay } from '../../lib/course';

type Course = { id: string; title: string; trainer_id: string | null };
type Quiz = { id: string; course_id: string; title: string; quiz_type: string };
type Enrollment = { user_id: string; course_id: string; enrolled_at: string };
type Attempt = {
  id: string;
  quiz_id: string;
  user_id: string;
  score: number | null;
  passed: boolean | null;
  completed_at: string | null;
  started_at: string | null;
  duration_seconds: number | null;
};
type Profile = { id: string; full_name: string | null; email: string | null; role: string };
type Module = { id: string; course_id: string; title: string; position: number };
type ModuleProgress = { user_id: string; module_id: string; passed: boolean; passed_at: string | null };
type Cohort = { id: string; course_id: string; title: string; start_date: string | null; end_date: string | null };
type CohortMember = { cohort_id: string; user_id: string; enrolled_at: string };

const BUCKETS = [
  { label: '0–39', min: 0, max: 39 },
  { label: '40–59', min: 40, max: 59 },
  { label: '60–79', min: 60, max: 79 },
  { label: '80–100', min: 80, max: 100 },
];

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function formatISO(date: Date): string {
  return date.toISOString().split('T')[0];
}

function generateDateSeries(from: string, to: string): string[] {
  const dates: string[] = [];
  const current = new Date(from);
  const end = new Date(to);
  while (current <= end) {
    dates.push(formatISO(current));
    current.setDate(current.getDate() + 1);
  }
  return dates;
}

export function AdminReports() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [moduleProgress, setModuleProgress] = useState<ModuleProgress[]>([]);
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [cohortMembers, setCohortMembers] = useState<CohortMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<{ from: string | null; to: string | null }>({
    from: formatISO(addDays(new Date(), -30)),
    to: formatISO(new Date()),
  });
  const [activeTab, setActiveTab] = useState<'overview' | 'courses' | 'trainers' | 'trainees' | 'quizzes' | 'cohorts'>('overview');

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [courseRes, quizRes, enrollmentRes, attemptRes, profileRes, moduleRes, progressRes, cohortRes, memberRes] =
        await Promise.all([
          supabase.from('courses').select('id,title').order('title'),
          supabase.from('quizzes').select('id,course_id,title,quiz_type'),
          supabase.from('enrollments').select('user_id,course_id,enrolled_at'),
          supabase
            .from('quiz_attempts')
            .select('id,quiz_id,user_id,score,passed,completed_at,started_at,duration_seconds'),
          supabase.from('profiles').select('id,full_name,email,role'),
          supabase.from('modules').select('id,course_id,title,position'),
          supabase.from('module_progress').select('user_id,module_id,passed,passed_at'),
          supabase.from('cohorts').select('id,course_id,title,start_date,end_date'),
          supabase.from('cohort_members').select('cohort_id,user_id,enrolled_at'),
        ]);

      if (cancelled) return;

      const firstError =
        courseRes.error ??
        quizRes.error ??
        enrollmentRes.error ??
        attemptRes.error ??
        profileRes.error ??
        moduleRes.error ??
        progressRes.error ??
        cohortRes.error ??
        memberRes.error;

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
      setCohorts((cohortRes.data ?? []) as Cohort[]);
      setCohortMembers((memberRes.data ?? []) as CohortMember[]);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  // Filter attempts by date range
  const filteredAttempts = useMemo(() => {
    if (!dateRange.from || !dateRange.to) return attempts;
    const from = new Date(dateRange.from);
    const to = new Date(dateRange.to);
    to.setHours(23, 59, 59, 999);
    return attempts.filter((a) => {
      if (!a.completed_at) return false;
      const d = new Date(a.completed_at);
      return d >= from && d <= to;
    });
  }, [attempts, dateRange]);

  // Filter enrollments by date range
  const filteredEnrollments = useMemo(() => {
    if (!dateRange.from || !dateRange.to) return enrollments;
    const from = new Date(dateRange.from);
    const to = new Date(dateRange.to);
    to.setHours(23, 59, 59, 999);
    return enrollments.filter((e) => {
      const d = new Date(e.enrolled_at);
      return d >= from && d <= to;
    });
  }, [enrollments, dateRange]);

  // Filter module progress by date range
  const filteredModuleProgress = useMemo(() => {
    if (!dateRange.from || !dateRange.to) return moduleProgress;
    const from = new Date(dateRange.from);
    const to = new Date(dateRange.to);
    to.setHours(23, 59, 59, 999);
    return moduleProgress.filter((p) => {
      if (!p.passed_at) return false;
      const d = new Date(p.passed_at);
      return d >= from && d <= to;
    });
  }, [moduleProgress, dateRange]);

  // Filter cohort members by date range
  const filteredCohortMembers = useMemo(() => {
    if (!dateRange.from || !dateRange.to) return cohortMembers;
    const from = new Date(dateRange.from);
    const to = new Date(dateRange.to);
    to.setHours(23, 59, 59, 999);
    return cohortMembers.filter((m) => {
      const d = new Date(m.enrolled_at);
      return d >= from && d <= to;
    });
  }, [cohortMembers, dateRange]);

  const completed = useMemo(
    () => filteredAttempts.filter((attempt) => attempt.completed_at),
    [filteredAttempts],
  );

  const scored = useMemo(
    () => completed.filter((attempt) => attempt.score !== null),
    [completed],
  );

  const averageScore = scored.length
    ? Math.round(scored.reduce((total, attempt) => total + (attempt.score ?? 0), 0) / scored.length)
    : 0;

  const passRate = completed.length
    ? Math.round((completed.filter((attempt) => attempt.passed).length / completed.length) * 100)
    : 0;

  const enrollmentCount = useMemo(
    () => new Set(filteredEnrollments.map((e) => `${e.user_id}:${e.course_id}`)).size,
    [filteredEnrollments],
  );

  const avgDuration = scored.length
    ? Math.round(
        scored.reduce((total, a) => total + (a.duration_seconds ?? 0), 0) / scored.length / 60,
      )
    : 0;

  // Daily enrollment trend
  const dailyEnrollments = useMemo((): TrendDataPoint[] => {
    if (!dateRange.from || !dateRange.to) return [];
    const dates = generateDateSeries(dateRange.from, dateRange.to);
    const byDate = new Map<string, number>();
    for (const e of filteredEnrollments) {
      const d = e.enrolled_at.split('T')[0];
      byDate.set(d, (byDate.get(d) ?? 0) + 1);
    }
    return dates.map((d) => ({ date: d, value: byDate.get(d) ?? 0 }));
  }, [filteredEnrollments, dateRange]);

  // Daily completions trend
  const dailyCompletions = useMemo((): TrendDataPoint[] => {
    if (!dateRange.from || !dateRange.to) return [];
    const dates = generateDateSeries(dateRange.from, dateRange.to);
    const byDate = new Map<string, number>();
    for (const a of completed) {
      if (!a.completed_at) continue;
      const d = a.completed_at.split('T')[0];
      byDate.set(d, (byDate.get(d) ?? 0) + 1);
    }
    return dates.map((d) => ({ date: d, value: byDate.get(d) ?? 0 }));
  }, [completed, dateRange]);

  // Daily pass rate trend
  const dailyPassRate = useMemo((): TrendDataPoint[] => {
    if (!dateRange.from || !dateRange.to) return [];
    const dates = generateDateSeries(dateRange.from, dateRange.to);
    const byDate = new Map<string, { passed: number; total: number }>();
    for (const a of completed) {
      if (!a.completed_at) continue;
      const d = a.completed_at.split('T')[0];
      const entry = byDate.get(d) ?? { passed: 0, total: 0 };
      entry.total++;
      if (a.passed) entry.passed++;
      byDate.set(d, entry);
    }
    return dates.map((d) => {
      const entry = byDate.get(d);
      return { date: d, value: entry ? Math.round((entry.passed / entry.total) * 100) : 0 };
    });
  }, [completed, dateRange]);

  // Course performance with date filter
  const courseRows = useMemo(
    () =>
      courses.map((course) => {
        const courseQuizIds = new Set(quizzes.filter((quiz) => quiz.course_id === course.id).map((q) => q.id));
        const courseAttempts = completed.filter((attempt) => courseQuizIds.has(attempt.quiz_id));
        const courseScored = courseAttempts.filter((a) => a.score !== null);
        const enrolledUsers = new Set(
          filteredEnrollments.filter((enrollment) => enrollment.course_id === course.id).map((e) => e.user_id),
        );
        const courseModuleIds = modules.filter((module) => module.course_id === course.id).map((m) => m.id);

        let completion = 0;
        if (enrolledUsers.size > 0 && courseModuleIds.length > 0) {
          let sum = 0;
          for (const userId of enrolledUsers) {
            const passedModules = courseModuleIds.filter((moduleId) =>
              filteredModuleProgress.some(
                (row) => row.user_id === userId && row.module_id === moduleId && row.passed,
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
            ? Math.round(courseScored.reduce((t, a) => t + (a.score ?? 0), 0) / courseScored.length)
            : null,
          passRate: courseAttempts.length
            ? Math.round((courseAttempts.filter((a) => a.passed).length / courseAttempts.length) * 100)
            : null,
          completion,
        };
      }),
    [courses, quizzes, filteredEnrollments, completed, modules, filteredModuleProgress],
  );

  // Trainer performance
  const trainerRows = useMemo(() => {
    const trainers = profiles.filter((p) => p.role === 'trainer');
    return trainers.map((trainer) => {
      const trainerCourses = courses.filter((c) => c.trainer_id === trainer.id);
      const courseIds = new Set(trainerCourses.map((c) => c.id));
      const trainerQuizIds = new Set(quizzes.filter((q) => courseIds.has(q.course_id)).map((q) => q.id));
      const trainerAttempts = completed.filter((a) => trainerQuizIds.has(a.quiz_id));
      const trainerScored = trainerAttempts.filter((a) => a.score !== null);
      const trainerEnrollments = filteredEnrollments.filter((e) => courseIds.has(e.course_id));
      const enrolledUsers = new Set(trainerEnrollments.map((e) => e.user_id));

      return {
        trainer,
        courses: trainerCourses.length,
        enrolled: enrolledUsers.size,
        attempts: trainerAttempts.length,
        average: trainerScored.length
          ? Math.round(trainerScored.reduce((t, a) => t + (a.score ?? 0), 0) / trainerScored.length)
          : 0,
        passRate: trainerAttempts.length
          ? Math.round((trainerAttempts.filter((a) => a.passed).length / trainerAttempts.length) * 100)
          : 0,
      };
    });
  }, [profiles, courses, quizzes, filteredEnrollments, completed]);

  // Trainee performance
  const traineeRows = useMemo(() => {
    const trainees = profiles.filter((p) => p.role === 'trainee');
    return trainees.map((trainee) => {
      const traineeAttempts = completed.filter((a) => a.user_id === trainee.id);
      const traineeScored = traineeAttempts.filter((a) => a.score !== null);
      const traineeEnrollments = filteredEnrollments.filter((e) => e.user_id === trainee.id);
      const traineeModules = filteredModuleProgress.filter((m) => m.user_id === trainee.id);
      const passedModules = traineeModules.filter((m) => m.passed).length;

      return {
        trainee,
        enrolled: traineeEnrollments.length,
        attempts: traineeAttempts.length,
        average: traineeScored.length
          ? Math.round(traineeScored.reduce((t, a) => t + (a.score ?? 0), 0) / traineeScored.length)
          : 0,
        passRate: traineeAttempts.length
          ? Math.round((traineeAttempts.filter((a) => a.passed).length / traineeAttempts.length) * 100)
          : 0,
        modulesPassed: passedModules,
      };
    });
  }, [profiles, filteredEnrollments, completed, filteredModuleProgress]);

  // Quiz performance
  const quizRows = useMemo(() => {
    return quizzes.map((quiz) => {
      const quizAttempts = completed.filter((a) => a.quiz_id === quiz.id);
      const quizScored = quizAttempts.filter((a) => a.score !== null);
      const course = courses.find((c) => c.id === quiz.course_id);

      // Question-level analytics would need question_keys - simplified for now
      return {
        quiz,
        courseTitle: course?.title ?? 'Unknown',
        attempts: quizAttempts.length,
        passed: quizAttempts.filter((a) => a.passed).length,
        passRate: quizAttempts.length
          ? Math.round((quizAttempts.filter((a) => a.passed).length / quizAttempts.length) * 100)
          : 0,
        average: quizScored.length
          ? Math.round(quizScored.reduce((t, a) => t + (a.score ?? 0), 0) / quizScored.length)
          : 0,
        avgDuration: quizAttempts.length
          ? Math.round(quizAttempts.reduce((t, a) => t + (a.duration_seconds ?? 0), 0) / quizAttempts.length / 60)
          : 0,
      };
    });
  }, [quizzes, completed, courses]);

  // Cohort performance
  const cohortRows = useMemo(() => {
    return cohorts.map((cohort) => {
      const members = filteredCohortMembers.filter((m) => m.cohort_id === cohort.id);
      const memberIds = new Set(members.map((m) => m.user_id));
      const cohortAttempts = completed.filter((a) => memberIds.has(a.user_id));
      const cohortScored = cohortAttempts.filter((a) => a.score !== null);
      const course = courses.find((c) => c.id === cohort.course_id);

      return {
        cohort,
        courseTitle: course?.title ?? 'Unknown',
        members: members.length,
        attempts: cohortAttempts.length,
        average: cohortScored.length
          ? Math.round(cohortScored.reduce((t, a) => t + (a.score ?? 0), 0) / cohortScored.length)
          : 0,
        passRate: cohortAttempts.length
          ? Math.round((cohortAttempts.filter((a) => a.passed).length / cohortAttempts.length) * 100)
          : 0,
      };
    });
  }, [cohorts, filteredCohortMembers, completed, filteredEnrollments, courses]);

  // Buckets
  const buckets = useMemo(
    () =>
      BUCKETS.map((bucket) => ({
        ...bucket,
        count: scored.filter(
          (attempt) => (attempt.score ?? 0) >= bucket.min && (attempt.score ?? 0) <= bucket.max,
        ).length,
      })),
    [scored],
  );

  const bucketMax = Math.max(1, ...buckets.map((bucket) => bucket.count));

  function exportCsv() {
    const nameFor = (id: string) =>
      profiles.find((profile) => profile.id === id)?.full_name?.trim() ?? id.slice(0, 8);
    const quizTitle = (id: string) => quizzes.find((quiz) => quiz.id === id)?.title ?? 'Quiz';
    const courseTitle = (quizId: string) => {
      const quiz = quizzes.find((item) => item.id === quizId);
      return courses.find((course) => course.id === quiz?.course_id)?.title ?? '';
    };

    const header = ['Trainee', 'Course', 'Quiz', 'Score', 'Passed', 'Completed', 'Duration (min)'];
    const lines = completed.map((attempt) => [
      nameFor(attempt.user_id),
      courseTitle(attempt.quiz_id),
      quizTitle(attempt.quiz_id),
      attempt.score === null ? '' : String(attempt.score),
      attempt.passed ? 'Yes' : 'No',
      attempt.completed_at ? new Date(attempt.completed_at).toISOString() : '',
      attempt.duration_seconds ? Math.round(attempt.duration_seconds / 60) : '',
    ]);

    const csv = [header, ...lines]
      .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `capacity-connect-results-${dateRange.from}-to-${dateRange.to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportCourseCsv() {
    const header = ['Course', 'Enrolled', 'Attempts', 'Average Score', 'Pass Rate', 'Completion %'];
    const lines = courseRows.map((row) => [
      row.course.title,
      String(row.enrolled),
      String(row.attempts),
      row.average === null ? '' : `${row.average}%`,
      row.passRate === null ? '' : `${row.passRate}%`,
      `${row.completion}%`,
    ]);
    const csv = [header, ...lines].map((row) => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `course-performance-${dateRange.from}-to-${dateRange.to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const dateRangeLabel = dateRange.from && dateRange.to
    ? `${formatDateDisplay(dateRange.from)} – ${formatDateDisplay(dateRange.to)}`
    : 'All time';

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Admin workspace"
        title="Analytics"
        mobileTitle="Analytics"
        description="Deep-dive into portal performance, trends and learner outcomes."
        mobileDescription="Portal analytics"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DateRangePicker value={dateRange} onChange={setDateRange} minDate="2020-01-01" maxDate={formatISO(new Date())} />
            <Button variant="secondary" onClick={exportCsv} disabled={!completed.length}>
              Export Attempts CSV
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-caption text-muted">
        Showing data for: <span className="text-ink font-medium">{dateRangeLabel}</span>
      </div>

      {loading ? (
        <Card className="p-6"><p className="text-body-m text-muted">Loading analytics…</p></Card>
      ) : error ? (
        <Card className="p-6"><p className="text-label-m text-danger">Could not load analytics</p><p className="mt-1 text-body-s text-muted">{error}</p></Card>
      ) : (
        <>
          <Tabs value={activeTab} onChange={(value: string) => setActiveTab(value as 'overview' | 'courses' | 'trainers' | 'trainees' | 'quizzes' | 'cohorts')} className="mb-4">
            <Tabs.List>
              <Tabs.Trigger value="overview">Overview</Tabs.Trigger>
              <Tabs.Trigger value="courses">Courses</Tabs.Trigger>
              <Tabs.Trigger value="trainers">Trainers</Tabs.Trigger>
              <Tabs.Trigger value="trainees">Trainees</Tabs.Trigger>
              <Tabs.Trigger value="quizzes">Quizzes</Tabs.Trigger>
              <Tabs.Trigger value="cohorts">Cohorts</Tabs.Trigger>
            </Tabs.List>
          </Tabs>

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <>
              <section className="grid grid-cols-2 gap-3 lg:grid-cols-6 lg:gap-4" aria-label="Portal metrics">
                <StatCard icon="users" label="Enrollments" value={String(enrollmentCount)} delta="New in period" deltaTone="neutral" />
                <StatCard icon="file" label="Completions" value={String(completed.length)} delta="Quiz attempts" deltaTone="neutral" />
                <StatCard icon="check" label="Pass rate" value={`${passRate}%`} delta="Of completed" deltaTone={passRate >= 70 ? 'success' : 'warning'} />
                <StatCard icon="award" label="Avg score" value={`${averageScore}%`} delta="Scored attempts" deltaTone="neutral" />
                <StatCard icon="clock" label="Avg time" value={`${avgDuration} min`} delta="Per attempt" deltaTone="neutral" />
                <StatCard icon="chart" label="Active courses" value={String(courseRows.filter((r) => r.attempts > 0).length)} delta="With activity" deltaTone="neutral" />
              </section>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card padding="none" className="p-5">
                  <PanelHeading title="Daily Enrollments" description="New learner enrollments over time." />
                  <TrendChart data={dailyEnrollments} color="#8f1623" yLabel="Enrollments" variant="bar" valueFormat="count" />
                </Card>
                <Card padding="none" className="p-5">
                  <PanelHeading title="Daily Completions" description="Quiz completions over time." />
                  <TrendChart data={dailyCompletions} color="#166534" yLabel="Completions" variant="bar" valueFormat="count" />
                </Card>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card padding="none" className="p-5">
                  <PanelHeading title="Daily Pass Rate" description="Pass percentage trend." />
                  <TrendChart data={dailyPassRate} color="#b45309" yLabel="Pass rate %" variant="line" valueFormat="percent" />
                </Card>
                <Card padding="none" className="p-5">
                  <PanelHeading title="Score Distribution" description="Completed attempts by score band." />
                  <div className="mt-5 flex flex-col gap-4">
                    {buckets.map((bucket) => (
                      <div key={bucket.label} className="flex items-center gap-3">
                        <span className="w-14 shrink-0 text-caption text-muted">{bucket.label}</span>
                        <span className="h-2.5 flex-1 overflow-hidden rounded-pill bg-subtle">
                          <span className="block h-full rounded-pill bg-accent" style={{ width: `${Math.round((bucket.count / bucketMax) * 100)}%` }} />
                        </span>
                        <span className="w-6 shrink-0 text-right text-label-s text-ink">{bucket.count}</span>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </>
          )}

          {/* COURSES TAB */}
          {activeTab === 'courses' && (
            <>
              <div className="flex justify-end mb-4">
                <Button variant="secondary" onClick={exportCourseCsv} disabled={courseRows.length === 0}>
                  Export Course CSV
                </Button>
              </div>
              <Card padding="none" className="p-5">
                <PanelHeading title="Course Performance" description="Completion and results for every course." />
                {courseRows.length === 0 ? (
                  <p className="py-8 text-center text-body-s text-muted">No course data for this period.</p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-line bg-subtle text-eyebrow text-muted uppercase">
                          <th className="px-3 py-2.5 font-normal">Course</th>
                          <th className="px-3 py-2.5 font-normal">Enrolled</th>
                          <th className="px-3 py-2.5 font-normal">Attempts</th>
                          <th className="px-3 py-2.5 font-normal">Avg Score</th>
                          <th className="px-3 py-2.5 font-normal">Pass Rate</th>
                          <th className="px-3 py-2.5 font-normal">Completion</th>
                        </tr>
                      </thead>
                      <tbody>
                        {courseRows.map((row) => (
                          <tr key={row.course.id} className="border-b border-line last:border-b-0 hover:bg-subtle">
                            <td className="px-3 py-3.5 text-label-s text-ink">{row.course.title}</td>
                            <td className="px-3 py-3.5 text-body-s text-muted">{row.enrolled}</td>
                            <td className="px-3 py-3.5 text-body-s text-muted">{row.attempts}</td>
                            <td className="px-3 py-3.5 text-body-s text-muted">{row.average === null ? '—' : `${row.average}%`}</td>
                            <td className="px-3 py-3.5">
                              {row.passRate === null ? (
                                <span className="text-caption text-muted">—</span>
                              ) : (
                                <Badge tone={row.passRate >= 70 ? 'success' : 'warning'}>{row.passRate}%</Badge>
                              )}
                            </td>
                            <td className="px-3 py-3.5">
                              <div className="flex items-center gap-2">
                                <span className="h-1.5 w-[84px] overflow-hidden rounded-pill bg-subtle">
                                  <span className="block h-full rounded-pill bg-accent" style={{ width: `${row.completion}%` }} />
                                </span>
                                <span className="text-caption text-muted">{row.completion}%</span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </>
          )}

          {/* TRAINERS TAB */}
          {activeTab === 'trainers' && (
            <Card padding="none" className="p-5">
              <PanelHeading title="Trainer Performance" description="Results by assigned trainer." />
              {trainerRows.length === 0 ? (
                <p className="py-8 text-center text-body-s text-muted">No trainer data for this period.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-line bg-subtle text-eyebrow text-muted uppercase">
                        <th className="px-3 py-2.5 font-normal">Trainer</th>
                        <th className="px-3 py-2.5 font-normal">Courses</th>
                        <th className="px-3 py-2.5 font-normal">Enrolled</th>
                        <th className="px-3 py-2.5 font-normal">Attempts</th>
                        <th className="px-3 py-2.5 font-normal">Avg Score</th>
                        <th className="px-3 py-2.5 font-normal">Pass Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trainerRows.map((row) => (
                        <tr key={row.trainer.id} className="border-b border-line last:border-b-0 hover:bg-subtle">
                          <td className="px-3 py-3.5">
                            <div className="font-medium">{row.trainer.full_name ?? row.trainer.email}</div>
                          </td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.courses}</td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.enrolled}</td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.attempts}</td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.average}%</td>
                          <td className="px-3 py-3.5">
                            <Badge tone={row.passRate >= 70 ? 'success' : 'warning'}>{row.passRate}%</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* TRAINEES TAB */}
          {activeTab === 'trainees' && (
            <Card padding="none" className="p-5">
              <PanelHeading title="Trainee Performance" description="Individual learner results." />
              {traineeRows.length === 0 ? (
                <p className="py-8 text-center text-body-s text-muted">No trainee data for this period.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-line bg-subtle text-eyebrow text-muted uppercase">
                        <th className="px-3 py-2.5 font-normal">Trainee</th>
                        <th className="px-3 py-2.5 font-normal">Enrolled</th>
                        <th className="px-3 py-2.5 font-normal">Attempts</th>
                        <th className="px-3 py-2.5 font-normal">Avg Score</th>
                        <th className="px-3 py-2.5 font-normal">Pass Rate</th>
                        <th className="px-3 py-2.5 font-normal">Modules Passed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {traineeRows.map((row) => (
                        <tr key={row.trainee.id} className="border-b border-line last:border-b-0 hover:bg-subtle">
                          <td className="px-3 py-3.5">
                            <div className="font-medium">{row.trainee.full_name ?? row.trainee.email}</div>
                          </td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.enrolled}</td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.attempts}</td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.average}%</td>
                          <td className="px-3 py-3.5">
                            <Badge tone={row.passRate >= 70 ? 'success' : 'warning'}>{row.passRate}%</Badge>
                          </td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.modulesPassed}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* QUIZZES TAB */}
          {activeTab === 'quizzes' && (
            <Card padding="none" className="p-5">
              <PanelHeading title="Quiz Analytics" description="Performance by assessment." />
              {quizRows.length === 0 ? (
                <p className="py-8 text-center text-body-s text-muted">No quiz data for this period.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-line bg-subtle text-eyebrow text-muted uppercase">
                        <th className="px-3 py-2.5 font-normal">Quiz</th>
                        <th className="px-3 py-2.5 font-normal">Course</th>
                        <th className="px-3 py-2.5 font-normal">Attempts</th>
                        <th className="px-3 py-2.5 font-normal">Passed</th>
                        <th className="px-3 py-2.5 font-normal">Pass Rate</th>
                        <th className="px-3 py-2.5 font-normal">Avg Score</th>
                        <th className="px-3 py-2.5 font-normal">Avg Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {quizRows.map((row) => (
                        <tr key={row.quiz.id} className="border-b border-line last:border-b-0 hover:bg-subtle">
                          <td className="px-3 py-3.5 text-label-s text-ink">{row.quiz.title}</td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.courseTitle}</td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.attempts}</td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.passed}</td>
                          <td className="px-3 py-3.5">
                            <Badge tone={row.passRate >= 70 ? 'success' : 'warning'}>{row.passRate}%</Badge>
                          </td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.average}%</td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.avgDuration} min</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* COHORTS TAB */}
          {activeTab === 'cohorts' && (
            <Card padding="none" className="p-5">
              <PanelHeading title="Cohort Analytics" description="Group-based learning outcomes." />
              {cohortRows.length === 0 ? (
                <p className="py-8 text-center text-body-s text-muted">No cohort data for this period.</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-line bg-subtle text-eyebrow text-muted uppercase">
                        <th className="px-3 py-2.5 font-normal">Cohort</th>
                        <th className="px-3 py-2.5 font-normal">Course</th>
                        <th className="px-3 py-2.5 font-normal">Members</th>
                        <th className="px-3 py-2.5 font-normal">Attempts</th>
                        <th className="px-3 py-2.5 font-normal">Avg Score</th>
                        <th className="px-3 py-2.5 font-normal">Pass Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cohortRows.map((row) => (
                        <tr key={row.cohort.id} className="border-b border-line last:border-b-0 hover:bg-subtle">
                          <td className="px-3 py-3.5">
                            <div className="font-medium">{row.cohort.title}</div>
                            <div className="text-caption text-muted">
                              {row.cohort.start_date && row.cohort.end_date
                                ? `${formatDateDisplay(row.cohort.start_date)} – ${formatDateDisplay(row.cohort.end_date)}`
                                : 'No dates set'}
                            </div>
                          </td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.courseTitle}</td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.members}</td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.attempts}</td>
                          <td className="px-3 py-3.5 text-body-s text-muted">{row.average}%</td>
                          <td className="px-3 py-3.5">
                            <Badge tone={row.passRate >= 70 ? 'success' : 'warning'}>{row.passRate}%</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
