import type { ReactNode } from 'react';
import {
  Avatar,
  Badge,
  Button,
  CourseCard,
  Icon,
  Input,
  ProgressBar,
  StatCard,
} from '../components/ui';
import type { BadgeTone, IconName } from '../components/ui';

const badgeTones: { tone: BadgeTone; label: string }[] = [
  { tone: 'neutral', label: 'Draft' },
  { tone: 'brand', label: 'Brand' },
  { tone: 'success', label: 'Active' },
  { tone: 'warning', label: 'Needs review' },
  { tone: 'danger', label: 'Overdue' },
];

const iconNames: IconName[] = [
  'home',
  'book',
  'chart',
  'user',
  'users',
  'sliders',
  'search',
  'bell',
  'plus',
  'download',
  'chevronRight',
  'arrowRight',
  'logout',
  'clock',
  'calendar',
  'check',
  'play',
  'file',
  'video',
  'pencil',
  'award',
];

const swatches = [
  { label: 'Canvas', className: 'bg-canvas', value: '#FFF7F6' },
  { label: 'Surface', className: 'bg-surface', value: '#FFFFFF' },
  { label: 'Brand', className: 'bg-brand', value: '#8F1623' },
  { label: 'Brand deep', className: 'bg-brand-deep', value: '#54101C' },
  { label: 'Accent', className: 'bg-accent', value: '#C62C3B' },
  { label: 'Success', className: 'bg-success', value: '#2F8F5B' },
  { label: 'Warning', className: 'bg-warning', value: '#BF5A2A' },
  { label: 'Danger', className: 'bg-danger', value: '#B3261E' },
];

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-h2 text-ink">{title}</h2>
        {note && <p className="mt-1 text-body-s text-muted">{note}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * Temporary Phase 3 preview of the design-system components. It will be
 * replaced by the application shell and role screens in Phase 4.
 */
export function ComponentGallery() {
  return (
    <main className="min-h-dvh bg-canvas px-6 py-12 sm:px-10">
      <div className="mx-auto max-w-5xl space-y-14">
        <header>
          <p className="text-eyebrow uppercase text-accent">
            Design system · Phase 3
          </p>
          <h1 className="mt-2 text-display-l text-ink">Component library</h1>
          <p className="mt-3 max-w-2xl text-body-l text-muted">
            Temporary visual check of the CAPACITY CONNECT primitives before the
            application shell is built. All colours, type and spacing come from
            the Figma tokens.
          </p>
        </header>

        <Section
          title="Buttons"
          note="Primary / Secondary / Ghost / Danger in MD and SM, default and disabled."
        >
          <div className="flex flex-wrap items-center gap-3">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Delete</Button>
            <Button disabled>Disabled</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm">Small primary</Button>
            <Button size="sm" variant="secondary">
              Small secondary
            </Button>
            <Button size="sm" variant="ghost">
              Small ghost
            </Button>
            <Button
              leftIcon={<Icon name="plus" size={16} />}
              className="gap-2"
            >
              Add user
            </Button>
            <Button
              variant="secondary"
              rightIcon={<Icon name="arrowRight" size={16} />}
            >
              Continue
            </Button>
          </div>
        </Section>

        <Section
          title="Inputs"
          note="46px field, 12px radius, 14px horizontal padding, optional helper or error."
        >
          <div className="grid gap-6 md:grid-cols-2">
            <Input
              label="Work email"
              placeholder="you@capacityconnect.co.uk"
              helperText="We will never share your email."
            />
            <Input
              label="Email address"
              defaultValue="invalid-email"
              error="Enter a valid email address."
            />
            <Input
              label="Password"
              type="password"
              defaultValue="capacityconnect"
              labelAction={
                <button
                  type="button"
                  className="text-label-s text-accent hover:text-accent-hover"
                >
                  Show
                </button>
              }
            />
            <Input
              label="Search"
              placeholder="Search courses, people…"
              startIcon={<Icon name="search" size={16} />}
            />
          </div>
        </Section>

        <Section
          title="Badges"
          note="Pill badges with five semantic tones."
        >
          <div className="flex flex-wrap items-center gap-3">
            {badgeTones.map((badge) => (
              <Badge key={badge.tone} tone={badge.tone}>
                {badge.label}
              </Badge>
            ))}
          </div>
        </Section>

        <Section
          title="Course cards"
          note="Default, brand and subtle surfaces, with optional progress."
        >
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            <CourseCard
              eyebrow="Course"
              title="Workplace Communication"
              description="Learn clear communication, active listening and effective teamwork."
              progress={68}
            />
            <CourseCard
              variant="brand"
              eyebrow="Course"
              title="Workplace Communication"
              description="Learn clear communication, active listening and effective teamwork."
              progress={68}
            />
            <CourseCard
              variant="subtle"
              eyebrow="Course"
              title="Workplace Communication"
              description="Learn clear communication, active listening and effective teamwork."
              progress={68}
            />
          </div>
        </Section>

        <Section
          title="Stat cards"
          note="34px icon chip, Display/L value and a semantic delta."
        >
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon="users"
              label="Total users"
              value="132"
              delta="+9"
              period="this month"
            />
            <StatCard
              icon="book"
              label="Active courses"
              value="8"
              delta="+2"
              period="this term"
            />
            <StatCard
              icon="clock"
              label="Awaiting review"
              value="3"
              delta="Needs grading"
              deltaTone="warning"
            />
            <StatCard
              icon="chart"
              label="Completion"
              value="82%"
              delta="+4%"
              period="this term"
            />
          </div>
        </Section>

        <Section title="Avatars and progress">
          <div className="flex flex-col gap-8 rounded-lg border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-end gap-4">
              <Avatar initials="AL" size={32} />
              <Avatar initials="PN" size={36} />
              <Avatar initials="AM" />
            </div>
            <div className="w-full max-w-sm space-y-3">
              <ProgressBar value={25} label="25% complete" />
              <ProgressBar value={68} label="68% complete" />
              <ProgressBar value={100} label="100% complete" />
            </div>
          </div>
        </Section>

        <Section
          title="Icons"
          note="The Figma icon set mapped to Lucide at 18px / 1.7px stroke."
        >
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-7">
            {iconNames.map((name) => (
              <div
                key={name}
                className="flex flex-col items-center gap-2 rounded-md border border-line bg-surface px-2 py-3"
              >
                <Icon name={name} />
                <span className="text-caption text-muted">{name}</span>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Semantic colours">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {swatches.map((swatch) => (
              <div
                key={swatch.label}
                className="overflow-hidden rounded-md border border-line bg-surface"
              >
                <div className={`h-12 ${swatch.className}`} />
                <div className="px-3 py-2">
                  <p className="text-label-s text-ink">{swatch.label}</p>
                  <p className="text-caption text-muted">{swatch.value}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>
      </div>
    </main>
  );
}
