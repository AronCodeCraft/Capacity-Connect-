import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Avatar, Badge, Button, Card, Icon, Input } from '../../components/ui';
import {
  DashboardHeading,
  PanelHeading,
} from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';

type EditorRole = 'admin' | 'trainer';

type Course = {
  id: string;
  title: string;
  description: string | null;
  trainer_id: string | null;
  created_at: string;
};

type ModuleRow = {
  id: string;
  course_id: string;
  title: string;
  position: number;
  video_url: string | null;
  content: string | null;
  due_date: string | null;
};

type Quiz = {
  id: string;
  module_id: string | null;
  title: string;
  quiz_type: string;
};

type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: string;
};

type Enrollment = {
  user_id: string;
  enrolled_at: string | null;
};

type CourseDraft = {
  title: string;
  description: string;
  trainerId: string;
};

function pad(value: number) {
  return String(value).padStart(2, '0');
}

/** Converts a stored timestamp or a datetime-local value for the input. */
function toInputDateTime(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDate(value: string | null) {
  if (!value) return 'No due date';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'No due date';
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function isOverdue(value: string | null) {
  if (!value) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date < new Date();
}

function displayName(profile: Profile | null | undefined, id: string) {
  const name = profile?.full_name?.trim();
  if (name) return name;
  const handle = profile?.email?.split('@')[0]?.replace(/[._-]+/g, ' ').trim();
  if (handle) {
    return handle
      .split(/\s+/)
      .map((part) => part[0]?.toUpperCase() + part.slice(1))
      .join(' ');
  }
  return `User ${id.slice(0, 8)}`;
}

function initialsFor(profile: Profile | null | undefined, id: string) {
  return displayName(profile, id)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

type CourseEditorProps = {
  role: EditorRole;
};

/**
 * Shared course authoring screen for admins and trainers.
 *
 * Admins can edit every course, assign its trainer, author modules and manage
 * the roster. Trainers can edit the course and modules assigned to them and
 * see the roster. Row-level security backs up what the UI shows.
 */
export function CourseEditor({ role }: CourseEditorProps) {
  const { courseId = '' } = useParams<{ courseId: string }>();
  const navigate = useNavigate();

  const [viewerId, setViewerId] = useState<string | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [courseDraft, setCourseDraft] = useState<CourseDraft>({
    title: '',
    description: '',
    trainerId: '',
  });
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [dirtyModules, setDirtyModules] = useState<Set<string>>(new Set());
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [savingCourse, setSavingCourse] = useState(false);
  const [savingModuleId, setSavingModuleId] = useState<string | null>(null);
  const [deletingModuleId, setDeletingModuleId] = useState<string | null>(null);
  const [movingModuleId, setMovingModuleId] = useState<string | null>(null);
  const [showAddModule, setShowAddModule] = useState(false);
  const [addingModule, setAddingModule] = useState(false);
  const [newModule, setNewModule] = useState({ title: '', videoUrl: '' });
  const [newEnrollee, setNewEnrollee] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const [deletingCourse, setDeletingCourse] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [{ data: authData }, courseRes, moduleRes, quizRes, enrollmentRes] =
        await Promise.all([
          supabase.auth.getUser(),
          supabase
            .from('courses')
            .select('id,title,description,trainer_id,created_at')
            .eq('id', courseId)
            .maybeSingle(),
          supabase
            .from('modules')
            .select('id,course_id,title,position,video_url,content,due_date')
            .eq('course_id', courseId)
            .order('position', { ascending: true }),
          supabase
            .from('quizzes')
            .select('id,module_id,title,quiz_type')
            .eq('course_id', courseId),
          supabase
            .from('enrollments')
            .select('user_id,enrolled_at')
            .eq('course_id', courseId),
        ]);

      if (cancelled) return;

      const firstError =
        courseRes.error ??
        moduleRes.error ??
        quizRes.error ??
        enrollmentRes.error;

      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      const courseRow = courseRes.data as Course | null;
      if (!courseRow) {
        setError('Course not found.');
        setLoading(false);
        return;
      }

      // profiles.email only exists after add-profile-email.sql.
      let profileRows: Profile[] = [];
      const profileRes = await supabase
        .from('profiles')
        .select('id,full_name,email,role');
      if (profileRes.error) {
        const fallback = await supabase
          .from('profiles')
          .select('id,full_name,role');
        if (fallback.error) {
          if (cancelled) return;
          setError(fallback.error.message);
          setLoading(false);
          return;
        }
        profileRows = (fallback.data ?? []).map((row) => ({
          ...(row as Omit<Profile, 'email'>),
          email: null,
        }));
      } else {
        profileRows = (profileRes.data ?? []) as Profile[];
      }

      if (cancelled) return;

      setViewerId(authData.user?.id ?? null);
      setCourse(courseRow);
      setCourseDraft({
        title: courseRow.title,
        description: courseRow.description ?? '',
        trainerId: courseRow.trainer_id ?? '',
      });
      setModules(
        ((moduleRes.data ?? []) as ModuleRow[])
          .slice()
          .sort((a, b) => a.position - b.position)
          .map((module) => ({
            ...module,
            due_date: toInputDateTime(module.due_date),
          })),
      );
      setDirtyModules(new Set());
      setQuizzes((quizRes.data ?? []) as Quiz[]);
      setProfiles(profileRows);
      setEnrollments((enrollmentRes.data ?? []) as Enrollment[]);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  const canEdit =
    role === 'admin' ||
    (role === 'trainer' &&
      Boolean(course) &&
      Boolean(viewerId) &&
      course?.trainer_id === viewerId);

  const trainers = useMemo(
    () => profiles.filter((profile) => profile.role === 'trainer'),
    [profiles],
  );

  const trainees = useMemo(
    () => profiles.filter((profile) => profile.role === 'trainee'),
    [profiles],
  );

  const enrolledIds = useMemo(
    () => new Set(enrollments.map((enrollment) => enrollment.user_id)),
    [enrollments],
  );

  const availableTrainees = useMemo(
    () => trainees.filter((trainee) => !enrolledIds.has(trainee.id)),
    [trainees, enrolledIds],
  );

  const profileById = useMemo(
    () => new Map(profiles.map((profile) => [profile.id, profile])),
    [profiles],
  );

  const quizByModule = useMemo(() => {
    const map = new Map<string, Quiz>();
    for (const quiz of quizzes) {
      if (quiz.module_id) map.set(quiz.module_id, quiz);
    }
    return map;
  }, [quizzes]);

  const courseDirty =
    Boolean(course) &&
    (courseDraft.title !== course?.title ||
      courseDraft.description !== (course?.description ?? '') ||
      (role === 'admin' &&
        courseDraft.trainerId !== (course?.trainer_id ?? '')));

  const trainerProfile = course?.trainer_id
    ? profiles.find((profile) => profile.id === course.trainer_id)
    : null;
  const trainerName = course?.trainer_id
    ? displayName(trainerProfile, course.trainer_id)
    : 'Unassigned';

  async function reloadModules() {
    const { data, error: loadError } = await supabase
      .from('modules')
      .select('id,course_id,title,position,video_url,content,due_date')
      .eq('course_id', courseId)
      .order('position', { ascending: true });

    if (loadError) {
      setError(loadError.message);
      return;
    }

    setModules(
      ((data ?? []) as ModuleRow[]).map((module) => ({
        ...module,
        due_date: toInputDateTime(module.due_date),
      })),
    );
    setDirtyModules(new Set());
  }

  function beginAction() {
    setError(null);
    setNotice(null);
  }

  async function saveCourse() {
    if (!course || !canEdit || savingCourse) return;

    const title = courseDraft.title.trim();
    if (!title) {
      setError('Course title is required.');
      return;
    }

    beginAction();
    setSavingCourse(true);

    const payload: Record<string, unknown> = {
      title,
      description: courseDraft.description.trim() || null,
    };
    if (role === 'admin') {
      payload.trainer_id = courseDraft.trainerId || null;
    }

    const { data, error: updateError } = await supabase
      .from('courses')
      .update(payload)
      .eq('id', courseId)
      .select('id,title,description,trainer_id,created_at')
      .maybeSingle();

    if (updateError) {
      setError(updateError.message);
    } else if (!data) {
      setError('You do not have permission to edit this course.');
    } else {
      const row = data as Course;
      setCourse(row);
      setCourseDraft({
        title: row.title,
        description: row.description ?? '',
        trainerId: row.trainer_id ?? '',
      });
      setNotice('Course details saved.');
    }

    setSavingCourse(false);
  }

  function updateModule(id: string, patch: Partial<ModuleRow>) {
    setModules((current) =>
      current.map((module) =>
        module.id === id ? { ...module, ...patch } : module,
      ),
    );
    setDirtyModules((current) => {
      const next = new Set(current);
      next.add(id);
      return next;
    });
  }

  async function saveModule(module: ModuleRow) {
    if (!canEdit || savingModuleId) return;

    const title = module.title.trim();
    if (!title) {
      setError('Every module needs a title.');
      return;
    }

    const parsedDue = module.due_date ? new Date(module.due_date) : null;
    if (parsedDue && Number.isNaN(parsedDue.getTime())) {
      setError('That due date is not valid.');
      return;
    }

    beginAction();
    setSavingModuleId(module.id);

    const { data, error: updateError } = await supabase
      .from('modules')
      .update({
        title,
        video_url: module.video_url?.trim() || null,
        content: module.content && module.content.trim() ? module.content : null,
        due_date: parsedDue ? parsedDue.toISOString() : null,
      })
      .eq('id', module.id)
      .select('id,course_id,title,position,video_url,content,due_date')
      .maybeSingle();

    if (updateError) {
      setError(updateError.message);
    } else if (!data) {
      setError('You do not have permission to edit this module.');
    } else {
      const row = data as ModuleRow;
      setModules((current) =>
        current.map((item) =>
          item.id === row.id
            ? { ...row, due_date: toInputDateTime(row.due_date) }
            : item,
        ),
      );
      setDirtyModules((current) => {
        const next = new Set(current);
        next.delete(module.id);
        return next;
      });
      setNotice(`Saved “${row.title}”.`);
    }

    setSavingModuleId(null);
  }

  async function addModule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || addingModule) return;

    const title = newModule.title.trim();
    if (!title) return;

    beginAction();
    setAddingModule(true);

    const nextPosition =
      modules.reduce((max, module) => Math.max(max, module.position), 0) + 1;

    const { data, error: insertError } = await supabase
      .from('modules')
      .insert({
        course_id: courseId,
        title,
        position: nextPosition,
        video_url: newModule.videoUrl.trim() || null,
        content: null,
      })
      .select('id,course_id,title,position,video_url,content,due_date')
      .maybeSingle();

    if (insertError) {
      setError(insertError.message);
    } else if (!data) {
      setError('You do not have permission to add modules.');
    } else {
      const row = data as ModuleRow;
      setModules((current) =>
        [...current, { ...row, due_date: toInputDateTime(row.due_date) }].sort(
          (a, b) => a.position - b.position,
        ),
      );
      setNewModule({ title: '', videoUrl: '' });
      setShowAddModule(false);
      setNotice(`Added “${row.title}”.`);
    }

    setAddingModule(false);
  }

  async function persistOrder(ids: string[]) {
    if (ids.length === 0) return true;

    const rpc = await supabase.rpc('reorder_modules', {
      p_course_id: courseId,
      p_module_ids: ids,
    });

    if (!rpc.error) return true;

    const rpcMissing =
      rpc.error.code === 'PGRST202' ||
      /could not find the function|schema cache/i.test(rpc.error.message);

    if (!rpcMissing) {
      setError(rpc.error.message);
      return false;
    }

    // Fallback for a project that has not run fix-phase3-authoring.sql yet.
    for (let index = 0; index < ids.length; index += 1) {
      const { data, error: updateError } = await supabase
        .from('modules')
        .update({ position: index + 1 })
        .eq('id', ids[index])
        .select('id')
        .maybeSingle();

      if (updateError) {
        setError(updateError.message);
        return false;
      }
      if (!data) {
        setError('You do not have permission to reorder modules.');
        return false;
      }
    }

    return true;
  }

  async function moveModule(module: ModuleRow, direction: -1 | 1) {
    if (!canEdit || movingModuleId) return;

    const ordered = modules.slice().sort((a, b) => a.position - b.position);
    const index = ordered.findIndex((item) => item.id === module.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= ordered.length) return;

    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    const renumbered = ordered.map((item, position) => ({
      ...item,
      position: position + 1,
    }));

    beginAction();
    setModules(renumbered);
    setMovingModuleId(module.id);

    const saved = await persistOrder(renumbered.map((item) => item.id));
    if (saved) {
      setNotice('Module order saved.');
    } else {
      await reloadModules();
    }

    setMovingModuleId(null);
  }

  async function deleteModule(module: ModuleRow) {
    if (!canEdit || deletingModuleId) return;

    const confirmed = window.confirm(
      `Delete “${module.title}”? Its quiz and every trainee attempt for that quiz are deleted too.`,
    );
    if (!confirmed) return;

    beginAction();
    setDeletingModuleId(module.id);

    const { data, error: deleteError } = await supabase
      .from('modules')
      .delete()
      .eq('id', module.id)
      .select('id')
      .maybeSingle();

    if (deleteError) {
      setError(deleteError.message);
    } else if (!data) {
      setError('You do not have permission to delete this module.');
    } else {
      const remaining = modules
        .filter((item) => item.id !== module.id)
        .sort((a, b) => a.position - b.position)
        .map((item, position) => ({ ...item, position: position + 1 }));

      setModules(remaining);
      setDirtyModules((current) => {
        const next = new Set(current);
        next.delete(module.id);
        return next;
      });
      setNotice(`Deleted “${module.title}”.`);

      if (remaining.length > 0) {
        await persistOrder(remaining.map((item) => item.id));
      }
    }

    setDeletingModuleId(null);
  }

  async function enrollTrainee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || !newEnrollee || enrolling) return;

    beginAction();
    setEnrolling(true);

    const { error: insertError } = await supabase
      .from('enrollments')
      .insert({ user_id: newEnrollee, course_id: courseId });

    if (insertError) {
      setError(insertError.message);
    } else {
      const profile = profileById.get(newEnrollee);
      setEnrollments((current) => [
        ...current,
        { user_id: newEnrollee, enrolled_at: new Date().toISOString() },
      ]);
      setNotice(`${displayName(profile, newEnrollee)} was enrolled.`);
      setNewEnrollee('');
    }

    setEnrolling(false);
  }

  async function removeEnrollment(userId: string) {
    if (!canEdit) return;

    const profile = profileById.get(userId);
    const confirmed = window.confirm(
      `Remove ${displayName(profile, userId)} from this course? Their quiz history is kept.`,
    );
    if (!confirmed) return;

    beginAction();

    const { data, error: deleteError } = await supabase
      .from('enrollments')
      .delete()
      .eq('user_id', userId)
      .eq('course_id', courseId)
      .select('user_id')
      .maybeSingle();

    if (deleteError) {
      setError(deleteError.message);
    } else if (!data) {
      setError('You do not have permission to change this roster.');
    } else {
      setEnrollments((current) =>
        current.filter((enrollment) => enrollment.user_id !== userId),
      );
      setNotice(`${displayName(profile, userId)} was removed from the roster.`);
    }
  }

  async function deleteCourse() {
    if (role !== 'admin' || !course || deletingCourse) return;

    const confirmed = window.confirm(
      `Delete “${course.title}” and all its modules, quizzes and enrollments? This cannot be undone.`,
    );
    if (!confirmed) return;

    beginAction();
    setDeletingCourse(true);

    const { data, error: deleteError } = await supabase
      .from('courses')
      .delete()
      .eq('id', courseId)
      .select('id')
      .maybeSingle();

    if (deleteError) {
      setError(deleteError.message);
      setDeletingCourse(false);
      return;
    }
    if (!data) {
      setError('You do not have permission to delete this course.');
      setDeletingCourse(false);
      return;
    }

    navigate(`/${role}/courses`);
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow={role === 'admin' ? 'Admin workspace' : 'Trainer workspace'}
        title={course?.title ?? 'Course'}
        mobileTitle="Course"
        description="Course details, modules and the enrolled roster."
        mobileDescription="Author this course"
        actions={
          <Link to={`/${role}/courses`}>
            <Button variant="secondary">All courses</Button>
          </Link>
        }
      />

      {course && (
        <Link
          to={`/${role}/courses`}
          className="inline-flex w-fit items-center gap-1 text-label-s text-accent hover:underline lg:hidden"
        >
          ← All courses
        </Link>
      )}

      {loading ? (
        <Card className="p-6">
          <p className="text-body-m text-muted">Loading course…</p>
        </Card>
      ) : !course ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not open this course</p>
          <p className="mt-1 text-body-s text-muted">
            {error ?? 'Course not found.'}
          </p>
          <Link
            to={`/${role}/courses`}
            className="mt-3 inline-block text-label-s text-accent hover:underline"
          >
            ← Back to courses
          </Link>
        </Card>
      ) : (
        <>
          {!canEdit && role === 'trainer' && (
            <Card variant="subtle" className="p-4">
              <p className="text-label-s text-ink">Read-only</p>
              <p className="mt-1 text-caption text-muted">
                This course is not assigned to you. An administrator can assign
                it before you edit its content.
              </p>
            </Card>
          )}

          {error && (
            <Card className="border-danger/40 p-4">
              <p className="text-label-s text-danger">{error}</p>
            </Card>
          )}

          {notice && (
            <Card variant="subtle" className="p-4">
              <p className="flex items-center gap-2 text-label-s text-success">
                <Icon name="check" size={14} />
                {notice}
              </p>
            </Card>
          )}

          <Card padding="none" className="p-5 lg:p-6">
            <PanelHeading
              title="Course details"
              description="Title, description and the trainer who owns it."
              action={
                <Badge tone={canEdit ? 'success' : 'neutral'}>
                  {canEdit ? 'Editable' : 'Read-only'}
                </Badge>
              }
            />

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void saveCourse();
              }}
              className="mt-4 flex flex-col gap-3"
            >
              <div className="grid gap-3 lg:grid-cols-2">
                <Input
                  label="Course title"
                  value={courseDraft.title}
                  onChange={(event) =>
                    setCourseDraft((current) => ({
                      ...current,
                      title: event.target.value,
                    }))
                  }
                  disabled={!canEdit}
                  required
                />

                {role === 'admin' ? (
                  <label className="flex flex-col gap-2">
                    <span className="text-label-m text-ink">Assigned trainer</span>
                    <select
                      value={courseDraft.trainerId}
                      onChange={(event) =>
                        setCourseDraft((current) => ({
                          ...current,
                          trainerId: event.target.value,
                        }))
                      }
                      disabled={!canEdit}
                      className="h-[46px] rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <option value="">Unassigned</option>
                      {trainers.map((trainer) => (
                        <option key={trainer.id} value={trainer.id}>
                          {displayName(trainer, trainer.id)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <div className="flex flex-col gap-2">
                    <span className="text-label-m text-ink">Assigned trainer</span>
                    <div className="flex h-[46px] items-center rounded-md border border-line bg-subtle px-3 text-body-s text-muted">
                      {trainerName}
                    </div>
                  </div>
                )}
              </div>

              <label className="flex flex-col gap-2">
                <span className="text-label-m text-ink">Description</span>
                <textarea
                  value={courseDraft.description}
                  onChange={(event) =>
                    setCourseDraft((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  disabled={!canEdit}
                  rows={3}
                  placeholder="What this course covers"
                  className="w-full rounded-md border border-line bg-surface px-3.5 py-3 text-body-s text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60"
                />
              </label>

              {canEdit && (
                <div className="flex items-center justify-end gap-2">
                  {courseDirty && <Badge tone="warning">Unsaved changes</Badge>}
                  <Button
                    type="submit"
                    disabled={!courseDirty || savingCourse}
                  >
                    {savingCourse ? 'Saving…' : 'Save course'}
                  </Button>
                </div>
              )}
            </form>
          </Card>

          <Card padding="none" className="flex flex-col gap-4 p-5 lg:p-6">
            <PanelHeading
              title="Modules"
              description="Video, reading content and due dates, in learner order."
              action={
                canEdit ? (
                  <Button
                    size="sm"
                    variant={showAddModule ? 'secondary' : 'primary'}
                    onClick={() => setShowAddModule((value) => !value)}
                  >
                    {showAddModule ? 'Close' : 'Add module'}
                  </Button>
                ) : (
                  <Badge tone="neutral">{modules.length} modules</Badge>
                )
              }
            />

            {showAddModule && canEdit && (
              <form
                onSubmit={addModule}
                className="flex flex-col gap-3 rounded-md border border-line bg-subtle p-4"
              >
                <div className="grid gap-3 lg:grid-cols-2">
                  <Input
                    label="Module title"
                    value={newModule.title}
                    onChange={(event) =>
                      setNewModule((current) => ({
                        ...current,
                        title: event.target.value,
                      }))
                    }
                    placeholder="Effective workplace communication"
                    required
                  />
                  <Input
                    label="Video URL (optional)"
                    value={newModule.videoUrl}
                    onChange={(event) =>
                      setNewModule((current) => ({
                        ...current,
                        videoUrl: event.target.value,
                      }))
                    }
                    placeholder="https://www.youtube.com/watch?v=…"
                  />
                </div>
                <p className="text-caption text-muted">
                  Add the module first, then fill in its reading content and due
                  date below.
                </p>
                <div className="flex justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setShowAddModule(false);
                      setNewModule({ title: '', videoUrl: '' });
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={addingModule || !newModule.title.trim()}
                  >
                    {addingModule ? 'Adding…' : 'Add module'}
                  </Button>
                </div>
              </form>
            )}

            {modules.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <Icon name="book" size={24} className="text-muted" />
                <p className="text-label-m text-ink">No modules yet</p>
                <p className="text-caption text-muted">
                  {canEdit
                    ? 'Use “Add module” to create the first one.'
                    : 'This course does not have any modules yet.'}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {modules.map((module, index) => {
                  const quiz = quizByModule.get(module.id);
                  const dirty = dirtyModules.has(module.id);

                  return (
                    <div
                      key={module.id}
                      className="flex flex-col gap-3 rounded-md border border-line bg-surface p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-sm bg-brand-soft text-caption text-accent">
                            {index + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-label-m text-ink">
                              {module.title || 'Untitled module'}
                            </p>
                            <p className="text-caption text-muted">
                              {formatDate(module.due_date)}
                              {isOverdue(module.due_date) && ' · overdue'}
                              {quiz ? ` · ${quiz.title}` : ' · no quiz linked'}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {quiz && <Badge tone="brand">Quiz</Badge>}
                          {dirty && <Badge tone="warning">Unsaved</Badge>}
                          {canEdit && (
                            <>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => void moveModule(module, -1)}
                                disabled={
                                  index === 0 || movingModuleId !== null
                                }
                                aria-label={`Move ${module.title} up`}
                              >
                                ↑
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => void moveModule(module, 1)}
                                disabled={
                                  index === modules.length - 1 ||
                                  movingModuleId !== null
                                }
                                aria-label={`Move ${module.title} down`}
                              >
                                ↓
                              </Button>
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => void deleteModule(module)}
                                disabled={deletingModuleId !== null}
                              >
                                {deletingModuleId === module.id
                                  ? 'Deleting…'
                                  : 'Delete'}
                              </Button>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="grid gap-3 lg:grid-cols-2">
                        <Input
                          label="Module title"
                          value={module.title}
                          onChange={(event) =>
                            updateModule(module.id, {
                              title: event.target.value,
                            })
                          }
                          disabled={!canEdit}
                        />
                        <Input
                          label="Video URL"
                          value={module.video_url ?? ''}
                          onChange={(event) =>
                            updateModule(module.id, {
                              video_url: event.target.value,
                            })
                          }
                          placeholder="https://www.youtube.com/watch?v=…"
                          disabled={!canEdit}
                        />
                      </div>

                      <div className="grid gap-3 lg:grid-cols-2">
                        <Input
                          label="Due date"
                          type="datetime-local"
                          value={module.due_date ?? ''}
                          onChange={(event) =>
                            updateModule(module.id, {
                              due_date: event.target.value || null,
                            })
                          }
                          disabled={!canEdit}
                        />
                        <div className="flex flex-col gap-2">
                          <span className="text-label-m text-ink">
                            Linked assessment
                          </span>
                          <div className="flex h-[46px] items-center gap-2 rounded-md border border-line bg-subtle px-3.5 text-body-s text-muted">
                            <Icon name="file" size={14} />
                            <span className="truncate">
                              {quiz ? quiz.title : 'No quiz on this module'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <label className="flex flex-col gap-2">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-label-m text-ink">
                            Reading content
                          </span>
                          <span className="text-caption text-muted">
                            Markdown supported
                          </span>
                        </span>
                        <textarea
                          value={module.content ?? ''}
                          onChange={(event) =>
                            updateModule(module.id, {
                              content: event.target.value,
                            })
                          }
                          disabled={!canEdit}
                          rows={8}
                          placeholder={'# Heading\n\nWrite the module content here.'}
                          className="w-full rounded-md border border-line bg-surface px-3.5 py-3 font-mono text-body-s text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60"
                        />
                      </label>

                      {canEdit && (
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            onClick={() => void saveModule(module)}
                            disabled={!dirty || savingModuleId !== null}
                          >
                            {savingModuleId === module.id
                              ? 'Saving…'
                              : 'Save module'}
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card padding="none" className="flex flex-col gap-4 p-5 lg:p-6">
            <PanelHeading
              title="Course roster"
              description="Trainees who can open this course."
              action={
                <Badge tone="neutral">
                  {enrollments.length} enrolled
                </Badge>
              }
            />

            {canEdit && (
              <form
                onSubmit={enrollTrainee}
                className="flex flex-col gap-2 sm:flex-row sm:items-end"
              >
                <label className="flex min-w-0 flex-1 flex-col gap-2">
                  <span className="text-label-s text-ink">Add a trainee</span>
                  <select
                    value={newEnrollee}
                    onChange={(event) => setNewEnrollee(event.target.value)}
                    disabled={availableTrainees.length === 0 || enrolling}
                    className="h-[42px] w-full rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <option value="">
                      {availableTrainees.length === 0
                        ? 'Every trainee is already enrolled'
                        : 'Select a trainee'}
                    </option>
                    {availableTrainees.map((trainee) => (
                      <option key={trainee.id} value={trainee.id}>
                        {displayName(trainee, trainee.id)}
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  type="submit"
                  disabled={!newEnrollee || enrolling}
                  className="sm:w-auto"
                >
                  {enrolling ? 'Enrolling…' : 'Enroll'}
                </Button>
              </form>
            )}

            {enrollments.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                <Icon name="users" size={24} className="text-muted" />
                <p className="text-label-m text-ink">Nobody enrolled yet</p>
                <p className="text-caption text-muted">
                  {canEdit
                    ? 'Add a trainee above to open the course for them.'
                    : 'This course has no enrolled trainees.'}
                </p>
              </div>
            ) : (
              <ul className="flex flex-col divide-y divide-line rounded-md border border-line">
                {enrollments
                  .slice()
                  .sort((a, b) =>
                    displayName(profileById.get(a.user_id), a.user_id).localeCompare(
                      displayName(profileById.get(b.user_id), b.user_id),
                    ),
                  )
                  .map((enrollment) => {
                    const profile = profileById.get(enrollment.user_id);
                    return (
                      <li
                        key={enrollment.user_id}
                        className="flex flex-wrap items-center gap-3 p-3.5"
                      >
                        <Avatar
                          initials={initialsFor(profile, enrollment.user_id)}
                          size={32}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-label-s text-ink">
                            {displayName(profile, enrollment.user_id)}
                          </p>
                          <p className="truncate text-caption text-muted">
                            {profile?.email?.trim() || 'Trainee'}
                          </p>
                        </div>
                        {enrollment.enrolled_at && (
                          <span className="text-caption text-muted">
                            Joined{' '}
                            {new Date(enrollment.enrolled_at).toLocaleDateString(
                              'en-GB',
                            )}
                          </span>
                        )}
                        {canEdit && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void removeEnrollment(enrollment.user_id)
                            }
                          >
                            Remove
                          </Button>
                        )}
                      </li>
                    );
                  })}
              </ul>
            )}
          </Card>

          {role === 'admin' && (
            <Card className="flex flex-col gap-3 border-line p-5 lg:p-6">
              <PanelHeading
                title="Delete course"
                description="Removes the course, every module, quiz, attempt and enrollment inside it."
              />
              <div>
                <Button
                  variant="danger"
                  onClick={() => void deleteCourse()}
                  disabled={deletingCourse}
                >
                  {deletingCourse ? 'Deleting…' : 'Delete this course'}
                </Button>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
