import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Card, Icon, StatCard } from '../../components/ui';
import type { BadgeTone } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { useAuth } from '../../lib/authContext';
import { supabase } from '../../lib/supabase';

type Assignment = {
  id: string;
  title: string;
  description: string | null;
  due_at: string | null;
  passing_score: number;
  status: 'draft' | 'published' | 'closed';
  course_id: string;
  courses?: { title: string } | null;
  modules?: { title: string } | null;
  rubric_criteria?: { id: string; max_points: number }[] | null;
};

type Submission = {
  id: string;
  assignment_id: string;
  submitted_at: string;
  is_late: boolean;
  file_name: string | null;
};

type Grade = {
  id: string;
  assignment_id: string;
  percentage: number;
  passed: boolean;
  released: boolean;
  graded_at: string;
};

function formatDate(value: string | null) {
  if (!value) return 'No due date';
  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function TraineeAssignments() {
  const { state } = useAuth();
  const userId = state.status === 'authenticated' ? state.profile.id : '';
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [assignmentRes, submissionRes, gradeRes] = await Promise.all([
        supabase
          .from('assignments')
          .select('id,title,description,due_at,passing_score,status,course_id,courses(title),modules(title),rubric_criteria(id,max_points)')
          .order('due_at', { ascending: true, nullsFirst: false }),
        supabase
          .from('assignment_submissions')
          .select('id,assignment_id,submitted_at,is_late,file_name')
          .eq('user_id', userId),
        supabase
          .from('assignment_grades')
          .select('id,assignment_id,percentage,passed,released,graded_at')
          .eq('trainee_id', userId),
      ]);

      if (cancelled) return;
      const firstError = assignmentRes.error ?? submissionRes.error ?? gradeRes.error;
      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      setAssignments((assignmentRes.data ?? []) as unknown as Assignment[]);
      setSubmissions((submissionRes.data ?? []) as Submission[]);
      setGrades((gradeRes.data ?? []) as Grade[]);
      setLoading(false);
    }

    void load();
    return () => { cancelled = true; };
  }, [userId]);

  const submissionByAssignment = useMemo(
    () => new Map(submissions.map((item) => [item.assignment_id, item])),
    [submissions],
  );
  const gradeByAssignment = useMemo(
    () => new Map(grades.filter((item) => item.released).map((item) => [item.assignment_id, item])),
    [grades],
  );

  const submittedCount = submissions.length;
  const gradedCount = gradeByAssignment.size;
  const passedCount = [...gradeByAssignment.values()].filter((grade) => grade.passed).length;
  const pendingCount = assignments.filter((assignment) => (
    assignment.status === 'published'
    && !gradeByAssignment.has(assignment.id)
  )).length;

  function statusOf(assignment: Assignment): { label: string; tone: BadgeTone } {
    const grade = gradeByAssignment.get(assignment.id);
    if (grade) return { label: grade.passed ? 'Passed' : 'Not passed', tone: grade.passed ? 'success' : 'danger' };
    if (submissionByAssignment.has(assignment.id)) return { label: 'Submitted', tone: 'brand' };
    if (assignment.status === 'closed') return { label: 'Closed', tone: 'warning' };
    if (assignment.status === 'draft') return { label: 'Draft', tone: 'neutral' };
    return { label: 'To do', tone: 'warning' };
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title="Assignments"
        mobileTitle="Assignments"
        description="Submit your work and see rubric results released by your trainer."
        mobileDescription="Your work and results"
      />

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
            <StatCard icon="file" label="Assignments" value={String(assignments.length)} delta="Available to you" deltaTone="neutral" />
            <StatCard icon="upload" label="Submitted" value={String(submittedCount)} delta="Your submissions" deltaTone="neutral" />
            <StatCard icon="check" label="Graded" value={String(gradedCount)} delta="Results released" deltaTone="neutral" />
            <StatCard icon="award" label="Passed" value={String(passedCount)} delta="To do" deltaTone="neutral" />
          </section>

          <Card padding="none" className="p-5">
            <PanelHeading
              title="Your assignments"
              description={`${pendingCount} still waiting for a submission.`}
            />

            {assignments.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
                <Icon name="file" size={24} className="text-muted" />
                <p className="text-label-m text-ink">No assignments yet</p>
                <p className="text-caption text-muted">Assignments appear here once your trainer publishes them for your courses.</p>
              </div>
            ) : (
              <div className="mt-4 hidden overflow-x-auto lg:block">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-line bg-subtle text-eyebrow text-muted uppercase">
                      <th className="px-4 py-2.5 font-normal">Assignment</th>
                      <th className="px-4 py-2.5 font-normal">Course</th>
                      <th className="px-4 py-2.5 font-normal">Due</th>
                      <th className="px-4 py-2.5 font-normal">Result</th>
                      <th className="px-4 py-2.5 font-normal"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.map((assignment) => {
                      const grade = gradeByAssignment.get(assignment.id);
                      const submission = submissionByAssignment.get(assignment.id);
                      const status = statusOf(assignment);
                      const maxPoints = (assignment.rubric_criteria ?? []).reduce(
                        (sum, criterion) => sum + Number(criterion.max_points),
                        0,
                      );
                      return (
                        <tr key={assignment.id} className="border-b border-line last:border-b-0 hover:bg-subtle">
                          <td className="px-4 py-3.5">
                            <p className="text-label-s text-ink">{assignment.title}</p>
                            <p className="text-caption text-muted">
                              {(assignment.rubric_criteria ?? []).length} criterion · {maxPoints} pts
                            </p>
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="text-body-s text-muted">{assignment.courses?.title ?? 'Course'}</p>
                            {assignment.modules?.title && (
                              <p className="text-caption text-muted">{assignment.modules.title}</p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-body-s text-muted">
                            {formatDate(assignment.due_at)}
                            {submission?.is_late ? <span className="ml-1 text-warning">· Late</span> : null}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone={status.tone}>{status.label}</Badge>
                              {grade && <span className="text-label-s text-ink">{grade.percentage}%</span>}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <Link
                              to={`/trainee/assignments/${assignment.id}`}
                              className="text-label-s text-accent hover:underline"
                            >
                              {grade ? 'View result' : submission ? 'View submission' : 'Open'}
                            </Link>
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
            {assignments.map((assignment) => {
              const grade = gradeByAssignment.get(assignment.id);
              const status = statusOf(assignment);
              return (
                <Link key={assignment.id} to={`/trainee/assignments/${assignment.id}`}>
                  <Card className="flex flex-col gap-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-label-m text-ink">{assignment.title}</p>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </div>
                    <p className="text-caption text-muted">
                      {assignment.courses?.title ?? 'Course'} · Due {formatDate(assignment.due_at)}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-label-s text-ink">
                        {grade ? `${grade.percentage}%` : 'Not graded'}
                      </span>
                      <span className="text-label-s text-accent">
                        {grade ? 'View result' : 'Open'} →
                      </span>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
