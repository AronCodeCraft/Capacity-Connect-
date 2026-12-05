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

const FEEDBACK_FORM_URL = import.meta.env.VITE_FEEDBACK_FORM_URL as
  | string
  | undefined;

type Course = {
  eyebrow: string;
  title: string;
  meta: string;
  completion: number;
};

type Upcoming = {
  icon: 'clock' | 'calendar' | 'file';
  title: string;
  meta: string;
  badge: string;
  tone: BadgeTone;
  mobileTitle: string;
  mobileMeta: string;
  mobileDate: string;
};

type Result = {
  course: string;
  assessment: string;
  score: string;
  status: string;
  tone: BadgeTone;
  date: string;
};

const courses: Course[] = [
  {
    eyebrow: 'Workplace communication',
    title: 'Workplace Communication',
    meta: 'Module 3 · 4 lessons left',
    completion: 70,
  },
  {
    eyebrow: 'Digital skills essentials',
    title: 'Digital Skills Essentials',
    meta: 'Module 1 · 5 lessons left',
    completion: 25,
  },
];

const upcoming: Upcoming[] = [
  {
    icon: 'clock',
    title: 'Workplace Communication quiz',
    meta: 'Closes Friday 5 Dec · 18:00',
    badge: 'Due soon',
    tone: 'warning',
    mobileTitle: 'Workplace Communication quiz',
    mobileMeta: 'Closes Friday · 18:00',
    mobileDate: 'Fri 5',
  },
  {
    icon: 'calendar',
    title: 'Live session: Giving feedback',
    meta: 'Monday 8 Dec · 10:00',
    badge: 'Live',
    tone: 'neutral',
    mobileTitle: 'Live session: Giving feedback',
    mobileMeta: 'Monday · 10:00',
    mobileDate: 'Mon 8',
  },
  {
    icon: 'file',
    title: 'Share course feedback',
    meta: 'Tell us how it went',
    badge: 'Open',
    tone: 'success',
    mobileTitle: 'Share course feedback',
    mobileMeta: 'Tell us how it went',
    mobileDate: 'Open',
  },
];

const results: Result[] = [
  {
    course: 'Workplace Communication',
    assessment: 'Module 2 knowledge check',
    score: '80%',
    status: 'Passed',
    tone: 'success',
    date: '28 Nov',
  },
  {
    course: 'Digital Skills Essentials',
    assessment: 'Module 1 knowledge check',
    score: '60%',
    status: 'Retake',
    tone: 'warning',
    date: '21 Nov',
  },
  {
    course: 'Workplace Communication',
    assessment: 'Communication styles quiz',
    score: '90%',
    status: 'Passed',
    tone: 'success',
    date: '14 Nov',
  },
];

const week = [
  { day: 'M', height: 38, active: true },
  { day: 'T', height: 56, active: true },
  { day: 'W', height: 24, active: true },
  { day: 'T', height: 64, active: true },
  { day: 'F', height: 48, active: true },
  { day: 'S', height: 8, active: false },
  { day: 'S', height: 8, active: false },
];

