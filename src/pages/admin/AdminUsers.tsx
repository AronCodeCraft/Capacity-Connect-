import { useEffect, useMemo, useRef, useState } from 'react';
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

type CreatedUser = {
  user_id: string;
  email: string;
  password: string;
  full_name: string;
  role: Role;
  message: string;
};

type BulkRow = { full_name: string; email: string; role: Role; password?: string; line: number };
type BulkResult = { line: number; email: string; full_name: string; role: Role; status: 'created' | 'failed'; message: string; password?: string };

function nameFromEmail(email: string | null | undefined) {
  const handle = email?.split('@')[0] ?? '';
  return handle
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(' ');
}

function displayName(fullName: string | null | undefined, email: string | null | undefined, id: string) {
  if (fullName?.trim()) return fullName.trim();
  return nameFromEmail(email) || `User ${id.slice(0, 8)}`;
}

function initialsFor(fullName: string | null | undefined, email: string | null | undefined, id: string) {
  const name = displayName(fullName, email, id);
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return id.slice(0, 2).toUpperCase();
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

function normalizeRole(value: string): Role | null {
  const v = value.trim().toLowerCase();
  if (v === 'admin' || v === 'trainer' || v === 'trainee') return v;
  return null;
}

function parseCsv(text: string): { rows: BulkRow[]; errors: string[] } {
  const rows: string[][] = [];
  let cur: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') { field += '"'; i++; continue; }
      if (ch === '"') { inQuotes = false; continue; }
      field += ch;
      continue;
    }
    if (ch === '"') { inQuotes = true; continue; }
    if (ch === ',') { cur.push(field); field = ''; continue; }
    if (ch === '\n') { cur.push(field); rows.push(cur); cur = []; field = ''; continue; }
    if (ch === '\r') continue;
    field += ch;
  }
  if (field.length > 0 || cur.length > 0) { cur.push(field); rows.push(cur); }

  const clean = rows.filter((r) => r.some((c) => c.trim().length > 0));
  if (clean.length === 0) return { rows: [], errors: ['CSV file is empty.'] };

  const header = clean[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => header.indexOf(name);
  const iName = idx('full_name');
  const iEmail = idx('email');
  const iRole = idx('role');
  const iPassword = idx('password');
  if (iName < 0 || iEmail < 0 || iRole < 0) {
    return { rows: [], errors: ['CSV header must include: full_name,email,role (password optional).'] };
  }

  const out: BulkRow[] = [];
  const errors: string[] = [];
  for (let r = 1; r < clean.length; r++) {
    const line = r + 1;
    const row = clean[r];
    const full_name = (row[iName] ?? '').trim();
    const email = (row[iEmail] ?? '').trim().toLowerCase();
    const role = normalizeRole(row[iRole] ?? '');
    const password = iPassword >= 0 ? (row[iPassword] ?? '').trim() : '';
    if (!full_name && !email && !(row[iRole] ?? '').trim()) continue;
    if (!full_name) { errors.push(`Line ${line}: full_name is required.`); continue; }
    if (!email || !email.includes('@')) { errors.push(`Line ${line}: valid email is required.`); continue; }
    if (!role) { errors.push(`Line ${line}: role must be admin, trainer, or trainee.`); continue; }
    if (password && password.length < 8) { errors.push(`Line ${line}: password must be at least 8 characters.`); continue; }
    out.push({ full_name, email, role, password: password || undefined, line });
  }
  if (out.length === 0 && errors.length === 0) errors.push('No valid data rows found.');
  return { rows: out, errors };
}

