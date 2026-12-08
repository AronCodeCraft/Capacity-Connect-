import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Icon, ProgressBar } from '../../components/ui';
import type { BadgeTone } from '../../components/ui';
import {
  DashboardHeading,
  DashboardSectionHead,
  IconChip,
  PanelHeading,
  TextLink,
} from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';
import { firstName } from '../../lib/identity';
import { useProfile } from '../../lib/profileContext';

const FEEDBACK_FORM_URL = import.meta.env.VITE_FEEDBACK_FORM_URL as
  | string
  | undefined;

type Course = {
  id: string;
  title: string;
  description: string | null;
};

type Module = {
  id: string;
  course_id: string;
  title: string;
  position: number;
  due_date: string | null;
};

type Quiz = {
  id: string;
  course_id: string;
  module_id: string | null;
  title: string;
  quiz_type: 'module' | 'final';
  passing_score: number | null;
};

type Enrollment = {
  id: string;
  course_id: string;
  enrolled_at: string;
};

type ModuleProgress = {
  id: string;
  user_id: string;
  module_id: string;
  passed: boolean;
  best_score: number | null;
  attempts: number;
};

type Attempt = {
  id: string;
  quiz_id: string;
  user_id: string;
  score: number | null;
  passed: boolean | null;
  completed_at: string | null;
};

type DashboardCourse = {
  course: Course;
  enrollment: Enrollment;
  modules: Module[];
  moduleProgress: ModuleProgress[];
  nextModule: Module | undefined;
  completedModules: number;
  totalModules: number;
  completion: number;
  upcomingQuiz: { title: string; due: string | null; overdue: boolean } | null;
};

