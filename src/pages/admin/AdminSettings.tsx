import { useEffect, useState } from 'react';
import { Avatar, Badge, Card, StatCard } from '../../components/ui';
import { MobileKpi } from '../../components/dashboard/DashboardUI';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { SignOutButton } from '../../components/auth/SignOutButton';
import { supabase } from '../../lib/supabase';

type Profile = {
  id: string;
  full_name: string | null;
  role: string;
  created_at: string;
};

const FEEDBACK_FORM_URL = import.meta.env.VITE_FEEDBACK_FORM_URL as
  | string
  | undefined;

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;

function initialsFor(name: string, fallback: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback.slice(0, 2).toUpperCase();
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function AdminSettings() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState('');
  const [counts, setCounts] = useState({ users: 0, courses: 0, quizzes: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (cancelled) return;

      if (userError || !user) {
        setError('Your session has expired. Sign in again.');
        setLoading(false);
        return;
      }

      setEmail(user.email ?? '');

      const [profileRes, userRes, courseRes, quizRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id,full_name,role,created_at')
          .eq('id', user.id)
          .maybeSingle(),
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('courses').select('id', { count: 'exact', head: true }),
        supabase.from('quizzes').select('id', { count: 'exact', head: true }),
      ]);

      if (cancelled) return;

      const firstError =
        profileRes.error ?? userRes.error ?? courseRes.error ?? quizRes.error;

      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      setProfile((profileRes.data as Profile | null) ?? null);
      setCounts({
        users: userRes.count ?? 0,
        courses: courseRes.count ?? 0,
        quizzes: quizRes.count ?? 0,
      });
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const name = profile?.full_name?.trim() || email || 'Administrator';
  const initials = initialsFor(profile?.full_name ?? '', email || 'AD');
  const roleLabel = profile?.role
    ? profile.role.charAt(0).toUpperCase() + profile.role.slice(1)
    : 'Admin';
  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '—';
  const projectHost = SUPABASE_URL
    ? new URL(SUPABASE_URL).host
    : 'Not configured';

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Admin workspace"
        title="Settings"
        mobileTitle="Settings"
        description="Your administrator account and the portal configuration."
        mobileDescription="Account and portal setup"
      />

      {loading ? (
        <Card className="p-6">
          <p className="text-body-m text-muted">Loading settings…</p>
        </Card>
      ) : (
        <>
          {error && (
            <div
              role="alert"
              className="rounded-md border border-danger bg-surface p-3.5 text-body-s text-danger"
            >
              {error}
            </div>
          )}

          <section
            className="grid grid-cols-3 gap-3 lg:hidden"
            aria-label="Portal summary"
          >
            <MobileKpi label="Users" value={String(counts.users)} meta="Portal accounts" />
            <MobileKpi label="Courses" value={String(counts.courses)} meta="Published" />
            <MobileKpi label="Assessments" value={String(counts.quizzes)} meta="Quizzes" />
          </section>

          <section
            className="hidden grid-cols-3 gap-3 lg:grid lg:gap-4"
            aria-label="Portal summary"
          >
            <StatCard
              icon="users"
              label="Users"
              value={String(counts.users)}
              delta="Portal accounts"
              deltaTone="neutral"
            />
            <StatCard
              icon="book"
              label="Courses"
              value={String(counts.courses)}
              delta="Published"
              deltaTone="neutral"
            />
            <StatCard
              icon="file"
              label="Assessments"
              value={String(counts.quizzes)}
              delta="Quizzes"
              deltaTone="neutral"
            />
          </section>

          <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
            <Card className="flex min-w-0 flex-col gap-4 p-5 lg:p-6">
              <div className="flex items-center gap-3">
                <Avatar initials={initials} size={56} />
                <div className="min-w-0">
                  <h3 className="truncate text-h3 text-ink">{name}</h3>
                  <p className="truncate text-body-s text-muted">
                    {email || 'No email on file'}
                  </p>
                </div>
                <Badge tone="brand">{roleLabel}</Badge>
              </div>

              <dl className="flex flex-col divide-y divide-line">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-body-s text-muted">Email</dt>
                  <dd className="min-w-0 truncate text-label-s text-ink">
                    {email || '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-body-s text-muted">Role</dt>
                  <dd>
                    <Badge tone="brand">{roleLabel}</Badge>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-body-s text-muted">Member since</dt>
                  <dd className="text-label-s text-ink">{memberSince}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-body-s text-muted">Workspace</dt>
                  <dd className="text-label-s text-ink">Admin portal</dd>
                </div>
              </dl>
            </Card>

            <Card className="flex min-w-0 flex-col gap-4 p-5 lg:p-6">
              <PanelHeading
                title="Portal configuration"
                description="Environment values this build is using."
              />
              <dl className="flex flex-col divide-y divide-line">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-body-s text-muted">Database</dt>
                  <dd className="min-w-0 truncate text-label-s text-ink">
                    {projectHost}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-body-s text-muted">Course feedback</dt>
                  <dd>
                    {FEEDBACK_FORM_URL ? (
                      <a
                        href={FEEDBACK_FORM_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="text-label-s text-accent hover:underline"
                      >
                        Google Form linked
                      </a>
                    ) : (
                      <Badge tone="warning">Not configured</Badge>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-body-s text-muted">Assessment engine</dt>
                  <dd className="text-label-s text-ink">Built-in quizzes</dd>
                </div>
              </dl>
              <div className="mt-auto border-t border-line pt-4">
                <SignOutButton />
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
