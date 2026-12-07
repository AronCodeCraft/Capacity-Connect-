import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, Icon, ProgressBar } from '../../components/ui';
import {
  DashboardHeading,
} from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';
import { isModuleLocked } from '../../lib/moduleAccess';

type Question = {
  id: string;
  quiz_id: string;
  text: string;
  options: string[];
  position: number;
  correct_index: number;
};

type Quiz = {
  id: string;
  course_id: string;
  module_id: string | null;
  title: string;
  quiz_type: 'module' | 'final';
  passing_score: number | null;
  time_limit_minutes: number | null;
};

export function ModuleQuiz() {
  const { courseId, moduleId } = useParams<{ courseId: string; moduleId: string }>();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [passed, setPassed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const { data: quizData } = await supabase
        .from('quizzes')
        .select('*')
        .eq('module_id', moduleId)
        .eq('quiz_type', 'module')
        .maybeSingle();

      if (!quizData) {
        if (!cancelled) {
          setError('Quiz not found for this module');
          setLoading(false);
        }
        return;
      }

      const { data: qs } = await supabase
        .from('questions')
        .select('id,quiz_id,text,options,position,correct_index')
        .eq('quiz_id', quizData.id)
        .order('position', { ascending: true });

      if (cancelled) return;

      const locked = courseId && moduleId
        ? await isModuleLocked(courseId, moduleId)
        : false;
      if (cancelled) return;

      setQuiz(quizData as Quiz);
      setQuestions((qs ?? []) as Question[]);
      setLocked(locked);
      if (quizData.time_limit_minutes) {
        setTimeLeft(quizData.time_limit_minutes * 60);
      }
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [courseId, moduleId]);

  // Timer
  useEffect(() => {
    if (!timeLeft || submitted || timeLeft <= 0) return;
    const timer = setInterval(() => {
      setTimeLeft((t) => {
        if (!t || t <= 1) {
          handleSubmit();
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeft, submitted]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  async function handleSubmit() {
    if (!quiz || submitted) return;
    setSubmitting(true);

    let correct = 0;
    const answerRecords = questions.map((q) => ({
      question_id: q.id,
      selected_index: answers[q.id] ?? null,
      is_correct: answers[q.id] === (q.correct_index ?? 0),
    }));

    for (const ans of answerRecords) {
      if (ans.is_correct) correct++;
    }

    const percentage = Math.round((correct / questions.length) * 100);
    const isPassed = percentage >= (quiz.passing_score ?? 80);

    // Get current user
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setSubmitting(false);
      return;
    }

    // Save attempt
    const now = new Date().toISOString();
    const { data: attemptData, error: attemptError } = await supabase
      .from('quiz_attempts')
      .insert({
        user_id: user.id,
        quiz_id: quiz.id,
        score: percentage,
        passed: isPassed,
        completed_at: now,
      })
      .select('id')
      .single();

    if (!attemptError && attemptData) {
      // Save answers
      await supabase.from('quiz_answers').insert(
        answerRecords.map((a) => ({
          attempt_id: attemptData.id,
          question_id: a.question_id,
          selected_option: a.selected_index,
          is_correct: a.is_correct,
        })),
      );
    }

    // Update module progress
    const { data: existingProgress } = await supabase
      .from('module_progress')
      .select('*')
      .eq('module_id', moduleId)
      .eq('user_id', user.id)
      .maybeSingle();

    const attemptNumber = (existingProgress?.attempts ?? 0) + 1;
    const bestScore = Math.max(existingProgress?.best_score ?? 0, percentage);
    const everPassed = Boolean(existingProgress?.passed) || isPassed;

    await supabase.from('module_progress').upsert({
      user_id: user.id,
      module_id: moduleId,
      passed: everPassed,
      passed_at: existingProgress?.passed_at ?? (isPassed ? now : null),
      best_score: bestScore,
      attempts: attemptNumber,
    }, { onConflict: 'user_id,module_id' });

    setScore(percentage);
    setPassed(isPassed);
    setSubmitted(true);
    setShowResults(true);
    setSubmitting(false);
  }

  function handleAnswer(questionId: string, index: number) {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [questionId]: index }));
  }

  function handleRetake() {
    setAnswers({});
    setSubmitted(false);
    setScore(null);
    setPassed(false);
    setShowResults(false);
    if (quiz?.time_limit_minutes) {
      setTimeLeft(quiz.time_limit_minutes * 60);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-4 lg:gap-5">
        <DashboardHeading
          eyebrow="Trainee workspace"
          title="Quiz"
          mobileTitle="Quiz"
          description="Answer all questions"
          mobileDescription="Module quiz"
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
          title="Quiz"
          mobileTitle="Quiz"
          description="Answer all questions"
          mobileDescription="Module quiz"
        />
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load quiz</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      </div>
    );
  }

  if (locked) {
    return (
      <div className="flex flex-col gap-4 lg:gap-5">
        <DashboardHeading
          eyebrow="Trainee workspace"
          title="Quiz"
          mobileTitle="Quiz"
          description="This quiz is not available yet"
          mobileDescription="Module quiz"
        />
        <Card className="p-6">
          <p className="text-label-m text-ink">This module is locked</p>
          <p className="mt-1 text-body-s text-muted">
            Pass the previous module quiz before starting this one.
          </p>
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

  if (!quiz || questions.length === 0) {
    return (
      <div className="flex flex-col gap-4 lg:gap-5">
        <DashboardHeading
          eyebrow="Trainee workspace"
          title="Quiz"
          mobileTitle="Quiz"
          description="Answer all questions"
          mobileDescription="Module quiz"
        />
        <Card className="p-6">
          <p className="text-body-m text-muted">No quiz found for this module.</p>
        </Card>
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;
  const progressPercent = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title={quiz.title}
        mobileTitle="Quiz"
        description={`Question 1 of ${questions.length}`}
        mobileDescription={`${questions.length} questions`}
        actions={
          timeLeft !== null && !submitted && (
            <div className="flex items-center gap-2 text-label-m font-mono">
              <Icon name="clock" size={16} />
              <span className={timeLeft < 60 ? 'text-danger' : ''}>
                {formatTime(timeLeft)}
              </span>
            </div>
          )
        }
      />

      {!submitted ? (
        <Card padding="none" className="p-5">
          <ProgressBar
            value={progressPercent}
            label={`${answeredCount} / ${questions.length} answered`}
            className="mb-6"
          />

          <form onSubmit={(e) => { e.preventDefault(); handleSubmit(); }}>
            <div className="space-y-6">
              {questions.map((q, idx) => (
                <fieldset key={q.id} className="space-y-3">
                  <legend className="text-label-m text-ink">
                    <span className="text-caption text-muted mr-2">
                      Q{idx + 1} / {questions.length}
                    </span>
                    {q.text}
                  </legend>
                  <div className="space-y-2">
                    {q.options.map((opt, optIdx) => (
                      <label
                        key={optIdx}
                        className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                          answers[q.id] === optIdx
                            ? 'border-accent bg-accent-soft'
                            : 'border-line hover:bg-subtle'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          value={String(optIdx)}
                          checked={answers[q.id] === optIdx}
                          onChange={() => handleAnswer(q.id, optIdx)}
                          className="h-4 w-4 accent-accent"
                        />
                        <span className="text-body-s text-ink">{opt}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>

            <div className="mt-6 flex justify-end">
              <Button
                type="submit"
                size="md"
                disabled={submitting}
              >
                {submitting ? 'Submitting…' : 'Submit Quiz'}
              </Button>
              <span className="self-center mr-4 text-caption text-muted">
                (Demo: submit enabled without all answers)
              </span>
            </div>
          </form>
        </Card>
      ) : (
        <>
          <Card padding="none" className="p-5">
            <div className="flex flex-col items-center gap-4 text-center">
              <div className="flex size-24 items-center justify-center rounded-full mx-auto ${
                passed ? 'bg-success-soft' : 'bg-danger-soft'
              }">
                <Icon
                  name={passed ? 'check' : 'alert'}
                  size={40}
                  className={passed ? 'text-success' : 'text-danger'}
                />
              </div>
              <div>
                <h3 className="text-h2 text-ink">
                  {passed ? 'Quiz Passed!' : 'Quiz Not Passed'}
                </h3>
                <p className="mt-2 text-body-m text-muted">
                  You scored <span className="font-semibold text-ink">{score}%</span>
                  {passed
                    ? ` — the passing mark is ${quiz.passing_score}%`
                    : ` — you need ${quiz.passing_score}% to pass`}
                </p>
              </div>
              <Badge
                tone={passed ? 'success' : 'danger'}
                className="text-label-m px-4 py-2"
              >
                {passed ? 'Module Complete' : 'Try Again'}
              </Badge>
            </div>
          </Card>

          {showResults && (
            <Card padding="none" className="p-5">
              <h3 className="text-h3 text-ink mb-4">Answer Review</h3>
              <div className="space-y-4">
                {questions.map((q, idx) => {
                  const userAns = answers[q.id];
                  return (
                    <div
                      key={q.id}
                      className="rounded-lg border p-4"
                    >
                      <p className="text-label-s text-ink mb-3">
                        <span className="text-caption text-muted mr-2">
                          Q{idx + 1}
                        </span>
                        {q.text}
                      </p>
                      <div className="space-y-2 ml-6">
                        {q.options.map((opt, optIdx) => {
                          const isCorrectOption = optIdx === (q.correct_index ?? 0);
                          const userSelected = optIdx === userAns;
                          return (
                            <div
                              key={optIdx}
                              className={`flex items-center gap-2 p-2 rounded ${
                                isCorrectOption
                                  ? 'bg-success-soft text-success'
                                  : userSelected && !isCorrectOption
                                    ? 'bg-danger-soft text-danger'
                                    : 'bg-subtle text-muted'
                              }`}
                            >
                              <Icon
                                name={
                                  isCorrectOption
                                    ? 'check'
                                    : userSelected
                                      ? 'alert'
                                      : 'check'
                                }
                                size={14}
                              />
                              <span className="text-body-s">{opt}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          <div className="flex justify-between">
            {!passed && (
              <Button
                variant="secondary"
                size="md"
                onClick={handleRetake}
                leftIcon={<Icon name="arrowRight" size={18} />}
              >
                Retake Quiz
              </Button>
            )}
            {passed && (
              <Link to={`/trainee/courses/${courseId}/modules/${moduleId}`}>
                <Button size="md" rightIcon={<Icon name="arrowRight" size={18} />}>
                  Continue to Next Module
                </Button>
              </Link>
            )}
          </div>
        </>
      )}
    </div>
  );
}