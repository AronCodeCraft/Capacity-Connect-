import { useEffect, useMemo, useState } from 'react';
import { Avatar, Badge, Card, Icon, ProgressBar, StatCard } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';

type Course = { id: string; title: string };
type Module = { id: string; course_id: string; title: string; position: number; due_date: string | null };
type Enrollment = { user_id: string; course_id: string; enrolled_at: string };
type Profile = { id: string; full_name: string | null; role: string };
type Quiz = { id: string; course_id: string; module_id: string | null };
type Attempt = {
  id: string;
  quiz_id: string;
  user_id: string;
  score: number | null;
  passed: boolean | null;
  completed_at: string | null;
};
type ModuleProgress = {
  id: string;
  user_id: string;
  module_id: string;
  passed: boolean;
  passed_at: string | null;
  best_score: number | null;
  attempts: number;
};

type TraineeRow = {
  id: string;
  name: string;
  initials: string;
  courseTitles: string[];
  attemptCount: number;
  average: number | null;
  lastActive: string | null;
  moduleProgress: ModuleProgressRow[];
};

type ModuleProgressRow = {
  moduleId: string;
  moduleTitle: string;
  position: number;
  passed: boolean;
  bestScore: number | null;
  attempts: number;
  dueDate: string | null;
  overdue: boolean;
};

function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TR';
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('');
}

