import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  ProgressBar,
  StatCard,
} from '../../components/ui';
import type { BadgeTone, IconName } from '../../components/ui';
import {
  DashboardHeading,
  DashboardSectionHead,
  IconChip,
  MobileKpi,
  PanelHeading,
  TextLink,
} from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';
import { displayName, firstName, initialsFor } from '../../lib/identity';
import { useProfile } from '../../lib/profileContext';
import { useEffect, useState } from 'react';

type Course = {
  id: string;
  title: string;
  description: string | null;
  trainer_id: string | null;
};

type Module = {
  id: string;
  course_id: string;
  title: string;
  position: number;
  due_date: string | null;
};

type Enrollment = {
  user_id: string;
  course_id: string;
};

type Quiz = {
  id: string;
  course_id: string;
  module_id: string | null;
  title: string;
  quiz_type: 'module' | 'final';
};

type Attempt = {
  id: string;
  quiz_id: string;
  user_id: string;
  score: number | null;
  passed: boolean | null;
  completed_at: string | null;
};

type ModuleProgress = {
  id: string;
  user_id: string;
  module_id: string;
  passed: boolean;
  best_score: number | null;
  attempts: number;
};

type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string;
};

type DashboardCourse = {
  course: Course;
  modules: Module[];
  enrolled: number;
  avgCompletion: number;
  nextDue: {
    id: string;
    title: string;
    due: string | null;
    overdue: boolean;
  } | null;
};

type ReviewItem = {
  id: string;
  traineeName: string;
  traineeInitials: string;
  assessment: string;
  submitted: string;
  score: string;
  status: string;
  tone: BadgeTone;
};

type UpcomingItem = {
  id: string;
  day: string;
  title: string;
  meta: string;
  badge: string;
  tone: BadgeTone;
};

function formatDate(dateStr: string | null) {
  if (!dateStr) return null;
  return new Date(dateStr).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function isOverdue(dateStr: string | null) {
  if (!dateStr) return false;
  return new Date(dateStr) < new Date();
}

function ReviewAvatar({ initials: inits }: { initials: string }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-brand-soft text-eyebrow text-accent">
      {inits}
    </span>
  );
}

