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

type Metric = {
  icon: IconName;
  label: string;
  value: string;
  delta: string;
  period: string;
  mobileMeta: string;
};

type Course = {
  eyebrow: string;
  title: string;
  trainees: number;
  completion: number;
};

type Review = {
  initials: string;
  name: string;
  assessment: string;
  submitted: string;
  score: string;
  status: string;
  tone: BadgeTone;
  mobileAssessment: string;
};

type Upcoming = {
  day: string;
  title: string;
  meta: string;
  badge: string;
  tone: BadgeTone;
};

const desktopMetrics: Metric[] = [
  {
    icon: 'users',
    label: 'Active trainees',
    value: '48',
    delta: '+6',
    period: 'this month',
    mobileMeta: '+6 this month',
  },
  {
    icon: 'chart',
    label: 'Avg completion',
    value: '82%',
    delta: '+3%',
    period: 'vs last term',
    mobileMeta: '+3% term',
  },
  {
    icon: 'file',
    label: 'Assessments',
    value: '3',
    delta: '2',
    period: 'pending review',
    mobileMeta: 'needs grading',
  },
  {
    icon: 'book',
    label: 'Courses',
    value: '2',
    delta: '2',
    period: 'published',
    mobileMeta: 'published',
  },
];

const mobileMetrics: Metric[] = [
  desktopMetrics[0],
  {
    icon: 'file',
    label: 'Awaiting review',
    value: '3',
    delta: '',
    period: '',
    mobileMeta: 'needs grading',
  },
  desktopMetrics[1],
  desktopMetrics[3],
];

const courses: Course[] = [
  {
    eyebrow: 'Workplace communication',
    title: 'Workplace Communication',
    trainees: 48,
    completion: 82,
  },
  {
    eyebrow: 'Digital skills essentials',
    title: 'Digital Skills Essentials',
    trainees: 36,
    completion: 61,
  },
];

const desktopReviews: Review[] = [
  {
    initials: 'AM',
    name: 'Aarav Mehta',
    assessment: 'Workplace Communication · Q3',
    submitted: '2 hours ago',
    score: '—',
    status: 'Needs review',
    tone: 'warning',
    mobileAssessment: 'Workplace Comm · Q3',
  },
  {
    initials: 'DR',
    name: 'Diya Rao',
    assessment: 'Digital Skills · Worksheet 2',
    submitted: 'Yesterday',
    score: '18/20',
    status: 'Graded',
    tone: 'success',
    mobileAssessment: 'Digital Skills · W2',
  },
  {
    initials: 'RK',
    name: 'Rohan Kapoor',
    assessment: 'Workplace Communication · Q3',
    submitted: '2 days ago',
    score: '—',
    status: 'Needs review',
    tone: 'warning',
    mobileAssessment: 'Workplace Comm · Q3',
  },
];

const mobileReviews: Review[] = [
  desktopReviews[0],
  desktopReviews[2],
  desktopReviews[1],
];

const upcoming: Upcoming[] = [
  {
    day: '05',
    title: 'Workplace Communication quiz',
    meta: 'Closes Friday · 18:00',
    badge: 'Closes soon',
    tone: 'warning',
  },
  {
    day: '09',
    title: 'Digital Skills check-in',
    meta: 'Opens Monday · 09:00',
    badge: 'Scheduled',
    tone: 'neutral',
  },
  {
    day: '12',
    title: 'Feedback review',
    meta: 'After quiz closes',
    badge: 'Draft',
    tone: 'neutral',
  },
];

function ReviewAvatar({ initials }: { initials: string }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-brand-soft text-eyebrow text-accent">
      {initials}
    </span>
  );
}

