import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, Icon, ProgressBar, StatCard } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';
import { usePortalSettings } from '../../lib/portalSettings';
import { getAttemptReview, quizErrorMessage } from '../../lib/quizApi';
import {
  getCourseCertificateStatus,
  issueCourseCertificate,
  type CourseCertificateStatus,
} from '../../lib/certificates';
import { downloadCertificatePdf, previewCertificatePdf } from '../../lib/certificatePdf';

type Option = { text: string; correct?: boolean };

type Quiz = {
  id: string;
  title: string;
  passing_score: number | null;
  quiz_type: 'module' | 'final';
  module_id: string | null;
};

type Attempt = {
  id: string;
  quiz_id: string;
  score: number | null;
  passed: boolean | null;
  started_at: string;
  completed_at: string | null;
};

type ReviewRow = {
  id: string;
  text: string;
  options: Option[];
  selected: number | null;
  correctIndex: number | null;
  isCorrect: boolean;
};

function normalizeOptions(raw: unknown): Option[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, index) => {
    if (typeof item === 'string') return { text: item };
    if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      return {
        text: String(obj.text ?? obj.label ?? obj.value ?? `Option ${index + 1}`),
        correct: obj.correct === true || obj.isCorrect === true || obj.is_correct === true,
      };
    }
    return { text: `Option ${index + 1}` };
  });
}

