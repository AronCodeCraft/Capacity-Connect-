import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { roles, type Role } from '../../lib/navigation';
import { Icon, type IconName } from '../ui';

type SearchResult = {
  id: string;
  label: string;
  detail: string;
  path: string;
  icon: IconName;
  group: string;
};

function includesTerm(value: unknown, term: string) {
  return value != null && String(value).toLowerCase().includes(term);
}

function pageResults(role: Role): SearchResult[] {
  return roles[role].nav.map((item) => ({
    id: `page:${item.path}`,
    label: item.label,
    detail: `${roles[role].workspace} page`,
    path: item.path,
    icon: item.icon,
    group: 'Pages',
  }));
}

async function fetchResults(role: Role, term: string, userId: string): Promise<SearchResult[]> {
  const q = term.toLowerCase();
  const results: SearchResult[] = [...pageResults(role).filter((r) => includesTerm(`${r.label} ${r.detail}`, q))];
  const cap = (rows: Record<string, unknown>[], map: (row: Record<string, unknown>) => SearchResult) =>
    rows.slice(0, 6).map(map);
  const push = (...items: SearchResult[]) => results.push(...items);

  try {
    if (role === 'admin') {
      const [users, courses, cohorts] = await Promise.all([
        supabase.from('profiles').select('id,full_name,email,role').limit(60),
        supabase.from('courses').select('id,title').limit(60),
        supabase.from('cohorts').select('id,title,course_id').limit(60),
      ]);
      push(
        ...cap((users.data ?? []) as Record<string, unknown>[], (row) => ({
          id: `user:${row.id}`,
          label: String(row.full_name ?? row.email ?? 'User'),
          detail: `${String(row.email ?? '')}${row.role ? ` · ${String(row.role)}` : ''}`,
          path: `/admin/users?search=${encodeURIComponent(String(row.email ?? row.full_name ?? ''))}`,
          icon: 'users',
          group: 'Users',
        })).filter((r) => includesTerm(`${r.label} ${r.detail}`, q)),
        ...cap((courses.data ?? []) as Record<string, unknown>[], (row) => ({
          id: `course:${row.id}`,
          label: String(row.title ?? 'Course'),
          detail: 'Course',
          path: `/admin/courses/${String(row.id)}`,
          icon: 'book',
          group: 'Courses',
        })).filter((r) => includesTerm(r.label, q)),
        ...cap((cohorts.data ?? []) as Record<string, unknown>[], (row) => ({
          id: `cohort:${row.id}`,
          label: String(row.title ?? 'Cohort'),
          detail: 'Cohort',
          path: '/admin/reports',
          icon: 'users',
          group: 'Cohorts',
        })).filter((r) => includesTerm(r.label, q)),
      );
    } else if (role === 'trainer') {
      const [courses, assessments, assignments, trainees] = await Promise.all([
        supabase.from('courses').select('id,title').eq('trainer_id', userId).limit(60),
        supabase.from('quizzes').select('id,title').limit(60),
        supabase.from('assignments').select('id,title,course_id').limit(60),
        supabase.from('profiles').select('id,full_name,email').eq('role', 'trainee').limit(60),
      ]);
      push(
        ...cap((courses.data ?? []) as Record<string, unknown>[], (row) => ({
          id: `course:${row.id}`,
          label: String(row.title ?? 'Course'),
          detail: 'Your course',
          path: `/trainer/courses/${String(row.id)}`,
          icon: 'book',
          group: 'Courses',
        })).filter((r) => includesTerm(r.label, q)),
        ...cap((assessments.data ?? []) as Record<string, unknown>[], (row) => ({
          id: `quiz:${row.id}`,
          label: String(row.title ?? 'Assessment'),
          detail: 'Assessment',
          path: '/trainer/assessments',
          icon: 'chart',
          group: 'Assessments',
        })).filter((r) => includesTerm(r.label, q)),
        ...cap((assignments.data ?? []) as Record<string, unknown>[], (row) => ({
          id: `assignment:${row.id}`,
          label: String(row.title ?? 'Assignment'),
          detail: 'Assignment',
          path: '/trainer/assignments',
          icon: 'file',
          group: 'Assignments',
        })).filter((r) => includesTerm(r.label, q)),
        ...cap((trainees.data ?? []) as Record<string, unknown>[], (row) => ({
          id: `trainee:${row.id}`,
          label: String(row.full_name ?? row.email ?? 'Trainee'),
          detail: String(row.email ?? 'Enrolled trainee'),
          path: '/trainer/trainees',
          icon: 'users',
          group: 'Trainees',
        })).filter((r) => includesTerm(`${r.label} ${r.detail}`, q)),
      );
    } else {
      const [enrollments, certificates] = await Promise.all([
        supabase.from('enrollments').select('course_id').eq('user_id', userId).limit(60),
        supabase.from('certificates').select('id,certificate_number,course_id').eq('user_id', userId).limit(60),
      ]);
      const courseIds = [...new Set((enrollments.data ?? []).map((row) => row.course_id))];
      const [courses, modules, assignments] = await Promise.all([
        courseIds.length
          ? supabase.from('courses').select('id,title').in('id', courseIds).limit(60)
          : Promise.resolve({ data: [] as { id: string; title: string }[], error: null }),
        supabase.from('modules').select('id,title,course_id').limit(80),
        supabase.from('assignments').select('id,title,course_id').limit(80),
      ]);
      const courseTitle = (id: string) =>
        (courses.data ?? []).find((course) => course.id === id)?.title ?? 'Course';
      push(
        ...cap((courses.data ?? []) as Record<string, unknown>[], (row) => ({
          id: `course:${row.id}`,
          label: String(row.title ?? 'Course'),
          detail: 'Enrolled course',
          path: `/trainee/courses/${String(row.id)}`,
          icon: 'book',
          group: 'Courses',
        })).filter((r) => includesTerm(r.label, q)),
        ...cap((modules.data ?? []).filter((row) => courseIds.includes(row.course_id)) as unknown as Record<string, unknown>[], (row) => ({
          id: `module:${row.id}`,
          label: String(row.title ?? 'Module'),
          detail: courseTitle(String(row.course_id)),
          path: `/trainee/courses/${String(row.course_id)}`,
          icon: 'file',
          group: 'Modules',
        })).filter((r) => includesTerm(`${r.label} ${r.detail}`, q)),
        ...cap((assignments.data ?? []).filter((row) => courseIds.includes(row.course_id)) as unknown as Record<string, unknown>[], (row) => ({
          id: `assignment:${row.id}`,
          label: String(row.title ?? 'Assignment'),
          detail: courseTitle(String(row.course_id)),
          path: '/trainee/assignments',
          icon: 'file',
          group: 'Assignments',
        })).filter((r) => includesTerm(`${r.label} ${r.detail}`, q)),
        ...cap((certificates.data ?? []) as Record<string, unknown>[], (row) => ({
          id: `certificate:${row.id}`,
          label: String(row.certificate_number ?? 'Certificate'),
          detail: 'Certificate',
          path: '/trainee/certificates',
          icon: 'award',
          group: 'Certificates',
        })).filter((r) => includesTerm(`${r.label} ${r.detail}`, q)),
      );
    }
  } catch {
    // Navigation results remain available if a data query fails.
  }
  return results.slice(0, 12);
}