function downloadText(filename: string, content: string, type = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AdminUsers() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [activeMap, setActiveMap] = useState<Record<string, boolean> | null>(null);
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
  const [newRole, setNewRole] = useState<Role>('trainee');
  const [createError, setCreateError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedUser | null>(null);
  const [copied, setCopied] = useState(false);

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkRows, setBulkRows] = useState<BulkRow[]>([]);
  const [bulkErrors, setBulkErrors] = useState<string[]>([]);
  const [bulkResults, setBulkResults] = useState<BulkResult[]>([]);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ done: 0, total: 0 });
  const bulkFileRef = useRef<HTMLInputElement | null>(null);

  async function loadUsers() {
    setLoading(true);
    setError(null);
    const { data: { user: currentUser } } = await supabase.auth.getUser();
    setCurrentUserId(currentUser?.id ?? null);

    const [profileRes, enrollmentRes, attemptRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: true }),
      supabase.from('enrollments').select('user_id,course_id'),
      supabase.from('quiz_attempts').select('id,user_id,score'),
    ]);

    if (profileRes.error) {
      setError(profileRes.error.message);
      setLoading(false);
      return;
    }

    const profileRows = (profileRes.data ?? []) as unknown as Profile[];
    const hasEmail = profileRows.length === 0 || Object.prototype.hasOwnProperty.call(profileRows[0], 'email');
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

    const activeRes = await supabase.from('profiles').select('id,is_active');
    if (!activeRes.error) {
      const map: Record<string, boolean> = {};
      for (const row of activeRes.data ?? []) {
        map[row.id as string] = Boolean((row as { is_active: boolean }).is_active);
      }
      setActiveMap(map);
    }
    setLoading(false);
  }

  useEffect(() => { void loadUsers(); }, []);

  async function changeRole(profile: Profile, role: Role) {
    if (profile.role === role) return;
    if (profile.id === currentUserId && role !== 'admin') {
      setError('You cannot remove your own administrator role.');
      return;
    }
    const { error: updateError } = await supabase.from('profiles').update({ role }).eq('id', profile.id);
    if (updateError) { setError(updateError.message); return; }
    setProfiles((current) => current.map((item) => (item.id === profile.id ? { ...item, role } : item)));
  }

  async function toggleActive(profile: Profile) {
    if (!activeMap) return;
    if (profile.id === currentUserId) { setError('You cannot deactivate your own account.'); return; }
    const next = !activeMap[profile.id];
    const { error: updateError } = await supabase.from('profiles').update({ is_active: next }).eq('id', profile.id);
    if (updateError) { setError(updateError.message); return; }
    setActiveMap((current) => (current ? { ...current, [profile.id]: next } : current));
  }

  async function createUser() {
    if (!newEmail.trim() || !newName.trim() || !newPassword || creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) { setCreateError('Your session has expired. Sign in again.'); setCreating(false); return; }
      const res = await fetch(`${SUPABASE_URL}/functions/v1/create-user`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ email: newEmail.trim(), full_name: newName.trim(), password: newPassword, role: newRole }),
      });
      const data = await res.json();
      if (!res.ok) { setCreateError(data.error || 'Could not create the user account.'); setCreating(false); return; }
      setCreated({ user_id: data.user_id, email: data.email, password: data.password, full_name: data.full_name, role: (data.role as Role) || newRole, message: data.message });
      setNewEmail(''); setNewName(''); setNewPassword(''); setNewRole('trainee'); setShowCreateModal(false); setCopied(false);
      await loadUsers();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Network error - please retry.');
    } finally { setCreating(false); }
  }

  async function copyCredentials() {
    if (!created) return;
    const text = `Name: ${created.full_name}\nEmail: ${created.email}\nRole: ${created.role}\nPassword: ${created.password}`;
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); }
  }

  async function onBulkFile(file: File | null) {
    setBulkRows([]); setBulkErrors([]); setBulkResults([]);
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsv(text);
    setBulkRows(parsed.rows);
    setBulkErrors(parsed.errors);
  }

  async function runBulkImport() {
    if (bulkRows.length === 0 || bulkRunning) return;
    setBulkRunning(true); setBulkResults([]); setBulkProgress({ done: 0, total: bulkRows.length });
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken) { setBulkErrors(['Your session has expired. Sign in again.']); setBulkRunning(false); return; }
    const results: BulkResult[] = [];
    for (let i = 0; i < bulkRows.length; i++) {
      const row = bulkRows[i];
      const password = row.password || generatePassword();
      try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/create-user`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({ email: row.email, full_name: row.full_name, password, role: row.role }),
        });
        const data = await res.json();
        if (!res.ok) {
          results.push({ line: row.line, email: row.email, full_name: row.full_name, role: row.role, status: 'failed', message: data.error || 'Failed to create user.' });
        } else {
          results.push({ line: row.line, email: row.email, full_name: row.full_name, role: row.role, status: 'created', message: data.message || 'Created.', password: data.password || password });
        }
      } catch (e) {
        results.push({ line: row.line, email: row.email, full_name: row.full_name, role: row.role, status: 'failed', message: e instanceof Error ? e.message : 'Network error.' });
      }
      setBulkProgress({ done: i + 1, total: bulkRows.length });
      setBulkResults([...results]);
    }
    setBulkRunning(false);
    await loadUsers();
  }

  function downloadBulkTemplate() {
    downloadText('capacity-connect-users-template.csv', 'full_name,email,role,password\nAlex Raj,alex.raj@example.com,trainee,AlexRaj@2026\nPriya Nair,priya.nair@example.com,trainer,\n');
  }

  function downloadBulkResults() {
    const header = ['line', 'full_name', 'email', 'role', 'status', 'message', 'password'];
    const lines = bulkResults.map((r) => [r.line, r.full_name, r.email, r.role, r.status, r.message, r.password ?? ''].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    downloadText('capacity-connect-user-import-results.csv', [header.join(','), ...lines].join('\n'));
  }

  const rows = useMemo(() => {
    return profiles
      .filter((profile) => roleFilter === 'all' || profile.role === roleFilter)
      .filter((profile) => {
        const needle = search.trim().toLowerCase();
        if (!needle) return true;
        const name = profile.full_name?.toLowerCase() ?? '';
        const email = profile.email?.toLowerCase() ?? '';
        return name.includes(needle) || email.includes(needle) || profile.role.includes(needle);
      })
      .map((profile) => {
        const mine = attempts.filter((a) => a.user_id === profile.id);
        const scored = mine.filter((a) => a.score !== null);
        const name = displayName(profile.full_name, profile.email, profile.id);
        return {
          profile,
          name,
          initials: initialsFor(profile.full_name, profile.email, profile.id),
          isActive: activeMap ? activeMap[profile.id] !== false : true,
          courseCount: new Set(enrollments.filter((e) => e.user_id === profile.id).map((e) => e.course_id)).size,
          attemptCount: mine.length,
          average: scored.length ? Math.round(scored.reduce((t, a) => t + (a.score ?? 0), 0) / scored.length) : null,
        };
      });
  }, [profiles, enrollments, attempts, roleFilter, search, activeMap]);

  const count = (role: Role) => profiles.filter((profile) => profile.role === role).length;
  const inactiveCount = activeMap ? profiles.filter((profile) => activeMap[profile.id] === false).length : 0;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Admin workspace"
        title="Users"
        mobileTitle="Users"
        description="Manage portal access, roles, activation, and onboarding."
        mobileDescription="Manage portal accounts"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setShowBulkModal(true)}>Bulk import CSV</Button>
            <Button onClick={() => setShowCreateModal(true)}>Create user</Button>
          </div>
        }
      />

      {created && (
        <Card padding="none" className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-eyebrow text-accent uppercase">Account created</p>
              <h3 className="mt-1 text-h3 text-ink">{created.full_name} can now sign in</h3>
              <p className="mt-1 text-body-s text-muted">Give these details to the user. Copy them now - the password is not shown again.</p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => void copyCredentials()}>{copied ? 'Copied' : 'Copy credentials'}</Button>
              <Button variant="ghost" size="sm" onClick={() => { setCreated(null); setCopied(false); }}>Dismiss</Button>
            </div>
          </div>
          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-md border border-line bg-subtle p-3"><dt className="text-caption text-muted">Email</dt><dd className="mt-1 break-all text-label-s text-ink">{created.email}</dd></div>
            <div className="rounded-md border border-line bg-subtle p-3"><dt className="text-caption text-muted">Role</dt><dd className="mt-1 text-label-s text-ink capitalize">{created.role}</dd></div>
            <div className="rounded-md border border-line bg-subtle p-3"><dt className="text-caption text-muted">Password</dt><dd className="mt-1 break-all text-label-s text-ink">{created.password}</dd></div>
          </dl>
        </Card>
      )}

      {loading ? (
        <Card className="p-6"><p className="text-body-m text-muted">Loading users.</p></Card>
      ) : error ? (
        <Card className="p-6"><p className="text-label-m text-danger">Could not load users</p><p className="mt-1 text-body-s text-muted">{error}</p></Card>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="User metrics">
            <StatCard icon="users" label="All users" value={String(profiles.length)} delta="Portal accounts" deltaTone="neutral" />
            <StatCard icon="user" label="Trainers" value={String(count('trainer'))} delta="Teaching staff" deltaTone="neutral" />
            <StatCard icon="users" label="Trainees" value={String(count('trainee'))} delta="Enrolled learners" deltaTone="neutral" />
            <StatCard icon="sliders" label="Admins" value={String(count('admin'))} delta="Full access" deltaTone="neutral" />
          </section>

          {inactiveCount > 0 && (
            <p className="text-body-s text-muted">{inactiveCount} account{inactiveCount === 1 ? '' : 's'} deactivated - they cannot sign in until reactivated.</p>
          )}

          <Card padding="none" className="p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <PanelHeading title="All users" description="Search, filter, change roles, and manage activation." />
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex w-[210px] flex-col gap-1.5">
                  <span className="text-caption text-muted">Search</span>
                  <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, email or role" aria-label="Search users" />
                </label>
                <label className="flex min-w-[140px] flex-col gap-1.5">
                  <span className="text-caption text-muted">Role</span>
                  <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value as 'all' | Role)} className="h-[42px] rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent">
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
                Email addresses will appear here once the one-time <span className="font-medium text-ink">add-profile-email.sql</span> migration has been run in Supabase.
              </p>
            )}

            {rows.length === 0 ? (
              <p className="px-1 py-10 text-center text-body-s text-muted">No users match this filter.</p>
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
                        <tr key={row.profile.id} className="border-b border-line last:border-b-0 hover:bg-subtle">
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <Avatar initials={row.initials} size={32} />
                              <div className="min-w-0">
                                <p className="truncate text-label-s text-ink">{row.name}</p>
                                <p className="text-caption text-muted">{row.profile.id.slice(0, 8)}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-body-s text-muted">{row.profile.email?.trim() || '-'}</td>
                          <td className="px-4 py-3.5 text-caption text-muted">{new Date(row.profile.created_at).toLocaleDateString('en-GB')}</td>
                          <td className="px-4 py-3.5 text-label-s text-ink">{row.courseCount}</td>
                          <td className="px-4 py-3.5 text-label-s text-ink">{row.attemptCount}</td>
                          <td className="px-4 py-3.5">{row.average === null ? <span className="text-caption text-muted">-</span> : <Badge tone={row.average >= 70 ? 'success' : 'warning'}>{row.average}%</Badge>}</td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <Badge tone={row.isActive ? 'success' : 'danger'}>{row.isActive ? 'Active' : 'Inactive'}</Badge>
                              {activeMap && row.profile.role !== 'admin' && row.profile.id !== currentUserId && (
                                <button type="button" onClick={() => void toggleActive(row.profile)} className="text-label-s text-accent hover:underline">
                                  {row.isActive ? 'Deactivate' : 'Reactivate'}
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <select value={row.profile.role} onChange={(event) => void changeRole(row.profile, event.target.value as Role)} disabled={row.profile.id === currentUserId} title={row.profile.id === currentUserId ? 'You cannot change your own role' : undefined} aria-label={`Role for ${row.name}`} className="h-9 rounded-md border border-line bg-surface px-2 text-body-s text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60">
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
                    <div key={row.profile.id} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
                      <div className="flex items-center gap-2.5">
                        <Avatar initials={row.initials} size={32} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="truncate text-label-s text-ink">{row.name}</p>
                            <Badge tone={row.profile.role === 'admin' ? 'brand' : row.profile.role === 'trainer' ? 'success' : 'neutral'}>{row.profile.role}</Badge>
                            <Badge tone={row.isActive ? 'success' : 'danger'}>{row.isActive ? 'Active' : 'Inactive'}</Badge>
                          </div>
                          {row.profile.email && <p className="truncate text-caption text-muted">{row.profile.email}</p>}
                          <p className="text-caption text-muted">{row.courseCount} course{row.courseCount === 1 ? '' : 's'} &middot; {row.attemptCount} attempt{row.attemptCount === 1 ? '' : 's'}</p>
                        </div>
                        {row.average !== null && <Badge tone={row.average >= 70 ? 'success' : 'warning'}>{row.average}%</Badge>}
                      </div>
                      <select value={row.profile.role} onChange={(event) => void changeRole(row.profile, event.target.value as Role)} disabled={row.profile.id === currentUserId} aria-label={`Role for ${row.name}`} className="h-10 rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60">
                        <option value="admin">Admin</option>
                        <option value="trainer">Trainer</option>
                        <option value="trainee">Trainee</option>
                      </select>
                      {activeMap && row.profile.role !== 'admin' && row.profile.id !== currentUserId && (
                        <button type="button" onClick={() => void toggleActive(row.profile)} className="self-start text-label-s text-accent hover:underline">{row.isActive ? 'Deactivate account' : 'Reactivate account'}</button>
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
            <h2 className="mb-1 text-h3 text-ink">Create User</h2>
            <p className="mb-4 text-body-s text-muted">Create an admin, trainer, or trainee account. The credentials are shown once after creation.</p>
            <form onSubmit={(event) => { event.preventDefault(); void createUser(); }} className="space-y-4">
              <div>
                <label htmlFor="create-user-name" className="mb-1 block text-label-s text-ink">Full name</label>
                <Input id="create-user-name" value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Alex Raj" required />
              </div>
              <div>
                <label htmlFor="create-user-email" className="mb-1 block text-label-s text-ink">Email</label>
                <Input id="create-user-email" type="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} placeholder="user@company.com" required />
              </div>
              <div>
                <label htmlFor="create-user-role" className="mb-1 block text-label-s text-ink">Role</label>
                <select id="create-user-role" value={newRole} onChange={(e) => setNewRole(e.target.value as Role)} className="h-[42px] w-full rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent">
                  <option value="trainee">Trainee</option>
                  <option value="trainer">Trainer</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="create-user-password" className="block text-label-s text-ink">Password</label>
                  <button type="button" onClick={() => setNewPassword(generatePassword())} className="text-label-s text-accent hover:underline">Generate</button>
                </div>
                <Input id="create-user-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="At least 8 characters" required />
              </div>
              {createError && <p className="text-label-s text-danger">{createError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => { setShowCreateModal(false); setCreateError(null); }}>Cancel</Button>
                <Button type="submit" disabled={creating || !newEmail.trim() || !newName.trim() || newPassword.length < 8}>{creating ? 'Creating.' : 'Create account'}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showBulkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-3xl rounded-xl bg-surface p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="text-h3 text-ink">Bulk import users (CSV)</h2>
                <p className="mt-1 text-body-s text-muted">Upload a CSV with columns: <span className="font-medium">full_name,email,role,password</span> (password optional; generated when blank). Roles: admin, trainer, trainee.</p>
              </div>
              <button type="button" className="text-muted hover:text-ink" onClick={() => { if (!bulkRunning) setShowBulkModal(false); }} aria-label="Close">✕</button>
            </div>

            <div className="flex flex-wrap gap-2 mb-4">
              <Button variant="secondary" size="sm" onClick={downloadBulkTemplate}>Download template</Button>
              <input ref={bulkFileRef} type="file" accept=".csv,text/csv" className="text-body-s" onChange={(e) => void onBulkFile(e.target.files?.[0] ?? null)} disabled={bulkRunning} />
            </div>

            {bulkErrors.length > 0 && (
              <div className="mb-4 rounded-md border border-danger/20 bg-danger-soft p-3">
                <p className="text-label-s text-danger mb-1">CSV issues</p>
                <ul className="list-disc pl-5 text-body-s text-danger space-y-0.5">{bulkErrors.map((e, i) => <li key={i}>{e}</li>)}</ul>
              </div>
            )}

            {bulkRows.length > 0 && (
              <div className="mb-4">
                <p className="text-label-s text-ink mb-2">{bulkRows.length} row{bulkRows.length === 1 ? '' : 's'} ready to import</p>
                <div className="max-h-48 overflow-auto border border-line rounded-md">
                  <table className="w-full text-left text-body-s">
                    <thead className="bg-subtle sticky top-0"><tr className="border-b border-line"><th className="px-3 py-2">Line</th><th className="px-3 py-2">Name</th><th className="px-3 py-2">Email</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Password</th></tr></thead>
                    <tbody>{bulkRows.slice(0, 20).map((r) => (<tr key={`${r.line}-${r.email}`} className="border-b border-line/60"><td className="px-3 py-2 text-muted">{r.line}</td><td className="px-3 py-2">{r.full_name}</td><td className="px-3 py-2">{r.email}</td><td className="px-3 py-2 capitalize">{r.role}</td><td className="px-3 py-2 text-muted">{r.password ? 'Provided' : 'Auto-generate'}</td></tr>))}</tbody>
                  </table>
                </div>
                {bulkRows.length > 20 && <p className="mt-1 text-caption text-muted">Showing first 20 rows.</p>}
              </div>
            )}

            {bulkRunning && <p className="text-body-s text-muted mb-3">Importing {bulkProgress.done}/{bulkProgress.total}…</p>}

            {bulkResults.length > 0 && (
              <div className="mb-4">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-label-s text-ink">Results: {bulkResults.filter((r) => r.status === 'created').length} created, {bulkResults.filter((r) => r.status === 'failed').length} failed</p>
                  <Button variant="secondary" size="sm" onClick={downloadBulkResults}>Download results CSV</Button>
                </div>
                <div className="max-h-56 overflow-auto border border-line rounded-md">
                  <table className="w-full text-left text-body-s">
                    <thead className="bg-subtle sticky top-0"><tr className="border-b border-line"><th className="px-3 py-2">Line</th><th className="px-3 py-2">Email</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Message</th></tr></thead>
                    <tbody>{bulkResults.map((r, i) => (<tr key={i} className="border-b border-line/60"><td className="px-3 py-2 text-muted">{r.line}</td><td className="px-3 py-2">{r.email}</td><td className="px-3 py-2 capitalize">{r.role}</td><td className="px-3 py-2"><span className={r.status === 'created' ? 'text-success' : 'text-danger'}>{r.status}</span></td><td className="px-3 py-2 text-muted">{r.message}</td></tr>))}</tbody>
                  </table>
                </div>
                <p className="mt-2 text-caption text-muted">Download the results CSV to keep generated passwords for created accounts.</p>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => { if (!bulkRunning) { setShowBulkModal(false); } }} disabled={bulkRunning}>Close</Button>
              <Button onClick={() => void runBulkImport()} disabled={bulkRunning || bulkRows.length === 0 || bulkErrors.length > 0}>{bulkRunning ? 'Importing…' : `Import ${bulkRows.length || ''} users`.trim()}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