export function CourseResults() {
  const { courseId } = useParams<{ courseId: string }>();
  const [searchParams] = useSearchParams();
  const requestedAttemptId = searchParams.get('attempt');
  const { feedbackFormUrl } = usePortalSettings();
  const [courseTitle, setCourseTitle] = useState<string | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [review, setReview] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [certStatus, setCertStatus] = useState<CourseCertificateStatus | null>(null);
  const [certBusy, setCertBusy] = useState(false);
  const [certNotice, setCertNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!courseId) return;

    async function loadCertificateStatus() {
      try {
        const status = await getCourseCertificateStatus(courseId!);
        if (!cancelled) setCertStatus(status);
      } catch (statusError) {
        // Certificate availability must not block the results screen.
        console.warn('[CourseResults] certificate status unavailable', statusError);
      }
    }

    void loadCertificateStatus();
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!courseId) {
        setError('Missing course.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      setMissing(false);

      const { data: courseData, error: courseErr } = await supabase
        .from('courses')
        .select('id,title')
        .eq('id', courseId)
        .maybeSingle();
      if (cancelled) return;
      if (courseErr) {
        setError(courseErr.message);
        setLoading(false);
        return;
      }
      setCourseTitle(courseData?.title ?? null);

      const { data: quizRows, error: quizErr } = await supabase
        .from('quizzes')
        .select('id,title,passing_score,quiz_type,module_id')
        .eq('course_id', courseId)
        .order('created_at', { ascending: false });
      if (cancelled) return;
      if (quizErr) {
        setError(quizErr.message);
        setLoading(false);
        return;
      }

      const quizIds = (quizRows ?? []).map((row) => row.id);
      if (quizIds.length === 0) {
        setLoading(false);
        return;
      }

      const { data: { user } } = await supabase.auth.getUser();
      if (cancelled) return;
      if (!user) {
        setError('Your session has expired. Sign in again.');
        setLoading(false);
        return;
      }

      let attemptData: Attempt | null = null;

      if (requestedAttemptId) {
        const { data: requested, error: requestedErr } = await supabase
          .from('quiz_attempts')
          .select('id,quiz_id,score,passed,started_at,completed_at')
          .eq('id', requestedAttemptId)
          .eq('user_id', user.id)
          .not('completed_at', 'is', null)
          .maybeSingle();
        if (cancelled) return;
        if (requestedErr) {
          setError(requestedErr.message);
          setLoading(false);
          return;
        }
        attemptData = (requested as Attempt | null) ?? null;
        if (!attemptData) {
          setMissing(true);
          setLoading(false);
          return;
        }
      } else {
        const finalQuizRow = (quizRows ?? []).find(
          (row) => row.quiz_type === 'final',
        );
        const attemptQuizIds = finalQuizRow ? [finalQuizRow.id] : quizIds;

        const { data: attemptRows, error: attemptErr } = await supabase
          .from('quiz_attempts')
          .select('id,quiz_id,score,passed,started_at,completed_at')
          .in('quiz_id', attemptQuizIds)
          .eq('user_id', user.id)
          .not('completed_at', 'is', null)
          .order('completed_at', { ascending: false, nullsFirst: false });
        if (cancelled) return;
        if (attemptErr) {
          setError(attemptErr.message);
          setLoading(false);
          return;
        }

        // Prefer a passed attempt, then the highest score, then the most recent.
        attemptData = [...(attemptRows ?? [])].sort(
          (a, b) =>
            Number(Boolean(b.passed)) - Number(Boolean(a.passed)) ||
            (b.score ?? -1) - (a.score ?? -1) ||
            new Date(b.completed_at ?? 0).getTime() -
              new Date(a.completed_at ?? 0).getTime(),
        )[0] ?? null;

        if (!attemptData) {
          setLoading(false);
          return;
        }
      }

      const attemptQuiz = (quizRows ?? []).find((row) => row.id === attemptData.quiz_id) ?? null;
      setQuiz(attemptQuiz as Quiz | null);

      let payload;
      try {
        payload = await getAttemptReview(attemptData.id);
      } catch (reviewError) {
        if (cancelled) return;
        setError(
          quizErrorMessage(reviewError, 'Could not load the answer review.'),
        );
        setLoading(false);
        return;
      }
      if (cancelled) return;

      setAttempt({
        ...(attemptData as Attempt),
        score: payload.score ?? attemptData.score,
        passed: payload.passed ?? attemptData.passed,
      });

      setReview(
        payload.review.map((row) => ({
          id: row.question_id,
          text: row.text,
          options: normalizeOptions(row.options),
          selected: row.selected_option,
          correctIndex:
            typeof row.correct_index === 'number' ? row.correct_index : null,
          isCorrect: row.is_correct,
        })),
      );
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [courseId, requestedAttemptId]);

  const attemptScore = attempt?.score ?? null;
  const correctCount = useMemo(() => {
    // Newer attempts store per-question answers. Older attempts (saved before
    // answer persistence was fixed) have none, so derive the count from the
    // recorded score instead of showing a misleading 0/10.
    if (review.some((row) => row.selected !== null)) {
      return review.filter((row) => row.isCorrect).length;
    }
    if (attemptScore != null && review.length > 0) {
      return Math.round((attemptScore / 100) * review.length);
    }
    return review.filter((row) => row.isCorrect).length;
  }, [review, attemptScore]);
  const hasSavedAnswers = useMemo(
    () => review.some((row) => row.selected !== null),
    [review],
  );
  const passingScore = quiz?.passing_score ?? 80;
  const score = attempt?.score ?? 0;
  const passed = attempt?.passed ?? score >= passingScore;
  const completedDate = attempt?.completed_at
    ? new Date(attempt.completed_at).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : null;
  const isModuleQuiz = quiz?.quiz_type === 'module' && Boolean(quiz.module_id);
  const retryHref = isModuleQuiz
    ? `/trainee/courses/${courseId ?? ''}/modules/${quiz?.module_id}/quiz`
    : `/trainee/courses/${courseId ?? ''}/final-quiz`;

  async function handleClaimCertificate() {
    if (!courseId || certBusy) return;
    setCertBusy(true);
    setCertNotice(null);
    try {
      const issued = await issueCourseCertificate(courseId);
      setCertStatus({ eligible: true, issued: true, certificate: issued });
      setCertNotice('Your certificate has been issued.');
    } catch (claimError) {
      console.error('[CourseResults] claim failed', claimError);
      setCertNotice(
        claimError instanceof Error
          ? claimError.message
          : 'Could not issue the certificate yet. Make sure every course requirement is complete.',
      );
    } finally {
      setCertBusy(false);
    }
  }

  async function handleCertificateAction(
    action: 'preview' | 'download',
  ) {
    const cert = certStatus?.certificate;
    if (!cert || certBusy) return;
    setCertBusy(true);
    setCertNotice(null);
    try {
      if (action === 'preview') {
        await previewCertificatePdf(cert);
      } else {
        await downloadCertificatePdf(cert);
      }
    } catch (actionError) {
      console.error('[CourseResults] certificate PDF failed', actionError);
      setCertNotice('Could not generate the certificate PDF. Please try again.');
    } finally {
      setCertBusy(false);
    }
  }

  const certificatePanel = certStatus?.issued && certStatus.certificate ? (
    <Card className="p-5 lg:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-success-soft text-success">
            <Icon name="award" size={20} />
          </span>
          <div>
            <p className="text-label-m text-ink">Certificate of Completion</p>
            <p className="mt-0.5 break-all font-mono text-body-s text-muted">
              {certStatus.certificate.certificate_code}
            </p>
          </div>
        </div>
        <Badge tone={certStatus.certificate.status === 'revoked' ? 'danger' : 'success'}>
          {certStatus.certificate.status === 'revoked' ? 'Revoked' : 'Valid'}
        </Badge>
      </div>
      {certStatus.certificate.status === 'revoked' && (
        <p className="mt-3 rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-caption text-danger">
          This certificate has been revoked
          {certStatus.certificate.revoked_reason
            ? `: ${certStatus.certificate.revoked_reason}`
            : '.'}
        </p>
      )}
      {certNotice && (
        <p className="mt-3 text-body-s text-muted" role="status">{certNotice}</p>
      )}
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        <Button
          size="sm"
          variant="secondary"
          leftIcon={<Icon name="eye" size={14} />}
          onClick={() => void handleCertificateAction('preview')}
          disabled={certBusy}
        >
          Preview
        </Button>
        <Button
          size="sm"
          leftIcon={<Icon name="download" size={14} />}
          onClick={() => void handleCertificateAction('download')}
          disabled={certBusy}
        >
          Download PDF
        </Button>
        <Link to="/trainee/certificates">
          <Button size="sm" variant="ghost">My certificates</Button>
        </Link>
      </div>
    </Card>
  ) : certStatus?.eligible ? (
    <Card className="flex flex-wrap items-center justify-between gap-4 p-5 lg:p-6">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand">
          <Icon name="award" size={20} />
        </span>
        <div>
          <p className="text-label-m text-ink">You've completed this course</p>
          <p className="mt-0.5 text-body-s text-muted">
            Claim your Certificate of Completion with your unique certificate ID.
          </p>
          {certNotice && (
            <p className="mt-2 text-body-s text-danger" role="status">{certNotice}</p>
          )}
        </div>
      </div>
      <Button
        onClick={() => void handleClaimCertificate()}
        disabled={certBusy}
        leftIcon={<Icon name="award" size={16} />}
      >
        {certBusy ? 'Issuing…' : 'Claim Certificate'}
      </Button>
    </Card>
  ) : null;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title="Your results"
        mobileTitle="Results"
        description={
          courseTitle
            ? `Quiz outcome for ${courseTitle}.`
            : 'Review your quiz outcome and answers.'
        }
        mobileDescription={quiz?.title ?? 'Quiz outcome'}
        actions={
          <Link to="/trainee/courses">
            <Button variant="secondary">Back to course</Button>
          </Link>
        }
      />

      {loading ? (
        <Card className="p-6"><p className="text-body-m text-muted">Loading your results…</p></Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load results</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : missing ? (
        <Card className="p-6 lg:p-8">
          <div className="flex max-w-lg flex-col items-start gap-3">
            <span className="flex size-12 items-center justify-center rounded-md bg-brand-soft text-brand">
              <Icon name="alert" size={22} />
            </span>
            <h2 className="text-h2 text-ink">Result not found</h2>
            <p className="text-body-m text-muted">
              This attempt is not available for your account, or it has not been
              submitted yet.
            </p>
            <Link to="/trainee/results">
              <Button variant="secondary">Back to results</Button>
            </Link>
          </div>
        </Card>
      ) : !attempt ? (
        <div className="flex flex-col gap-4 lg:gap-5">
          <Card className="p-6 lg:p-8">
            <div className="flex max-w-lg flex-col items-start gap-3">
              <span className="flex size-12 items-center justify-center rounded-md bg-brand-soft text-brand">
                <Icon name="award" size={22} />
              </span>
              <h2 className="text-h2 text-ink">No attempt yet</h2>
              <p className="text-body-m text-muted">
                You haven't taken this quiz. Take it to see your score and a full answer review here.
              </p>
              <Link to={retryHref}>
                <Button>{isModuleQuiz ? 'Take module quiz' : 'Take final assessment'}</Button>
              </Link>
            </div>
          </Card>
          {certificatePanel}
        </div>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <StatCard
              label="Score"
              value={`${score}%`}
              delta={passed ? 'Passed' : 'Not passed'}
              deltaTone={passed ? 'success' : 'danger'}
              icon="award"
            />
            <StatCard
              label="Correct answers"
              value={`${correctCount}/${review.length}`}
              delta={review.length > 0 ? `${Math.round((correctCount / review.length) * 100)}% accurate` : '—'}
              icon="check"
            />
            <StatCard label="Pass mark" value={`${passingScore}%`} delta="Required to pass" deltaTone="neutral" icon="chart" />
            <StatCard label="Completed" value={completedDate ?? '—'} delta={quiz?.title ?? 'Quiz'} deltaTone="neutral" icon="calendar" />
          </section>

          {certificatePanel}

          <Card className="p-5 lg:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-eyebrow text-accent uppercase">{quiz?.title ?? 'Quiz'}</p>
                <h3 className="mt-1 text-h2 text-ink">
                  {passed ? 'Well done — you passed' : 'Not passed this time'}
                </h3>
                <p className="mt-1 text-body-s text-muted">
                  You scored {score}%. {passed
                    ? `You needed at least ${passingScore}% to pass.`
                    : `You need at least ${passingScore}% to pass. Review the materials and try again.`}
                </p>
              </div>
              <Badge tone={passed ? 'success' : 'danger'}>{passed ? 'Passed' : 'Not passed'}</Badge>
            </div>
            <ProgressBar value={score} label="Score" className="mt-4" />
            <div className="mt-5 flex flex-wrap gap-2.5 border-t border-line pt-4">
              <Link to={retryHref}>
                <Button variant="secondary">Try again</Button>
              </Link>
              <Link to="/trainee/courses">
                <Button variant="ghost">Review materials</Button>
              </Link>
              {feedbackFormUrl && (
                <a href={feedbackFormUrl} target="_blank" rel="noreferrer">
                  <Button variant="ghost">Give feedback</Button>
                </a>
              )}
            </div>
          </Card>

          <Card padding="none" className="overflow-hidden">
            <div className="border-b border-line p-5 lg:p-6">
              <PanelHeading
                title="Answer review"
                description="See what you chose and the correct answer for each question."
              />
              {review.length > 0 && !hasSavedAnswers && (
                <p className="mt-2 text-caption text-muted">
                  This earlier attempt did not save individual answers. The
                  correct answers are shown below — retake the assessment to see
                  your own selections.
                </p>
              )}
            </div>
            {review.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                <Icon name="file" size={24} className="text-muted" />
                <p className="text-label-m text-ink">No answers recorded</p>
                <p className="text-caption text-muted">This attempt has no saved answers.</p>
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-line">
                {review.map((row, index) => (
                  <div key={row.id} className="flex flex-col gap-3 p-5 lg:p-6">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-label-m text-ink">
                        {index + 1}. {row.text}
                      </p>
                      <Badge tone={row.isCorrect ? 'success' : row.selected === null ? 'neutral' : 'danger'}>
                        {row.isCorrect ? 'Correct' : row.selected === null ? 'Not answered' : 'Incorrect'}
                      </Badge>
                    </div>
                    <div className="flex flex-col gap-1.5 text-body-s">
                      <p className={row.isCorrect ? 'text-success' : 'text-danger'}>
                        Your answer:{' '}
                        {row.selected !== null
                          ? row.options[row.selected]?.text ?? `Option ${row.selected + 1}`
                          : 'Not answered'}
                      </p>
                      {!row.isCorrect && (
                        <p className="text-muted">
                          Correct answer:{' '}
                          {row.correctIndex !== null
                            ? row.options[row.correctIndex]?.text ?? `Option ${row.correctIndex + 1}`
                            : 'Not set'}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {feedbackFormUrl && (
            <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
              <div className="min-w-0">
                <p className="text-label-m text-ink">How was the course?</p>
                <p className="text-caption text-muted">Share your feedback through our short form.</p>
              </div>
              <a href={feedbackFormUrl} target="_blank" rel="noreferrer">
                <Button>Give feedback</Button>
              </a>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
