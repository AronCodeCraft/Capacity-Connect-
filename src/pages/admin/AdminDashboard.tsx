import { Link } from 'react-router-dom';
import { Badge, Button, Card, Icon, StatCard } from '../../components/ui';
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
import { firstName } from '../../lib/identity';
import { useProfile } from '../../lib/profileContext';
import { useEffect, useState } from 'react';

type Course = {
  id: string;
  title: string;
  description: string | null;
  trainer_id: string | null;
  created_at: string;
};

type Module = { id: string; course_id: string };
type ModuleProgress = { user_id: string; module_id: string; passed: boolean };
type Enrollment = { user_id: string; course_id: string };
type Profile = { id: string; full_name: string | null; role: string; created_at: string };
type Attempt = { id: string; quiz_id: string; user_id: string; score: number | null; passed: boolean | null; completed_at: string | null };
type Quiz = { id: string; course_id: string; module_id: string | null; quiz_type: 'module' | 'final' };

type DashboardCourse = {
  course: Course;
  trainer: string;
  modules: number;
  trainees: number;
  completion: number;
  status: string;
  statusTone: BadgeTone;
  mobileMeta: string;
};

type ActivityItem = {
  id: string;
  icon: IconName;
  body: string;
  time: string;
};

export function AdminDashboard() {
  const profile = useProfile();
  const greetingName = firstName(profile?.fullName, 'Administrator');
  const [courses, setCourses] = useState<DashboardCourse[]>([]);
  const [metrics, setMetrics] = useState({
    totalUsers: 0,
    activeCourses: 0,
    trainerCount: 0,
    completionRate: 0,
  });
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [courseRes, enrollmentRes, profileRes, attemptRes, moduleRes, quizRes, progressRes] = await Promise.all([
        supabase.from('courses').select('id,title,description,trainer_id,created_at').order('created_at', { ascending: true }),
        supabase.from('enrollments').select('user_id,course_id'),
        supabase.from('profiles').select('id,full_name,role'),
        supabase.from('quiz_attempts').select('id,quiz_id,user_id,score,passed,completed_at').order('completed_at', { ascending: false }),
        supabase.from('modules').select('id,course_id'),
        supabase.from('quizzes').select('id,course_id'),
        supabase.from('module_progress').select('user_id,module_id,passed'),
      ]);

      if (cancelled) return;

      const firstError = courseRes.error ?? enrollmentRes.error ?? profileRes.error ?? attemptRes.error ?? moduleRes.error ?? quizRes.error ?? progressRes.error;
      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      const allCourses = courseRes.data as Course[];
      const enrollments = enrollmentRes.data as Enrollment[];
      const profiles = profileRes.data as Profile[];
      const attempts = attemptRes.data as Attempt[];
      const modules = moduleRes.data as Module[];
      const quizzes = quizRes.data as Quiz[];
      const progress = progressRes.data as ModuleProgress[];

      // Metrics
      const totalUsers = profiles.length;
      const activeCourses = allCourses.length;
      const trainerCount = profiles.filter((p) => p.role === 'trainer').length;

      // Average completion rate across all courses
      let totalCompletion = 0;
      for (const c of allCourses) {
        const courseEnrollments = enrollments.filter((e) => e.course_id === c.id);
        if (courseEnrollments.length === 0) continue;
        const courseModules = modules.filter((m) => m.course_id === c.id);
        if (courseModules.length === 0) continue;
        let courseCompletion = 0;
        for (const e of courseEnrollments) {
          const passed = courseModules.filter((m) =>
            progress.some(
              (p) =>
                p.user_id === e.user_id &&
                p.module_id === m.id &&
                p.passed,
            ),
          ).length;
          courseCompletion += (passed / courseModules.length) * 100;
        }
        totalCompletion += courseCompletion / courseEnrollments.length;
      }
      const completionRate = allCourses.length > 0 ? Math.round(totalCompletion / allCourses.length) : 0;

      // Dashboard courses
      const dashCourses: DashboardCourse[] = allCourses.map((course) => {
        const courseModules = modules.filter((m) => m.course_id === course.id);
        const courseEnrollments = enrollments.filter((e) => e.course_id === course.id);
        const trainer = profiles.find((p) => p.id === course.trainer_id);
        const trainerName = trainer?.full_name?.trim() ?? 'Unassigned';

        // Completion for this course
        let courseCompletion = 0;
        if (courseModules.length > 0 && courseEnrollments.length > 0) {
          let sum = 0;
          for (const e of courseEnrollments) {
            const passed = courseModules.filter((m) =>
              progress.some(
                (p) =>
                  p.user_id === e.user_id &&
                  p.module_id === m.id &&
                  p.passed,
              ),
            ).length;
            sum += (passed / courseModules.length) * 100;
          }
          courseCompletion = Math.round(sum / courseEnrollments.length);
        }

        return {
          course,
          trainer: trainerName,
          modules: courseModules.length,
          trainees: courseEnrollments.length,
          completion: courseCompletion,
          status: courseEnrollments.length > 0 ? 'Active' : 'Draft',
          statusTone: courseEnrollments.length > 0 ? 'success' : 'neutral',
          mobileMeta: `${courseEnrollments.length} trainees · ${courseCompletion}%`,
        };
      });

      // Activity (last 5 events)
      const activityItems: ActivityItem[] = [];
      // Recent completions
      const recentAttempts = attempts.filter((a) => a.completed_at && a.passed).slice(0, 3);
      for (const a of recentAttempts) {
        const profile = profiles.find((p) => p.id === a.user_id);
        const quiz = quizzes.find((q) => q.id === a.quiz_id);
        const course = allCourses.find((c) => c.id === quiz?.course_id);
        if (profile && course) {
          activityItems.push({
            id: `attempt-${a.id}`,
            icon: 'check',
            body: `${profile.full_name?.trim() ?? 'Trainee'} completed ${course.title}`,
            time: formatRelativeTime(a.completed_at!),
          });
        }
      }
      // New users
      const newUsers = profiles.slice().sort((a, b) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime()).slice(0, 2);
      for (const u of newUsers) {
        activityItems.push({
          id: `user-${u.id}`,
          icon: 'users',
          body: `${u.full_name?.trim() ?? 'New user'} joined`,
          time: formatRelativeTime(u.created_at),
        });
      }
      // New courses
      const newCourses = allCourses.slice().sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 1);
      for (const c of newCourses) {
        activityItems.push({
          id: `course-${c.id}`,
          icon: 'book',
          body: `New course: ${c.title}`,
          time: formatRelativeTime(c.created_at),
        });
      }

      setCourses(dashCourses);
      setMetrics({ totalUsers, activeCourses, trainerCount, completionRate });
      setActivity(activityItems.slice(0, 4));
      setLoading(false);
    }

    void load();
    return () => { cancelled = true; };
  }, []);

  function formatRelativeTime(dateStr: string) {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);
    if (diffHours < 1) return 'Just now';
    if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
    if (diffDays < 7) return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }

  const metricsData = [
    { icon: 'users' as IconName, label: 'Total users', value: String(metrics.totalUsers), delta: '', period: 'in portal', mobileMeta: `${metrics.totalUsers} users` },
    { icon: 'book' as IconName, label: 'Active courses', value: String(metrics.activeCourses), delta: '', period: 'published', mobileMeta: `${metrics.activeCourses} courses` },
    { icon: 'user' as IconName, label: 'Trainers', value: String(metrics.trainerCount), delta: '', period: 'onboarded', mobileMeta: `${metrics.trainerCount} trainers` },
    { icon: 'chart' as IconName, label: 'Completion rate', mobileLabel: 'Completion', value: `${metrics.completionRate}%`, delta: '', period: 'average', mobileMeta: `${metrics.completionRate}% avg` },
  ];

  const quickActions = [
    { icon: 'users' as IconName, title: 'Manage users', description: 'Add trainers and trainees, assign courses and roles.', to: '/admin/users' },
    { icon: 'book' as IconName, title: 'Manage courses', description: 'Create courses, modules and learning materials.', to: '/admin/courses' },
    { icon: 'download' as IconName, title: 'Export reports', description: 'Download completion and assessment data as CSV.', to: '/admin/reports' },
  ];

  if (loading) {
    return (
      <div className="flex flex-col gap-3.5 lg:gap-5">
        <DashboardHeading eyebrow="Admin workspace" title={`Good morning, ${greetingName}`} mobileTitle="Dashboard" description="Loading…" mobileDescription="Loading…" />
        <Card className="p-6"><p className="text-body-m text-muted">Loading dashboard…</p></Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col gap-3.5 lg:gap-5">
        <DashboardHeading eyebrow="Admin workspace" title={`Good morning, ${greetingName}`} mobileTitle="Dashboard" description="Error loading dashboard" mobileDescription="Error" />
        <Card className="p-6"><p className="text-label-m text-danger">Could not load dashboard</p><p className="mt-1 text-body-s text-muted">{error}</p></Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5 lg:gap-5">
      <DashboardHeading
        eyebrow="Admin workspace"
        title={`Good morning, ${greetingName}`}
        description="Here is what is happening across the portal today."
        mobileDescription={`${metrics.totalUsers} users · ${metrics.activeCourses} courses`}
        actions={
          <>
            <Button variant="secondary">Export report</Button>
            <Button onClick={() => { /* create user */ }}>Add user</Button>
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:hidden" aria-label="Portal metrics">
        {metricsData.map((metric) => (
          <MobileKpi key={metric.label} label={metric.mobileLabel ?? metric.label} value={metric.value} meta={metric.mobileMeta} />
        ))}
      </section>

      <section className="hidden gap-4 lg:grid lg:grid-cols-2 xl:grid-cols-4" aria-label="Portal metrics">
        {metricsData.map((metric) => (
          <StatCard key={metric.label} icon={metric.icon} label={metric.label} value={metric.value} delta={metric.delta} period={metric.period} />
        ))}
      </section>

      <section className="flex flex-col gap-3.5 lg:hidden">
        <DashboardSectionHead title="Course performance" action={<TextLink to="/admin/courses">View all</TextLink>} />
        <div className="flex flex-col gap-2.5">
          {courses.map((course) => (
            <div key={course.course.id} className="flex min-h-[60px] items-center gap-2.5 rounded-lg border border-line bg-surface p-3">
              <IconChip icon="book" size={34} iconSize={17} />
              <div className="flex min-w-0 flex-1 flex-col gap-px">
                <p className="truncate text-label-s text-ink">{course.course.title}</p>
                <p className="truncate text-caption text-muted">{course.mobileMeta}</p>
              </div>
              <Badge tone={course.statusTone}>{course.status}</Badge>
            </div>
          ))}
        </div>
      </section>

      <div className="hidden gap-5 lg:grid xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card padding="none" className="flex flex-col gap-4 rounded-xl p-6">
          <PanelHeading title="Course performance" description="Completion across all active courses" action={<TextLink to="/admin/courses">View all</TextLink>} />
          <table className="w-full table-fixed border-collapse">
            <thead>
              <tr className="bg-subtle">
                <th className="w-[37%] rounded-l-sm px-3 py-2.5 text-left text-eyebrow text-muted uppercase">Course</th>
                <th className="w-[14%] px-3 py-2.5 text-left text-eyebrow text-muted uppercase">Trainees</th>
                <th className="w-[30%] px-3 py-2.5 text-left text-eyebrow text-muted uppercase">Completion</th>
                <th className="w-[19%] rounded-r-sm px-3 py-2.5 text-left text-eyebrow text-muted uppercase">Status</th>
              </tr>
            </thead>
            <tbody>
              {courses.length > 0 ? (
                courses.map((course) => (
                  <tr key={course.course.id} className="border-t border-line">
                    <td className="px-3 py-[14px] align-middle">
                      <p className="text-label-m text-ink">{course.course.title}</p>
                      <p className="mt-px text-caption text-muted">{course.trainer} · {course.modules} modules</p>
                    </td>
                    <td className="px-3 py-[14px] align-middle text-body-s text-ink">{course.trainees}</td>
                    <td className="px-3 py-[14px] align-middle">
                      <div className="flex items-center gap-2">
                        <span className="h-1.5 w-[104px] max-w-full overflow-hidden rounded-pill bg-subtle" role="progressbar" aria-label={`${course.course.title} completion`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={course.completion}>
                          <span className="block h-full rounded-pill bg-accent" style={{ width: `${course.completion}%` }} />
                        </span>
                        <span className="text-label-s text-muted">{course.completion}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-[14px] align-middle"><Badge tone={course.statusTone}>{course.status}</Badge></td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={4} className="px-3 py-8 text-center text-caption text-muted">No courses yet</td></tr>
              )}
            </tbody>
          </table>
        </Card>

        <Card padding="none" className="flex flex-col gap-3.5 rounded-xl p-6">
          <PanelHeading title="Recent activity" description="Last 7 days" />
          <ul className="flex flex-col gap-3.5">
            {activity.length > 0 ? (
              activity.map((item) => (
                <li key={item.id} className="flex gap-3">
                  <IconChip icon={item.icon} size={32} iconSize={16} />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="text-body-s text-ink">{item.body}</p>
                    <p className="text-caption text-faint">{item.time}</p>
                  </div>
                </li>
              ))
            ) : (
              <li className="text-caption text-muted">No recent activity</li>
            )}
          </ul>
        </Card>
      </div>

      <section className="flex flex-col gap-3.5 lg:hidden">
        <DashboardSectionHead title="Quick actions" />
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" className="h-10 flex-1">Add user</Button>
          <Button size="sm" variant="secondary" className="h-10 flex-1">New course</Button>
          <Button size="sm" variant="secondary" className="h-10 flex-1">Export</Button>
        </div>
      </section>

      <section className="hidden flex-col gap-5 lg:flex">
        <h3 className="text-h3 text-ink">Quick actions</h3>
        <div className="grid gap-4 md:grid-cols-3">
          {quickActions.map((action) => (
            <Link key={action.title} to={action.to} className="flex min-h-[92px] items-center gap-3.5 rounded-lg border border-line bg-surface p-[18px] transition-colors hover:bg-subtle">
              <IconChip icon={action.icon} size={36} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-label-m text-ink">{action.title}</span>
                <span className="text-caption text-muted">{action.description}</span>
              </span>
              <Icon name="chevronRight" size={16} className="shrink-0 text-faint" />
            </Link>
          ))}
        </div>
      </section>

      <div className="hidden h-[86px] lg:block" aria-hidden="true" />
      <p className="hidden text-caption text-faint lg:block">Last updated {new Date().toLocaleDateString('en-GB')} · Data refreshes every 15 minutes</p>
    </div>
  );
}