function formatDate(dateStr: string | null) {
  if (!dateStr) return null;
  return new Date(dateStr).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function isOverdue(dateStr: string | null) {
  if (!dateStr) return false;
  return new Date(dateStr) < new Date();
}

export function TrainerTrainees() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [moduleProgress, setModuleProgress] = useState<ModuleProgress[]>([]);
  const [courseFilter, setCourseFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [courseRes, moduleRes, enrollmentRes, profileRes, quizRes, attemptRes, progressRes] = await Promise.all([
        supabase.from('courses').select('id,title').order('title', { ascending: true }),
        supabase.from('modules').select('id,course_id,title,position,due_date').order('position', { ascending: true }),
        supabase.from('enrollments').select('user_id,course_id,enrolled_at'),
        supabase.from('profiles').select('id,full_name,role'),
        supabase.from('quizzes').select('id,course_id,module_id'),
        supabase
          .from('quiz_attempts')
          .select('id,quiz_id,user_id,score,passed,completed_at')
          .order('completed_at', { ascending: false }),
        supabase.from('module_progress').select('*'),
      ]);

      if (cancelled) return;

      const firstError =
        courseRes.error ?? moduleRes.error ?? enrollmentRes.error ?? profileRes.error ?? quizRes.error ?? attemptRes.error ?? progressRes.error;
      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      setCourses((courseRes.data ?? []) as Course[]);
      setModules((moduleRes.data ?? []) as Module[]);
      setEnrollments((enrollmentRes.data ?? []) as Enrollment[]);
      setProfiles((profileRes.data ?? []) as Profile[]);
      setQuizzes((quizRes.data ?? []) as Quiz[]);
      setAttempts((attemptRes.data ?? []) as Attempt[]);
      setModuleProgress((progressRes.data ?? []) as ModuleProgress[]);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = useMemo<TraineeRow[]>(() => {
    const courseTitlesById = new Map(courses.map((course) => [course.id, course.title]));
    const visibleEnrollments =
      courseFilter === 'all'
        ? enrollments
        : enrollments.filter((enrollment) => enrollment.course_id === courseFilter);

    const userIds = Array.from(new Set(visibleEnrollments.map((enrollment) => enrollment.user_id)));
    const completed = attempts.filter((attempt) => attempt.completed_at);

    return userIds
      .map((userId) => {
        const profile = profiles.find((item) => item.id === userId);
        const name = profile?.full_name?.trim() || `Trainee ${userId.slice(0, 8)}`;
        const userEnrollments = enrollments.filter((enrollment) => enrollment.user_id === userId);
        const userAttempts = completed.filter((attempt) => attempt.user_id === userId);
        const scored = userAttempts.filter((attempt) => attempt.score !== null);
        const lastActive = userAttempts.reduce<string | null>((latest, attempt) => {
          if (!attempt.completed_at) return latest;
          if (!latest) return attempt.completed_at;
          return attempt.completed_at > latest ? attempt.completed_at : latest;
        }, null);

        // Module progress for this trainee
        const userModuleProgress = moduleProgress.filter((p) => p.user_id === userId);
        const courseModuleIds = new Set(
          modules.filter((m) => userEnrollments.some((e) => e.course_id === m.course_id)).map((m) => m.id),
        );
        const moduleProgressRows: ModuleProgressRow[] = modules
          .filter((m) => courseModuleIds.has(m.id))
          .sort((a, b) => a.position - b.position)
          .map((module) => {
            const progress = userModuleProgress.find((p) => p.module_id === module.id);
            return {
              moduleId: module.id,
              moduleTitle: module.title,
              position: module.position,
              passed: progress?.passed ?? false,
              bestScore: progress?.best_score ?? null,
              attempts: progress?.attempts ?? 0,
              dueDate: formatDate(module.due_date),
              overdue: isOverdue(module.due_date),
            };
          });

        return {
          id: userId,
          name,
          initials: initialsFor(profile?.full_name || name.replace('Trainee ', '')),
          courseTitles: userEnrollments.map(
            (enrollment) => courseTitlesById.get(enrollment.course_id) ?? 'Course',
          ),
          attemptCount: userAttempts.length,
          average: scored.length
            ? Math.round(scored.reduce((total, attempt) => total + (attempt.score ?? 0), 0) / scored.length)
            : null,
          lastActive,
          moduleProgress: moduleProgressRows,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [enrollments, profiles, attempts, moduleProgress, modules, courseFilter, courses]);

  const visibleAttempts = useMemo(() => {
    if (courseFilter === 'all') return attempts.filter((attempt) => attempt.completed_at);
    const courseQuizIds = new Set(
      quizzes.filter((quiz) => quiz.course_id === courseFilter).map((quiz) => quiz.id),
    );
    return attempts.filter(
      (attempt) => attempt.completed_at && courseQuizIds.has(attempt.quiz_id),
    );
  }, [attempts, quizzes, courseFilter]);

  const scoredVisible = visibleAttempts.filter((attempt) => attempt.score !== null);
  const averageScore = scoredVisible.length
    ? Math.round(scoredVisible.reduce((total, attempt) => total + (attempt.score ?? 0), 0) / scoredVisible.length)
    : 0;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainer workspace"
        title="Trainees"
        mobileTitle="Trainees"
        description="The people enrolled on your courses and how they are progressing."
        mobileDescription="Your enrolled trainees"
      />

      {loading ? (
        <Card className="p-6"><p className="text-body-m text-muted">Loading trainees…</p></Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load trainees</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="Trainee metrics">
            <StatCard icon="users" label="Trainees" value={String(rows.length)} delta="Enrolled" deltaTone="neutral" />
            <StatCard icon="book" label="Enrollments" value={String(enrollments.length)} delta="Across all courses" deltaTone="neutral" />
            <StatCard icon="file" label="Assessments taken" value={String(visibleAttempts.length)} delta="Completed attempts" deltaTone="neutral" />
            <StatCard icon="award" label="Average score" value={`${averageScore}%`} delta="Completed attempts" deltaTone="neutral" />
          </section>

          <Card padding="none" className="p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <PanelHeading title="All trainees" description="Everyone enrolled on your courses." />
              <label className="flex min-w-[200px] flex-col gap-1.5">
                <span className="text-caption text-muted">Course</span>
                <select
                  value={courseFilter}
                  onChange={(event) => setCourseFilter(event.target.value)}
                  className="h-[42px] rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent"
                >
                  <option value="all">All courses</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>{course.title}</option>
                  ))}
                </select>
              </label>
            </div>

            {rows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
                <Icon name="users" size={24} className="text-muted" />
                <p className="text-label-m text-ink">No trainees yet</p>
                <p className="text-caption text-muted">Trainees will appear here once they are enrolled.</p>
              </div>
            ) : (
              <>
                <div className="mt-4 hidden overflow-x-auto lg:block">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-line bg-subtle text-eyebrow text-muted uppercase">
                        <th className="px-4 py-2.5 font-normal">Trainee</th>
                        <th className="px-4 py-2.5 font-normal">Courses</th>
                        <th className="px-4 py-2.5 font-normal">Module Progress</th>
                        <th className="px-4 py-2.5 font-normal">Assessments</th>
                        <th className="px-4 py-2.5 font-normal">Average</th>
                        <th className="px-4 py-2.5 font-normal">Last active</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.id} className="border-b border-line last:border-b-0 hover:bg-subtle">
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <Avatar initials={row.initials} size={32} />
                              <div className="min-w-0">
                                <p className="truncate text-label-s text-ink">{row.name}</p>
                                <p className="text-caption text-muted">Trainee</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-body-s text-muted">
                            {row.courseTitles.length ? row.courseTitles.join(', ') : '—'}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2">
                              <ProgressBar
                                value={
                                  row.moduleProgress.length > 0
                                    ? Math.round(
                                        (row.moduleProgress.filter((m) => m.passed).length / row.moduleProgress.length) * 100,
                                      )
                                    : 0
                                }
                                label={
                                  row.moduleProgress.length > 0
                                    ? `${row.moduleProgress.filter((m) => m.passed).length} / ${row.moduleProgress.length} passed`
                                    : 'No modules'
                                }
                                className="w-48"
                              />
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-label-s text-ink">{row.attemptCount}</td>
                          <td className="px-4 py-3.5">
                            {row.average === null ? (
                              <Badge tone="neutral">No attempts</Badge>
                            ) : (
                              <Badge tone={row.average >= 70 ? 'success' : 'warning'}>{row.average}%</Badge>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-caption text-muted">
                            {row.lastActive ? new Date(row.lastActive).toLocaleDateString('en-GB') : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 flex flex-col gap-3 lg:hidden">
                  {rows.map((row) => (
                    <div key={row.id} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
                      <div className="flex items-center gap-2.5">
                        <Avatar initials={row.initials} size={32} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-label-s text-ink">{row.name}</p>
                          <p className="truncate text-caption text-muted">
                            {row.courseTitles.length ? row.courseTitles.join(', ') : 'No course'}
                          </p>
                        </div>
                        {row.average === null ? (
                          <Badge tone="neutral">No attempts</Badge>
                        ) : (
                          <Badge tone={row.average >= 70 ? 'success' : 'warning'}>{row.average}%</Badge>
                        )}
                      </div>
                      <p className="text-caption text-muted">
                        {row.attemptCount} assessment{row.attemptCount === 1 ? '' : 's'} completed
                        {row.lastActive ? ` · last ${new Date(row.lastActive).toLocaleDateString('en-GB')}` : ''}
                      </p>
                      <div className="pt-2 border-t border-line">
                        <p className="text-caption text-muted mb-1">Module Progress</p>
                        <div className="space-y-1">
                          {row.moduleProgress.map((m) => (
                            <div key={m.moduleId} className="flex items-center justify-between gap-2 text-xs">
                              <span className="flex-1 truncate pr-2">
                                M{m.position}: {m.moduleTitle}
                                {m.dueDate && m.overdue && <Badge tone="danger" className="ml-1">Overdue</Badge>}
                              </span>
                              <Badge tone={m.passed ? 'success' : 'neutral'}>
                                {m.passed ? `Passed (${m.bestScore}%)` : `Not passed (${m.attempts} attempts)`}
                              </Badge>
                            </div>
                          ))}
                        </div>
                      </div>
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