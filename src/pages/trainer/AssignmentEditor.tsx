import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Icon, Input, Textarea } from '../../components/ui';
import { DashboardHeading } from '../../components/dashboard/DashboardUI';
import {
  assignmentErrorMessage,
  createAssignment,
  updateAssignment,
} from '../../lib/assignmentApi';
import type { AssignmentStatus, RubricCriterion } from '../../lib/assignmentApi';
import { useAuth } from '../../lib/authContext';
import { supabase } from '../../lib/supabase';

type Course = { id: string; title: string };
type Module = { id: string; title: string };
type CriterionDraft = {
  key: string;
  title: string;
  description: string;
  maxPoints: string;
};

function toDateTimeLocal(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function newCriterion(): CriterionDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    title: '',
    description: '',
    maxPoints: '20',
  };
}

export function AssignmentEditor() {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  const navigate = useNavigate();
  const { state } = useAuth();
  const trainerId = state.status === 'authenticated' ? state.profile.id : '';
  const isEdit = Boolean(assignmentId);

  const [courses, setCourses] = useState<Course[]>([]);
  const [moduleState, setModuleState] = useState<{ courseId: string; modules: Module[] } | null>(null);
  const [courseId, setCourseId] = useState('');
  const [moduleId, setModuleId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [passingScore, setPassingScore] = useState('70');
  const [status, setStatus] = useState<AssignmentStatus>('published');
  const [criteria, setCriteria] = useState<CriterionDraft[]>([newCriterion()]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!trainerId) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const courseQuery = supabase
        .from('courses')
        .select('id,title')
        .eq('trainer_id', trainerId)
        .order('title');

      const { data: courseData, error: courseError } = await courseQuery;
      if (cancelled) return;
      if (courseError) {
        setError(courseError.message);
        setLoading(false);
        return;
      }
      const courseRows = (courseData ?? []) as Course[];
      setCourses(courseRows);

      if (!assignmentId) {
        if (courseRows.length > 0) setCourseId(courseRows[0].id);
        setLoading(false);
        return;
      }

      const { data: assignmentData, error: assignmentError } = await supabase
        .from('assignments')
        .select('id,course_id,module_id,title,description,instructions,due_at,passing_score,status,rubric_criteria(id,title,description,max_points,position)')
        .eq('id', assignmentId)
        .maybeSingle();

      if (cancelled) return;
      if (assignmentError) {
        setError(assignmentError.message);
        setLoading(false);
        return;
      }
      if (!assignmentData) {
        setError('Assignment not found.');
        setLoading(false);
        return;
      }

      const row = assignmentData as {
        course_id: string;
        module_id: string | null;
        title: string;
        description: string | null;
        instructions: string | null;
        due_at: string | null;
        passing_score: number;
        status: AssignmentStatus;
        rubric_criteria: RubricCriterion[] | null;
      };

      setCourseId(row.course_id);
      setModuleId(row.module_id ?? '');
      setTitle(row.title);
      setDescription(row.description ?? '');
      setInstructions(row.instructions ?? '');
      setDueAt(toDateTimeLocal(row.due_at));
      setPassingScore(String(row.passing_score));
      setStatus(row.status);
      setCriteria(
        (row.rubric_criteria ?? []).length > 0
          ? (row.rubric_criteria ?? []).map((criterion) => ({
              key: criterion.id,
              title: criterion.title,
              description: criterion.description ?? '',
              maxPoints: String(criterion.max_points),
            }))
          : [newCriterion()],
      );
      setLoading(false);
    }

    void load();
    return () => { cancelled = true; };
  }, [assignmentId, trainerId]);

  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    void (async () => {
      const { data, error: moduleError } = await supabase
        .from('modules')
        .select('id,title')
        .eq('course_id', courseId)
        .order('position');
      if (cancelled) return;
      if (moduleError) {
        setError(moduleError.message);
        return;
      }
      setModuleState({ courseId, modules: (data ?? []) as unknown as Module[] });
    })();
    return () => { cancelled = true; };
  }, [courseId]);

  const modules = moduleState?.courseId === courseId ? moduleState.modules : [];
  const selectedModuleId = modules.some((item) => item.id === moduleId) ? moduleId : '';

  function updateCriterion(key: string, patch: Partial<CriterionDraft>) {
    setCriteria((current) => current.map((item) => (
      item.key === key ? { ...item, ...patch } : item
    )));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const cleanTitle = title.trim();
    const score = Number(passingScore);
    const cleanedCriteria = criteria.map((criterion) => ({
      title: criterion.title.trim(),
      description: criterion.description.trim() || null,
      max_points: Number(criterion.maxPoints),
    }));

    if (!courseId) {
      setError('Choose a course for this assignment.');
      return;
    }
    if (!cleanTitle) {
      setError('Give the assignment a title.');
      return;
    }
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      setError('Pass mark must be between 0 and 100.');
      return;
    }
    if (cleanedCriteria.length === 0) {
      setError('Add at least one rubric criterion.');
      return;
    }
    if (cleanedCriteria.some((criterion) => !criterion.title || !Number.isFinite(criterion.max_points) || criterion.max_points <= 0)) {
      setError('Every criterion needs a title and points greater than 0.');
      return;
    }

    setSubmitting(true);
    try {
      const input = {
        courseId,
        moduleId: selectedModuleId || null,
        title: cleanTitle,
        description: description.trim() || null,
        instructions: instructions.trim() || null,
        dueAt: dueAt ? new Date(dueAt).toISOString() : null,
        passingScore: score,
        criteria: cleanedCriteria,
        status,
      };
      if (isEdit && assignmentId) {
        await updateAssignment(assignmentId, input);
      } else {
        await createAssignment(input);
      }
      navigate('/trainer/assignments');
    } catch (err) {
      setError(assignmentErrorMessage(err, 'Could not save the assignment.'));
      setSubmitting(false);
    }
  }

  const totalPoints = criteria.reduce((sum, criterion) => {
    const value = Number(criterion.maxPoints);
    return sum + (Number.isFinite(value) && value > 0 ? value : 0);
  }, 0);

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainer workspace"
        title={isEdit ? 'Edit assignment' : 'Create assignment'}
        mobileTitle={isEdit ? 'Edit' : 'Create'}
        description="Define the brief, due date and rubric used to grade every submission."
        mobileDescription="Brief and rubric"
        actions={
          <Link to="/trainer/assignments">
            <Button variant="secondary">Back to assignments</Button>
          </Link>
        }
      />

      {loading ? (
        <Card className="p-6"><p className="text-body-m text-muted">Loading assignment…</p></Card>
      ) : courses.length === 0 ? (
        <Card className="p-6">
          <p className="text-label-m text-ink">No courses available</p>
          <p className="mt-1 text-body-s text-muted">Assign a course to yourself before creating an assignment.</p>
        </Card>
      ) : (
        <form className="flex flex-col gap-4 lg:gap-5" onSubmit={(event) => void handleSubmit(event)} noValidate>
          {error && (
            <div role="alert" className="flex gap-3 rounded-md border border-danger bg-surface p-3.5">
              <Icon name="alert" size={18} className="shrink-0 text-danger" />
              <p className="text-caption text-muted">{error}</p>
            </div>
          )}

          <Card className="p-5 lg:p-6">
            <div className="grid gap-4 lg:grid-cols-2">
              <label className="flex flex-col gap-2">
                <span className="text-label-m text-ink">Course</span>
                <select
                  value={courseId}
                  onChange={(event) => setCourseId(event.target.value)}
                  className="h-[46px] w-full rounded-md border border-line bg-surface px-3.5 text-body-m text-ink outline-none focus:border-accent"
                >
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>{course.title}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-2">
                <span className="text-label-m text-ink">Module (optional)</span>
                <select
                  value={selectedModuleId}
                  onChange={(event) => setModuleId(event.target.value)}
                  className="h-[46px] w-full rounded-md border border-line bg-surface px-3.5 text-body-m text-ink outline-none focus:border-accent"
                >
                  <option value="">Whole course</option>
                  {modules.map((module) => (
                    <option key={module.id} value={module.id}>{module.title}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-4 flex flex-col gap-4">
              <Input
                label="Title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Workplace communication case study"
              />
              <Textarea
                label="Description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="A short overview trainees see in the assignment list."
              />
              <Textarea
                label="Instructions"
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
                placeholder="Explain the deliverable, expected length and how to submit."
              />
              <div className="grid gap-4 lg:grid-cols-3">
                <Input
                  label="Due date"
                  type="datetime-local"
                  value={dueAt}
                  onChange={(event) => setDueAt(event.target.value)}
                />
                <Input
                  label="Pass mark (%)"
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={passingScore}
                  onChange={(event) => setPassingScore(event.target.value)}
                />
                <label className="flex flex-col gap-2">
                  <span className="text-label-m text-ink">Status</span>
                  <select
                    value={status}
                    onChange={(event) => setStatus(event.target.value as AssignmentStatus)}
                    className="h-[46px] w-full rounded-md border border-line bg-surface px-3.5 text-body-m text-ink outline-none focus:border-accent"
                  >
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                    <option value="closed">Closed</option>
                  </select>
                </label>
              </div>
            </div>
          </Card>

          <Card className="p-5 lg:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-label-m text-ink">Rubric criteria</p>
                <p className="text-caption text-muted">
                  {criteria.length} criterion{criteria.length === 1 ? '' : 's'} · {totalPoints} total points
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setCriteria((current) => [...current, newCriterion()])}
              >
                Add criterion
              </Button>
            </div>

            <div className="mt-4 flex flex-col gap-4">
              {criteria.map((criterion, index) => (
                <div key={criterion.key} className="rounded-lg border border-line bg-subtle p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-label-s text-ink">Criterion {index + 1}</p>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={criteria.length === 1}
                      onClick={() => setCriteria((current) => current.filter((item) => item.key !== criterion.key))}
                    >
                      Remove
                    </Button>
                  </div>
                  <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                    <Input
                      label="Criterion"
                      value={criterion.title}
                      onChange={(event) => updateCriterion(criterion.key, { title: event.target.value })}
                      placeholder="Research and analysis"
                    />
                    <Input
                      label="Maximum points"
                      type="number"
                      min={1}
                      max={10000}
                      step={0.5}
                      value={criterion.maxPoints}
                      onChange={(event) => updateCriterion(criterion.key, { maxPoints: event.target.value })}
                    />
                  </div>
                  <Textarea
                    containerClassName="mt-4"
                    label="What earns full marks (optional)"
                    value={criterion.description}
                    onChange={(event) => updateCriterion(criterion.key, { description: event.target.value })}
                    placeholder="Describe the standard expected for this criterion."
                  />
                </div>
              ))}
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <Link to="/trainer/assignments">
              <Button variant="secondary" disabled={submitting}>Cancel</Button>
            </Link>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving…' : isEdit ? 'Save changes' : 'Create assignment'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