type RecentResult = {
  id: string;
  course: string;
  assessment: string;
  score: number | null;
  status: string;
  tone: BadgeTone;
  date: string;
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

export function TraineeDashboard() {
  const navigate = useNavigate();
  const profile = useProfile();
  const greetingName = firstName(profile?.fullName, 'Learner');
  const [dashboardCourses, setDashboardCourses] = useState<DashboardCourse[]>([]);
  const [recentResults, setRecentResults] = useState<RecentResult[]>([]);
  const [weekActivity, setWeekActivity] = useState<boolean[]>([]);
  const [streak, setStreak] = useState(0);
  const [overallCompletion, setOverallCompletion] = useState(0);
  const [finalPassed, setFinalPassed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [enrollmentRes, courseRes, moduleRes, quizRes, progressRes, attemptRes] = await Promise.all([
        supabase.from('enrollments').select('id,course_id,enrolled_at'),
        supabase.from('courses').select('id,title,description'),
        supabase.from('modules').select('id,course_id,title,position,due_date').order('position', { ascending: true }),
        supabase.from('quizzes').select('id,course_id,module_id,title,quiz_type,passing_score'),
        supabase.from('module_progress').select('*'),
        supabase.from('quiz_attempts').select('id,quiz_id,user_id,score,passed,completed_at').order('completed_at', { ascending: false }),
      ]);

      if (cancelled) return;

      const firstError = enrollmentRes.error ?? courseRes.error ?? moduleRes.error ?? quizRes.error ?? progressRes.error ?? attemptRes.error;
      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      const enrollments = enrollmentRes.data as Enrollment[];
      const courses = courseRes.data as Course[];
      const modules = moduleRes.data as Module[];
      const quizzes = quizRes.data as Quiz[];
      const moduleProgress = progressRes.data as ModuleProgress[];
      const attempts = attemptRes.data as Attempt[];

      const finalQuizIds = new Set(
        quizzes.filter((quiz) => quiz.quiz_type === 'final').map((quiz) => quiz.id),
      );
      const hasFinalPass = attempts.some((attempt) => {
        if (!finalQuizIds.has(attempt.quiz_id)) return false;
        if (attempt.passed === true) return true;
        const quiz = quizzes.find((item) => item.id === attempt.quiz_id);
        return (
          attempt.score !== null &&
          attempt.score >= (quiz?.passing_score ?? 80)
        );
      });

      // Build dashboard courses
      const dashCourses: DashboardCourse[] = enrollments.map((enrollment) => {
        const course = courses.find((c) => c.id === enrollment.course_id);
        const courseModules = modules.filter((m) => m.course_id === enrollment.course_id);
        const courseModuleProgress = moduleProgress.filter((p) => courseModules.some((m) => m.id === p.module_id));
        const completedModules = courseModuleProgress.filter((p) => p.passed).length;
        const totalModules = courseModules.length;
        const completion = totalModules > 0 ? Math.round((completedModules / totalModules) * 100) : 0;

        // Next module (first not passed)
        const nextModule = courseModules.find((m) => !courseModuleProgress.some((p) => p.module_id === m.id && p.passed));

        // Upcoming quiz (next module's quiz or final)
        let upcomingQuiz: { title: string; due: string | null; overdue: boolean } | null = null;
        if (nextModule) {
          const quiz = quizzes.find((q) => q.module_id === nextModule.id && q.quiz_type === 'module');
          if (quiz) {
            upcomingQuiz = { title: quiz.title, due: formatDate(nextModule.due_date), overdue: isOverdue(nextModule.due_date) };
          }
        } else if (totalModules > 0 && completedModules === totalModules) {
          const finalQuiz = quizzes.find((q) => q.course_id === enrollment.course_id && q.quiz_type === 'final');
          if (finalQuiz) {
            upcomingQuiz = { title: finalQuiz.title, due: null, overdue: false };
          }
        }

        return {
          course: course!,
          enrollment,
          modules: courseModules,
          moduleProgress: courseModuleProgress,
          nextModule,
          completedModules,
          totalModules,
          completion,
          upcomingQuiz,
        };
      });

      // Recent results (last 3 attempts with scores)
      const completedAttempts = attempts.filter((a) => a.completed_at && a.score !== null);
      const recent: RecentResult[] = completedAttempts.slice(0, 3).map((a) => {
        const quiz = quizzes.find((q) => q.id === a.quiz_id);
        return {
          id: a.id,
          course: quiz ? (courses.find((c) => c.id === quiz.course_id)?.title ?? 'Course') : 'Course',
          assessment: quiz?.title ?? 'Assessment',
          score: a.score,
          status: a.passed ? 'Passed' : 'Retake',
          tone: a.passed ? 'success' : 'warning',
          date: formatDate(a.completed_at) ?? '—',
        };
      });

      // Streak (simplified: days with any attempt in last 7 days)
      const attemptDates = new Set(attempts.filter((a) => a.completed_at).map((a) => a.completed_at!.slice(0, 10)));
      let streakCount = 0;
      const today = new Date();
      for (let i = 0; i < 7; i++) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const ds = d.toISOString().slice(0, 10);
        if (attemptDates.has(ds)) streakCount++;
        else if (i > 0) break;
      }

      // Real activity for the last seven days, Monday-to-Sunday style bar chart.
      const activity = Array.from({ length: 7 }, (_, index) => {
        const day = new Date(today);
        day.setDate(day.getDate() - (6 - index));
        return attemptDates.has(day.toISOString().slice(0, 10));
      });

      // Overall completion
      const totalCompleted = dashCourses.reduce((sum, c) => sum + c.completedModules, 0);
      const totalModules = dashCourses.reduce((sum, c) => sum + c.totalModules, 0);
      const overall = totalModules > 0 ? Math.round((totalCompleted / totalModules) * 100) : 0;

      setDashboardCourses(dashCourses);
      setRecentResults(recent);
      setWeekActivity(activity);
      setStreak(streakCount);
      setOverallCompletion(overall);
      setFinalPassed(hasFinalPass);
      setLoading(false);
    }

    void load();
    return () => { cancelled = true; };
  }, []);

  const mainCourse = dashboardCourses[0] || null;

  // Check if trainee has started (any module attempts)
  const hasStarted = mainCourse
    ? mainCourse.moduleProgress.some((p) => p.attempts > 0) || mainCourse.completedModules > 0
    : false;

  // Check if course is fully completed (all modules + final quiz passed)
  const isCourseCompleted = mainCourse
    ? mainCourse.completedModules === mainCourse.totalModules &&
      mainCourse.totalModules > 0 &&
      finalPassed
    : false;

  if (loading) {
    return (
      <div className="flex flex-col gap-3.5 lg:gap-4">
        <DashboardHeading eyebrow="Trainee workspace" title={`Good morning, ${greetingName}`} mobileTitle="Dashboard" description="Loading…" mobileDescription="Loading…" />
        <Card className="p-6"><p className="text-body-m text-muted">Loading dashboard…</p></Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col gap-3.5 lg:gap-4">
        <DashboardHeading eyebrow="Trainee workspace" title={`Good morning, ${greetingName}`} mobileTitle="Dashboard" description="Error loading dashboard" mobileDescription="Error" />
        <Card className="p-6"><p className="text-label-m text-danger">Could not load dashboard</p><p className="mt-1 text-body-s text-muted">{error}</p></Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5 lg:gap-4">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title={`Good morning, ${greetingName} 👋`}
        mobileTitle="Good morning"
        description={mainCourse
          ? `You are ${overallCompletion}% through your learning journey. Keep going.`
          : 'Enrol on a course to start your learning journey.'}
        mobileDescription={`${streak}-day streak · ${overallCompletion}% overall completion`}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => navigate('/trainee/progress')}
            >
              View progress
            </Button>
            <Button onClick={() => navigate('/trainee/courses')}>
              {hasStarted ? 'Resume learning' : 'Start learning'}
            </Button>
          </>
        }
      />

      {mainCourse ? (
        <>
          <section className="rounded-xl bg-brand p-[18px] lg:p-7">
            <div className="flex items-center gap-6">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <p className="text-eyebrow text-pink-300 uppercase">Your learning journey</p>
                <h3 className="text-h3 text-inverse lg:text-display-l">{mainCourse.course.title}</h3>
                <p className="text-caption text-pink-200 lg:text-body-s">
                  {mainCourse.nextModule
                    ? `Module ${mainCourse.nextModule.position}`
                    : 'Course complete'} ·{' '}
                  {mainCourse.completedModules} of {mainCourse.totalModules} modules passed
                </p>

                <ProgressBar
                  value={mainCourse.completion}
                  tone="brand"
                  label={`${mainCourse.course.title} completion`}
                  className="w-full lg:w-[480px] lg:max-w-full"
                />

                <div className="hidden items-center gap-2.5 text-label-s lg:flex">
                  <span className="text-inverse">{mainCourse.completion}% complete</span>
                  <span className="text-pink-300" aria-hidden="true">·</span>
                  <span className="font-normal text-pink-200">
                    {mainCourse.totalModules - mainCourse.completedModules} module{mainCourse.totalModules - mainCourse.completedModules === 1 ? '' : 's'} left
                  </span>
                </div>

                <div className="flex h-8 items-center gap-2 lg:hidden">
                  <span className="text-label-s text-inverse">{mainCourse.completion}% complete</span>
                  <span className="flex-1" />
                  <Link to="/trainee/courses" className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-surface pl-3.5 pr-3 text-label-s text-accent transition-colors hover:bg-subtle">
                    {hasStarted ? 'Resume' : 'Start'}
                    <Icon name="arrowRight" size={14} />
                  </Link>
                </div>
              </div>

              <div className="hidden w-[240px] shrink-0 flex-col items-start gap-1.5 lg:flex">
                <p className="text-display-xl text-inverse">{overallCompletion}%</p>
                <p className="text-caption text-pink-200">overall completion</p>
                <Link to="/trainee/courses" className="mt-0.5 inline-flex h-11 items-center gap-2 rounded-md bg-surface px-4.5 text-label-m text-accent transition-colors hover:bg-subtle">
                  {hasStarted ? 'Resume lesson' : 'Start lesson'}
                  <Icon name="arrowRight" size={16} />
                </Link>
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-3.5 lg:hidden">
            <DashboardSectionHead title="Continue learning" action={<TextLink to="/trainee/courses">My courses</TextLink>} />
            <div className="flex flex-col gap-2.5">
              {dashboardCourses.map((dc) => (
                <div key={dc.course.id} className="flex min-h-[60px] items-center gap-2.5 rounded-lg border border-line bg-surface p-3">
                  <IconChip icon="book" size={34} iconSize={17} />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <p className="truncate text-label-s text-ink">{dc.course.title}</p>
                    <ProgressBar value={dc.completion} label={`${dc.course.title} completion`} className="w-[160px] max-w-full" />
                  </div>
                  <span className="text-label-s text-muted">{dc.completion}%</span>
                </div>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-3.5 lg:hidden">
            <DashboardSectionHead title="Upcoming" />
            <div className="flex flex-col gap-2.5">
              {dashboardCourses.flatMap((dc) =>
                dc.upcomingQuiz
                  ? [
                      <div key={dc.course.id} className="flex min-h-[59px] items-center gap-2.5 rounded-lg border border-line bg-surface p-3">
                        <IconChip icon="clock" size={32} iconSize={16} />
                        <div className="flex min-w-0 flex-1 flex-col gap-px">
                          <p className="truncate text-label-s text-ink">{dc.upcomingQuiz.title}</p>
                          <p className="truncate text-caption text-muted">{dc.upcomingQuiz.due ?? 'No due date'}</p>
                        </div>
                        <span className="text-label-s whitespace-nowrap text-accent">{dc.upcomingQuiz.due ?? 'Open'}</span>
                      </div>,
                    ]
                  : [],
              )}
              {FEEDBACK_FORM_URL && isCourseCompleted && (
                <a key="feedback" href={FEEDBACK_FORM_URL} target="_blank" rel="noreferrer" className="flex min-h-[59px] items-center gap-2.5 rounded-lg border border-line bg-surface p-3 transition-colors hover:bg-subtle">
                  <IconChip icon="file" size={32} iconSize={16} />
                  <div className="flex min-w-0 flex-1 flex-col gap-px">
                    <p className="truncate text-label-s text-ink">Share course feedback</p>
                    <p className="truncate text-caption text-muted">Tell us how it went</p>
                  </div>
                  <span className="text-label-s whitespace-nowrap text-accent">Open</span>
                </a>
              )}
            </div>
          </section>

          <div className="hidden gap-5 lg:grid xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card padding="none" className="flex flex-col gap-3.5 rounded-xl p-5">
              <PanelHeading title="Continue learning" description={`${dashboardCourses.length} active course${dashboardCourses.length === 1 ? '' : 's'}`} action={<TextLink to="/trainee/courses">My courses</TextLink>} />
              <div className="grid gap-4 sm:grid-cols-2">
                {dashboardCourses.map((dc) => (
                  <div key={dc.course.id} className="flex flex-col gap-1.5 rounded-lg bg-canvas p-4">
                    <p className="truncate text-label-m text-ink">{dc.course.title}</p>
                    <p className="text-caption text-muted">{dc.nextModule ? `Module ${dc.nextModule.position}` : 'Course complete'} · {dc.completedModules}/{dc.totalModules} passed</p>
                    <ProgressBar value={dc.completion} label={`${dc.course.title} completion`} className="w-[280px] max-w-full" />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-label-s text-ink">{dc.completion}% complete</span>
                      <TextLink to="/trainee/courses" icon="arrowRight" className="text-accent">
                        {dc.completedModules > 0 || dc.moduleProgress.some((p) => p.attempts > 0) ? 'Resume' : 'Start'}
                      </TextLink>
                    </div>
                  </div>
                ))}
              </div>
              <p className="-mt-2 text-caption text-faint">{dashboardCourses.length} active course{dashboardCourses.length === 1 ? '' : 's'} · {dashboardCourses.reduce((s, c) => s + c.totalModules - c.completedModules, 0)} modules remaining</p>
            </Card>

            <Card padding="none" className="flex flex-col gap-3.5 rounded-xl p-5">
              <PanelHeading title="Upcoming" description="Next 7 days" />
              <div className="flex flex-col gap-3.5">
                {dashboardCourses.flatMap((dc) =>
                  dc.upcomingQuiz
                    ? [
                        <div key={dc.course.id} className="flex min-h-[50px] items-center gap-3 py-2">
                          <span className="flex size-[46px] shrink-0 flex-col items-center justify-center rounded-sm bg-brand-soft text-accent">
                            <span className="text-label-m leading-5">{dc.upcomingQuiz.due?.slice(0, 2) ?? '—'}</span>
                            <span className="text-eyebrow text-faint uppercase">{dc.upcomingQuiz.due?.slice(3, 6) ?? 'Dec'}</span>
                          </span>
                          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <p className="text-label-s text-ink">{dc.upcomingQuiz.title}</p>
                            <p className="text-caption text-muted">{dc.upcomingQuiz.due ?? 'No due date'}{dc.upcomingQuiz.overdue && ' (overdue)'}</p>
                          </div>
                          <Badge tone={dc.upcomingQuiz.overdue ? 'danger' : 'warning'}>{dc.upcomingQuiz.overdue ? 'Overdue' : 'Due soon'}</Badge>
                        </div>,
                      ]
                    : [],
                )}
                {FEEDBACK_FORM_URL && isCourseCompleted && (
                  <a key="feedback" href={FEEDBACK_FORM_URL} target="_blank" rel="noreferrer" className="flex min-h-[58px] items-center gap-3 py-1.5 transition-colors hover:bg-subtle -mx-2 rounded-md px-2">
                    <IconChip icon="file" size={32} iconSize={16} />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <p className="text-label-s text-ink">Share course feedback</p>
                      <p className="text-caption text-muted">Tell us how it went</p>
                    </div>
                    <Badge tone="success">Open</Badge>
                  </a>
                )}
              </div>
            </Card>
          </div>

          <div className="hidden gap-5 lg:grid xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card padding="none" className="flex flex-col gap-3.5 rounded-xl p-5">
              <PanelHeading title="Recent results" description="Your last three assessments" action={<TextLink to="/trainee/results">View all</TextLink>} />
              <div className="divide-y divide-line">
                {recentResults.length > 0 ? (
                  recentResults.map((result) => (
                    <div key={result.id} className="flex items-center gap-3 py-2.5">
                      <div className="flex min-w-0 flex-1 flex-col gap-px">
                        <p className="truncate text-label-s text-ink">{result.course}</p>
                        <p className="truncate text-caption text-muted">{result.assessment}</p>
                      </div>
                      <span className="w-8 shrink-0 text-label-m text-ink">{result.score === null ? '—' : result.score + '%'}</span>
                      <Badge tone={result.tone}>{result.status}</Badge>
                      <span className="w-12 shrink-0 text-right text-caption text-faint">{result.date}</span>
                    </div>
                  ))
                ) : (
                  <div className="py-4 text-center text-caption text-muted">No results yet</div>
                )}
              </div>
            </Card>

            <Card padding="none" className="flex flex-col gap-3.5 rounded-xl p-5">
              <PanelHeading title="This week" description={`${streak} of 7 days active`} />
              <div className="flex h-[94px] items-end gap-2.5">
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => {
                  const hasActivity = weekActivity[index] ?? false;
                  return (
                    <div key={`${day}-${index}`} className="flex w-8 shrink-0 flex-col items-center gap-1.5">
                      <div className="flex h-[72px] w-full items-end justify-center">
                        <span
                          className={`w-[26px] rounded-sm ${hasActivity ? 'bg-accent' : 'bg-subtle'}`}
                          style={{ height: hasActivity ? 64 : 8 }}
                        />
                      </div>
                      <span className="text-caption text-faint">{day}</span>
                    </div>
                  );
                })}
              </div>
              <div className="h-6" aria-hidden="true" />
              <p className="text-caption text-faint">Longest streak {streak} days</p>
            </Card>
          </div>

          <div className="hidden h-3.5 lg:block" aria-hidden="true" />
          <p className="hidden text-caption text-faint lg:block">Last updated {new Date().toLocaleDateString('en-GB')} · Next lesson: {mainCourse.upcomingQuiz?.due ?? '—'}</p>
        </>
      ) : (
        <section className="rounded-xl bg-brand p-[18px] lg:p-7">
          <div className="flex max-w-lg flex-col items-start gap-3">
            <span className="flex size-12 items-center justify-center rounded-md bg-brand-soft text-brand"><Icon name="book" size={22} /></span>
            <h2 className="text-h2 text-ink">No courses yet</h2>
            <p className="text-body-m text-muted">Enrol on a course to start your learning journey.</p>
            <Button onClick={() => navigate('/trainee/courses')}>Browse courses</Button>
          </div>
        </section>
      )}
    </div>
  );
}