import { useEffect, useMemo, useState } from 'react';
import { Avatar, Badge, Card, Input, StatCard } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';

type Role = 'admin' | 'trainer' | 'trainee';

type Profile = {
  id: string;
  full_name: string | null;
  role: Role;
  created_at: string;
};

type Enrollment = { user_id: string; course_id: string };

type Attempt = {
  id: string;
  user_id: string;
  score: number | null;
};

function initialsFor(name: string, fallback: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback.slice(0, 2).toUpperCase();
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function AdminUsers() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [roleFilter, setRoleFilter] = useState<'all' | Role>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [profileRes, enrollmentRes, attemptRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id,full_name,role,created_at')
          .order('created_at', { ascending: true }),
        supabase.from('enrollments').select('user_id,course_id'),
        supabase.from('quiz_attempts').select('id,user_id,score'),
      ]);

      if (cancelled) return;

      const firstError =
        profileRes.error ?? enrollmentRes.error ?? attemptRes.error;

      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      setProfiles((profileRes.data ?? []) as Profile[]);
      setEnrollments((enrollmentRes.data ?? []) as Enrollment[]);
      setAttempts((attemptRes.data ?? []) as Attempt[]);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function changeRole(profile: Profile, role: Role) {
    if (profile.role === role) return;
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ role })
      .eq('id', profile.id);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setProfiles((current) =>
      current.map((item) => (item.id === profile.id ? { ...item, role } : item)),
    );
  }

  const rows = useMemo(() => {
    return profiles
      .filter((profile) => roleFilter === 'all' || profile.role === roleFilter)
      .filter((profile) => {
        const needle = search.trim().toLowerCase();
        if (!needle) return true;
        const name = profile.full_name?.toLowerCase() ?? '';
        return name.includes(needle) || profile.role.includes(needle);
      })
      .map((profile) => {
        const mine = attempts.filter((a) => a.user_id === profile.id);
        const scored = mine.filter((a) => a.score !== null);
        const name = profile.full_name?.trim() || `User ${profile.id.slice(0, 8)}`;

        return {
          profile,
          name,
          initials: initialsFor(profile.full_name ?? '', profile.id),
          courseCount: new Set(
            enrollments
              .filter((e) => e.user_id === profile.id)
              .map((e) => e.course_id),
          ).size,
          attemptCount: mine.length,
          average: scored.length
            ? Math.round(
                scored.reduce((t, a) => t + (a.score ?? 0), 0) / scored.length,
              )
            : null,
        };
      });
  }, [profiles, enrollments, attempts, roleFilter, search]);

  const count = (role: Role) =>
    profiles.filter((profile) => profile.role === role).length;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Admin workspace"
        title="Users"
        mobileTitle="Users"
        description="Everyone with access to the portal and their role."
        mobileDescription="Every portal account"
      />

      {loading ? (
        <Card className="p-6">
          <p className="text-body-m text-muted">Loading users…</p>
        </Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load users</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : (
        <>
          <section
            className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
            aria-label="User metrics"
          >
            <StatCard
              icon="users"
              label="All users"
              value={String(profiles.length)}
              delta="Portal accounts"
              deltaTone="neutral"
            />
            <StatCard
              icon="user"
              label="Trainers"
              value={String(count('trainer'))}
              delta="Teaching staff"
              deltaTone="neutral"
            />
            <StatCard
              icon="users"
              label="Trainees"
              value={String(count('trainee'))}
              delta="Enrolled learners"
              deltaTone="neutral"
            />
            <StatCard
              icon="sliders"
              label="Admins"
              value={String(count('admin'))}
              delta="Full access"
              deltaTone="neutral"
            />
          </section>

          <Card padding="none" className="p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <PanelHeading
                title="All users"
                description="Search, filter and change roles."
              />
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex w-[210px] flex-col gap-1.5">
                  <span className="text-caption text-muted">Search</span>
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Name or role"
                    aria-label="Search users"
                  />
                </label>
                <label className="flex min-w-[140px] flex-col gap-1.5">
                  <span className="text-caption text-muted">Role</span>
                  <select
                    value={roleFilter}
                    onChange={(event) =>
                      setRoleFilter(event.target.value as 'all' | Role)
                    }
                    className="h-[42px] rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent"
                  >
                    <option value="all">All roles</option>
                    <option value="admin">Admin</option>
                    <option value="trainer">Trainer</option>
                    <option value="trainee">Trainee</option>
                  </select>
                </label>
              </div>
            </div>

            {rows.length === 0 ? (
              <p className="px-1 py-10 text-center text-body-s text-muted">
                No users match this filter.
              </p>
            ) : (
              <>
                <div className="mt-4 hidden overflow-x-auto lg:block">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-line bg-subtle text-eyebrow text-muted uppercase">
                        <th className="px-4 py-2.5 font-normal">User</th>
                        <th className="px-4 py-2.5 font-normal">Joined</th>
                        <th className="px-4 py-2.5 font-normal">Courses</th>
                        <th className="px-4 py-2.5 font-normal">Attempts</th>
                        <th className="px-4 py-2.5 font-normal">Average</th>
                        <th className="px-4 py-2.5 font-normal">Role</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr
                          key={row.profile.id}
                          className="border-b border-line last:border-b-0 hover:bg-subtle"
                        >
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <Avatar initials={row.initials} size={32} />
                              <div className="min-w-0">
                                <p className="truncate text-label-s text-ink">
                                  {row.name}
                                </p>
                                <p className="text-caption text-muted">
                                  {row.profile.id.slice(0, 8)}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-caption text-muted">
                            {new Date(row.profile.created_at).toLocaleDateString(
                              'en-GB',
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-label-s text-ink">
                            {row.courseCount}
                          </td>
                          <td className="px-4 py-3.5 text-label-s text-ink">
                            {row.attemptCount}
                          </td>
                          <td className="px-4 py-3.5">
                            {row.average === null ? (
                              <span className="text-caption text-muted">—</span>
                            ) : (
                              <Badge
                                tone={row.average >= 70 ? 'success' : 'warning'}
                              >
                                {row.average}%
                              </Badge>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <select
                              value={row.profile.role}
                              onChange={(event) =>
                                void changeRole(
                                  row.profile,
                                  event.target.value as Role,
                                )
                              }
                              aria-label={`Role for ${row.name}`}
                              className="h-9 rounded-md border border-line bg-surface px-2 text-body-s text-ink outline-none focus:border-accent"
                            >
                              <option value="admin">Admin</option>
                              <option value="trainer">Trainer</option>
                              <option value="trainee">Trainee</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 flex flex-col gap-3 lg:hidden">
                  {rows.map((row) => (
                    <div
                      key={row.profile.id}
                      className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4"
                    >
                      <div className="flex items-center gap-2.5">
                        <Avatar initials={row.initials} size={32} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-label-s text-ink">
                              {row.name}
                            </p>
                            <Badge
                              tone={
                                row.profile.role === 'admin'
                                  ? 'brand'
                                  : row.profile.role === 'trainer'
                                    ? 'success'
                                    : 'neutral'
                              }
                            >
                              {row.profile.role}
                            </Badge>
                          </div>
                          <p className="text-caption text-muted">
                            {row.courseCount} course
                            {row.courseCount === 1 ? '' : 's'} ·{' '}
                            {row.attemptCount} attempt
                            {row.attemptCount === 1 ? '' : 's'}
                          </p>
                        </div>
                        {row.average === null ? null : (
                          <Badge
                            tone={row.average >= 70 ? 'success' : 'warning'}
                          >
                            {row.average}%
                          </Badge>
                        )}
                      </div>
                      <select
                        value={row.profile.role}
                        onChange={(event) =>
                          void changeRole(
                            row.profile,
                            event.target.value as Role,
                          )
                        }
                        aria-label={`Role for ${row.name}`}
                        className="h-10 rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent"
                      >
                        <option value="admin">Admin</option>
                        <option value="trainer">Trainer</option>
                        <option value="trainee">Trainee</option>
                      </select>
                    </div>
                  ))}
                </div>
              </>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
