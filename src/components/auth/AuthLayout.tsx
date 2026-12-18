import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';

const stats = [
  { value: '40+', label: 'public service teams' },
  { value: '12k', label: 'active learners' },
  { value: '94%', label: 'course completion' },
];

function BrandLockup({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <div className="flex items-center gap-2">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white p-1.5 overflow-hidden shadow-xs">
          <img
            src="/brand/cc-logo.png"
            alt="Capacity Connect"
            className="size-full object-contain"
          />
        </div>
        <span className="text-label-s text-inverse uppercase">Capacity</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5">
      <div className="flex size-[38px] shrink-0 items-center justify-center rounded-lg bg-white p-1.5 shadow-xs">
        <img
          src="/brand/cc-logo.png"
          alt="Capacity Connect"
          className="size-full object-contain"
        />
      </div>
      <span className="flex flex-col gap-px">
        <span className="text-label-m text-inverse">CAPACITY CONNECT</span>
        <span className="text-eyebrow text-pink-300 uppercase">
          Skills That Compound
        </span>
      </span>
    </div>
  );
}

function BrandPanel() {
  return (
    <aside className="relative hidden shrink-0 flex-col justify-between overflow-hidden bg-brand-deep px-10 py-12 lg:flex lg:w-[440px] xl:w-[560px] xl:px-14 xl:py-14">
      <span
        aria-hidden
        className="pointer-events-none absolute right-0 bottom-[104px] size-40 rounded-full border border-pink-300 opacity-[0.16]"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute right-0 bottom-[104px] size-60 rounded-full border border-pink-300 opacity-[0.16]"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute right-0 bottom-[104px] size-80 rounded-full border border-pink-300 opacity-[0.16]"
      />

      <div className="relative z-10 flex flex-col items-center gap-4">
        <div className="w-full max-w-[340px] rounded-xl bg-white px-6 py-4 shadow-sm">
          <img
            src="/brand/cc-banner.png"
            alt="Capacity Connect — Skills That Compound"
            className="max-w-full h-auto object-contain mx-auto"
          />
        </div>
      </div>

      <div className="relative z-10 flex flex-col gap-5">
        <p className="text-eyebrow text-pink-300 uppercase text-center">
          Enterprise learning
        </p>
        <p className="max-w-[448px] text-display-l text-inverse text-center">
          Skills that move public services forward.
        </p>
        <p className="max-w-[400px] text-body-m text-pink-200 text-center">
          One workspace for administrators, trainers and trainees to plan,
          deliver and measure learning.
        </p>

        <dl className="grid grid-cols-3 gap-4">
          {stats.map((stat, index) => (
            <div
              key={stat.label}
              className={cx('flex flex-col gap-1 items-center', index > 0 && 'pl-5')}
            >
              <dt className="text-h1 text-inverse">{stat.value}</dt>
              <dd className="text-caption text-pink-200">{stat.label}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="relative z-10 flex flex-col gap-2">
        <div className="h-px w-full bg-burgundy-600" />
        <div className="flex items-center justify-between gap-4 text-caption text-pink-200">
          <span>© 2026 Capacity Connect</span>
          <span>Privacy · Security · Support</span>
        </div>
      </div>
    </aside>
  );
}

export type AuthLayoutProps = {
  /** Mobile hero headline, shown inside the burgundy band. */
  heroTitle: string;
  /** Mobile hero supporting line. */
  heroSubtitle: string;
  /** Document title, without the product suffix. */
  pageTitle: string;
  children: ReactNode;
};

/**
 * Authentication frame.
 *
 * Desktop (lg and up): fixed brand panel beside a centred 420px form card.
 * Mobile: burgundy hero band above a flat 24px-gutter form sheet.
 */
export function AuthLayout({
  heroTitle,
  heroSubtitle,
  pageTitle,
  children,
}: AuthLayoutProps) {
  useEffect(() => {
    document.title = `${pageTitle} · Capacity Connect`;
  }, [pageTitle]);

  return (
    <div className="flex min-h-dvh flex-col bg-canvas lg:grid lg:grid-cols-[440px_1fr] xl:grid-cols-[560px_1fr]">
      <BrandPanel />

      <div className="flex min-h-dvh flex-1 flex-col">
        <div className="min-h-[296px] bg-brand-deep px-6 pt-12 pb-6 lg:hidden">
          <BrandLockup compact />
          <h1 className="mt-2.5 text-display-l text-inverse">{heroTitle}</h1>
          <p className="mt-2.5 max-w-[300px] text-body-m text-pink-200">
            {heroSubtitle}
          </p>
        </div>

        <main className="flex flex-1 items-start justify-center bg-canvas lg:items-center lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}