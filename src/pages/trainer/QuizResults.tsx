import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, Icon, StatCard } from '../../components/ui';
import type { BadgeTone } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';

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

export function QuizResults() {
  const { quizId } = useParams<{ quizId: string }>();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [questionCount, setQuestionCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

      const { data: attemptData, error: attemptErr } = await supabase
        .from('quiz_attempts')
        .select('id,user_id,score,passed,completed_at,started_at')
        .eq('quiz_id', quizId)
        .order('completed_at', { ascending: false });
      if (cancelled) return;
      if (attemptErr) { setError(attemptErr.message); setLoading(false); return; }
      setAttempts((attemptData ?? []) as Attempt[]);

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

  const completed = attempts.filter((a) => a.completed_at);
  const average = completed.length > 0
    ? Math.round(completed.reduce((sum, a) => sum + (a.score ?? 0), 0) / completed.length)
    : 0;
  const passed = completed.filter((a) => a.passed).length;
  const passRate = completed.length > 0 ? Math.round((passed / completed.length) * 100) : 0;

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
          {!quiz && <p className="mt-2 text-caption text-muted">The quiz may not be visible under your account’s RLS policy.</p>}
        </Card>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <StatCard label="Attempts" value={String(completed.length)} delta={`${attempts.length - completed.length} in progress`} icon="chart" />
            <StatCard label="Average score" value={`${average}%`} delta={`Pass mark ${quiz?.passing_score ?? 70}%`} icon="award" />
            <StatCard label="Passed" value={String(passed)} delta={`${passRate}% pass rate`} icon="check" />
            <StatCard label="Questions" value={String(questionCount)} delta="Scored automatically" icon="file" />
          </section>

          <Card padding="none" className="overflow-hidden">
            <div className="border-b border-line p-5 lg:p-6">
              <PanelHeading title="Attempts" description="Individual results for this assessment." />
            </div>
            {attempts.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                <Icon name="chart" size={24} className="text-muted" />
                <p className="text-label-m text-ink">No attempts yet</p>
                <p className="text-caption text-muted">Results will appear here when trainees submit this quiz.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-line bg-subtle text-caption text-muted">
                      <th className="px-5 py-3 font-normal">Trainee</th>
                      <th className="px-5 py-3 font-normal">Score</th>
                      <th className="px-5 py-3 font-normal">Status</th>
                      <th className="px-5 py-3 font-normal">Submitted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attempts.map((attempt) => {
                      const tone: BadgeTone = attempt.passed ? 'success' : attempt.completed_at ? 'danger' : 'warning';
                      return (
                        <tr key={attempt.id} className="border-b border-line last:border-b-0">
                          <td className="px-5 py-3.5 text-label-s text-ink">{attempt.user_id.slice(0, 8)}</td>
                          <td className="px-5 py-3.5 text-label-s text-ink">{attempt.score ?? '—'}%</td>
                          <td className="px-5 py-3.5">
                            <Badge tone={tone}>{!attempt.completed_at ? 'In progress' : attempt.passed ? 'Passed' : 'Not passed'}</Badge>
                          </td>
                          <td className="px-5 py-3.5 text-caption text-muted">
                            {attempt.completed_at ? new Date(attempt.completed_at).toLocaleDateString('en-GB') : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