export function AppSearch({
  role,
  userId,
  id = 'app-search',
  compact = false,
}: {
  role: Role;
  userId: string;
  id?: string;
  compact?: boolean;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [active, setActive] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const openPalette = useCallback(() => {
    setOpen(true);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        openPalette();
      }
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [openPalette]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const term = query.trim();
      void fetchResults(role, term, userId).then((rows) => {
        if (!cancelled) {
          setResults(rows);
          setActive(0);
        }
      });
    }, 200);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query, open, role, userId]);

  const go = useCallback((result: SearchResult) => {
    navigate(result.path);
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
  }, [navigate]);

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, results.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const result = results[active];
      if (result) go(result);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  const hint = <kbd className="shrink-0 rounded border border-line px-1.5 py-0.5 text-[10px] text-muted">Ctrl K</kbd>;
  const label = <label htmlFor={id} className="sr-only">Search courses, people and pages</label>;
  const input = (
    <input
      ref={inputRef}
      id={id}
      type="search"
      value={query}
      onFocus={() => setOpen(true)}
      onChange={(event) => { setQuery(event.target.value); setOpen(true); }}
      onKeyDown={onInputKeyDown}
      placeholder="Search courses, people…"
      className="min-w-0 flex-1 bg-transparent text-body-s text-ink outline-none placeholder:text-faint [&::-webkit-search-cancel-button]:appearance-none"
    />
  );
  const resultsList = (
    <div
      role="listbox"
      className={compact
        ? 'mt-2 max-h-[50vh] overflow-y-auto rounded-md border border-line bg-surface p-1'
        : 'absolute right-0 top-full z-50 mt-2 max-h-[420px] w-[420px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-line bg-surface p-2 shadow-xl'}
    >
      {results.length === 0 ? (
        <p className="p-4 text-center text-body-s text-muted">No matching results</p>
      ) : (
        results.map((result, index) => (
          <button
            key={result.id}
            type="button"
            role="option"
            aria-selected={index === active}
            onMouseEnter={() => setActive(index)}
            onClick={() => go(result)}
            className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left ${index === active ? 'bg-brand-soft' : 'hover:bg-subtle'}`}
          >
            <Icon name={result.icon} size={16} className="shrink-0 text-accent" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-label-s text-ink">{result.label}</span>
              <span className="block truncate text-caption text-muted">{result.group} · {result.detail}</span>
            </span>
          </button>
        ))
      )}
    </div>
  );

  if (compact) {
    return (
      <div ref={wrapperRef} className="relative">
        <button
          type="button"
          aria-label="Search"
          onClick={openPalette}
          className="flex size-10 items-center justify-center rounded-md text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Icon name="search" size={20} />
        </button>
        {open && (
          <div className="fixed inset-x-3 top-16 z-50 rounded-xl border border-line bg-surface p-3 shadow-xl">
            <div className="flex items-center gap-2 rounded-md border border-line bg-canvas px-3 py-2 focus-within:border-accent">
              <Icon name="search" size={18} className="text-faint" />
              {label}
              {input}
              {hint}
            </div>
            {resultsList}
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={wrapperRef} className="relative hidden h-10 w-[280px] shrink-0 xl:block">
      <div className="flex h-10 items-center gap-2 rounded-md border border-line bg-canvas px-3 focus-within:border-accent">
        <Icon name="search" size={18} className="text-faint" />
        {label}
        {input}
        {hint}
      </div>
      {open && resultsList}
    </div>
  );
}
