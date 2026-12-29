import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, Icon, StatCard } from '../../components/ui';
import type { BadgeTone } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import type { GradeRow, SubmissionRow } from '../../lib/assignmentApi';
import { supabase } from '../../lib/supabase';
import { displayName } from '../../lib/identity';

type GradeLight = Pick<GradeRow, 'id' | 'submission_id' | 'score' | 'percentage' | 'passed' | 'released' | 'graded_at'>;
type Filter = 'all' | 'pending' | 'graded';

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function traineeName(submission: SubmissionRow) {
  return displayName(
    submission.profiles?.full_name,
    submission.profiles?.email,
    `Trainee ${submission.user_id.slice(0, 8)}`,
  );
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('');
}

export function TrainerSubmissions() {
  const [searchParams] = useSearchParams();
  const assignmentFilter = searchParams.get('assignment') ?? 'all';
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [grades, setGrades] = useState<GradeLight[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [submissionRes, gradeRes] = await Promise.all([
        supabase
          .from('assignment_submissions')
          .select('id,assignment_id,user_id,text_content,file_path,file_name,is_late,submitted_at,updated_at,profiles(full_name,email),assignments(id,title,course_id,passing_score,due_at,courses(title))')
          .order('submitted_at', { ascending: false }),
        supabase
          .from('assignment_grades')
          .select('id,submission_id,score,percentage,passed,released,graded_at')
          .order('graded_at', { ascending: false }),
      ]);

      if (cancelled) return;
      const firstError = submissionRes.error ?? gradeRes.error;
      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      setSubmissions((submissionRes.data ?? []) as unknown as SubmissionRow[]);
      setGrades((gradeRes.data ?? []) as GradeLight[]);
      setLoading(false);
    }

    void load();
    return () => { cancelled = true; };
  }, []);

  const gradeBySubmission = useMemo(
    () => new Map(grades.map((grade) => [grade.submission_id, grade])),
    [grades],
  );

  const visible = useMemo(() => submissions.filter((submission) => {
    if (assignmentFilter !== 'all' && submission.assignment_id !== assignmentFilter) return false;
    const grade = gradeBySubmission.get(submission.id);
    if (filter === 'pending') return !grade || !grade.released;
    if (filter === 'graded') return Boolean(grade?.released);
    return true;
  }), [submissions, assignmentFilter, filter, gradeBySubmission]);

  const pendingCount = submissions.filter((submission) => {
    const grade = gradeBySubmission.get(submission.id);
    return !grade || !grade.released;
  }).length;
  const gradedCount = submissions.filter((submission) => gradeBySubmission.get(submission.id)?.released).length;
  const lateCount = submissions.filter((submission) => submission.is_late).length;
  const average = gradedCount > 0
    ? Math.round([...gradeBySubmission.values()].filter((grade) => grade.released)
        .reduce((sum, grade) => sum + Number(grade.percentage), 0) / gradedCount)
    : 0;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainer workspace"
        title="Submissions"
        mobileTitle="Review"
        description="Grade assignment submissions against your rubric and release results."
        mobileDescription="Rubric grading queue"
        actions={
          <Link to="/trainer/assignments">
            <Button variant="secondary">View assignments</Button>
          </Link>
        }
      />

      {loading ? (
        <Card className="p-6"><p className="text-body-m text-muted">Loading submissions…</p></Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load submissions</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="Submission metrics">
            <StatCard icon="upload" label="Submissions" value={String(submissions.length)} delta="All assignments" deltaTone="neutral" />
            <StatCard icon="clock" label="Needs grading" value={String(pendingCount)} delta="Awaiting release" deltaTone="neutral" />
            <StatCard icon="check" label="Graded" value={String(gradedCount)} delta="Released to trainees" deltaTone="neutral" />
            <StatCard icon="award" label="Average score" value={`${average}%`} delta={`${lateCount} late`} deltaTone="neutral" />
          </section>

          <Card padding="none" className="p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <PanelHeading title="Grading queue" description="Open a submission to score each rubric criterion." />
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex flex-col gap-1.5">
                  <span className="text-caption text-muted">Status</span>
                  <select
                    value={filter}
                    onChange={(event) => setFilter(event.target.value as Filter)}
                    className="h-[42px] rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent"
                  >
                    <option value="all">All</option>
                    <option value="pending">Needs grading</option>
                    <option value="graded">Graded</option>
                  </select>
                </label>
                {assignmentFilter !== 'all' && (
                  <Link to="/trainer/submissions" className="text-label-s text-accent hover:underline">
                    Clear assignment filter
                  </Link>
                )}
              </div>
            </div>

            {visible.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
                <Icon name="upload" size={24} className="text-muted" />
                <p className="text-label-m text-ink">No submissions here</p>
                <p className="text-caption text-muted">Submissions will appear as soon as trainees submit their work.</p>
              </div>
            ) : (
              <div className="mt-4 hidden overflow-x-auto lg:block">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-line bg-subtle text-eyebrow text-muted uppercase">
                      <th className="px-4 py-2.5 font-normal">Trainee</th>
                      <th className="px-4 py-2.5 font-normal">Assignment</th>
                      <th className="px-4 py-2.5 font-normal">Submitted</th>
                      <th className="px-4 py-2.5 font-normal">Score</th>
                      <th className="px-4 py-2.5 font-normal">Status</th>
                      <th className="px-4 py-2.5 font-normal"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((submission) => {
                      const grade = gradeBySubmission.get(submission.id);
                      const tone: BadgeTone = grade?.released
                        ? grade.passed ? 'success' : 'danger'
                        : 'warning';
                      return (
                        <tr key={submission.id} className="border-b border-line last:border-b-0 hover:bg-subtle">
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-brand-soft text-eyebrow text-accent">
                                {initials(traineeName(submission))}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-label-s text-ink">{traineeName(submission)}</p>
                                <p className="text-caption text-muted">Trainee</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="text-label-s text-ink">{submission.assignments?.title ?? 'Assignment'}</p>
                            <p className="text-caption text-muted">{submission.assignments?.courses?.title ?? 'Course'}</p>
                          </td>
                          <td className="px-4 py-3.5 text-body-s text-muted">
                            {formatDate(submission.submitted_at)}
                            {submission.is_late && <span className="ml-1 text-warning">· Late</span>}
                          </td>
                          <td className="px-4 py-3.5 text-label-s text-ink">
                            {grade?.released ? `${grade.percentage}%` : '—'}
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge tone={tone}>
                              {grade?.released ? grade.passed ? 'Passed' : 'Not passed' : 'Needs grading'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <Link
                              to={`/trainer/submissions/${submission.id}`}
                              className="text-label-s text-accent hover:underline"
                            >
                              {grade?.released ? 'Review' : 'Grade'}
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
            {visible.map((submission) => {
              const grade = gradeBySubmission.get(submission.id);
              const tone: BadgeTone = grade?.released
                ? grade.passed ? 'success' : 'danger'
                : 'warning';
              return (
                <Card key={submission.id} className="flex flex-col gap-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-label-m text-ink">{traineeName(submission)}</p>
                      <p className="truncate text-caption text-muted">{submission.assignments?.title ?? 'Assignment'}</p>
                    </div>
                    <Badge tone={tone}>
                      {grade?.released ? grade.passed ? 'Passed' : 'Not passed' : 'Needs grading'}
                    </Badge>
                  </div>
                  <p className="text-caption text-muted">
                    {submission.assignments?.courses?.title ?? 'Course'} · {formatDate(submission.submitted_at)}
                    {submission.is_late ? ' · Late' : ''}
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-label-s text-ink">{grade?.released ? `${grade.percentage}%` : 'Not graded'}</span>
                    <Link to={`/trainer/submissions/${submission.id}`} className="text-label-s text-accent hover:underline">
                      {grade?.released ? 'Review' : 'Grade'}
                    </Link>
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
