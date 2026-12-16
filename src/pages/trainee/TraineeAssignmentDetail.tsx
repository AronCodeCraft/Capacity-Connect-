import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, Icon, Input, Textarea } from '../../components/ui';
import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import {
  assignmentErrorMessage,
  normalizeCriterionScores,
  submitAssignment,
} from '../../lib/assignmentApi';
import type {
  AssignmentRow,
  GradeRow,
  RubricCriterion,
  SubmissionRow,
} from '../../lib/assignmentApi';
import { useAuth } from '../../lib/authContext';
import {
  removeSubmissionFile,
  signedSubmissionUrl,
  uploadSubmissionFile,
} from '../../lib/storage';
import { supabase } from '../../lib/supabase';

type AssignmentDetail = AssignmentRow & {
  courses?: { title: string } | null;
  modules?: { title: string } | null;
  rubric_criteria?: RubricCriterion[] | null;
};

function formatDate(value: string | null | undefined, withTime = false) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-GB', withTime ? {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  } : {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function TraineeAssignmentDetail() {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  const { state } = useAuth();
  const userId = state.status === 'authenticated' ? state.profile.id : '';

  const [assignment, setAssignment] = useState<AssignmentDetail | null>(null);
  const [submission, setSubmission] = useState<SubmissionRow | null>(null);
  const [grade, setGrade] = useState<GradeRow | null>(null);
  const [textContent, setTextContent] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileUrlState, setFileUrl] = useState<string | null>(null);
  const [isLate, setIsLate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!assignmentId || !userId) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [assignmentRes, submissionRes, gradeRes] = await Promise.all([
        supabase
          .from('assignments')
          .select('id,course_id,module_id,title,description,instructions,due_at,passing_score,status,created_at,updated_at,courses(title),modules(title),rubric_criteria(id,title,description,max_points,position)')
          .eq('id', assignmentId)
          .maybeSingle(),
        supabase
          .from('assignment_submissions')
          .select('*')
          .eq('assignment_id', assignmentId)
          .eq('user_id', userId)
          .maybeSingle(),
        supabase
          .from('assignment_grades')
          .select('*')
          .eq('assignment_id', assignmentId)
          .eq('trainee_id', userId)
          .maybeSingle(),
      ]);

      if (cancelled) return;
      const firstError = assignmentRes.error ?? submissionRes.error ?? gradeRes.error;
      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }
      if (!assignmentRes.data) {
        setError('Assignment not found or not available to you.');
        setLoading(false);
        return;
      }

      const loadedSubmission = (submissionRes.data ?? null) as SubmissionRow | null;
      const loadedAssignment = assignmentRes.data as unknown as AssignmentDetail;
      setAssignment(loadedAssignment);
      setSubmission(loadedSubmission);
      setGrade((gradeRes.data ?? null) as GradeRow | null);
      setTextContent(loadedSubmission?.text_content ?? '');
      setIsLate(loadedAssignment.due_at ? new Date(loadedAssignment.due_at).getTime() < Date.now() : false);
      setLoading(false);
    }

    void load();
    return () => { cancelled = true; };
  }, [assignmentId, userId]);

  useEffect(() => {
    if (!submission?.file_path) return;
    let cancelled = false;
    void signedSubmissionUrl(submission.file_path).then((url) => {
      if (!cancelled) setFileUrl(url);
    });
    return () => { cancelled = true; };
  }, [submission?.file_path]);

  const fileUrl = submission?.file_path ? fileUrlState : null;

  const criteria = assignment?.rubric_criteria ?? [];
  const maxPoints = criteria.reduce((sum, criterion) => sum + Number(criterion.max_points), 0);
  const scoreMap = useMemo(
    () => new Map(normalizeCriterionScores(grade?.criterion_scores).map((item) => [item.criterion_id, item])),
    [grade?.criterion_scores],
  );
  const canSubmit = assignment?.status === 'published' && !grade;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!assignment || !userId || !canSubmit || submitting) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    let uploadedPath: string | null = null;
    try {
      if (file) {
        uploadedPath = await uploadSubmissionFile(
          assignment.course_id,
          assignment.id,
          userId,
          file,
        );
      }

      await submitAssignment({
        assignmentId: assignment.id,
        textContent: textContent.trim() || null,
        filePath: uploadedPath,
        fileName: file?.name ?? null,
      });

      if (submission?.file_path && submission.file_path !== uploadedPath) {
        await removeSubmissionFile(submission.file_path);
      }

      const [submissionRes, gradeRes] = await Promise.all([
        supabase.from('assignment_submissions').select('*')
          .eq('assignment_id', assignment.id).eq('user_id', userId).maybeSingle(),
        supabase.from('assignment_grades').select('*')
          .eq('assignment_id', assignment.id).eq('trainee_id', userId).maybeSingle(),
      ]);

      setSubmission((submissionRes.data ?? null) as SubmissionRow | null);
      setGrade((gradeRes.data ?? null) as GradeRow | null);
      setFile(null);
      setSuccess('Your submission has been saved.');
    } catch (err) {
      if (uploadedPath) await removeSubmissionFile(uploadedPath);
      setError(assignmentErrorMessage(err, 'Could not submit your work.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title={assignment?.title ?? 'Assignment'}
        mobileTitle="Assignment"
        description={assignment?.courses?.title ?? ''}
        mobileDescription={assignment?.courses?.title ?? ''}
        actions={
          <Link to="/trainee/assignments">
            <Button variant="secondary">Back to assignments</Button>
          </Link>
        }
      />

      {loading ? (
        <Card className="p-6"><p className="text-body-m text-muted">Loading assignment…</p></Card>
      ) : error && !assignment ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load assignment</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : assignment ? (
        <>
          {error && (
            <div role="alert" className="flex gap-3 rounded-md border border-danger bg-surface p-3.5">
              <Icon name="alert" size={18} className="shrink-0 text-danger" />
              <p className="text-caption text-muted">{error}</p>
            </div>
          )}
          {success && (
            <div role="status" className="flex gap-3 rounded-md border border-success bg-surface p-3.5">
              <Icon name="check" size={18} className="shrink-0 text-success" />
              <p className="text-caption text-muted">{success}</p>
            </div>
          )}

          <Card className="p-5 lg:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-eyebrow text-accent uppercase">{assignment.courses?.title ?? 'Course'}</p>
                <h3 className="mt-1 text-h3 text-ink">{assignment.title}</h3>
                <p className="mt-1 text-caption text-muted">
                  {assignment.modules?.title ? `${assignment.modules.title} · ` : ''}
                  Due {formatDate(assignment.due_at)}
                  {submission?.is_late ? ' · Submitted late' : ''}
                  {!submission && isLate ? ' · Past due' : ''}
                </p>
              </div>
              <Badge tone={grade ? (grade.passed ? 'success' : 'danger') : submission ? 'brand' : assignment.status === 'published' ? 'warning' : 'neutral'}>
                {grade ? (grade.passed ? 'Passed' : 'Not passed') : submission ? 'Submitted' : assignment.status === 'published' ? 'To do' : 'Closed'}
              </Badge>
            </div>

            {assignment.description?.trim() && (
              <p className="mt-4 whitespace-pre-wrap text-body-s text-muted">{assignment.description}</p>
            )}
            {assignment.instructions?.trim() && (
              <div className="mt-4 rounded-lg border border-line bg-subtle p-4">
                <p className="text-label-m text-ink">Instructions</p>
                <p className="mt-2 whitespace-pre-wrap text-body-s text-ink">{assignment.instructions}</p>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-3 text-caption text-muted">
              <span className="flex items-center gap-1.5">
                <Icon name="file" size={12} />
                {criteria.length} rubric criterion{criteria.length === 1 ? '' : 's'}
              </span>
              <span>{maxPoints} total points</span>
              <span>{assignment.passing_score}% to pass</span>
            </div>
          </Card>

          {grade ? (
            <Card className="p-5 lg:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-label-m text-ink">Your result</p>
                  <p className="mt-1 text-caption text-muted">
                    Released {formatDate(grade.graded_at, true)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-h2 text-ink">{grade.percentage}%</p>
                  <p className="text-caption text-muted">
                    {grade.score}/{grade.max_points} points · {grade.passed ? 'Passed' : 'Not passed'}
                  </p>
                </div>
              </div>

              {grade.feedback?.trim() && (
                <div className="mt-4 rounded-lg border border-line bg-subtle p-4">
                  <p className="text-label-m text-ink">Trainer feedback</p>
                  <p className="mt-2 whitespace-pre-wrap text-body-s text-ink">{grade.feedback}</p>
                </div>
              )}

              {criteria.length > 0 && (
                <div className="mt-4 flex flex-col gap-2">
                  {criteria.map((criterion, index) => {
                    const score = scoreMap.get(criterion.id);
                    return (
                      <div key={criterion.id} className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-line p-3.5">
                        <div className="min-w-0">
                          <p className="text-label-s text-ink">{index + 1}. {criterion.title}</p>
                          <p className="text-caption text-muted">Up to {criterion.max_points} points</p>
                          {score?.feedback && <p className="mt-1 text-body-s text-muted">{score.feedback}</p>}
                        </div>
                        <span className="text-label-s text-ink">
                          {score ? `${score.score}/${criterion.max_points}` : '—'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          ) : null}

          {submission && (
            <Card className="p-5 lg:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-label-m text-ink">Your submission</p>
                  <p className="mt-1 text-caption text-muted">
                    Submitted {formatDate(submission.submitted_at, true)}
                    {submission.is_late ? ' · Late' : ''}
                  </p>
                </div>
                <Badge tone="brand">Saved</Badge>
              </div>
              {submission.text_content?.trim() && (
                <p className="mt-4 whitespace-pre-wrap rounded-lg border border-line bg-subtle p-4 text-body-s text-ink">
                  {submission.text_content}
                </p>
              )}
              {submission.file_path && (
                <div className="mt-3">
                  {fileUrl ? (
                    <a
                      href={fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 text-label-s text-accent hover:underline"
                    >
                      <Icon name="file" size={14} />
                      {submission.file_name ?? 'Open your file'}
                    </a>
                  ) : (
                    <p className="text-caption text-muted">Preparing secure file link…</p>
                  )}
                </div>
              )}
            </Card>
          )}

          {canSubmit && (
            <form className="flex flex-col gap-4 lg:gap-5" onSubmit={(event) => void handleSubmit(event)} noValidate>
              <Card className="p-5 lg:p-6">
                <p className="text-label-m text-ink">{submission ? 'Update your submission' : 'Submit your work'}</p>
                <p className="mt-1 text-caption text-muted">
                  Add a written response, a file, or both. Your trainer grades against the rubric above.
                </p>

                <div className="mt-4 flex flex-col gap-4">
                  <Textarea
                    label="Written response"
                    value={textContent}
                    onChange={(event) => setTextContent(event.target.value)}
                    placeholder="Type your answer or paste your work here."
                    rows={8}
                  />
                  <Input
                    label="Upload a file (optional)"
                    type="file"
                    onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                    helperText="PDF, Word, PowerPoint, Excel, ZIP, text, CSV or common media up to 50 MB."
                  />
                </div>
              </Card>

              <div className="flex flex-wrap items-center justify-end gap-3">
                <Link to="/trainee/assignments">
                  <Button variant="secondary" disabled={submitting}>Cancel</Button>
                </Link>
                <Button type="submit" disabled={submitting || (!textContent.trim() && !file)}>
                  {submitting ? 'Submitting…' : submission ? 'Update submission' : 'Submit assignment'}
                </Button>
              </div>
            </form>
          )}

          {!canSubmit && !grade && (
            <Card className="p-6">
              <p className="text-label-m text-ink">Submissions are closed</p>
              <p className="mt-1 text-body-s text-muted">
                This assignment is not accepting new work. Contact your trainer if you need help.
              </p>
            </Card>
          )}
        </>
      ) : null}
    </div>
  );
}
