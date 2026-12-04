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

type Metric = {
  icon: IconName;
  label: string;
  mobileLabel?: string;
  value: string;
  delta: string;
  period: string;
  mobileMeta: string;
};

type Course = {
  title: string;
  trainer: string;
  modules: number;
  trainees: number;
  completion: number;
  status: string;
  statusTone: BadgeTone;
  mobileMeta: string;
};

const metrics: Metric[] = [
  {
    icon: 'users',
    label: 'Total users',
    value: '132',
    delta: '+9',
    period: 'this month',
    mobileMeta: '+9 this month',
  },
  {
    icon: 'book',
    label: 'Active courses',
    value: '8',
    delta: '+2',
    period: 'added recently',
    mobileMeta: '+2 added',
  },
  {
    icon: 'user',
    label: 'Trainers',
    value: '6',
    delta: '+1',
    period: 'onboarded',
    mobileMeta: '+1 onboarded',
  },
  {
    icon: 'chart',
    label: 'Completion rate',
    mobileLabel: 'Completion',
    value: '82%',
    delta: '+4%',
    period: 'vs last term',
    mobileMeta: '+4% term',
  },
];

const courses: Course[] = [
  {
    title: 'Workplace Communication',
    trainer: 'Priya Nair',
    modules: 4,
    trainees: 48,
    completion: 82,
    status: 'Active',
    statusTone: 'success',
    mobileMeta: '48 trainees · 82%',
  },
  {
    title: 'Digital Skills Essentials',
    trainer: 'Priya Nair',
    modules: 3,
    trainees: 36,
    completion: 61,
    status: 'Active',
    statusTone: 'success',
    mobileMeta: '36 trainees · 61%',
  },
  {
    title: 'Customer Service Basics',
    trainer: 'Unassigned',
    modules: 2,
    trainees: 0,
    completion: 0,
    status: 'Draft',
    statusTone: 'neutral',
    mobileMeta: 'Draft · 0 trainees',
  },
];

const activity: {
  icon: IconName;
  body: string;
  time: string;
}[] = [
  {
    icon: 'check',
    body: 'Aarav Mehta completed Workplace Communication',
    time: '2 hours ago',
  },
  {
    icon: 'users',
    body: '6 new trainees were added this month',
    time: 'Yesterday',
  },
  {
    icon: 'chart',
    body: 'Quiz results published for Workplace Communication',
    time: '2 days ago',
  },
  {
    icon: 'book',
    body: 'New course draft: Digital Skills Essentials',
    time: '3 days ago',
  },
];

const quickActions: {
  icon: IconName;
  title: string;
  description: string;
  to: string;
}[] = [
  {
    icon: 'users',
    title: 'Manage users',
    description: 'Add trainers and trainees, assign courses and roles.',
    to: '/admin/users',
  },
  {
    icon: 'book',
    title: 'Manage courses',
    description: 'Create courses, modules and learning materials.',
    to: '/admin/courses',
  },
  {
    icon: 'download',
    title: 'Export reports',
    description: 'Download completion and assessment data as CSV.',
    to: '/admin/reports',
  },
];

