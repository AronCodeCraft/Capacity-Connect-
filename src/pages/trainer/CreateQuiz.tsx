import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, Icon, Input } from '../../components/ui';
import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';

type DraftQuestion = {
  key: string;
  text: string;
  options: string[];
  correct: number;
};

type CourseOption = { id: string; title: string };

function newQuestion(): DraftQuestion {
  return {
    key: Math.random().toString(36).slice(2),
    text: '',
    options: ['', '', '', ''],
    correct: 0,
  };
}

export function CreateQuiz() {
  const [searchParams] = useSearchParams();
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [courseId, setCourseId] = useState(searchParams.get('courseId') ?? '');
  const [title, setTitle] = useState('');
  const [timeLimit, setTimeLimit] = useState('30');
  const [passingScore, setPassingScore] = useState('70');
  const [questions, setQuestions] = useState<DraftQuestion[]>([newQuestion()]);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const { data, error: coursesError } = await supabase
        .from('courses')
        .select('id,title')
        .order('title', { ascending: true });
      if (cancelled) return;
      if (coursesError) { setLoadError(coursesError.message); return; }
      const list = (data ?? []) as CourseOption[];
      setCourses(list);
      setCourseId((current) => current || list[0]?.id || '');
    }
    load();
    return () => { cancelled = true; };
  }, []);

  function updateQuestion(key: string, patch: Partial<DraftQuestion>) {
    setQuestions((prev) => prev.map((q) => q.key === key ? { ...q, ...patch } : q));
  }

  function updateOption(key: string, optionIndex: number, value: string) {
    setQuestions((prev) => prev.map((q) => {
      if (q.key !== key) return q;
      const options = [...q.options];
      options[optionIndex] = value;
      return { ...q, options };
    }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!courseId) { setError('Select a course for this quiz.'); return; }
    if (!title.trim()) { setError('Enter a quiz title.'); return; }
    if (questions.some((q) => !q.text.trim() || q.options.some((o) => !o.trim()))) {
      setError('Complete every question and option before saving.');
      return;
    }

    setSaving(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) {
      setError('Your session has expired. Sign in again.');
      setSaving(false);
      return;
    }

    const { data: quiz, error: quizError } = await supabase
      .from('quizzes')
      .insert({
        course_id: courseId,
        title: title.trim(),
        time_limit_minutes: Number(timeLimit) || null,
        passing_score: Number(passingScore) || 70,
        created_by: session.user.id,
      })
      .select('id')
      .single();

    if (quizError) { setError(quizError.message); setSaving(false); return; }

    const rows = questions.map((q, index) => ({
      quiz_id: quiz.id,
      text: q.text.trim(),
      options: q.options.map((text, optionIndex) => ({
        text: text.trim(),
        correct: optionIndex === q.correct,
      })),
      position: index + 1,
    }));
    const { error: questionError } = await supabase.from('questions').insert(rows);
    if (questionError) { setError(questionError.message); setSaving(false); return; }

    setCreated(quiz.id);
    setSaving(false);
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainer workspace"
        title="Create quiz"
        mobileTitle="Create quiz"
        description="Build a knowledge check for one of your courses."
        mobileDescription="Add questions and save your assessment"
        actions={<Link to="/trainer/assessments"><Button variant="secondary">Back to assessments</Button></Link>}
      />

      {created ? (
        <Card className="p-6">
          <div className="flex max-w-lg flex-col gap-3">
            <Badge tone="success">Created</Badge>
            <h3 className="text-h2 text-ink">Quiz created</h3>
            <p className="text-body-m text-muted">Your questions have been saved and the quiz is ready to take.</p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <Link to={`/trainer/assessments/${created}/results`}><Button>View results</Button></Link>
              <Button variant="secondary" onClick={() => { setCreated(null); setTitle(''); setQuestions([newQuestion()]); }}>Create another</Button>
            </div>
          </div>
        </Card>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4 lg:gap-5">
          {loadError && (
            <div role="alert" className="flex gap-3 rounded-md border border-danger bg-surface p-3.5">
              <span className="text-danger"><Icon name="alert" size={18} /></span>
              <div className="flex flex-col gap-0.5">
                <p className="text-label-s text-ink">Could not load courses</p>
                <p className="text-caption text-muted">{loadError}</p>
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="flex gap-3 rounded-md border border-danger bg-surface p-3.5">
              <span className="text-danger"><Icon name="alert" size={18} /></span>
              <div className="flex flex-col gap-0.5">
                <p className="text-label-s text-ink">Could not save the quiz</p>
                <p className="text-caption text-muted">{error}</p>
              </div>
            </div>
          )}

          <Card className="p-5 lg:p-6">
            <h3 className="text-h3 text-ink">Quiz details</h3>
            <div className="mt-4 grid gap-4 lg:grid-cols-3">
              <label className="flex flex-col gap-2 lg:col-span-2">
                <span className="text-label-m text-ink">Course</span>
                <select
                  value={courseId}
                  onChange={(event) => setCourseId(event.target.value)}
                  className="h-[46px] w-full min-w-0 rounded-md border border-line bg-surface px-3.5 text-body-m text-ink outline-none focus:border-accent"
                >
                  <option value="">Select a course</option>
                  {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
                </select>
              </label>
              <Input label="Time limit (minutes)" type="number" min={1} value={timeLimit} onChange={(e) => setTimeLimit(e.target.value)} />
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <Input label="Quiz title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Module 2 knowledge check" />
              <Input label="Passing score (%)" type="number" min={1} max={100} value={passingScore} onChange={(e) => setPassingScore(e.target.value)} />
            </div>
          </Card>

          <Card className="p-5 lg:p-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-h3 text-ink">Questions</h3>
              <Button variant="secondary" size="sm" onClick={() => setQuestions((prev) => [...prev, newQuestion()])} leftIcon={<Icon name="plus" size={16} />}>Add question</Button>
            </div>
            <div className="mt-4 flex flex-col gap-4">
              {questions.map((question, questionIndex) => (
                <div key={question.key} className="rounded-md border border-line bg-subtle p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-label-m text-ink">Question {questionIndex + 1}</p>
                    {questions.length > 1 && (
                      <button
                        type="button"
                        className="text-label-s text-danger"
                        onClick={() => setQuestions((prev) => prev.filter((q) => q.key !== question.key))}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="mt-3">
                    <Input label="Question" value={question.text} onChange={(e) => updateQuestion(question.key, { text: e.target.value })} placeholder="Enter your question" />
                  </div>
                  <div className="mt-4 grid gap-3 lg:grid-cols-2">
                    {question.options.map((option, optionIndex) => (
                      <label key={optionIndex} className="flex items-center gap-2 rounded-md border border-line bg-surface p-3">
                        <input
                          type="radio"
                          name={`correct-${question.key}`}
                          checked={question.correct === optionIndex}
                          onChange={() => updateQuestion(question.key, { correct: optionIndex })}
                          className="accent-[var(--color-accent)]"
                        />
                        <input
                          value={option}
                          onChange={(e) => updateOption(question.key, optionIndex, e.target.value)}
                          placeholder={`Option ${optionIndex + 1}`}
                          className="min-w-0 flex-1 bg-transparent text-body-s text-ink outline-none placeholder:text-faint"
                        />
                      </label>
                    ))}
                  </div>
                  <p className="mt-2 text-caption text-muted">Select the radio button beside the correct answer.</p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end border-t border-line pt-4">
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save quiz'}</Button>
            </div>
          </Card>
        </form>
      )}
    </div>
  );
}

