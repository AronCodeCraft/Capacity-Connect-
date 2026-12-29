import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, Icon, StatCard } from '../../components/ui';
import type { BadgeTone } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';
import { displayName } from '../../lib/identity';

type Quiz = {
  id: string;
  title: string;
  passing_score: number | null;
  courses: { title: string } | null;
};

type Attempt = {
  id: string;
  user_id: string;
  score: number | null;
  passed: boolean | null;
  completed_at: string | null;
  started_at: string;
};

type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
};

type AnswerDetail = {
  id: string;
  question_id: string;
  selected_option: number | null;
  is_correct: boolean | null;
  questions: { text: string; options: unknown } | null;
};

type DateRange = 'all' | '7' | '30' | '90';

function normalizeOptionText(raw: unknown, index: number): string {
  if (Array.isArray(raw)) {
    const option = raw[index];
    if (typeof option === 'string') return option;
    if (option && typeof option === 'object') {
      const value = option as Record<string, unknown>;
      return String(value.text ?? value.label ?? value.value ?? `Option ${index + 1}`);
    }
  }
  return `Option ${index + 1}`;
}

function normalizeAnswerDetail(row: unknown): AnswerDetail {
  const value = (row ?? {}) as Record<string, unknown>;
  const questions = value.questions;
  const question = Array.isArray(questions) ? questions[0] : questions;
  const questionObj = question && typeof question === 'object' ? (question as Record<string, unknown>) : null;
  return {
    id: String(value.id ?? ''),
    question_id: String(value.question_id ?? ''),
    selected_option: typeof value.selected_option === 'number' ? value.selected_option : null,
    is_correct: typeof value.is_correct === 'boolean' ? value.is_correct : null,
    questions: questionObj
      ? { text: String(questionObj.text ?? 'Question'), options: questionObj.options }
      : null,
  };
}

