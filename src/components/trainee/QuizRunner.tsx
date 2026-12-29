import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Icon, ProgressBar } from '../ui';
import { DashboardHeading } from '../dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';
import { isFinalLocked, isModuleLocked } from '../../lib/moduleAccess';
import {
  normalizeOptions,
  quickAnswerQuiz,
  quizErrorMessage,
  saveQuizAnswer,
  startQuizAttempt,
  submitQuizAttempt,
} from '../../lib/quizApi';
import { issueCourseCertificate } from '../../lib/certificates';
import type {
  AttemptResult,
  AttemptReviewRow,
  QuizInfo,
  QuizQuestion,
} from '../../lib/quizApi';

type QuizRunnerProps = {
  courseId: string;
  moduleId?: string;
  quizType: 'module' | 'final';
};

type QuizRecord = {
  id: string;
  title: string;
  course_id: string;
  module_id: string | null;
  quiz_type: 'module' | 'final';
  passing_score: number | null;
  time_limit_minutes: number | null;
};

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

export function QuizRunner({ courseId, moduleId, quizType }: QuizRunnerProps) {
  const [quiz, setQuiz] = useState<QuizInfo | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [quickAnswering, setQuickAnswering] = useState(false);
  const [saving, setSaving] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [certificateCode, setCertificateCode] = useState<string | null>(null);
  const [nextStep, setNextStep] = useState<{ to: string; label: string } | null>(
    null,
  );

  const deadlineRef = useRef<number | null>(null);
  const submittingRef = useRef(false);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const pendingSavesRef = useRef(0);

  const setDeadline = useCallback((expiresAt: string | null, serverNow: string) => {
    if (!expiresAt) {
      deadlineRef.current = null;
      setTimeLeft(null);
      return;
    }
    const offset = new Date(serverNow).getTime() - Date.now();
    const deadline = new Date(expiresAt).getTime() - offset;
    deadlineRef.current = deadline;
    setTimeLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
  }, []);

  const beginAttempt = useCallback(
    async (quizId: string) => {
      const payload = await startQuizAttempt(quizId);
      if (payload.status === 'submitted') {
        setResult(payload.result);
        setAttemptId(null);
        setQuestions([]);
        setAnswers({});
        setDeadline(null, payload.server_now);
        submittingRef.current = true;
        return;
      }
      setAttemptId(payload.attempt_id);
      setQuestions(payload.questions);
      setAnswers(payload.answers ?? {});
      setResult(null);
      setQuiz(payload.quiz);
      setDeadline(payload.expires_at, payload.server_now);
      submittingRef.current = false;
    },
    [setDeadline],
  );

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
      setResult(null);
      setAttemptId(null);
      setAnswers({});
      setLocked(false);
      setCertificateCode(null);
      setNextStep(null);
      submittingRef.current = false;

      try {
        let query = supabase
          .from('quizzes')
          .select(
            'id,title,course_id,module_id,quiz_type,passing_score,time_limit_minutes',
          )
          .order('created_at', { ascending: false })
          .limit(1);

        if (quizType === 'module') {
          if (!moduleId) throw new Error('Missing module.');
          query = query
            .eq('module_id', moduleId)
            .eq('quiz_type', 'module');
        } else {
          query = query.eq('course_id', courseId).eq('quiz_type', 'final');
        }

        const { data, error: quizError } = await query.maybeSingle();
        if (cancelled) return;
        if (quizError) throw new Error(quizError.message);
        if (!data) {
          throw new Error(
            quizType === 'final'
              ? 'The final assessment has not been published yet.'
              : 'No quiz is available for this module yet.',
          );
        }

        const record = data as QuizRecord;
        setQuiz({
          ...record,
          passing_score: record.passing_score ?? 80,
        });

        const isLocked =
          quizType === 'module'
            ? await isModuleLocked(courseId, record.module_id ?? moduleId ?? '')
            : await isFinalLocked(courseId);
        if (cancelled) return;

        if (isLocked) {
          setLocked(true);
          setLoading(false);
          return;
        }

        await beginAttempt(record.id);
        if (cancelled) return;
        setLoading(false);
      } catch (loadError) {
        if (cancelled) return;
        setError(quizErrorMessage(loadError, 'Could not load this quiz.'));
        setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [beginAttempt, courseId, moduleId, quizType]);

  const submit = useCallback(async () => {
    if (!attemptId || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);

    try {
      await saveChainRef.current;
      const payload = await submitQuizAttempt(attemptId);
      setResult(payload);
      setAttemptId(null);
      setQuestions([]);
      deadlineRef.current = null;
      setTimeLeft(null);
    } catch (submitError) {
      submittingRef.current = false;
      setError(quizErrorMessage(submitError, 'Could not submit the quiz.'));
    } finally {
      setSubmitting(false);
    }
  }, [attemptId]);

  useEffect(() => {
    if (!result?.passed) return;
    const passedAttemptId = result.attempt_id;
    let cancelled = false;

    issueCourseCertificate(courseId)
      .then((issued) => {
        if (!cancelled) setCertificateCode(issued.certificate_code);
      })
      .catch(() => {
        // Not eligible yet (or the issue RPC failed); the results page still
        // offers a Claim Certificate action once every requirement is met.
      });

    async function resolveNextStep() {
      try {
        if (quizType === 'final') {
          if (!cancelled) {
            setNextStep({
              to: `/trainee/courses/${courseId}/results?attempt=${passedAttemptId}`,
              label: 'View results & certificate',
            });
          }
          return;
        }

        const currentModuleId = moduleId ?? quiz?.module_id ?? null;
        const { data: moduleRows, error: moduleError } = await supabase
          .from('modules')
          .select('id,title,position')
          .eq('course_id', courseId)
          .order('position', { ascending: true });
        if (cancelled || moduleError) return;

        const modules = (moduleRows ?? []) as Array<{
          id: string;
          title: string;
          position: number;
        }>;
        const currentIndex = currentModuleId
          ? modules.findIndex((row) => row.id === currentModuleId)
          : -1;
        const nextModule =
          currentIndex >= 0 ? modules[currentIndex + 1] : undefined;

        if (nextModule) {
          const { data: nextQuiz } = await supabase
            .from('quizzes')
            .select('id')
            .eq('module_id', nextModule.id)
            .eq('quiz_type', 'module')
            .limit(1)
            .maybeSingle();
          if (cancelled) return;
          setNextStep({
            to: nextQuiz
              ? `/trainee/courses/${courseId}/modules/${nextModule.id}/quiz`
              : `/trainee/courses/${courseId}/modules/${nextModule.id}`,
            label: nextQuiz
              ? 'Next module quiz'
              : `Next module: ${nextModule.title}`,
          });
          return;
        }

        const { data: finalQuiz } = await supabase
          .from('quizzes')
          .select('id')
          .eq('course_id', courseId)
          .eq('quiz_type', 'final')
          .limit(1)
          .maybeSingle();
        if (cancelled) return;
        setNextStep(
          finalQuiz
            ? {
                to: `/trainee/courses/${courseId}/final-quiz`,
                label: 'Go to final assessment',
              }
            : {
                to: `/trainee/courses/${courseId}/results?attempt=${passedAttemptId}`,
                label: 'View results & certificate',
              },
        );
      } catch {
        // The next-step shortcut is optional; back-to-modules stays available.
      }
    }

    void resolveNextStep();

    return () => {
      cancelled = true;
    };
  }, [courseId, moduleId, quiz?.module_id, quizType, result]);

  useEffect(() => {
    if (!attemptId || result || loading || locked) return;

    const tick = () => {
      const deadline = deadlineRef.current;
      if (deadline === null) return;
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining === 0) {
        void submit();
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [attemptId, loading, locked, result, submit]);

  function handleAnswer(questionId: string, optionIndex: number) {
    if (!attemptId || result || submittingRef.current) return;

    setAnswers((previous) => ({ ...previous, [questionId]: optionIndex }));
    setSaving(true);
    pendingSavesRef.current += 1;

    const attempt = attemptId;
    saveChainRef.current = saveChainRef.current
      .then(() => saveQuizAnswer(attempt, questionId, optionIndex))
      .catch((saveError) => {
        setError(
          quizErrorMessage(
            saveError,
            'Your answer could not be saved. Check your connection and try again.',
          ),
        );
      })
      .finally(() => {
        pendingSavesRef.current = Math.max(0, pendingSavesRef.current - 1);
        if (pendingSavesRef.current === 0) setSaving(false);
      });
  }

  async function handleQuickAnswer() {
    if (
      !attemptId ||
      submittingRef.current ||
      submitting ||
      quickAnswering
    ) {
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setQuickAnswering(true);
    setError(null);

    try {
      // Let any in-flight manual selections finish before replacing every
      // answer with the stored correct option.
      await saveChainRef.current.catch(() => {});
      const payload = await quickAnswerQuiz(attemptId);
      setResult(payload);
      setAttemptId(null);
      setQuestions([]);
      setAnswers({});
      deadlineRef.current = null;
      setTimeLeft(null);
    } catch (quickError) {
      submittingRef.current = false;
      setError(
        quizErrorMessage(quickError, 'Could not quick-answer this quiz.'),
      );
    } finally {
      setQuickAnswering(false);
      setSubmitting(false);
    }
  }

  async function handleRetake() {
    if (!quiz) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setAttemptId(null);
    setAnswers({});
    setCertificateCode(null);
    setNextStep(null);
    submittingRef.current = false;
    pendingSavesRef.current = 0;
    saveChainRef.current = Promise.resolve();
    try {
      await beginAttempt(quiz.id);
      setLoading(false);
    } catch (retakeError) {
      setError(quizErrorMessage(retakeError, 'Could not start a new attempt.'));
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit();
  }

  const answeredCount = Object.keys(answers).length;
  const progressPercent =
    questions.length > 0
      ? Math.round((answeredCount / questions.length) * 100)
      : 0;

  const isModule = quizType === 'module';
  const headingTitle = quiz?.title ?? (isModule ? 'Quiz' : 'Final Assessment');
  const headingMobile = isModule ? 'Quiz' : 'Final Assessment';
  const lockedCopy = isModule
    ? 'Pass the previous module quiz to open this module.'
    : 'Pass every module quiz before starting the final assessment.';

  if (loading) {
    return (
      <div className="flex flex-col gap-4 lg:gap-5">
        <DashboardHeading
          eyebrow="Trainee workspace"
          title={headingTitle}
          mobileTitle={headingMobile}
          description="Preparing your quiz"
          mobileDescription={headingMobile}
        />
        <Card className="p-6">
          <p className="text-body-m text-muted">Loading quiz…</p>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col gap-4 lg:gap-5">
        <DashboardHeading
          eyebrow="Trainee workspace"
          title={headingTitle}
          mobileTitle={headingMobile}
          description="Quiz unavailable"
          mobileDescription={headingMobile}
        />
        <Card className="p-6">
          <div role="alert" className="flex gap-3">
            <span className="text-danger">
              <Icon name="alert" size={18} />
            </span>
            <div>
              <p className="text-label-m text-danger">Could not run the quiz</p>
              <p className="mt-1 text-body-s text-muted">{error}</p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  if (locked) {
    return (
      <div className="flex flex-col gap-4 lg:gap-5">
        <DashboardHeading
          eyebrow="Trainee workspace"
          title={headingTitle}
          mobileTitle={headingMobile}
          description="This quiz is not available yet"
          mobileDescription={headingMobile}
        />
        <Card className="p-6">
          <p className="text-label-m text-ink">
            {isModule ? 'This module is locked' : 'Final assessment locked'}
          </p>
          <p className="mt-1 text-body-s text-muted">{lockedCopy}</p>
          <Link
            to="/trainee/courses"
            className="mt-3 inline-block text-label-s text-accent hover:underline"
          >
            ← Back to modules
          </Link>
        </Card>
      </div>
    );
  }

  if (result) {
    return (
      <div className="flex flex-col gap-4 lg:gap-5">
        <DashboardHeading
          eyebrow="Trainee workspace"
          title={result.quiz_title}
          mobileTitle={headingMobile}
          description={`${result.correct_count} of ${result.total_questions} correct`}
          mobileDescription={headingMobile}
        />

        <Card padding="none" className="p-5">
          <div className="flex flex-col items-center gap-4 text-center">
            <div
              className={`mx-auto flex size-24 items-center justify-center rounded-full ${
                result.passed ? 'bg-success-soft' : 'bg-danger-soft'
              }`}
            >
              <Icon
                name={result.passed ? 'check' : 'alert'}
                size={40}
                className={result.passed ? 'text-success' : 'text-danger'}
              />
            </div>
            <div>
              <h3 className="text-h2 text-ink">
                {result.passed
                  ? isModule
                    ? 'Quiz passed'
                    : 'Course passed'
                  : isModule
                    ? 'Quiz not passed'
                    : 'Assessment not passed'}
              </h3>
              <p className="mt-2 text-body-m text-muted">
                You scored{' '}
                <span className="font-semibold text-ink">{result.score}%</span>
                {result.passed
                  ? ` — the passing mark is ${result.passing_score}%`
                  : ` — you need ${result.passing_score}% to pass`}
              </p>
            </div>
            <Badge
              tone={result.passed ? 'success' : 'danger'}
              className="px-4 py-2 text-label-m"
            >
              {result.passed
                ? isModule
                  ? 'Module complete'
                  : 'Course complete'
                : 'Try again'}
            </Badge>
            {certificateCode && (
              <div className="flex flex-wrap items-center justify-center gap-3 rounded-lg border border-success/20 bg-success-soft px-4 py-3 text-body-s text-success">
                <span>
                  Certificate <span className="font-mono font-semibold">{certificateCode}</span> issued.
                </span>
                <Link to="/trainee/certificates" className="font-semibold underline">
                  View certificate
                </Link>
              </div>
            )}
          </div>
        </Card>

        <Card padding="none" className="p-5">
          <h3 className="mb-4 text-h3 text-ink">Answer review</h3>
          <div className="space-y-4">
            {result.review.map((row, index) => (
              <ReviewQuestion key={row.question_id} row={row} index={index} />
            ))}
          </div>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {!result.passed ? (
            <Button
              variant="secondary"
              size="md"
              onClick={() => void handleRetake()}
              leftIcon={<Icon name="arrowRight" size={18} />}
            >
              Retake {isModule ? 'quiz' : 'assessment'}
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {nextStep ? (
                <Link to={nextStep.to}>
                  <Button
                    size="md"
                    rightIcon={<Icon name="arrowRight" size={18} />}
                  >
                    {nextStep.label}
                  </Button>
                </Link>
              ) : (
                <Link to="/trainee/courses">
                  <Button
                    size="md"
                    rightIcon={<Icon name="arrowRight" size={18} />}
                  >
                    {isModule ? 'Back to modules' : 'Back to course'}
                  </Button>
                </Link>
              )}
              {nextStep && (
                <Link
                  to="/trainee/courses"
                  className="text-label-s text-accent hover:underline"
                >
                  Back to modules
                </Link>
              )}
            </div>
          )}
          {!isModule && !nextStep && (
            <Link
              to={`/trainee/courses/${courseId}/results?attempt=${result.attempt_id}`}
              className="self-center text-label-s text-accent hover:underline"
            >
              View full results
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (!quiz || questions.length === 0) {
    return (
      <div className="flex flex-col gap-4 lg:gap-5">
        <DashboardHeading
          eyebrow="Trainee workspace"
          title={headingTitle}
          mobileTitle={headingMobile}
          description="Quiz unavailable"
          mobileDescription={headingMobile}
        />
        <Card className="p-6">
          <p className="text-body-m text-muted">
            No questions are available for this quiz yet.
          </p>
        </Card>
      </div>
    );
  }

  const unanswered = questions.length - answeredCount;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title={quiz.title}
        mobileTitle={headingMobile}
        description={`Question 1 of ${questions.length}`}
        mobileDescription={`${questions.length} questions`}
        actions={
          timeLeft !== null ? (
            <div className="flex items-center gap-2 font-mono text-label-m">
              <Icon name="clock" size={16} />
              <span className={timeLeft < 60 ? 'text-danger' : ''}>
                {formatTime(timeLeft)}
              </span>
            </div>
          ) : undefined
        }
      />

      <Card padding="none" className="p-5">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-caption text-muted">
            {saving ? 'Saving your answers…' : 'Answers save automatically'}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-caption text-muted">
              {unanswered === 0
                ? 'All questions answered'
                : `${unanswered} unanswered`}
            </p>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => void handleQuickAnswer()}
              disabled={submitting || quickAnswering}
              leftIcon={<Icon name="check" size={16} />}
              title="Automatically answer all questions correctly and submit this quiz"
            >
              {quickAnswering ? 'Answering…' : 'Quick Answer'}
            </Button>
          </div>
        </div>
        <ProgressBar
          value={progressPercent}
          label={`${answeredCount} / ${questions.length} answered`}
          className="mb-6"
        />

        <form onSubmit={handleSubmit}>
          <div className="space-y-6">
            {questions.map((question, index) => (
              <fieldset key={question.id} className="space-y-3">
                <legend className="text-label-m text-ink">
                  <span className="mr-2 text-caption text-muted">
                    Q{index + 1} / {questions.length}
                  </span>
                  {question.text}
                </legend>
                <div className="space-y-2">
                  {normalizeOptions(question.options).map((option, optionIndex) => (
                    <label
                      key={optionIndex}
                      className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors ${
                        answers[question.id] === optionIndex
                          ? 'border-accent bg-accent-soft'
                          : 'border-line hover:bg-subtle'
                      }`}
                    >
                      <input
                        type="radio"
                        name={question.id}
                        value={String(optionIndex)}
                        checked={answers[question.id] === optionIndex}
                        onChange={() => handleAnswer(question.id, optionIndex)}
                        className="h-4 w-4 accent-accent"
                      />
                      <span className="text-body-s text-ink">{option}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
            {unanswered > 0 && (
              <span className="text-caption text-muted">
                You can submit with {unanswered} unanswered.
              </span>
            )}
            <Button type="submit" size="md" disabled={submitting}>
              {submitting
                ? 'Submitting…'
                : isModule
                  ? 'Submit quiz'
                  : 'Submit final assessment'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

function ReviewQuestion({
  row,
  index,
}: {
  row: AttemptReviewRow;
  index: number;
}) {
  const options = normalizeOptions(row.options);
  return (
    <div className="rounded-lg border p-4">
      <p className="mb-3 text-label-s text-ink">
        <span className="mr-2 text-caption text-muted">Q{index + 1}</span>
        {row.text}
      </p>
      <div className="ml-6 space-y-2">
        {options.map((option, optionIndex) => {
          const isCorrectOption = optionIndex === row.correct_index;
          const userSelected = optionIndex === row.selected_option;
          return (
            <div
              key={optionIndex}
              className={`flex items-center gap-2 rounded p-2 ${
                isCorrectOption
                  ? 'bg-success-soft text-success'
                  : userSelected
                    ? 'bg-danger-soft text-danger'
                    : 'bg-subtle text-muted'
              }`}
            >
              <Icon
                name={
                  isCorrectOption ? 'check' : userSelected ? 'alert' : 'check'
                }
                size={14}
              />
              <span className="text-body-s">{option}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