export function AdminDashboard() {
  return (
    <div className="flex flex-col gap-3.5 lg:gap-5">
      <DashboardHeading
        eyebrow="Admin workspace"
        title="Good morning, Aron"
        description="Here is what is happening across the portal today."
        mobileDescription="Wednesday 3 December · 132 users"
        actions={
          <>
            <Button variant="secondary">Export report</Button>
            <Button>Add user</Button>
          </>
        }
      />

      <section
        className="grid grid-cols-2 gap-3 lg:hidden"
        aria-label="Portal metrics"
      >
        {metrics.map((metric) => (
          <MobileKpi
            key={metric.label}
            label={metric.mobileLabel ?? metric.label}
            value={metric.value}
            meta={metric.mobileMeta}
          />
        ))}
      </section>

      <section
        className="hidden gap-4 lg:grid lg:grid-cols-2 xl:grid-cols-4"
        aria-label="Portal metrics"
      >
        {metrics.map((metric) => (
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

      <section className="flex flex-col gap-3.5 lg:hidden">
        <DashboardSectionHead
          title="Course performance"
          action={<TextLink to="/admin/courses">View all</TextLink>}
        />

        <div className="flex flex-col gap-2.5">
          {courses.map((course) => (
            <div
              key={course.title}
              className="flex min-h-[60px] items-center gap-2.5 rounded-lg border border-line bg-surface p-3"
            >
              <IconChip icon="book" size={34} iconSize={17} />
              <div className="flex min-w-0 flex-1 flex-col gap-px">
                <p className="truncate text-label-s text-ink">{course.title}</p>
                <p className="truncate text-caption text-muted">
                  {course.mobileMeta}
                </p>
              </div>
              <Badge tone={course.statusTone}>{course.status}</Badge>
            </div>
          ))}
        </div>
      </section>

      <div className="hidden gap-5 lg:grid xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card
          padding="none"
          className="flex flex-col gap-4 rounded-xl p-6"
        >
          <PanelHeading
            title="Course performance"
            description="Completion across all active courses"
            action={<TextLink to="/admin/courses">View all</TextLink>}
          />

          <table className="w-full table-fixed border-collapse">
            <thead>
              <tr className="bg-subtle">
                <th className="w-[37%] rounded-l-sm px-3 py-2.5 text-left text-eyebrow text-muted uppercase">
                  Course
                </th>
                <th className="w-[14%] px-3 py-2.5 text-left text-eyebrow text-muted uppercase">
                  Trainees
                </th>
                <th className="w-[30%] px-3 py-2.5 text-left text-eyebrow text-muted uppercase">
                  Completion
                </th>
                <th className="w-[19%] rounded-r-sm px-3 py-2.5 text-left text-eyebrow text-muted uppercase">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {courses.map((course) => (
                <tr key={course.title} className="border-t border-line">
                  <td className="px-3 py-[14px] align-middle">
                    <p className="text-label-m text-ink">{course.title}</p>
                    <p className="mt-px text-caption text-muted">
                      {course.trainer} · {course.modules} modules
                    </p>
                  </td>
                  <td className="px-3 py-[14px] align-middle text-body-s text-ink">
                    {course.trainees}
                  </td>
                  <td className="px-3 py-[14px] align-middle">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-1.5 w-[104px] max-w-full overflow-hidden rounded-pill bg-subtle"
                        role="progressbar"
                        aria-label={`${course.title} completion`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={course.completion}
                      >
                        <span
                          className="block h-full rounded-pill bg-accent"
                          style={{ width: `${course.completion}%` }}
                        />
                      </span>
                      <span className="text-label-s text-muted">
                        {course.completion}%
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-[14px] align-middle">
                    <Badge tone={course.statusTone}>{course.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card
          padding="none"
          className="flex flex-col gap-3.5 rounded-xl p-6"
        >
          <PanelHeading title="Recent activity" description="Last 7 days" />

          <ul className="flex flex-col gap-3.5">
            {activity.map((item) => (
              <li key={item.body} className="flex gap-3">
                <IconChip icon={item.icon} size={32} iconSize={16} />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="text-body-s text-ink">{item.body}</p>
                  <p className="text-caption text-faint">{item.time}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <section className="flex flex-col gap-3.5 lg:hidden">
        <DashboardSectionHead title="Quick actions" />
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" className="h-10 flex-1">
            Add user
          </Button>
          <Button size="sm" variant="secondary" className="h-10 flex-1">
            New course
          </Button>
          <Button size="sm" variant="secondary" className="h-10 flex-1">
            Export
          </Button>
        </div>
      </section>

      <section className="hidden flex-col gap-5 lg:flex">
        <h3 className="text-h3 text-ink">Quick actions</h3>
        <div className="grid gap-4 md:grid-cols-3">
          {quickActions.map((action) => (
            <Link
              key={action.title}
              to={action.to}
              className="flex min-h-[92px] items-center gap-3.5 rounded-lg border border-line bg-surface p-[18px] transition-colors hover:bg-subtle"
            >
              <IconChip icon={action.icon} size={36} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-label-m text-ink">{action.title}</span>
                <span className="text-caption text-muted">
                  {action.description}
                </span>
              </span>
              <Icon
                name="chevronRight"
                size={16}
                className="shrink-0 text-faint"
              />
            </Link>
          ))}
        </div>
      </section>

      <div className="hidden h-[86px] lg:block" aria-hidden="true" />

      <p className="hidden text-caption text-faint lg:block">
        Last updated 3 December 2026 · Data refreshes every 15 minutes
      </p>
    </div>
  );
}