export function TraineeDashboard() {
  const navigate = useNavigate();
  const [quizCourseId, setQuizCourseId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadQuizCourse() {
      const { data } = await supabase
        .from('courses')
        .select('id')
        .eq('title', 'Workplace Communication')
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (!cancelled) setQuizCourseId(data?.id ?? null);
    }

    void loadQuizCourse();
    return () => {
      cancelled = true;
    };
  }, []);

  const quizHref = quizCourseId
    ? `/trainee/courses/${quizCourseId}/quiz`
    : null;
  const hrefForUpcoming = (
    item: Upcoming,
  ): { href: string; external?: boolean } | null => {
    if (item.title === 'Workplace Communication quiz') {
      return quizHref ? { href: quizHref } : null;
    }
    if (item.title === 'Share course feedback' && FEEDBACK_FORM_URL) {
      return { href: FEEDBACK_FORM_URL, external: true };
    }
    return null;
  };

  return (
    <div className="flex flex-col gap-3.5 lg:gap-4">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title="Good morning, Alex 👋"
        mobileTitle="Good morning, Alex"
        description="You are 68% through your learning journey. Keep going."
        mobileDescription="4-day streak · 68% overall completion"
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => navigate('/trainee/progress')}
            >
              View progress
            </Button>
            <Button onClick={() => navigate('/trainee/courses')}>
              Resume learning
            </Button>
          </>
        }
      />

      <section className="rounded-xl bg-brand p-[18px] lg:p-7">
        <div className="flex items-center gap-6">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="text-eyebrow text-pink-300 uppercase">
              Your learning journey
            </p>
            <h3 className="text-h3 text-inverse lg:text-display-l">
              Workplace Communication
            </h3>
            <p className="text-caption text-pink-200 lg:text-body-s">
              Module 3 · Lesson 4 of 6 · Communication that connects
            </p>

            <ProgressBar
              value={70}
              tone="brand"
              label="Workplace Communication completion"
              className="w-full lg:w-[480px] lg:max-w-full"
            />

            <div className="hidden items-center gap-2.5 text-label-s lg:flex">
              <span className="text-inverse">70% complete</span>
              <span className="text-pink-300" aria-hidden="true">
                ·
              </span>
              <span className="font-normal text-pink-200">3 lessons left</span>
            </div>

            <div className="flex h-8 items-center gap-2 lg:hidden">
              <span className="text-label-s text-inverse">70% complete</span>
              <span className="flex-1" />
              <Link
                to="/trainee/courses"
                className="inline-flex h-8 items-center gap-1.5 rounded-pill bg-surface pl-3.5 pr-3 text-label-s text-accent transition-colors hover:bg-subtle"
              >
                Resume
                <Icon name="arrowRight" size={14} />
              </Link>
            </div>
          </div>

          <div className="hidden w-[240px] shrink-0 flex-col items-start gap-1.5 lg:flex">
            <p className="text-display-xl text-inverse">68%</p>
            <p className="text-caption text-pink-200">overall completion</p>
            <Link
              to="/trainee/courses"
              className="mt-0.5 inline-flex h-11 items-center gap-2 rounded-md bg-surface px-4.5 text-label-m text-accent transition-colors hover:bg-subtle"
            >
              Resume lesson
              <Icon name="arrowRight" size={16} />
            </Link>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3.5 lg:hidden">
        <DashboardSectionHead
          title="Continue learning"
          action={<TextLink to="/trainee/courses">My courses</TextLink>}
        />

        <div className="flex flex-col gap-2.5">
          {courses.map((course) => (
            <div
              key={course.title}
              className="flex min-h-[60px] items-center gap-2.5 rounded-lg border border-line bg-surface p-3"
            >
              <IconChip icon="book" size={34} iconSize={17} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="truncate text-label-s text-ink">{course.title}</p>
                <ProgressBar
                  value={course.completion}
                  label={`${course.title} completion`}
                  className="w-[160px] max-w-full"
                />
              </div>
              <span className="text-label-s text-muted">
                {course.completion}%
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3.5 lg:hidden">
        <DashboardSectionHead title="Upcoming" />
        <div className="flex flex-col gap-2.5">
          {upcoming.map((item) => {
            const target = hrefForUpcoming(item);
            const rowClass =
              'flex min-h-[59px] items-center gap-2.5 rounded-lg border border-line bg-surface p-3';
            const content = (
              <>
                <IconChip icon={item.icon} size={32} iconSize={16} />
                <div className="flex min-w-0 flex-1 flex-col gap-px">
                  <p className="truncate text-label-s text-ink">
                    {item.mobileTitle}
                  </p>
                  <p className="truncate text-caption text-muted">
                    {item.mobileMeta}
                  </p>
                </div>
                <span className="text-label-s whitespace-nowrap text-accent">
                  {item.mobileDate}
                </span>
              </>
            );

            if (!target) {
              return (
                <div key={item.title} className={rowClass}>
                  {content}
                </div>
              );
            }

            return target.external ? (
              <a
                key={item.title}
                href={target.href}
                target="_blank"
                rel="noreferrer"
                className={`${rowClass} transition-colors hover:bg-subtle`}
                aria-label={`Open ${item.title}`}
              >
                {content}
              </a>
            ) : (
              <Link
                key={item.title}
                to={target.href}
                className={`${rowClass} transition-colors hover:bg-subtle`}
                aria-label={`Open ${item.title}`}
              >
                {content}
              </Link>
            );
          })}
        </div>
      </section>

      <div className="hidden gap-5 lg:grid xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card
          padding="none"
          className="flex flex-col gap-3.5 rounded-xl p-5"
        >
          <PanelHeading
            title="Continue learning"
            description="2 active courses"
            action={<TextLink to="/trainee/courses">My courses</TextLink>}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            {courses.map((course) => (
              <div
                key={course.title}
                className="flex flex-col gap-1.5 rounded-lg bg-canvas p-4"
              >
                <p className="truncate text-eyebrow text-faint uppercase">
                  {course.eyebrow}
                </p>
                <p className="truncate text-label-m text-ink">{course.title}</p>
                <p className="text-caption text-muted">{course.meta}</p>
                <ProgressBar
                  value={course.completion}
                  label={`${course.title} completion`}
                  className="w-[280px] max-w-full"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-label-s text-ink">
                    {course.completion}% complete
                  </span>
                  <TextLink
                    to="/trainee/courses"
                    icon="arrowRight"
                    className="text-accent"
                  >
                    Resume
                  </TextLink>
                </div>
              </div>
            ))}
          </div>

          <p className="-mt-2 text-caption text-faint">
            2 active courses · 9 lessons remaining · 1 certificate earned
          </p>
        </Card>

        <Card
          padding="none"
          className="flex flex-col gap-3.5 rounded-xl p-5"
        >
          <PanelHeading title="Upcoming" description="Next 7 days" />

          <div className="flex flex-col gap-3.5">
            {upcoming.map((item) => {
              const target = hrefForUpcoming(item);
              const rowClass =
                'flex min-h-[50px] items-center gap-3 py-2';
              const content = (
                <>
                  <IconChip icon={item.icon} size={32} iconSize={16} />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <p className="text-label-s text-ink">{item.title}</p>
                    <p className="text-caption text-muted">{item.meta}</p>
                  </div>
                  <Badge tone={item.tone}>{item.badge}</Badge>
                </>
              );

              if (!target) {
                return (
                  <div key={item.title} className={rowClass}>
                    {content}
                  </div>
                );
              }

              return target.external ? (
                <a
                  key={item.title}
                  href={target.href}
                  target="_blank"
                  rel="noreferrer"
                  className={`${rowClass} -mx-2 rounded-md px-2 transition-colors hover:bg-subtle`}
                  aria-label={`Open ${item.title}`}
                >
                  {content}
                </a>
              ) : (
                <Link
                  key={item.title}
                  to={target.href}
                  className={`${rowClass} -mx-2 rounded-md px-2 transition-colors hover:bg-subtle`}
                  aria-label={`Open ${item.title}`}
                >
                  {content}
                </Link>
              );
            })}
          </div>
        </Card>
      </div>

      <div className="hidden gap-5 lg:grid xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card
          padding="none"
          className="flex flex-col gap-3.5 rounded-xl p-5"
        >
          <PanelHeading
            title="Recent results"
            description="Your last three assessments"
            action={<TextLink to="/trainee/results">View all</TextLink>}
          />

          <div className="divide-y divide-line">
            {results.map((result) => (
              <div
                key={`${result.course}-${result.assessment}`}
                className="flex items-center gap-3 py-2.5"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-px">
                  <p className="truncate text-label-s text-ink">
                    {result.course}
                  </p>
                  <p className="truncate text-caption text-muted">
                    {result.assessment}
                  </p>
                </div>
                <span className="w-8 shrink-0 text-label-m text-ink">
                  {result.score}
                </span>
                <Badge tone={result.tone}>{result.status}</Badge>
                <span className="w-12 shrink-0 text-right text-caption text-faint">
                  {result.date}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card
          padding="none"
          className="flex flex-col gap-3.5 rounded-xl p-5"
        >
          <PanelHeading title="This week" description="5 of 7 days active" />

          <div className="flex h-[94px] items-end gap-2.5">
            {week.map((item, index) => (
              <div
                key={`${item.day}-${index}`}
                className="flex w-8 shrink-0 flex-col items-center gap-1.5"
              >
                <div className="flex h-[72px] w-full items-end justify-center">
                  <span
                    className={`w-[26px] rounded-sm ${
                      item.active ? 'bg-accent' : 'bg-subtle'
                    }`}
                    style={{ height: item.height }}
                  />
                </div>
                <span className="text-caption text-faint">{item.day}</span>
              </div>
            ))}
          </div>

          <div className="h-6" aria-hidden="true" />

          <p className="text-caption text-faint">
            Longest streak 4 days · best day Thursday
          </p>
        </Card>
      </div>

      <div className="hidden h-3.5 lg:block" aria-hidden="true" />

      <p className="hidden text-caption text-faint lg:block">
        Last updated 3 December 2026 · Next lesson: Friday 5 December
      </p>
    </div>
  );
}