export function TrainerDashboard() {
  return (
    <div className="flex flex-col gap-3 lg:gap-4">
      <DashboardHeading
        eyebrow="Trainer workspace"
        title="Good morning, Priya"
        description="Three assessments are waiting for review and one course starts this week."
        mobileDescription="3 assessments waiting for review"
        actions={
          <>
            <Button variant="secondary">Upload material</Button>
            <Link to="/trainer/assessments/create">
              <Button>Create quiz</Button>
            </Link>
          </>
        }
      />

      <section
        className="grid grid-cols-2 gap-3 lg:hidden"
        aria-label="Teaching metrics"
      >
        {mobileMetrics.map((metric) => (
          <MobileKpi
            key={metric.label}
            label={metric.label}
            value={metric.value}
            meta={metric.mobileMeta}
          />
        ))}
      </section>

      <section
        className="hidden gap-4 lg:grid lg:grid-cols-2 xl:grid-cols-4"
        aria-label="Teaching metrics"
      >
        {desktopMetrics.map((metric) => (
          <StatCard
            key={metric.label}
            icon={metric.icon}
            label={metric.label}
            value={metric.value}
            delta={metric.delta}
            period={metric.period}
          />
        ))}
      </section>

      <section className="flex flex-col gap-3 lg:hidden">
        <DashboardSectionHead
          title="Awaiting review"
          action={<TextLink to="/trainer/assessments">Review all</TextLink>}
        />

        <div className="flex flex-col gap-2.5">
          {mobileReviews.map((review) => (
            <div
              key={`${review.name}-mobile`}
              className="flex min-h-[59px] items-center gap-2.5 rounded-lg border border-line bg-surface p-3"
            >
              <ReviewAvatar initials={review.initials} />
              <div className="flex min-w-0 flex-1 flex-col gap-px">
                <p className="truncate text-label-s text-ink">{review.name}</p>
                <p className="truncate text-caption text-muted">
                  {review.mobileAssessment}
                </p>
              </div>
              <Badge tone={review.tone}>{review.status}</Badge>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3 lg:hidden">
        <DashboardSectionHead title="Next up" />
        <div className="flex min-h-[66px] items-center gap-2.5 rounded-lg border border-line bg-surface p-3">
          <span className="flex size-10 shrink-0 flex-col items-center justify-center rounded-sm bg-brand-soft text-accent">
            <span className="text-label-s leading-4">05</span>
            <span className="text-eyebrow text-faint uppercase">Dec</span>
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-px">
            <p className="truncate text-label-s text-ink">
              Workplace Comm · Quiz
            </p>
            <p className="truncate text-caption text-muted">
              Closes Friday · 18:00
            </p>
          </div>
          <Badge tone="warning">Closes soon</Badge>
        </div>
      </section>

      <div className="hidden gap-5 lg:grid xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card
          padding="none"
          className="flex flex-col gap-3 rounded-xl p-5"
        >
          <PanelHeading
            title="Your courses"
            description="Two active cohorts"
            action={<TextLink to="/trainer/courses">Manage</TextLink>}
          />

          {courses.map((course) => (
            <div
              key={course.title}
              className="flex items-center gap-3 py-3.5"
            >
              <IconChip icon="book" size={40} iconSize={20} />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="truncate text-eyebrow text-faint uppercase">
                  {course.eyebrow}
                </p>
                <p className="truncate text-label-m text-ink">{course.title}</p>
              </div>
              <div className="w-[86px] shrink-0">
                <p className="text-label-m text-ink">{course.trainees}</p>
                <p className="text-caption text-muted">trainees</p>
              </div>
              <div className="w-[150px] shrink-0">
                <ProgressBar
                  value={course.completion}
                  label={`${course.title} completion`}
                />
                <p className="mt-1.5 text-caption text-muted">
                  {course.completion}% complete
                </p>
              </div>
              <TextLink
                to="/trainer/courses"
                icon="chevronRight"
                className="w-[65px] justify-end"
              >
                Manage
              </TextLink>
            </div>
          ))}

          <div className="flex-1" />
          <p className="text-caption text-faint">
            Average completion 72% · next live session Monday 8 Dec
          </p>
        </Card>

        <Card
          padding="none"
          className="flex flex-col gap-3 rounded-xl p-5"
        >
          <PanelHeading
            title="Upcoming assessments"
            description="Next 10 days"
          />

          <div className="flex flex-col gap-3">
            {upcoming.map((item) => (
              <div
                key={item.day}
                className="flex min-h-[58px] items-center gap-3 py-1.5"
              >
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
            ))}
          </div>
        </Card>
      </div>

      <Card
        padding="none"
        className="hidden flex-col gap-3 rounded-xl p-5 lg:flex"
      >
        <PanelHeading
          title="Awaiting review"
          description="Submissions needing a grade"
          action={
            <TextLink to="/trainer/assessments">Review all</TextLink>
          }
        />

        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr className="bg-subtle">
              <th className="w-[30%] rounded-l-sm px-3 py-2 text-left text-eyebrow text-muted uppercase">
                Trainee
              </th>
              <th className="w-[26%] px-3 py-2 text-left text-eyebrow text-muted uppercase">
                Assessment
              </th>
              <th className="w-[17%] px-3 py-2 text-left text-eyebrow text-muted uppercase">
                Submitted
              </th>
              <th className="w-[10%] px-3 py-2 text-left text-eyebrow text-muted uppercase">
                Score
              </th>
              <th className="w-[17%] rounded-r-sm px-3 py-2 text-left text-eyebrow text-muted uppercase">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {desktopReviews.map((review) => (
              <tr key={review.name} className="border-t border-line">
                <td className="px-3 py-2 align-middle">
                  <div className="flex items-center gap-2.5">
                    <ReviewAvatar initials={review.initials} />
                    <div className="min-w-0">
                      <p className="truncate text-label-s text-ink">
                        {review.name}
                      </p>
                      <p className="text-caption text-muted">Trainee</p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2 align-middle text-body-s text-muted">
                  {review.assessment}
                </td>
                <td className="px-3 py-2 align-middle text-body-s text-muted">
                  {review.submitted}
                </td>
                <td className="px-3 py-2 align-middle text-label-s text-ink">
                  {review.score}
                </td>
                <td className="px-3 py-2 align-middle">
                  <Badge tone={review.tone}>{review.status}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <div className="hidden h-[11px] lg:block" aria-hidden="true" />

      <p className="hidden text-caption text-faint lg:block">
        Last updated 3 December 2026 · 48 active trainees across 2 courses
      </p>
    </div>
  );
}