export function TrainerDashboard() {
  const profile = useProfile();
  const greetingName = firstName(profile?.fullName, 'Trainer');
  const [courses, setCourses] = useState<DashboardCourse[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [upcoming, setUpcoming] = useState<UpcomingItem[]>([]);
  const [metrics, setMetrics] = useState<{
    activeTrainees: number;
    avgCompletion: number;
    completedAssessments: number;
    courseCount: number;
  }>({
    activeTrainees: 0,
    avgCompletion: 0,
    completedAssessments: 0,
    courseCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [courseRes, moduleRes, enrollmentRes, quizRes, attemptRes, progressRes, profileRes] = await Promise.all([
        supabase.from('courses').select('id,title,description,trainer_id').order('created_at', { ascending: true }),
        supabase.from('modules').select('id,course_id,title,position,due_date').order('position', { ascending: true }),
        supabase.from('enrollments').select('user_id,course_id'),
        supabase.from('quizzes').select('id,course_id,module_id,title,quiz_type'),
        supabase.from('quiz_attempts').select('id,quiz_id,user_id,score,passed,completed_at').order('completed_at', { ascending: false }),
        supabase.from('module_progress').select('*'),
        supabase.from('profiles').select('id,full_name,email,role'),
      ]);

      if (cancelled) return;

      const firstError = courseRes.error ?? moduleRes.error ?? enrollmentRes.error ?? quizRes.error ?? attemptRes.error ?? progressRes.error ?? profileRes.error;
      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      const allCourses = courseRes.data as Course[];
      const modules = moduleRes.data as Module[];
      const enrollments = enrollmentRes.data as Enrollment[];
      const quizzes = quizRes.data as Quiz[];
      const attempts = attemptRes.data as Attempt[];
      const moduleProgress = progressRes.data as ModuleProgress[];
      const profiles = profileRes.data as Profile[];

      // Filter courses where this trainer is assigned (or all if admin)
      const trainerCourses = allCourses.filter((c) => c.trainer_id === null || c.trainer_id === ''); // For now show all

      // Build dashboard courses
      const dashCourses: DashboardCourse[] = trainerCourses.map((course) => {
        const courseModules = modules.filter((m) => m.course_id === course.id);
        const courseEnrollments = enrollments.filter((e) => e.course_id === course.id);
        const enrolled = courseEnrollments.length;

        // Average module completion across enrolled trainees
        let totalCompletion = 0;
        for (const e of courseEnrollments) {
          const userModules = courseModules.map((m) => {
            const prog = moduleProgress.find((p) => p.module_id === m.id && p.user_id === e.user_id);
            return prog?.passed ? 1 : 0;
          });
          const passed = userModules.reduce((a: number, b: number) => a + b, 0);
          totalCompletion += courseModules.length > 0 ? (passed / courseModules.length) * 100 : 0;
        }
        const avgCompletion = enrolled > 0 ? Math.round(totalCompletion / enrolled) : 0;

        // Next due date
        const upcomingModule = courseModules.find((m) => !isOverdue(m.due_date) && m.due_date);
        const overdueModule = courseModules.find((m) => isOverdue(m.due_date));
        let nextDue = null;
        if (upcomingModule) {
          const quiz = quizzes.find((q) => q.module_id === upcomingModule.id && q.quiz_type === 'module');
          nextDue = {
            id: upcomingModule.id,
            title: quiz?.title ?? upcomingModule.title,
            due: formatDate(upcomingModule.due_date),
            overdue: false,
          };
        } else if (overdueModule) {
          const quiz = quizzes.find((q) => q.module_id === overdueModule.id && q.quiz_type === 'module');
          nextDue = {
            id: overdueModule.id,
            title: quiz?.title ?? overdueModule.title,
            due: formatDate(overdueModule.due_date),
            overdue: true,
          };
        }

        return { course, modules: courseModules, enrolled, avgCompletion, nextDue };
      });

      // Metrics
      const allEnrolledIds = new Set(enrollments.map((e) => e.user_id));
      const activeTrainees = allEnrolledIds.size;
      const avgCompletionAll = dashCourses.length > 0
        ? Math.round(dashCourses.reduce((s, c) => s + c.avgCompletion, 0) / dashCourses.length)
        : 0;

      // Quizzes are auto-scored, so this card reports real completed
      // submissions rather than a manual review queue that never fills.
      const completedAssessments = attempts.filter((a) => a.completed_at).length;

      const completedAttempts = attempts.filter((a) => a.completed_at).slice(0, 5);
      const reviewItems: ReviewItem[] = [];
      for (const a of completedAttempts) {
        const quiz = quizzes.find((q) => q.id === a.quiz_id);
        const trainee = profiles.find((p) => p.id === a.user_id);
        if (quiz && trainee) {
          const traineeName = displayName(
            trainee.full_name,
            trainee.email,
            `Trainee ${a.user_id.slice(0, 8)}`,
          );
          reviewItems.push({
            id: a.id,
            traineeName,
            traineeInitials: initialsFor(traineeName, a.user_id),
            assessment: quiz.title,
            submitted: formatDate(a.completed_at) ?? '—',
            score: a.score === null ? '—' : `${a.score}%`,
            status: a.passed ? 'Passed' : a.score === null ? 'Needs review' : 'Retake',
            tone: a.passed ? 'success' : a.score === null ? 'warning' : 'danger',
          });
        }
      }

      // Upcoming (next due dates across courses)
      const upcomingItems: UpcomingItem[] = dashCourses
        .map((c) => c.nextDue)
        .filter((d): d is NonNullable<typeof d> => d !== null)
        .slice(0, 3)
        .map((d) => ({
          id: d.id,
          day: d.due?.slice(0, 2) ?? '—',
          title: d.title,
          meta: d.due ? `${d.due} ${d.overdue ? '(overdue)' : ''}` : 'No due date',
          badge: d.overdue ? 'Overdue' : 'Due soon',
          tone: d.overdue ? 'danger' : 'warning',
        }));

      setCourses(dashCourses);
      setReviews(reviewItems);
      setUpcoming(upcomingItems);
      setMetrics({
        activeTrainees,
        avgCompletion: avgCompletionAll,
        completedAssessments,
        courseCount: dashCourses.length,
      });
      setLoading(false);
    }

    void load();
    return () => { cancelled = true; };
  }, []);

  const desktopMetrics = [
    { icon: 'users' as IconName, label: 'Active trainees', value: String(metrics.activeTrainees), delta: '', period: 'enrolled', mobileMeta: `${metrics.activeTrainees} enrolled` },
    { icon: 'chart' as IconName, label: 'Avg completion', value: `${metrics.avgCompletion}%`, delta: '', period: 'across courses', mobileMeta: `${metrics.avgCompletion}% avg` },
    { icon: 'file' as IconName, label: 'Assessments taken', value: String(metrics.completedAssessments), delta: '', period: 'completed', mobileMeta: 'completed' },
    { icon: 'book' as IconName, label: 'Courses', value: String(metrics.courseCount), delta: '', period: 'assigned', mobileMeta: `${metrics.courseCount} courses` },
  ];

  if (loading) {
    return (
      <div className="flex flex-col gap-3 lg:gap-4">
        <DashboardHeading eyebrow="Trainer workspace" title={`Good morning, ${greetingName}`} mobileTitle="Dashboard" description="Loading…" mobileDescription="Loading…" />
        <Card className="p-6"><p className="text-body-m text-muted">Loading dashboard…</p></Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col gap-3 lg:gap-4">
        <DashboardHeading eyebrow="Trainer workspace" title={`Good morning, ${greetingName}`} mobileTitle="Dashboard" description="Error loading dashboard" mobileDescription="Error" />
        <Card className="p-6"><p className="text-label-m text-danger">Could not load dashboard</p><p className="mt-1 text-body-s text-muted">{error}</p></Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 lg:gap-4">
      <DashboardHeading
        eyebrow="Trainer workspace"
        title={`Good morning, ${greetingName}`}
        description={`${metrics.completedAssessments} assessment${metrics.completedAssessments === 1 ? '' : 's'} completed across ${metrics.courseCount} course${metrics.courseCount === 1 ? '' : 's'}.`}
        mobileDescription={`${metrics.completedAssessments} completed`}
        actions={
          <>
            <Link to="/trainer/submissions"><Button variant="secondary">Review submissions</Button></Link>
            <Link to="/trainer/assignments/create"><Button variant="secondary">Create assignment</Button></Link>
            <Link to="/trainer/assessments/create"><Button>Create quiz</Button></Link>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:hidden" aria-label="Teaching metrics">
        {desktopMetrics.slice(0, 2).map((metric) => (
          <MobileKpi key={metric.label} label={metric.label} value={metric.value} meta={metric.mobileMeta} />
        ))}
      </section>

      <section className="hidden gap-4 lg:grid lg:grid-cols-2 xl:grid-cols-4" aria-label="Teaching metrics">
        {desktopMetrics.map((metric) => (
          <StatCard key={metric.label} icon={metric.icon} label={metric.label} value={metric.value} delta={metric.delta} period={metric.period} />
        ))}
      </section>

      <section className="flex flex-col gap-3 lg:hidden">
        <DashboardSectionHead title="Recent quiz results" action={<TextLink to="/trainer/submissions">Grading queue</TextLink>} />
        <div className="flex flex-col gap-2.5">
          {reviews.slice(0, 3).map((review) => (
            <div key={review.id} className="flex min-h-[59px] items-center gap-2.5 rounded-lg border border-line bg-surface p-3">
              <ReviewAvatar initials={review.traineeInitials} />
              <div className="flex min-w-0 flex-1 flex-col gap-px">
                <p className="truncate text-label-s text-ink">{review.traineeName}</p>
                <p className="truncate text-caption text-muted">{review.assessment}</p>
              </div>
              <Badge tone={review.tone}>{review.status}</Badge>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3 lg:hidden">
        <DashboardSectionHead title="Next up" />
        <div className="flex min-h-[66px] items-center gap-2.5 rounded-lg border border-line bg-surface p-3">
          {upcoming[0] ? (
            <>
              <span className="flex size-[46px] shrink-0 flex-col items-center justify-center rounded-sm bg-brand-soft text-accent">
                <span className="text-label-m leading-5">{upcoming[0].day}</span>
                <span className="text-eyebrow text-faint uppercase">Dec</span>
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-px">
                <p className="truncate text-label-s text-ink">{upcoming[0].title}</p>
                <p className="truncate text-caption text-muted">{upcoming[0].meta}</p>
              </div>
              <Badge tone={upcoming[0].tone}>{upcoming[0].badge}</Badge>
            </>
          ) : (
            <p className="text-caption text-muted">No upcoming deadlines</p>
          )}
        </div>
      </section>

      <div className="hidden gap-5 lg:grid xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card padding="none" className="flex flex-col gap-3 rounded-xl p-5">
          <PanelHeading title="Your courses" description={`${metrics.courseCount} active course${metrics.courseCount === 1 ? '' : 's'}`} action={<TextLink to="/trainer/courses">Manage</TextLink>} />
          {courses.length > 0 ? (
            <>
              {courses.map((dc) => (
                <div key={dc.course.id} className="flex items-center gap-3 py-3.5">
                  <IconChip icon="book" size={40} iconSize={20} />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <p className="truncate text-label-m text-ink">{dc.course.title}</p>
                    <p className="text-caption text-muted">{dc.enrolled} trainee{dc.enrolled === 1 ? '' : 's'} · {dc.avgCompletion}% avg completion</p>
                  </div>
                  <div className="w-[150px] shrink-0">
                    <ProgressBar value={dc.avgCompletion} label={`${dc.course.title} completion`} />
                    <p className="mt-1.5 text-caption text-muted">{dc.avgCompletion}% complete</p>
                  </div>
                  <TextLink to="/trainer/courses" icon="chevronRight" className="w-[65px] justify-end">Manage</TextLink>
                </div>
              ))}
              <div className="flex-1" />
              <p className="text-caption text-faint">Average completion {metrics.avgCompletion}% · {metrics.activeTrainees} active trainees</p>
            </>
          ) : (
            <p className="text-body-s text-muted">No courses assigned</p>
          )}
        </Card>

        <Card padding="none" className="flex flex-col gap-3 rounded-xl p-5">
          <PanelHeading title="Upcoming assessments" description="Next 10 days" />
          <div className="flex flex-col gap-3">
            {upcoming.length > 0 ? (
              upcoming.map((item) => (
                <div key={item.id} className="flex min-h-[58px] items-center gap-3 py-1.5">
                  <span className="flex size-[46px] shrink-0 flex-col items-center justify-center rounded-sm bg-brand-soft text-accent">
                    <span className="text-label-m leading-5">{item.day}</span>
                    <span className="text-eyebrow text-faint uppercase">Dec</span>
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <p className="text-label-s text-ink">{item.title}</p>
                    <p className="text-caption text-muted">{item.meta}</p>
                  </div>
                  <Badge tone={item.tone}>{item.badge}</Badge>
                </div>
              ))
            ) : (
              <p className="text-caption text-muted">No upcoming assessments</p>
            )}
          </div>
        </Card>
      </div>

      <Card padding="none" className="hidden flex-col gap-3 rounded-xl p-5 lg:flex">
        <PanelHeading title="Recent quiz results" description="Latest completed quizzes" action={<TextLink to="/trainer/assessments">View all</TextLink>} />
        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr className="bg-subtle">
              <th className="w-[30%] rounded-l-sm px-3 py-2 text-left text-eyebrow text-muted uppercase">Trainee</th>
              <th className="w-[26%] px-3 py-2 text-left text-eyebrow text-muted uppercase">Assessment</th>
              <th className="w-[17%] px-3 py-2 text-left text-eyebrow text-muted uppercase">Submitted</th>
              <th className="w-[10%] px-3 py-2 text-left text-eyebrow text-muted uppercase">Score</th>
              <th className="w-[17%] rounded-r-sm px-3 py-2 text-left text-eyebrow text-muted uppercase">Status</th>
            </tr>
          </thead>
          <tbody>
            {reviews.length > 0 ? (
              reviews.map((review) => (
                <tr key={review.id} className="border-t border-line">
                  <td className="px-3 py-2 align-middle">
                    <div className="flex items-center gap-2.5">
                      <ReviewAvatar initials={review.traineeInitials} />
                      <div className="min-w-0">
                        <p className="truncate text-label-s text-ink">{review.traineeName}</p>
                        <p className="text-caption text-muted">Trainee</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2 align-middle text-body-s text-muted">{review.assessment}</td>
                  <td className="px-3 py-2 align-middle text-body-s text-muted">{review.submitted}</td>
                  <td className="px-3 py-2 align-middle text-label-s text-ink">{review.score}</td>
                  <td className="px-3 py-2 align-middle"><Badge tone={review.tone}>{review.status}</Badge></td>
                </tr>
              ))
            ) : (
              <tr><td colSpan={5} className="px-3 py-8 text-center text-caption text-muted">No completed assessments yet</td></tr>
            )}
          </tbody>
        </table>
      </Card>

      <div className="hidden h-[11px] lg:block" aria-hidden="true" />
      <p className="hidden text-caption text-faint lg:block">Last updated {new Date().toLocaleDateString('en-GB')} · {metrics.activeTrainees} active trainees across {metrics.courseCount} courses</p>
    </div>
  );
}