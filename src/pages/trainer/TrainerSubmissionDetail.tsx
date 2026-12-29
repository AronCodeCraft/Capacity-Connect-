import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, Card, Icon, Input, Textarea } from '../../components/ui';
import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import {
  assignmentErrorMessage,
  gradeSubmission,
  normalizeCriterionScores,
} from '../../lib/assignmentApi';
import type {
  AssignmentRow,
  GradeRow,
  RubricCriterion,
  SubmissionRow,
} from '../../lib/assignmentApi';
import { signedSubmissionUrl } from '../../lib/storage';
import { supabase } from '../../lib/supabase';
import { displayName } from '../../lib/identity';

type SubmissionDetail = SubmissionRow & {
  assignments?: (AssignmentRow & {
    courses?: { title: string } | null;
    rubric_criteria?: RubricCriterion[] | null;
  }) | null;
};

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function TrainerSubmissionDetail() {
  const { submissionId } = useParams<{ submissionId: string }>();
  const navigate = useNavigate();
  const [submission, setSubmission] = useState<SubmissionDetail | null>(null);
  const [grade, setGrade] = useState<GradeRow | null>(null);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [criterionFeedback, setCriterionFeedback] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState('');
  const [release, setRelease] = useState(true);
  const [fileUrlState, setFileUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!submissionId) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [submissionRes, gradeRes] = await Promise.all([
        supabase
          .from('assignment_submissions')
          .select('id,assignment_id,user_id,text_content,file_path,file_name,is_late,submitted_at,updated_at,profiles(full_name,email),assignments(id,title,course_id,passing_score,due_at,courses(title),rubric_criteria(id,title,description,max_points,position))')
          .eq('id', submissionId)
          .maybeSingle(),
        supabase
          .from('assignment_grades')
          .select('*')
          .eq('submission_id', submissionId)
          .maybeSingle(),
      ]);

      if (cancelled) return;
      const firstError = submissionRes.error ?? gradeRes.error;
      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }
      if (!submissionRes.data) {
        setError('Submission not found.');
        setLoading(false);
        return;
      }

      const loadedSubmission = submissionRes.data as unknown as SubmissionDetail;
      const loadedGrade = (gradeRes.data ?? null) as GradeRow | null;
      setSubmission(loadedSubmission);
      setGrade(loadedGrade);

      const criteria = loadedSubmission.assignments?.rubric_criteria ?? [];
      const savedScores = normalizeCriterionScores(loadedGrade?.criterion_scores);
      const scoreMap: Record<string, string> = {};
      const feedbackMap: Record<string, string> = {};
      for (const criterion of criteria) {
        const saved = savedScores.find((item) => item.criterion_id === criterion.id);
        scoreMap[criterion.id] = saved ? String(saved.score) : '0';
        feedbackMap[criterion.id] = saved?.feedback ?? '';
      }
      setScores(scoreMap);
      setCriterionFeedback(feedbackMap);
      setFeedback(loadedGrade?.feedback ?? '');
      setRelease(loadedGrade?.released ?? true);
      setLoading(false);
    }

    void load();
    return () => { cancelled = true; };
  }, [submissionId]);

  useEffect(() => {
    if (!submission?.file_path) return;
    let cancelled = false;
    void signedSubmissionUrl(submission.file_path).then((url) => {
      if (!cancelled) setFileUrl(url);
    });
    return () => { cancelled = true; };
  }, [submission?.file_path]);

  const fileUrl = submission?.file_path ? fileUrlState : null;

  const criteria = submission?.assignments?.rubric_criteria ?? [];
  const total = criteria.reduce((sum, criterion) => {
    const value = Number(scores[criterion.id] ?? 0);
    return sum + (Number.isFinite(value) ? value : 0);
  }, 0);
  const maxPoints = criteria.reduce((sum, criterion) => sum + Number(criterion.max_points), 0);
  const percentage = maxPoints > 0 ? Math.round((total / maxPoints) * 10000) / 100 : 0;
  const passingScore = Number(submission?.assignments?.passing_score ?? 70);
  const passed = percentage >= passingScore;
  const hasInvalidScore = criteria.some((criterion) => {
    const value = Number(scores[criterion.id] ?? 0);
    return !Number.isFinite(value) || value < 0 || value > Number(criterion.max_points);
  });

  const traineeName = useMemo(
    () => displayName(
      submission?.profiles?.full_name,
      submission?.profiles?.email,
      `Trainee ${submission?.user_id.slice(0, 8)}`,
    ),
    [submission],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!submission || hasInvalidScore || saving) return;
    setSaving(true);
    setError(null);

    try {
      await gradeSubmission({
        submissionId: submission.id,
        scores: criteria.map((criterion) => ({
          criterion_id: criterion.id,
          score: Number(scores[criterion.id] ?? 0),
          feedback: criterionFeedback[criterion.id] ?? '',
        })),
        feedback: feedback.trim() || null,
        release,
      });
      navigate(`/trainer/submissions?assignment=${submission.assignment_id}`);
    } catch (err) {
      setError(assignmentErrorMessage(err, 'Could not save the grade.'));
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainer workspace"
        title="Grade submission"
        mobileTitle="Grade"
        description="Score each rubric criterion and decide when to release the result."
        mobileDescription="Rubric scoring"
        actions={
          <Link to="/trainer/submissions">
            <Button variant="secondary">Back to queue</Button>
          </Link>
        }
      />

      {loading ? (
        <Card className="p-6"><p className="text-body-m text-muted">Loading submission…</p></Card>
      ) : error && !submission ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load submission</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : submission ? (
        <form className="flex flex-col gap-4 lg:gap-5" onSubmit={(event) => void handleSubmit(event)} noValidate>
          {error && (
            <div role="alert" className="flex gap-3 rounded-md border border-danger bg-surface p-3.5">
              <Icon name="alert" size={18} className="shrink-0 text-danger" />
              <p className="text-caption text-muted">{error}</p>
            </div>
          )}

          <Card className="p-5 lg:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-eyebrow text-accent uppercase">
                  {submission.assignments?.courses?.title ?? 'Course'}
                </p>
                <h3 className="mt-1 text-h3 text-ink">{submission.assignments?.title ?? 'Assignment'}</h3>
                <p className="mt-1 text-caption text-muted">
                  {traineeName} · Submitted {formatDate(submission.submitted_at)}
                  {submission.is_late ? ' · Late' : ''}
                </p>
              </div>
              {grade ? (
                <Badge tone={grade.released ? (grade.passed ? 'success' : 'danger') : 'warning'}>
                  {grade.released ? (grade.passed ? 'Released · Passed' : 'Released · Not passed') : 'Saved, not released'}
                </Badge>
              ) : (
                <Badge tone="warning">Needs grading</Badge>
              )}
            </div>

            <div className="mt-5 flex flex-col gap-4">
              <div>
                <p className="text-label-m text-ink">Written response</p>
                {submission.text_content?.trim() ? (
                  <p className="mt-2 whitespace-pre-wrap rounded-lg border border-line bg-subtle p-4 text-body-s text-ink">
                    {submission.text_content}
                  </p>
                ) : (
                  <p className="mt-2 text-body-s text-muted">No written response.</p>
                )}
              </div>
              <div>
                <p className="text-label-m text-ink">Uploaded file</p>
                {submission.file_path ? (
                  fileUrl ? (
                    <a
                      href={fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-2 text-label-s text-accent hover:underline"
                    >
                      <Icon name="file" size={14} />
                      {submission.file_name ?? 'Open submission'}
                    </a>
                  ) : (
                    <p className="mt-2 text-body-s text-muted">Preparing secure file link…</p>
                  )
                ) : (
                  <p className="mt-2 text-body-s text-muted">No file uploaded.</p>
                )}
              </div>
            </div>
          </Card>

          <Card className="p-5 lg:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-label-m text-ink">Rubric scoring</p>
                <p className="text-caption text-muted">
                  {criteria.length} criterion{criteria.length === 1 ? '' : 's'} · {maxPoints} total points · {passingScore}% to pass
                </p>
              </div>
              <div className="text-right">
                <p className="text-h3 text-ink">{percentage}%</p>
                <p className="text-caption text-muted">
                  {total}/{maxPoints} points · {passed ? 'Pass' : 'Not pass'}
                </p>
              </div>
            </div>

            {hasInvalidScore && (
              <p className="mt-3 text-caption text-danger">
                Every score must be between 0 and its maximum points.
              </p>
            )}

            <div className="mt-4 flex flex-col gap-4">
              {criteria.length === 0 ? (
                <p className="text-body-s text-muted">This assignment has no rubric criteria.</p>
              ) : criteria.map((criterion, index) => (
                <div key={criterion.id} className="rounded-lg border border-line bg-subtle p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-label-s text-ink">
                        {index + 1}. {criterion.title}
                      </p>
                      <p className="text-caption text-muted">Up to {criterion.max_points} points</p>
                      {criterion.description && (
                        <p className="mt-1 text-body-s text-muted">{criterion.description}</p>
                      )}
                    </div>
                    <Input
                      label="Points"
                      type="number"
                      min={0}
                      max={criterion.max_points}
                      step={0.5}
                      value={scores[criterion.id] ?? '0'}
                      containerClassName="w-[110px]"
                      className="text-center"
                      onChange={(event) => setScores((current) => ({
                        ...current,
                        [criterion.id]: event.target.value,
                      }))}
                    />
                  </div>
                  <Textarea
                    containerClassName="mt-3"
                    label="Criterion feedback (optional)"
                    value={criterionFeedback[criterion.id] ?? ''}
                    onChange={(event) => setCriterionFeedback((current) => ({
                      ...current,
                      [criterion.id]: event.target.value,
                    }))}
                    placeholder="What went well or what to improve for this criterion."
                  />
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 lg:p-6">
            <Textarea
              label="Overall feedback"
              value={feedback}
              onChange={(event) => setFeedback(event.target.value)}
              placeholder="Summarise the result and next steps for the trainee."
            />
            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-subtle p-4">
              <input
                type="checkbox"
                checked={release}
                onChange={(event) => setRelease(event.target.checked)}
                className="mt-0.5 size-4 accent-accent"
              />
              <span>
                <span className="block text-label-s text-ink">Release grade to trainee</span>
                <span className="mt-1 block text-caption text-muted">
                  The trainee is notified only the first time a grade is released.
                </span>
              </span>
            </label>
          </Card>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <Link to="/trainer/submissions">
              <Button variant="secondary" disabled={saving}>Cancel</Button>
            </Link>
            <Button type="submit" disabled={saving || criteria.length === 0 || hasInvalidScore}>
              {saving ? 'Saving…' : grade?.released ? 'Update grade' : 'Save and release'}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