export function QuizResults() {
  const { quizId } = useParams<{ quizId: string }>();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [questionCount, setQuestionCount] = useState(0);
  const [courseFilter, setCourseFilter] = useState('all');
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [nowMs] = useState(() => Date.now());
  const [selectedAttempt, setSelectedAttempt] = useState<Attempt | null>(null);
  const [answerDetails, setAnswerDetails] = useState<AnswerDetail[]>([]);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!quizId) { setError('Missing quiz.'); setLoading(false); return; }
      setLoading(true);
      setError(null);

      const { data: quizData, error: quizErr } = await supabase
        .from('quizzes')
        .select('id,title,passing_score,courses(title)')
        .eq('id', quizId)
        .maybeSingle();
      if (cancelled) return;
      if (quizErr) { setError(quizErr.message); setLoading(false); return; }
      setQuiz(quizData as Quiz | null);

      const [attemptRes, profileRes] = await Promise.all([
        supabase
          .from('quiz_attempts')
          .select('id,user_id,score,passed,completed_at,started_at')
          .eq('quiz_id', quizId)
          .order('completed_at', { ascending: false }),
        supabase.from('profiles').select('id,full_name,email'),
      ]);
      if (cancelled) return;
      if (attemptRes.error) { setError(attemptRes.error.message); setLoading(false); return; }
      setAttempts((attemptRes.data ?? []) as Attempt[]);
      setProfiles((profileRes.data ?? []) as Profile[]);

      const { count, error: questionErr } = await supabase
        .from('questions')
        .select('id', { count: 'exact', head: true })
        .eq('quiz_id', quizId);
      if (cancelled) return;
      if (questionErr) { setError(questionErr.message); setLoading(false); return; }
      setQuestionCount(count ?? 0);
      setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [quizId]);

  const filteredAttempts = useMemo(() => {
    return attempts.filter((attempt) => {
      if (courseFilter !== 'all' && quiz?.courses?.title !== courseFilter) return false;
      if (dateRange === 'all') return true;
      const date = attempt.completed_at ?? attempt.started_at;
      if (!date) return false;
      const ageDays = (nowMs - new Date(date).getTime()) / 86_400_000;
      return ageDays <= Number(dateRange);
    });
  }, [attempts, courseFilter, dateRange, quiz?.courses?.title, nowMs]);

  const profileById = useMemo(
    () => new Map(profiles.map((profile) => [profile.id, profile])),
    [profiles],
  );

  function traineeNameFor(userId: string) {
    const profile = profileById.get(userId);
    return displayName(profile?.full_name, profile?.email, `Trainee ${userId.slice(0, 8)}`);
  }

  const completed = filteredAttempts.filter((a) => a.completed_at);
  const average = completed.length > 0
    ? Math.round(completed.reduce((sum, a) => sum + (a.score ?? 0), 0) / completed.length)
    : 0;
  const passed = completed.filter((a) => a.passed).length;
  const passRate = completed.length > 0 ? Math.round((passed / completed.length) * 100) : 0;

  async function openAttempt(attempt: Attempt) {
    setSelectedAttempt(attempt);
    setAnswerDetails([]);
    setDetailError(null);
    setLoadingDetails(true);
    const { data, error: detailsError } = await supabase
      .from('quiz_answers')
      .select('id,question_id,selected_option,is_correct,questions(text,options)')
      .eq('attempt_id', attempt.id)
      .order('question_id', { ascending: true });
    if (detailsError) setDetailError(detailsError.message);
    else setAnswerDetails((data ?? []).map(normalizeAnswerDetail));
    setLoadingDetails(false);
  }

  const courseTitle = quiz?.courses?.title ?? 'Course';

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainer workspace"
        title={quiz?.title ?? 'Quiz results'}
        mobileTitle="Quiz results"
        description={quiz?.courses?.title ? `Results for ${quiz.courses.title}` : 'Review attempts and scores for this quiz.'}
        mobileDescription={quiz?.title ?? 'Assessment results'}
        actions={<Link to="/trainer/assessments"><Button variant="secondary">Back to assessments</Button></Link>}
      />

      {loading ? (
        <Card className="p-6"><p className="text-body-m text-muted">Loading results…</p></Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load results</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : (
        <>
          <Card className="p-4 lg:p-5">
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <label className="flex flex-col gap-2">
                <span className="text-label-m text-ink">Course</span>
                <select
                  value={courseFilter}
                  onChange={(event) => setCourseFilter(event.target.value)}
                  className="h-[46px] w-full min-w-0 rounded-md border border-line bg-surface px-3.5 text-body-m text-ink outline-none focus:border-accent"
                >
                  <option value="all">All courses</option>
                  <option value={courseTitle}>{courseTitle}</option>
                </select>
              </label>
              <label className="flex flex-col gap-2">
                <span className="text-label-m text-ink">Date range</span>
                <select
                  value={dateRange}
                  onChange={(event) => setDateRange(event.target.value as DateRange)}
                  className="h-[46px] w-full min-w-0 rounded-md border border-line bg-surface px-3.5 text-body-m text-ink outline-none focus:border-accent"
                >
                  <option value="all">All time</option>
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                  <option value="90">Last 90 days</option>
                </select>
              </label>
            </div>
          </Card>

          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <StatCard label="Attempts" value={String(completed.length)} delta={`${filteredAttempts.length - completed.length} in progress`} icon="chart" />
            <StatCard label="Average score" value={`${average}%`} delta={`Pass mark ${quiz?.passing_score ?? 70}%`} icon="award" />
            <StatCard label="Passed" value={String(passed)} delta={`${passRate}% pass rate`} icon="check" />
            <StatCard label="Questions" value={String(questionCount)} delta="Scored automatically" icon="file" />
          </section>

          <Card padding="none" className="overflow-hidden">
            <div className="border-b border-line p-5 lg:p-6">
              <PanelHeading title="Attempts" description="Individual results for this assessment." />
            </div>
            {filteredAttempts.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                <Icon name="chart" size={24} className="text-muted" />
                <p className="text-label-m text-ink">No attempts yet</p>
                <p className="text-caption text-muted">Results will appear here when trainees submit this quiz.</p>
              </div>
            ) : (
              <>
                <div className="flex flex-col divide-y divide-line lg:hidden">
                  {filteredAttempts.map((attempt) => {
                    const tone: BadgeTone = attempt.passed ? 'success' : attempt.completed_at ? 'danger' : 'warning';
                    const date = attempt.completed_at ?? attempt.started_at;
                    return (
                      <button
                        key={attempt.id}
                        type="button"
                        onClick={() => void openAttempt(attempt)}
                        aria-label={`View attempt details for ${traineeNameFor(attempt.user_id)}`}
                        className="flex flex-col gap-2 p-5 text-left hover:bg-subtle"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-label-s text-ink">{traineeNameFor(attempt.user_id)}</p>
                            <p className="truncate text-caption text-muted">{courseTitle}</p>
                          </div>
                          <Badge tone={tone}>
                            {!attempt.completed_at ? 'In progress' : attempt.passed ? 'Passed' : 'Not passed'}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-label-s text-ink">{attempt.score ?? '—'}%</span>
                          <span className="text-caption text-muted">
                            {date ? new Date(date).toLocaleDateString('en-GB') : '—'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="hidden overflow-x-auto lg:block">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-line bg-subtle text-caption text-muted">
                      <th className="px-5 py-3 font-normal">Trainee</th>
                      <th className="px-5 py-3 font-normal">Course</th>
                      <th className="px-5 py-3 font-normal">Score</th>
                      <th className="px-5 py-3 font-normal">Status</th>
                      <th className="px-5 py-3 font-normal">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAttempts.map((attempt) => {
                      const tone: BadgeTone = attempt.passed ? 'success' : attempt.completed_at ? 'danger' : 'warning';
                      const date = attempt.completed_at ?? attempt.started_at;
                      return (
                        <tr
                          key={attempt.id}
                          tabIndex={0}
                          role="button"
                          aria-label={`View attempt details for ${traineeNameFor(attempt.user_id)}`}
                          onClick={() => void openAttempt(attempt)}
                          onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') void openAttempt(attempt); }}
                          className="cursor-pointer border-b border-line last:border-b-0 hover:bg-subtle"
                        >
                          <td className="px-5 py-3.5 text-label-s text-ink">{traineeNameFor(attempt.user_id)}</td>
                          <td className="px-5 py-3.5 text-label-s text-ink">{courseTitle}</td>
                          <td className="px-5 py-3.5 text-label-s text-ink">{attempt.score ?? '—'}%</td>
                          <td className="px-5 py-3.5">
                            <Badge tone={tone}>{!attempt.completed_at ? 'In progress' : attempt.passed ? 'Passed' : 'Not passed'}</Badge>
                          </td>
                          <td className="px-5 py-3.5 text-caption text-muted">
                            {date ? new Date(date).toLocaleDateString('en-GB') : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </Card>

          {selectedAttempt && (
            <Card className="p-5 lg:p-6">
              <div className="flex items-start justify-between gap-3">
                <PanelHeading
                  title={`Attempt details - ${traineeNameFor(selectedAttempt.user_id)}`}
                  description={`Score ${selectedAttempt.score ?? '—'}% · ${selectedAttempt.passed ? 'Passed' : 'Not passed'}`}
                />
                <Button variant="secondary" onClick={() => setSelectedAttempt(null)}>Close</Button>
              </div>
              {detailError ? (
                <p className="mt-4 text-body-s text-danger">{detailError}</p>
              ) : loadingDetails ? (
                <p className="mt-4 text-body-s text-muted">Loading answers…</p>
              ) : answerDetails.length === 0 ? (
                <p className="mt-4 text-body-s text-muted">No answers were recorded for this attempt.</p>
              ) : (
                <div className="mt-4 flex flex-col gap-3">
                  {answerDetails.map((answer, index) => (
                    <div key={answer.id} className="rounded-md border border-line bg-subtle p-4">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-label-s text-ink">{index + 1}. {answer.questions?.text ?? 'Question'}</p>
                        <Badge tone={answer.is_correct ? 'success' : 'danger'}>
                          {answer.is_correct ? 'Correct' : 'Incorrect'}
                        </Badge>
                      </div>
                      {answer.selected_option !== null && (
                        <p className="mt-2 text-caption text-muted">
                          Answered: {normalizeOptionText(answer.questions?.options, answer.selected_option)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
