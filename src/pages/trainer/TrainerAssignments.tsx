import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Icon, StatCard } from '../../components/ui';
import type { BadgeTone } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { setAssignmentStatus, assignmentErrorMessage } from '../../lib/assignmentApi';
import type { AssignmentRow, AssignmentStatus } from '../../lib/assignmentApi';
import { useAuth } from '../../lib/authContext';
import { supabase } from '../../lib/supabase';

type Course = { id: string; title: string };
type SubmissionLight = { id: string; assignment_id: string };
type GradeLight = { id: string; submission_id: string };

const statusTone: Record<AssignmentStatus, BadgeTone> = {
  draft: 'neutral',
  published: 'success',
  closed: 'warning',
};

function formatDate(value: string | null) {
  if (!value) return 'No due date';
  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function TrainerAssignments() {
  const { state } = useAuth();
  const trainerId = state.status === 'authenticated' ? state.profile.id : '';
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionLight[]>([]);
  const [grades, setGrades] = useState<GradeLight[]>([]);
  const [courseFilter, setCourseFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!trainerId) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [courseRes, assignmentRes, submissionRes, gradeRes] = await Promise.all([
        supabase.from('courses').select('id,title').eq('trainer_id', trainerId).order('title'),
        supabase
          .from('assignments')
          .select('id,course_id,module_id,title,description,instructions,due_at,passing_score,status,created_at,updated_at,courses(title),rubric_criteria(id,max_points)')
          .order('created_at', { ascending: false }),
        supabase.from('assignment_submissions').select('id,assignment_id'),
        supabase.from('assignment_grades').select('id,submission_id'),
      ]);

      if (cancelled) return;

      const firstError = courseRes.error ?? assignmentRes.error ?? submissionRes.error ?? gradeRes.error;
      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      setCourses((courseRes.data ?? []) as Course[]);
      setAssignments((assignmentRes.data ?? []) as unknown as AssignmentRow[]);
      setSubmissions((submissionRes.data ?? []) as SubmissionLight[]);
      setGrades((gradeRes.data ?? []) as GradeLight[]);
      setLoading(false);
    }

    void load();
    return () => { cancelled = true; };
  }, [trainerId]);

  const visible = useMemo(
    () => courseFilter === 'all'
      ? assignments
      : assignments.filter((assignment) => assignment.course_id === courseFilter),
    [assignments, courseFilter],
  );

  const gradedSubmissionIds = useMemo(
    () => new Set(grades.map((grade) => grade.submission_id)),
    [grades],
  );

  const needsGrading = submissions.filter(
    (submission) => !gradedSubmissionIds.has(submission.id),
  ).length;

  async function toggleStatus(assignment: AssignmentRow) {
    if (busyId) return;
    setBusyId(assignment.id);
    setActionError(null);
    const nextStatus: AssignmentStatus = assignment.status === 'published' ? 'closed' : 'published';
    try {
      await setAssignmentStatus(assignment.id, nextStatus);
      setAssignments((current) => current.map((item) => (
        item.id === assignment.id ? { ...item, status: nextStatus } : item
      )));
    } catch (err) {
      setActionError(assignmentErrorMessage(err, 'Could not change the assignment status.'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainer workspace"
        title="Assignments"
        mobileTitle="Assignments"
        description="Set rubric-based work, review submissions and release grades."
        mobileDescription="Rubric-based work"
        actions={
          <Link to="/trainer/assignments/create">
            <Button>Create assignment</Button>
          </Link>
        }
      />

      {actionError && (
        <div role="alert" className="flex gap-3 rounded-md border border-danger bg-surface p-3.5">
          <Icon name="alert" size={18} className="shrink-0 text-danger" />
          <p className="text-caption text-muted">{actionError}</p>
        </div>
      )}

      {loading ? (
        <Card className="p-6"><p className="text-body-m text-muted">Loading assignments…</p></Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load assignments</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="Assignment metrics">
            <StatCard icon="file" label="Assignments" value={String(assignments.length)} delta="Across your courses" deltaTone="neutral" />
            <StatCard icon="check" label="Published" value={String(assignments.filter((a) => a.status === 'published').length)} delta="Accepting work" deltaTone="neutral" />
            <StatCard icon="upload" label="Submissions" value={String(submissions.length)} delta="Received" deltaTone="neutral" />
            <StatCard icon="clock" label="Needs grading" value={String(needsGrading)} delta="Awaiting a rubric score" deltaTone="neutral" />
          </section>

          <Card padding="none" className="p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <PanelHeading title="All assignments" description="Rubric criteria and submission progress." />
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

            {visible.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
                <Icon name="file" size={24} className="text-muted" />
                <p className="text-label-m text-ink">No assignments yet</p>
                <p className="text-caption text-muted">Create one to start collecting rubric-graded work.</p>
                <Link to="/trainer/assignments/create" className="mt-2">
                  <Button size="sm">Create assignment</Button>
                </Link>
              </div>
            ) : (
              <div className="mt-4 hidden overflow-x-auto lg:block">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-line bg-subtle text-eyebrow text-muted uppercase">
                      <th className="px-4 py-2.5 font-normal">Assignment</th>
                      <th className="px-4 py-2.5 font-normal">Course</th>
                      <th className="px-4 py-2.5 font-normal">Due</th>
                      <th className="px-4 py-2.5 font-normal">Rubric</th>
                      <th className="px-4 py-2.5 font-normal">Submissions</th>
                      <th className="px-4 py-2.5 font-normal">Status</th>
                      <th className="px-4 py-2.5 font-normal"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((assignment) => {
                      const criteria = assignment.rubric_criteria ?? [];
                      const maxPoints = criteria.reduce((sum, item) => sum + Number(item.max_points), 0);
                      const assignmentSubmissions = submissions.filter((item) => item.assignment_id === assignment.id);
                      const graded = assignmentSubmissions.filter((item) => gradedSubmissionIds.has(item.id)).length;
                      return (
                        <tr key={assignment.id} className="border-b border-line last:border-b-0 hover:bg-subtle">
                          <td className="px-4 py-3.5">
                            <p className="text-label-s text-ink">{assignment.title}</p>
                            <p className="text-caption text-muted">Pass mark {assignment.passing_score}%</p>
                          </td>
                          <td className="px-4 py-3.5 text-body-s text-muted">
                            {assignment.courses?.title ?? 'Course'}
                          </td>
                          <td className="px-4 py-3.5 text-body-s text-muted">{formatDate(assignment.due_at)}</td>
                          <td className="px-4 py-3.5 text-body-s text-muted">
                            {criteria.length} criterion{criteria.length === 1 ? '' : 's'} · {maxPoints} pts
                          </td>
                          <td className="px-4 py-3.5 text-body-s text-muted">
                            {graded}/{assignmentSubmissions.length} graded
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge tone={statusTone[assignment.status]}>
                              {assignment.status === 'published' ? 'Published' : assignment.status === 'closed' ? 'Closed' : 'Draft'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="flex flex-wrap items-center justify-end gap-3">
                              <Link
                                to={`/trainer/submissions?assignment=${assignment.id}`}
                                className="text-label-s text-accent hover:underline"
                              >
                                Submissions
                              </Link>
                              {graded === 0 && (
                                <Link
                                  to={`/trainer/assignments/${assignment.id}/edit`}
                                  className="text-label-s text-accent hover:underline"
                                >
                                  Edit
                                </Link>
                              )}
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={busyId === assignment.id}
                                onClick={() => void toggleStatus(assignment)}
                              >
                                {assignment.status === 'published' ? 'Close' : 'Publish'}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="flex flex-col gap-3 lg:hidden">
            {visible.map((assignment) => {
              const criteria = assignment.rubric_criteria ?? [];
              const maxPoints = criteria.reduce((sum, item) => sum + Number(item.max_points), 0);
              const assignmentSubmissions = submissions.filter((item) => item.assignment_id === assignment.id);
              const graded = assignmentSubmissions.filter((item) => gradedSubmissionIds.has(item.id)).length;
              return (
                <Card key={assignment.id} className="flex flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-label-m text-ink">{assignment.title}</p>
                    <Badge tone={statusTone[assignment.status]}>
                      {assignment.status === 'published' ? 'Published' : assignment.status === 'closed' ? 'Closed' : 'Draft'}
                    </Badge>
                  </div>
                  <p className="text-caption text-muted">{assignment.courses?.title ?? 'Course'} · Due {formatDate(assignment.due_at)}</p>
                  <p className="text-caption text-muted">
                    {criteria.length} criterion{criteria.length === 1 ? '' : 's'} · {maxPoints} pts · {graded}/{assignmentSubmissions.length} graded
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <Link to={`/trainer/submissions?assignment=${assignment.id}`} className="text-label-s text-accent hover:underline">
                      Submissions
                    </Link>
                    {graded === 0 && (
                      <Link to={`/trainer/assignments/${assignment.id}/edit`} className="text-label-s text-accent hover:underline">
                        Edit
                      </Link>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busyId === assignment.id}
                      onClick={() => void toggleStatus(assignment)}
                    >
                      {assignment.status === 'published' ? 'Close' : 'Publish'}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
