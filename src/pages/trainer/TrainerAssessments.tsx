import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Icon, StatCard } from '../../components/ui';
import { DashboardHeading, PanelHeading } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';

type Course = { id: string; title: string };
type Quiz = {
  id: string;
  course_id: string;
  title: string;
  passing_score: number | null;
  time_limit_minutes: number | null;
  created_at: string;
};
type Question = { id: string; quiz_id: string };
type Attempt = {
  id: string;
  quiz_id: string;
  user_id: string;
  score: number | null;
  passed: boolean | null;
  completed_at: string | null;
};

export function TrainerAssessments() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [courseFilter, setCourseFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [courseRes, quizRes, questionRes, attemptRes] = await Promise.all([
        supabase.from('courses').select('id,title').order('title', { ascending: true }),
        supabase
          .from('quizzes')
          .select('id,course_id,title,passing_score,time_limit_minutes,created_at')
          .order('created_at', { ascending: false }),
        supabase.from('questions').select('id,quiz_id'),
        supabase
          .from('quiz_attempts')
          .select('id,quiz_id,user_id,score,passed,completed_at')
          .order('completed_at', { ascending: false }),
      ]);

      if (cancelled) return;

      const firstError =
        courseRes.error ?? quizRes.error ?? questionRes.error ?? attemptRes.error;
      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      setCourses((courseRes.data ?? []) as Course[]);
      setQuizzes((quizRes.data ?? []) as Quiz[]);
      setQuestions((questionRes.data ?? []) as Question[]);
      setAttempts((attemptRes.data ?? []) as Attempt[]);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const completedAttempts = useMemo(
    () => attempts.filter((attempt) => attempt.completed_at),
    [attempts],
  );

  const courseTitle = (courseId: string) =>
    courses.find((course) => course.id === courseId)?.title ?? 'Course';

  const rows = useMemo(() => {
    const visibleQuizzes =
      courseFilter === 'all'
        ? quizzes
        : quizzes.filter((quiz) => quiz.course_id === courseFilter);

    return visibleQuizzes.map((quiz) => {
      const quizAttempts = completedAttempts.filter((attempt) => attempt.quiz_id === quiz.id);
      const scored = quizAttempts.filter((attempt) => attempt.score !== null);
      const average = scored.length
        ? Math.round(scored.reduce((total, attempt) => total + (attempt.score ?? 0), 0) / scored.length)
        : null;
      const passed = quizAttempts.filter((attempt) => attempt.passed).length;
      const passRate = quizAttempts.length
        ? Math.round((passed / quizAttempts.length) * 100)
        : null;

      return {
        quiz,
        questionCount: questions.filter((question) => question.quiz_id === quiz.id).length,
        attemptCount: quizAttempts.length,
        average,
        passRate,
      };
    });
  }, [quizzes, questions, completedAttempts, courseFilter]);

  const visibleAttempts =
    courseFilter === 'all'
      ? completedAttempts
      : completedAttempts.filter((attempt) => {
          const quiz = quizzes.find((item) => item.id === attempt.quiz_id);
          return quiz?.course_id === courseFilter;
        });
  const scoredVisible = visibleAttempts.filter((attempt) => attempt.score !== null);
  const averageScore = scoredVisible.length
    ? Math.round(scoredVisible.reduce((total, attempt) => total + (attempt.score ?? 0), 0) / scoredVisible.length)
    : 0;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainer workspace"
        title="Assessments"
        mobileTitle="Review"
        description="Create quizzes, track attempts and review results."
        mobileDescription="Quizzes and results"
        actions={
          <Link to="/trainer/assessments/create">
            <Button>Create quiz</Button>
          </Link>
        }
      />

      {loading ? (
        <Card className="p-6"><p className="text-body-m text-muted">Loading assessments…</p></Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load assessments</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="Assessment metrics">
            <StatCard icon="file" label="Assessments" value={String(quizzes.length)} delta="Quizzes created" deltaTone="neutral" />
            <StatCard icon="book" label="Questions" value={String(questions.length)} delta="Across all quizzes" deltaTone="neutral" />
            <StatCard icon="users" label="Attempts" value={String(visibleAttempts.length)} delta="Completed" deltaTone="neutral" />
            <StatCard icon="award" label="Average score" value={`${averageScore}%`} delta="Completed attempts" deltaTone="neutral" />
          </section>

          <Card padding="none" className="p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <PanelHeading title="All assessments" description="Quizzes across your courses." />
              <label className="flex min-w-[200px] flex-col gap-1.5">
                <span className="text-caption text-muted">Course</span>
                <select
                  value={courseFilter}
                  onChange={(event) => setCourseFilter(event.target.value)}
                  className="h-[42px] rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent"
                >
                  <option value="all">All courses</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>{course.title}</option>
                  ))}
                </select>
              </label>
            </div>

            {rows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
                <Icon name="file" size={24} className="text-muted" />
                <p className="text-label-m text-ink">No assessments yet</p>
                <p className="text-caption text-muted">Create a quiz to start collecting results.</p>
                <Link to="/trainer/assessments/create" className="mt-2">
                  <Button size="sm">Create quiz</Button>
                </Link>
              </div>
            ) : (
              <div className="mt-4 hidden overflow-x-auto lg:block">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-line bg-subtle text-eyebrow text-muted uppercase">
                      <th className="px-4 py-2.5 font-normal">Assessment</th>
                      <th className="px-4 py-2.5 font-normal">Course</th>
                      <th className="px-4 py-2.5 font-normal">Questions</th>
                      <th className="px-4 py-2.5 font-normal">Attempts</th>
                      <th className="px-4 py-2.5 font-normal">Average</th>
                      <th className="px-4 py-2.5 font-normal">Pass rate</th>
                      <th className="px-4 py-2.5 font-normal"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ quiz, questionCount, attemptCount, average, passRate }) => (
                      <tr key={quiz.id} className="border-b border-line last:border-b-0 hover:bg-subtle">
                        <td className="px-4 py-3.5">
                          <p className="text-label-s text-ink">{quiz.title}</p>
                          <p className="text-caption text-muted">
                            Pass mark {quiz.passing_score ?? 70}%
                            {quiz.time_limit_minutes ? ` · ${quiz.time_limit_minutes} min` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-body-s text-muted">{courseTitle(quiz.course_id)}</td>
                        <td className="px-4 py-3.5 text-label-s text-ink">{questionCount}</td>
                        <td className="px-4 py-3.5 text-label-s text-ink">{attemptCount}</td>
                        <td className="px-4 py-3.5 text-label-s text-ink">{average === null ? '—' : `${average}%`}</td>
                        <td className="px-4 py-3.5">
                          {passRate === null ? (
                            <Badge tone="neutral">No attempts</Badge>
                          ) : (
                            <Badge tone={passRate >= 70 ? 'success' : 'warning'}>{passRate}%</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Link to={`/trainer/assessments/${quiz.id}/results`} className="text-label-s text-accent hover:underline">
                            View results
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="flex flex-col gap-3 lg:hidden">
            {rows.map(({ quiz, questionCount, attemptCount, average, passRate }) => (
              <Card key={quiz.id} className="flex flex-col gap-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-label-m text-ink">{quiz.title}</p>
                  <Badge tone={passRate === null ? 'neutral' : passRate >= 70 ? 'success' : 'warning'}>
                    {passRate === null ? 'No attempts' : `${passRate}% pass`}
                  </Badge>
                </div>
                <p className="text-caption text-muted">{courseTitle(quiz.course_id)}</p>
                <p className="text-caption text-muted">
                  {questionCount} question{questionCount === 1 ? '' : 's'} · {attemptCount} attempt{attemptCount === 1 ? '' : 's'}
                  {average === null ? '' : ` · ${average}% average`}
                </p>
                <Link to={`/trainer/assessments/${quiz.id}/results`} className="text-label-s text-accent hover:underline">
                  View results
                </Link>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
