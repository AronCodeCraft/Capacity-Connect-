import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Input, StatCard } from '../../components/ui';
import {
  DashboardHeading,
  IconChip,
  PanelHeading,
} from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';

type Course = {
  id: string;
  title: string;
  description: string | null;
  trainer_id: string | null;
  created_at: string;
};

type Module = {
  id: string;
  course_id: string;
  video_url: string | null;
  content: string | null;
};
type Quiz = { id: string; course_id: string };
type Enrollment = { user_id: string; course_id: string };
type Profile = { id: string; full_name: string | null; role: string };

function contentItemCount(module: Module) {
  return (module.video_url ? 1 : 0) + (module.content ? 1 : 0);
}

export function AdminCourses() {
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

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [courseRes, moduleRes, quizRes, enrollmentRes, profileRes] =
        await Promise.all([
          supabase
            .from('courses')
            .select('id,title,description,trainer_id,created_at')
            .order('created_at', { ascending: true }),
          supabase.from('modules').select('id,course_id,video_url,content'),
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
      })
      .select('id,title,description,trainer_id,created_at')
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

  const rows = useMemo(
    () =>
      courses.map((course) => {
        const courseModules = modules.filter((m) => m.course_id === course.id);
        return {
          course,
          moduleCount: courseModules.length,
          lessonCount: courseModules.reduce(
            (total, module) => total + contentItemCount(module),
            0,
          ),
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
              label="Lessons"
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
                description="Add a course; modules and lessons follow."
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
                      <IconChip icon="book" size={40} iconSize={20} />
                      <div className="min-w-0">
                        <h3 className="truncate text-h3 text-ink">
                          {row.course.title}
                        </h3>
                        <p className="mt-1 text-caption text-muted">
                          {trainerName(row.course.trainer_id)}
                        </p>
                      </div>
                    </div>
                    <Badge tone="success">Published</Badge>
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
                      <dt className="text-caption text-muted">Lessons</dt>
                      <dd className="text-label-m text-ink">{row.lessonCount}</dd>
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
                    <div className="flex items-center gap-2">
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
