import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Icon, Input, StatCard } from '../../components/ui';
import {
  DashboardHeading,
  IconChip,
  PanelHeading,
} from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';
import {
  COURSE_STATUS_OPTIONS,
  contentItemCount,
  courseStatusTone,
  formatDuration,
} from '../../lib/course';
import { thumbnailUrl } from '../../lib/storage';

type Course = {
  id: string;
  title: string;
  description: string | null;
  trainer_id: string | null;
  created_at: string;
  category: string | null;
  thumbnail_url: string | null;
  status: string;
};

type Module = {
  id: string;
  course_id: string;
  video_url: string | null;
  content: string | null;
  duration_minutes: number | null;
};
type Quiz = { id: string; course_id: string };
type Enrollment = { user_id: string; course_id: string };
type Profile = { id: string; full_name: string | null; role: string };

export function AdminCourses() {
  const navigate = useNavigate();
  const [courses, setCourses] = useState<Course[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [trainerId, setTrainerId] = useState('');
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [courseRes, moduleRes, quizRes, enrollmentRes, profileRes] =
        await Promise.all([
          supabase
            .from('courses')
            .select(
              'id,title,description,trainer_id,created_at,category,thumbnail_url,status',
            )
            .order('created_at', { ascending: true }),
          supabase
            .from('modules')
            .select('id,course_id,video_url,content,duration_minutes'),
          supabase.from('quizzes').select('id,course_id'),
          supabase.from('enrollments').select('user_id,course_id'),
          supabase.from('profiles').select('id,full_name,role'),
        ]);

      if (cancelled) return;

      const firstError =
        courseRes.error ??
        moduleRes.error ??
        quizRes.error ??
        enrollmentRes.error ??
        profileRes.error;

      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      setCourses((courseRes.data ?? []) as Course[]);
      setModules((moduleRes.data ?? []) as Module[]);
      setQuizzes((quizRes.data ?? []) as Quiz[]);
      setEnrollments((enrollmentRes.data ?? []) as Enrollment[]);
      setProfiles((profileRes.data ?? []) as Profile[]);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const trainerName = (id: string | null) => {
    if (!id) return 'Unassigned';
    return (
      profiles.find((profile) => profile.id === id)?.full_name?.trim() ??
      'Trainer'
    );
  };

  async function createCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    setError(null);

    const { data, error: insertError } = await supabase
      .from('courses')
      .insert({
        title: title.trim(),
        description: description.trim() || null,
        trainer_id: trainerId || null,
        status: 'draft',
      })
      .select(
        'id,title,description,trainer_id,created_at,category,thumbnail_url,status',
      )
      .single();

    if (insertError) {
      setError(insertError.message);
      setSaving(false);
      return;
    }

    setCourses((current) => [...current, data as Course]);
    setTitle('');
    setDescription('');
    setTrainerId('');
    setShowForm(false);
    setSaving(false);
  }

  async function removeCourse(course: Course) {
    if (!window.confirm(`Delete "${course.title}" and all its content?`)) return;
    setError(null);

    const { error: deleteError } = await supabase
      .from('courses')
      .delete()
      .eq('id', course.id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setCourses((current) => current.filter((item) => item.id !== course.id));
  }

  async function duplicateCourse(course: Course) {
    if (duplicatingId) return;
    setError(null);
    setDuplicatingId(course.id);

    const { data, error: rpcError } = await supabase.rpc('duplicate_course', {
      p_course_id: course.id,
    });

    if (rpcError) {
      setError(rpcError.message);
      setDuplicatingId(null);
      return;
    }
    if (!data) {
      setError('The course could not be duplicated.');
      setDuplicatingId(null);
      return;
    }

    navigate(`/admin/courses/${data as string}`);
  }

  const rows = useMemo(
    () =>
      courses.map((course) => {
        const courseModules = modules.filter((m) => m.course_id === course.id);
        const durationMinutes = courseModules.reduce(
          (total, module) => total + (module.duration_minutes ?? 0),
          0,
        );
        return {
          course,
          moduleCount: courseModules.length,
          contentCount: courseModules.reduce(
            (total, module) => total + contentItemCount(module),
            0,
          ),
          durationMinutes,
          quizCount: quizzes.filter((quiz) => quiz.course_id === course.id).length,
          enrolled: new Set(
            enrollments
              .filter((enrollment) => enrollment.course_id === course.id)
              .map((enrollment) => enrollment.user_id),
          ).size,
        };
      }),
    [courses, modules, quizzes, enrollments],
  );

  const trainers = profiles.filter((profile) => profile.role === 'trainer');

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Admin workspace"
        title="Courses"
        mobileTitle="Courses"
        description="Every course in the portal, its content and its learners."
        mobileDescription="All portal courses"
        actions={
          <Button onClick={() => setShowForm((value) => !value)}>
            {showForm ? 'Close form' : 'New course'}
          </Button>
        }
      />

      <div className="lg:hidden">
        <Button
          className="w-full"
          onClick={() => setShowForm((value) => !value)}
        >
          {showForm ? 'Close form' : 'New course'}
        </Button>
      </div>

      {loading ? (
        <Card className="p-6">
          <p className="text-body-m text-muted">Loading courses…</p>
        </Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load courses</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : (
        <>
          <section
            className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
            aria-label="Course metrics"
          >
            <StatCard
              icon="book"
              label="Courses"
              value={String(courses.length)}
              delta="In the portal"
              deltaTone="neutral"
            />
            <StatCard
              icon="file"
              label="Modules"
              value={String(modules.length)}
              delta="Across all courses"
              deltaTone="neutral"
            />
            <StatCard
              icon="play"
              label="Content items"
              value={String(
                modules.reduce(
                  (total, module) => total + contentItemCount(module),
                  0,
                ),
              )}
              delta="Video + reading"
              deltaTone="neutral"
            />
            <StatCard
              icon="users"
              label="Enrollments"
              value={String(
                new Set(enrollments.map((e) => `${e.user_id}:${e.course_id}`))
                  .size,
              )}
              delta="Learner places"
              deltaTone="neutral"
            />
          </section>

          {showForm && (
            <Card className="p-5 lg:p-6">
              <PanelHeading
                title="New course"
                description="Start a draft; add modules and content in the editor."
              />
              <form onSubmit={createCourse} className="mt-4 flex flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Title"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="Course title"
                    required
                  />
                  <label className="flex flex-col gap-2">
                    <span className="text-label-s text-ink">Trainer</span>
                    <select
                      value={trainerId}
                      onChange={(event) => setTrainerId(event.target.value)}
                      className="h-[42px] rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent"
                    >
                      <option value="">Unassigned</option>
                      {trainers.map((trainer) => (
                        <option key={trainer.id} value={trainer.id}>
                          {trainer.full_name?.trim() || trainer.id.slice(0, 8)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <Input
                  label="Description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="What this course covers"
                />
                <div className="flex justify-end">
                  <Button type="submit" disabled={saving || !title.trim()}>
                    {saving ? 'Creating…' : 'Create course'}
                  </Button>
                </div>
              </form>
            </Card>
          )}

          {rows.length === 0 ? (
            <Card className="p-6">
              <p className="text-body-m text-muted">No courses yet.</p>
            </Card>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {rows.map((row) => (
                <Card
                  key={row.course.id}
                  padding="none"
                  className="flex flex-col gap-4 p-5 lg:p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      {thumbnailUrl(row.course.thumbnail_url) ? (
                        <img
                          src={thumbnailUrl(row.course.thumbnail_url) ?? ''}
                          alt=""
                          className="h-10 w-16 shrink-0 rounded-md border border-line object-cover"
                        />
                      ) : (
                        <IconChip icon="book" size={40} iconSize={20} />
                      )}
                      <div className="min-w-0">
                        <h3 className="truncate text-h3 text-ink">
                          {row.course.title}
                        </h3>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-caption text-muted">
                          <span>{trainerName(row.course.trainer_id)}</span>
                          {row.course.category && (
                            <span>· {row.course.category}</span>
                          )}
                          {formatDuration(row.durationMinutes) && (
                            <span>· {formatDuration(row.durationMinutes)}</span>
                          )}
                        </p>
                      </div>
                    </div>
                    <Badge tone={courseStatusTone(row.course.status)}>
                      {COURSE_STATUS_OPTIONS.find(
                        (option) => option.value === row.course.status,
                      )?.label ?? row.course.status}
                    </Badge>
                  </div>

                  {row.course.description && (
                    <p className="text-body-s text-muted">
                      {row.course.description}
                    </p>
                  )}

                  <dl className="grid grid-cols-4 gap-2 rounded-md border border-line bg-subtle p-3 text-center">
                    <div>
                      <dt className="text-caption text-muted">Modules</dt>
                      <dd className="text-label-m text-ink">{row.moduleCount}</dd>
                    </div>
                    <div>
                      <dt className="text-caption text-muted">Content</dt>
                      <dd className="text-label-m text-ink">{row.contentCount}</dd>
                    </div>
                    <div>
                      <dt className="text-caption text-muted">Quizzes</dt>
                      <dd className="text-label-m text-ink">{row.quizCount}</dd>
                    </div>
                    <div>
                      <dt className="text-caption text-muted">Enrolled</dt>
                      <dd className="text-label-m text-ink">{row.enrolled}</dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                    <p className="text-caption text-muted">
                      Added{' '}
                      {new Date(row.course.created_at).toLocaleDateString(
                        'en-GB',
                      )}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Icon name="copy" size={13} />}
                        onClick={() => void duplicateCourse(row.course)}
                        disabled={duplicatingId !== null}
                      >
                        {duplicatingId === row.course.id
                          ? 'Duplicating…'
                          : 'Duplicate'}
                      </Button>
                      <Link to={`/admin/courses/${row.course.id}`}>
                        <Button size="sm" variant="secondary">
                          Manage
                        </Button>
                      </Link>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => void removeCourse(row.course)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
