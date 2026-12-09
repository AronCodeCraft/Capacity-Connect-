import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Avatar, Badge, Button, Card, Input, StatCard } from '../../components/ui';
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

function initialsFor(name: string, fallback: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback.slice(0, 2).toUpperCase();
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function TraineeProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [courseCount, setCourseCount] = useState(0);
  const [attemptCount, setAttemptCount] = useState(0);
  const [averageScore, setAverageScore] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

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

      const [profileRes, enrollmentRes, attemptRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id,full_name,role,created_at')
          .eq('id', user.id)
          .maybeSingle(),
        supabase.from('enrollments').select('course_id'),
        supabase
          .from('quiz_attempts')
          .select('score,completed_at')
          .eq('user_id', user.id),
      ]);

      if (cancelled) return;

      const firstError =
        profileRes.error ?? enrollmentRes.error ?? attemptRes.error;

      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      const row = (profileRes.data as Profile | null) ?? null;
      setProfile(row);
      setFullName(row?.full_name ?? '');
      setCourseCount(
        new Set(
          ((enrollmentRes.data ?? []) as { course_id: string }[]).map(
            (item) => item.course_id,
          ),
        ).size,
      );

      const completed = (
        (attemptRes.data ?? []) as { score: number | null; completed_at: string | null }[]
      ).filter((attempt) => attempt.completed_at);
      const scored = completed.filter((attempt) => attempt.score !== null);

      setAttemptCount(completed.length);
      setAverageScore(
        scored.length
          ? Math.round(
              scored.reduce(
                (total, attempt) => total + (attempt.score ?? 0),
                0,
              ) / scored.length,
            )
          : 0,
      );
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || saving) return;
    setSaved(false);
    setError(null);
    setSaving(true);

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ full_name: fullName.trim() || null })
      .eq('id', profile.id);

    if (updateError) {
      setError(updateError.message);
      setSaving(false);
      return;
    }

    setProfile({ ...profile, full_name: fullName.trim() || null });
    setSaved(true);
    setSaving(false);
  }

  const displayName = profile?.full_name?.trim() || email || 'Trainee';
  const initials = initialsFor(profile?.full_name ?? '', email || 'TR');
  const roleLabel = profile?.role
    ? profile.role.charAt(0).toUpperCase() + profile.role.slice(1)
    : 'Trainee';
  const memberSince = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '—';

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title="Profile"
        mobileTitle="Profile"
        description="Manage your trainee account and see your learning summary."
        mobileDescription="Your trainee account"
      />

      {loading ? (
        <Card className="p-6">
          <p className="text-body-m text-muted">Loading profile…</p>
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
            aria-label="Learning summary"
          >
            <MobileKpi label="Courses" value={String(courseCount)} meta="Enrolled" />
            <MobileKpi
              label="Assessments"
              value={String(attemptCount)}
              meta="Completed"
            />
            <MobileKpi
              label="Average"
              value={`${averageScore}%`}
              meta="Scored attempts"
            />
          </section>

          <section
            className="hidden grid-cols-3 gap-3 lg:grid lg:gap-4"
            aria-label="Learning summary"
          >
            <StatCard
              icon="book"
              label="Courses"
              value={String(courseCount)}
              delta="Enrolled"
              deltaTone="neutral"
            />
            <StatCard
              icon="file"
              label="Assessments"
              value={String(attemptCount)}
              delta="Completed"
              deltaTone="neutral"
            />
            <StatCard
              icon="award"
              label="Average"
              value={`${averageScore}%`}
              delta="Scored attempts"
              deltaTone="neutral"
            />
          </section>

          <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
            <Card className="flex min-w-0 flex-col gap-4 p-5 lg:p-6">
              <div className="flex items-center gap-3">
                <Avatar initials={initials} size={56} />
                <div className="min-w-0">
                  <h3 className="truncate text-h3 text-ink">{displayName}</h3>
                  <p className="truncate text-body-s text-muted">
                    {email || 'No email on file'}
                  </p>
                </div>
                <Badge tone="brand">{roleLabel}</Badge>
              </div>

              <form onSubmit={save} className="flex flex-col gap-3">
                <Input
                  label="Full name"
                  value={fullName}
                  onChange={(event) => {
                    setFullName(event.target.value);
                    setSaved(false);
                  }}
                  placeholder="Enter your full name"
                  autoComplete="name"
                />
                {saved && (
                  <p className="text-caption text-success">Profile saved.</p>
                )}
                <div className="flex justify-end">
                  <Button type="submit" disabled={saving}>
                    {saving ? 'Saving…' : 'Save changes'}
                  </Button>
                </div>
              </form>
            </Card>

            <Card className="flex min-w-0 flex-col gap-4 p-5 lg:p-6">
              <PanelHeading
                title="Account"
                description="Your sign-in and workspace details."
              />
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
                  <dd className="text-label-s text-ink">Trainee portal</dd>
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
