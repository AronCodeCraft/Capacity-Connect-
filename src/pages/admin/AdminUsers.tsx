import { useEffect, useMemo, useState } from 'react';
import { Avatar, Badge, Button, Card, Input, StatCard } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;

type Role = 'admin' | 'trainer' | 'trainee';

type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: Role;
  created_at: string;
};

type Enrollment = { user_id: string; course_id: string };

type Attempt = {
  id: string;
  user_id: string;
  score: number | null;
};

type CreatedTrainee = {
  user_id: string;
  email: string;
  password: string;
  full_name: string;
  message: string;
};

function initialsFor(name: string, fallback: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback.slice(0, 2).toUpperCase();
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function generatePassword() {
  const words = ['Learn', 'Train', 'Skill', 'Focus', 'Grow', 'Work'];
  const word = words[Math.floor(Math.random() * words.length)];
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  return `${word}${digits}!`;
}

export function AdminUsers() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [activeMap, setActiveMap] = useState<Record<string, boolean> | null>(
    null,
  );
  const [roleFilter, setRoleFilter] = useState<'all' | Role>('all');
  const [search, setSearch] = useState('');
  const [emailAvailable, setEmailAvailable] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedTrainee | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const {
        data: { user: currentUser },
      } = await supabase.auth.getUser();

      if (cancelled) return;
      setCurrentUserId(currentUser?.id ?? null);

      const [profileRes, enrollmentRes, attemptRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: true }),
        supabase.from('enrollments').select('user_id,course_id'),
        supabase.from('quiz_attempts').select('id,user_id,score'),
      ]);

      if (cancelled) return;

      if (profileRes.error) {
        setError(profileRes.error.message);
        setLoading(false);
        return;
      }

      const profileRows = (profileRes.data ?? []) as unknown as Profile[];
      // The optional email column only exists after add-profile-email.sql.
      const hasEmail =
        profileRows.length === 0 ||
        Object.prototype.hasOwnProperty.call(profileRows[0], 'email');

      const firstError = enrollmentRes.error ?? attemptRes.error;

      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      setProfiles(profileRows);
      setEmailAvailable(hasEmail);
      setEnrollments((enrollmentRes.data ?? []) as Enrollment[]);
      setAttempts((attemptRes.data ?? []) as Attempt[]);

      // The active flag arrives with the Phase 7 SQL. If the column is not
      // there yet the page still works, the toggle is just hidden.
      const activeRes = await supabase.from('profiles').select('id,is_active');
      if (!cancelled && !activeRes.error) {
        const map: Record<string, boolean> = {};
        for (const row of activeRes.data ?? []) {
          map[row.id as string] = Boolean((row as { is_active: boolean }).is_active);
        }
        setActiveMap(map);
      }

      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function changeRole(profile: Profile, role: Role) {
    if (profile.role === role) return;

    if (profile.id === currentUserId && role !== 'admin') {
      setError('You cannot remove your own administrator role.');
      return;
    }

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

  async function toggleActive(profile: Profile) {
    if (!activeMap) return;

    if (profile.id === currentUserId) {
      setError('You cannot deactivate your own account.');
      return;
    }

    const next = !activeMap[profile.id];
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ is_active: next })
      .eq('id', profile.id);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setActiveMap((current) =>
      current ? { ...current, [profile.id]: next } : current,
    );
  }

  async function createTrainee() {
    if (!newEmail.trim() || !newName.trim() || !newPassword || creating) return;

    setCreating(true);
    setCreateError(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;

      if (!accessToken) {
        setCreateError('Your session has expired. Sign in again.');
        setCreating(false);
        return;
      }

      const res = await fetch(`${SUPABASE_URL}/functions/v1/create-trainee`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          email: newEmail.trim(),
          full_name: newName.trim(),
          password: newPassword,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setCreateError(data.error || 'Could not create the trainee account.');
        setCreating(false);
        return;
      }

      setCreated({
        user_id: data.user_id,
        email: data.email,
        password: data.password,
        full_name: data.full_name,
        message: data.message,
      });
      setNewEmail('');
      setNewName('');
      setNewPassword('');
      setShowCreateModal(false);
      setCopied(false);

      const { data: profilesData } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: true });
      setProfiles((profilesData ?? []) as unknown as Profile[]);

      const { data: enrollmentData } = await supabase
        .from('enrollments')
        .select('user_id,course_id');
      setEnrollments((enrollmentData ?? []) as Enrollment[]);
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'Network error — please retry.',
      );
    } finally {
      setCreating(false);
    }
  }

  async function copyCredentials() {
    if (!created) return;
    const text = `Email: ${created.email}\nPassword: ${created.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const rows = useMemo(() => {
    return profiles
      .filter((profile) => roleFilter === 'all' || profile.role === roleFilter)
      .filter((profile) => {
        const needle = search.trim().toLowerCase();
        if (!needle) return true;
        const name = profile.full_name?.toLowerCase() ?? '';
        const email = profile.email?.toLowerCase() ?? '';
        return (
          name.includes(needle) ||
          email.includes(needle) ||
          profile.role.includes(needle)
        );
      })
      .map((profile) => {
        const mine = attempts.filter((a) => a.user_id === profile.id);
        const scored = mine.filter((a) => a.score !== null);
        const name = profile.full_name?.trim() || `User ${profile.id.slice(0, 8)}`;

        return {
          profile,
          name,
          initials: initialsFor(profile.full_name ?? '', profile.id),
          isActive: activeMap ? activeMap[profile.id] !== false : true,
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
  }, [profiles, enrollments, attempts, roleFilter, search, activeMap]);

  const count = (role: Role) =>
    profiles.filter((profile) => profile.role === role).length;

  const inactiveCount = activeMap
    ? profiles.filter((profile) => activeMap[profile.id] === false).length
    : 0;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Admin workspace"
        title="Users"
        mobileTitle="Users"
        description="Everyone with access to the portal and their role."
        mobileDescription="Every portal account"
        actions={
          <Button onClick={() => setShowCreateModal(true)}>Create Trainee</Button>
        }
      />

      {created && (
        <Card padding="none" className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-eyebrow text-accent uppercase">
                Account created
              </p>
              <h3 className="mt-1 text-h3 text-ink">
                {created.full_name} can now sign in
              </h3>
              <p className="mt-1 text-body-s text-muted">
                Give these details to the trainee. Copy them now — the password
                is not shown again.
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={copyCredentials}>
                {copied ? 'Copied' : 'Copy credentials'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setCreated(null);
                  setCopied(false);
                }}
              >
                Dismiss
              </Button>
            </div>
          </div>

          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-line bg-subtle p-3">
              <dt className="text-caption text-muted">Email</dt>
              <dd className="mt-1 break-all text-label-s text-ink">
                {created.email}
              </dd>
            </div>
            <div className="rounded-md border border-line bg-subtle p-3">
              <dt className="text-caption text-muted">Password</dt>
              <dd className="mt-1 break-all text-label-s text-ink">
                {created.password}
              </dd>
            </div>
          </dl>
        </Card>
      )}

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

          {inactiveCount > 0 && (
            <p className="text-body-s text-muted">
              {inactiveCount} account{inactiveCount === 1 ? '' : 's'} deactivated
              — they cannot sign in until reactivated.
            </p>
          )}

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
                    placeholder="Name, email or role"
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

            {!emailAvailable && (
              <p className="mt-4 rounded-md border border-line bg-subtle p-3 text-caption text-muted">
                Email addresses will appear here once the one-time{' '}
                <span className="font-medium text-ink">add-profile-email.sql</span>{' '}
                migration has been run in Supabase.
              </p>
            )}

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
                        <th className="px-4 py-2.5 font-normal">Email</th>
                        <th className="px-4 py-2.5 font-normal">Joined</th>
                        <th className="px-4 py-2.5 font-normal">Courses</th>
                        <th className="px-4 py-2.5 font-normal">Attempts</th>
                        <th className="px-4 py-2.5 font-normal">Average</th>
                        <th className="px-4 py-2.5 font-normal">Status</th>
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
                          <td className="px-4 py-3.5 text-body-s text-muted">
                            {row.profile.email?.trim() || '—'}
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
                            <div className="flex items-center gap-2">
                              <Badge
                                tone={row.isActive ? 'success' : 'danger'}
                              >
                                {row.isActive ? 'Active' : 'Inactive'}
                              </Badge>
                              {activeMap && row.profile.role !== 'admin' && row.profile.id !== currentUserId && (
                                <button
                                  type="button"
                                  onClick={() => void toggleActive(row.profile)}
                                  className="text-label-s text-accent hover:underline"
                                >
                                  {row.isActive ? 'Deactivate' : 'Reactivate'}
                                </button>
                              )}
                            </div>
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
                              disabled={row.profile.id === currentUserId}
                              title={
                                row.profile.id === currentUserId
                                  ? 'You cannot change your own role'
                                  : undefined
                              }
                              aria-label={`Role for ${row.name}`}
                              className="h-9 rounded-md border border-line bg-surface px-2 text-body-s text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60"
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
                            <Badge tone={row.isActive ? 'success' : 'danger'}>
                              {row.isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </div>
                          {row.profile.email && (
                            <p className="truncate text-caption text-muted">
                              {row.profile.email}
                            </p>
                          )}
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
                        disabled={row.profile.id === currentUserId}
                        title={
                          row.profile.id === currentUserId
                            ? 'You cannot change your own role'
                            : undefined
                        }
                        aria-label={`Role for ${row.name}`}
                        className="h-10 rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <option value="admin">Admin</option>
                        <option value="trainer">Trainer</option>
                        <option value="trainee">Trainee</option>
                      </select>
                      {activeMap && row.profile.role !== 'admin' && row.profile.id !== currentUserId && (
                        <button
                          type="button"
                          onClick={() => void toggleActive(row.profile)}
                          className="self-start text-label-s text-accent hover:underline"
                        >
                          {row.isActive ? 'Deactivate account' : 'Reactivate account'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </Card>
        </>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-surface p-6 shadow-xl">
            <h2 className="mb-1 text-h3 text-ink">Create Trainee</h2>
            <p className="mb-4 text-body-s text-muted">
              The account is created in Supabase straight away. The email and
              password are shown to you afterwards so you can pass them to the
              trainee.
            </p>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void createTrainee();
              }}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="create-trainee-name"
                  className="mb-1 block text-label-s text-ink"
                >
                  Full name
                </label>
                <Input
                  id="create-trainee-name"
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder="Alex Raj"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="create-trainee-email"
                  className="mb-1 block text-label-s text-ink"
                >
                  Email
                </label>
                <Input
                  id="create-trainee-email"
                  type="email"
                  value={newEmail}
                  onChange={(event) => setNewEmail(event.target.value)}
                  placeholder="trainee@company.com"
                  required
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label
                    htmlFor="create-trainee-password"
                    className="block text-label-s text-ink"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setNewPassword(generatePassword())}
                    className="text-label-s text-accent hover:underline"
                  >
                    Generate
                  </button>
                </div>
                <Input
                  id="create-trainee-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  required
                />
              </div>

              {createError && (
                <p className="text-label-s text-danger">{createError}</p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setShowCreateModal(false);
                    setCreateError(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={
                    creating ||
                    !newEmail.trim() ||
                    !newName.trim() ||
                    newPassword.length < 8
                  }
                >
                  {creating ? 'Creating…' : 'Create account'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
