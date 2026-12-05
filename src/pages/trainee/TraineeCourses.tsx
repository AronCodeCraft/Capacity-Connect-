import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Icon, StatCard } from '../../components/ui';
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
};

type Module = { id: string; course_id: string };
type Lesson = { id: string; module_id: string };
type Quiz = { id: string; course_id: string };
type Enrollment = { id: string; course_id: string; enrolled_at: string };

export function TraineeCourses() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const [enrollmentRes, courseRes, moduleRes, lessonRes, quizRes] =
        await Promise.all([
          supabase
            .from('enrollments')
            .select('id,course_id,enrolled_at')
            .order('enrolled_at', { ascending: false }),
          supabase.from('courses').select('id,title,description'),
          supabase.from('modules').select('id,course_id'),
          supabase.from('lessons').select('id,module_id'),
          supabase.from('quizzes').select('id,course_id'),
        ]);

      if (cancelled) return;

      const firstError =
        enrollmentRes.error ??
        courseRes.error ??
        moduleRes.error ??
        lessonRes.error ??
        quizRes.error;

      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      setEnrollments((enrollmentRes.data ?? []) as Enrollment[]);
      setCourses((courseRes.data ?? []) as Course[]);
      setModules((moduleRes.data ?? []) as Module[]);
      setLessons((lessonRes.data ?? []) as Lesson[]);
      setQuizzes((quizRes.data ?? []) as Quiz[]);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = useMemo(
    () =>
      enrollments
        .map((enrollment) => {
          const course = courses.find((item) => item.id === enrollment.course_id);
          if (!course) return null;

          const courseModules = modules.filter(
            (module) => module.course_id === course.id,
          );
          const moduleIds = new Set(courseModules.map((module) => module.id));

          return {
            course,
            enrolledAt: enrollment.enrolled_at,
            moduleCount: courseModules.length,
            lessonCount: lessons.filter((lesson) =>
              moduleIds.has(lesson.module_id),
            ).length,
            quizCount: quizzes.filter((quiz) => quiz.course_id === course.id)
              .length,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null),
    [enrollments, courses, modules, lessons, quizzes],
  );

  const totalLessons = rows.reduce((total, row) => total + row.lessonCount, 0);
  const totalQuizzes = rows.reduce((total, row) => total + row.quizCount, 0);

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title="My courses"
        mobileTitle="Courses"
        description="Everything you are enrolled on and what comes next."
        mobileDescription="Your enrolled courses"
      />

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
              value={String(rows.length)}
              delta="Enrolled"
              deltaTone="neutral"
            />
            <StatCard
              icon="file"
              label="Modules"
              value={String(
                new Set(
                  rows.flatMap((row) =>
                    modules
                      .filter((module) => module.course_id === row.course.id)
                      .map((module) => module.id),
                  ),
                ).size,
              )}
              delta="Across your courses"
              deltaTone="neutral"
            />
            <StatCard
              icon="play"
              label="Lessons"
              value={String(totalLessons)}
              delta="Learning content"
              deltaTone="neutral"
            />
            <StatCard
              icon="award"
              label="Quizzes"
              value={String(totalQuizzes)}
              delta="To take"
              deltaTone="neutral"
            />
          </section>

          {rows.length === 0 ? (
            <Card className="p-6 lg:p-8">
              <div className="flex max-w-lg flex-col items-start gap-3">
                <span className="flex size-12 items-center justify-center rounded-md bg-brand-soft text-brand">
                  <Icon name="book" size={22} />
                </span>
                <h2 className="text-h2 text-ink">No courses yet</h2>
                <p className="text-body-m text-muted">
                  You are not enrolled on any courses. Once your trainer enrols you,
                  your courses will appear here.
                </p>
              </div>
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
                          Enrolled{' '}
                          {new Date(row.enrolledAt).toLocaleDateString('en-GB')}
                        </p>
                      </div>
                    </div>
                    <Badge tone="success">Enrolled</Badge>
                  </div>

                  {row.course.description && (
                    <p className="text-body-s text-muted">
                      {row.course.description}
                    </p>
                  )}

                  <dl className="grid grid-cols-3 gap-2 rounded-md border border-line bg-subtle p-3 text-center">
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
                  </dl>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                    <Link
                      to={`/trainee/courses/${row.course.id}/materials`}
                      className="text-label-s text-accent hover:underline"
                    >
                      View course content
                    </Link>
                    <Link to={`/trainee/courses/${row.course.id}/materials`}>
                      <Button size="sm">Continue learning</Button>
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {rows.length > 0 && (
            <Card padding="none" className="p-5">
              <PanelHeading
                title="Your content"
                description="Lessons and quizzes across every course."
              />
              <div className="mt-3 flex flex-col divide-y divide-line">
                {rows.map((row) => (
                  <div
                    key={row.course.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-label-s text-ink">
                        {row.course.title}
                      </p>
                      <p className="text-caption text-muted">
                        {row.moduleCount} modules · {row.lessonCount} lessons ·{' '}
                        {row.quizCount} quiz{row.quizCount === 1 ? '' : 'zes'}
                      </p>
                    </div>
                    <Link
                      to={`/trainee/courses/${row.course.id}/materials`}
                      className="text-label-s text-accent hover:underline"
                    >
                      Open
                    </Link>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
