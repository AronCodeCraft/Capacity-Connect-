import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, Card, Icon, ProgressBar } from '../../components/ui';
import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';

type Question = {
  id: string;
  text: string;
  options: unknown;
  position: number;
};

type Quiz = {
  id: string;
  title: string;
  time_limit_minutes: number | null;
  passing_score: number | null;
};

type Option = { text: string; correct?: boolean };

function normalizeOptions(raw: unknown): Option[] {
  if (Array.isArray(raw)) {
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
  return [];
}

export function QuizSession() {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ score: number; passed: boolean } | null>(null);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number | null>(null);
  const answersRef = useRef<Record<string, number>>({});
  const questionsRef = useRef<Question[]>([]);
  const quizRef = useRef<Quiz | null>(null);
  const submittedRef = useRef(false);

  useEffect(() => { answersRef.current = answers; }, [answers]);
  useEffect(() => { questionsRef.current = questions; }, [questions]);
  useEffect(() => { quizRef.current = quiz; }, [quiz]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!courseId) { setError('Missing course.'); setLoading(false); return; }
      setLoading(true);
      setError(null);
      const { data: quizData, error: quizErr } = await supabase
        .from('quizzes')
        .select('id,title,time_limit_minutes,passing_score')
        .eq('course_id', courseId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (cancelled) return;
      if (quizErr) { setError(quizErr.message); setLoading(false); return; }
      if (!quizData) {
        setError('No quiz is available for this course yet.');
        setLoading(false);
        return;
      }
      setQuiz(quizData as Quiz);
      setTimeLeftSeconds(
        quizData.time_limit_minutes ? quizData.time_limit_minutes * 60 : null,
      );

      const { data: questionData, error: questionErr } = await supabase
        .from('questions')
        .select('id,text,options,position')
        .eq('quiz_id', quizData.id)
        .order('position', { ascending: true });
      if (cancelled) return;
      if (questionErr) { setError(questionErr.message); setLoading(false); return; }
      setQuestions((questionData ?? []) as Question[]);
      setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [courseId]);

  const current = questions[index];
  const currentOptions = useMemo(() => normalizeOptions(current?.options), [current]);
  const answered = Object.keys(answers).length;
  const progress = questions.length > 0 ? Math.round((answered / questions.length) * 100) : 0;

  async function submit() {
    const activeQuiz = quizRef.current;
    const activeQuestions = questionsRef.current;
    const activeAnswers = answersRef.current;
    if (!activeQuiz || activeQuestions.length === 0 || submitting || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setError(null);

    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) {
      setError('Your session has expired. Sign in again.');
      setSubmitting(false);
      submittedRef.current = false;
      return;
    }

    let correct = 0;
    for (const question of activeQuestions) {
      const selected = activeAnswers[question.id];
      const options = normalizeOptions(question.options);
      const isCorrect = selected !== undefined && options[selected]?.correct === true;
      if (isCorrect) correct += 1;
    }
    const score = Math.round((correct / activeQuestions.length) * 100);
    const passing = activeQuiz.passing_score ?? 70;
    const passed = score >= passing;

    const { data: attempt, error: attemptErr } = await supabase
      .from('quiz_attempts')
      .insert({
        quiz_id: activeQuiz.id,
        user_id: session.user.id,
        score,
        passed,
        completed_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    if (attemptErr) { setError(attemptErr.message); setSubmitting(false); submittedRef.current = false; return; }

    const answerRows = activeQuestions.map((question) => {
      const selected = activeAnswers[question.id] ?? null;
      const options = normalizeOptions(question.options);
      return {
        attempt_id: attempt.id,
        question_id: question.id,
        selected_option: selected,
        is_correct: selected !== null && options[selected]?.correct === true,
      };
    });
    const { error: answerErr } = await supabase.from('quiz_answers').insert(answerRows);
    if (answerErr) { setError(answerErr.message); setSubmitting(false); submittedRef.current = false; return; }

    setResult({ score, passed });
    setSubmitting(false);
  }

  useEffect(() => {
    if (timeLeftSeconds === null || result || error || submitting) return;
    const timer = window.setInterval(() => {
      setTimeLeftSeconds((seconds) => {
        if (seconds === null) return null;
        if (seconds <= 1) {
          window.clearInterval(timer);
          void submit();
          return 0;
        }
        return seconds - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- submit is ref-backed and intentionally stable here
  }, [timeLeftSeconds !== null, result, error, submitting]);

  useEffect(() => {
    if (!result || !courseId) return;
    const redirect = window.setTimeout(() => {
      navigate(`/trainee/courses/${courseId}/results`, {
        replace: true,
        state: { score: result.score, passed: result.passed, quizTitle: quiz?.title ?? 'Quiz' },
      });
    }, 1500);
    return () => window.clearTimeout(redirect);
  }, [result, navigate, quiz?.title, courseId]);

  function formatTime(seconds: number) {
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return `${minutes}:${String(remainder).padStart(2, '0')}`;
  }

  if (loading) {
    return (
      <Card className="p-6">
        <p className="text-body-m text-muted">Loading quiz…</p>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title={quiz?.title ?? 'Quiz'}
        mobileTitle="Quiz"
        description={quiz?.time_limit_minutes ? `${quiz.time_limit_minutes} minute time limit · ${questions.length} questions` : `${questions.length} questions`}
        mobileDescription={quiz?.title ?? 'Assessment'}
        actions={<Link to="/trainee/courses"><Button variant="secondary">Exit quiz</Button></Link>}
      />

      {error && (
        <div role="alert" className="flex gap-3 rounded-md border border-danger bg-surface p-3.5">
          <span className="text-danger"><Icon name="alert" size={18} /></span>
          <div className="flex flex-col gap-0.5">
            <p className="text-label-s text-ink">Could not run the quiz</p>
            <p className="text-caption text-muted">{error}</p>
          </div>
        </div>
      )}

      {!error && result ? (
        <Card className="p-6 lg:p-8">
          <div className="flex max-w-lg flex-col gap-3">
            <Badge tone={result.passed ? 'success' : 'danger'}>{result.passed ? 'Passed' : 'Not passed'}</Badge>
            <h3 className="text-h2 text-ink">Your score: {result.score}%</h3>
            <p className="text-body-m text-muted">
              {result.passed ? 'Well done. Your result has been saved.' : `You need at least ${quiz?.passing_score ?? 70}% to pass. Review the materials and try again.`}
            </p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <Link to={`/trainee/courses/${courseId ?? ''}/materials`}><Button variant="secondary">Review materials</Button></Link>
              <Button onClick={() => { submittedRef.current = false; setResult(null); setAnswers({}); setIndex(0); }}>Try again</Button>
            </div>
          </div>
        </Card>
      ) : !error && current ? (
        <div className="flex flex-col gap-4 lg:gap-5">
          <Card className="p-4 lg:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-label-m text-ink">Question {index + 1} of {questions.length}</p>
              <div className="flex items-center gap-3">
                {timeLeftSeconds !== null && (
                  <span className={['inline-flex items-center gap-1.5 text-label-s', timeLeftSeconds <= 30 ? 'text-danger' : 'text-muted'].join(' ')}>
                    <Icon name="clock" size={14} />
                    {formatTime(timeLeftSeconds)}
                  </span>
                )}
                <p className="text-caption text-muted">{answered} answered · {progress}%</p>
              </div>
            </div>
            <ProgressBar value={progress} label="Quiz progress" className="mt-3" />
          </Card>

          <Card className="p-5 lg:p-7">
            <p className="text-eyebrow text-accent uppercase">Question {index + 1}</p>
            <h3 className="mt-1 text-h3 text-ink">{current.text}</h3>
            <div className="mt-5 flex flex-col gap-2.5">
              {currentOptions.map((option, optionIndex) => {
                const selected = answers[current.id] === optionIndex;
                return (
                  <button
                    key={`${current.id}-${optionIndex}`}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [current.id]: optionIndex }))}
                    className={[
                      'flex items-center gap-3 rounded-md border p-3.5 text-left transition-colors',
                      selected ? 'border-accent bg-brand-soft' : 'border-line bg-surface hover:bg-subtle',
                    ].join(' ')}
                  >
                    <span className={[
                      'flex size-5 shrink-0 items-center justify-center rounded-full border',
                      selected ? 'border-accent bg-accent text-inverse' : 'border-line-strong',
                    ].join(' ')}>
                      {selected && <Icon name="check" size={12} strokeWidth={3} />}
                    </span>
                    <span className="text-body-s text-ink">{option.text}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-5">
              <Button variant="secondary" disabled={index === 0} onClick={() => setIndex((i) => Math.max(0, i - 1))}>Previous</Button>
              {index < questions.length - 1 ? (
                <Button onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))}>Next question</Button>
              ) : (
                <Button onClick={submit} disabled={submitting}>{submitting ? 'Submitting…' : 'Submit quiz'}</Button>
              )}
            </div>
          </Card>
        </div>
      ) : !error ? (
        <Card className="p-6">
          <p className="text-body-m text-muted">This quiz has no questions yet.</p>
        </Card>
      ) : null}
    </div>
  );
}
