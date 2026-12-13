import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Icon, StatCard } from '../../components/ui';
import { DashboardHeading, IconChip } from '../../components/dashboard/DashboardUI';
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
  created_at: string;
  category: string | null;
  thumbnail_url: string | null;
  status: string;
};

type Module = {
  id: string;
  course_id: string;
  title: string;
  position: number;
  video_url: string | null;
  content: string | null;
  due_date: string | null;
  due_days: number | null;
  duration_minutes: number | null;
  prerequisite_lock: boolean;
  passing_score: number | null;
};

type Quiz = {
  id: string;
  course_id: string;
  module_id: string | null;
  title: string;
  quiz_type: 'module' | 'final';
};

type Enrollment = {
  course_id: string;
  user_id: string;
};

type CourseSummary = {
  course: Course;
  modules: (Module & { quizCount: number; quizId: string | null })[];
  contentCount: number;
  durationMinutes: number;
  quizzes: Quiz[];
  enrolled: number;
};

function isOverdue(dateStr: string | null) {
  if (!dateStr) return false;
  return new Date(dateStr) < new Date();
}

function moduleDueLabel(module: Module) {
  if (module.due_date) {
    return new Date(module.due_date).toLocaleDateString('en-GB');
  }
  if (module.due_days != null) {
    return `+${module.due_days} days after enrolment`;
  }
  return 'No due date';
}

export function TrainerCourses() {
  const navigate = useNavigate();
  const [courses, setCourses] = useState<Course[]>([]);
  const [modules, setModules] = useState<Module[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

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
            .select(
              'id,title,description,created_at,category,thumbnail_url,status,trainer_id',
            )
            .order('created_at', { ascending: true }),
          supabase
            .from('modules')
            .select(
              'id,course_id,title,position,video_url,content,due_date,due_days,duration_minutes,prerequisite_lock,passing_score',
            )
            .order('position', { ascending: true }),
          supabase.from('quizzes').select('id,course_id,module_id,title,quiz_type'),
          supabase.from('enrollments').select('course_id,user_id'),
        ]);

      if (cancelled) return;

      const firstError =
        courseRes.error ?? moduleRes.error ?? quizRes.error ?? enrollmentRes.error;
      if (firstError) {
        setError(firstError.message);
        setLoading(false);
        return;
      }

      const viewerId = authData.user?.id ?? null;
      // Trainers author only the courses assigned to them. RLS allows the
      // portal staff to read the catalogue, so filter the list explicitly.
      const ownCourses = ((courseRes.data ?? []) as (Course & {
        trainer_id: string | null;
      })[]).filter((course) => course.trainer_id === viewerId);

      setCourses(ownCourses);
      setModules((moduleRes.data ?? []) as Module[]);
      setQuizzes((quizRes.data ?? []) as Quiz[]);
      setEnrollments((enrollmentRes.data ?? []) as Enrollment[]);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const summaries = useMemo<CourseSummary[]>(() => {
    const moduleQuizMap = new Map<string, { quizCount: number; quizId: string | null }>();
    for (const q of quizzes.filter((q) => q.quiz_type === 'module')) {
      if (q.module_id) {
        const existing = moduleQuizMap.get(q.module_id) ?? { quizCount: 0, quizId: null };
        existing.quizCount++;
        existing.quizId = q.id;
        moduleQuizMap.set(q.module_id, existing);
      }
    }

    return courses.map((course) => {
      const courseModules = modules
        .filter((module) => module.course_id === course.id)
        .map((module) => ({
          ...module,
          quizCount: moduleQuizMap.get(module.id)?.quizCount ?? 0,
          quizId: moduleQuizMap.get(module.id)?.quizId ?? null,
        }));
      const enrolled = new Set(
        enrollments
          .filter((enrollment) => enrollment.course_id === course.id)
          .map((enrollment) => enrollment.user_id),
      ).size;

      return {
        course,
        modules: courseModules,
        contentCount: courseModules.reduce(
          (total, module) => total + contentItemCount(module),
          0,
        ),
        durationMinutes: courseModules.reduce(
          (total, module) => total + (module.duration_minutes ?? 0),
          0,
        ),
        quizzes: quizzes.filter((quiz) => quiz.course_id === course.id),
        enrolled,
      };
    });
  }, [courses, modules, quizzes, enrollments]);

  const totalModules = summaries.reduce((total, summary) => total + summary.modules.length, 0);
  const totalContent = summaries.reduce((total, summary) => total + summary.contentCount, 0);
  const ownCourseIds = new Set(summaries.map((summary) => summary.course.id));
  const totalEnrolled = new Set(
    enrollments
      .filter((enrollment) => ownCourseIds.has(enrollment.course_id))
      .map((enrollment) => enrollment.user_id),
  ).size;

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

    navigate(`/trainer/courses/${data as string}`);
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainer workspace"
        title="Courses"
        mobileTitle="Courses"
        description="Every course you teach, with its curriculum, materials and assessments."
        mobileDescription="Your courses and content"
        actions={
          <Link to="/trainer/assessments/create">
            <Button>Create quiz</Button>
          </Link>
        }
      />

      {loading ? (
        <Card className="p-6"><p className="text-body-m text-muted">Loading courses…</p></Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load courses</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="Course metrics">
            <StatCard icon="book" label="Courses" value={String(summaries.length)} delta="Assigned to you" deltaTone="neutral" />
            <StatCard icon="file" label="Modules" value={String(totalModules)} delta="Across your courses" deltaTone="neutral" />
            <StatCard icon="play" label="Content items" value={String(totalContent)} delta="Video + reading" deltaTone="neutral" />
            <StatCard icon="users" label="Enrolled" value={String(totalEnrolled)} delta="Unique trainees" deltaTone="neutral" />
          </section>

          {summaries.length === 0 ? (
            <Card className="p-6 lg:p-8">
              <div className="flex max-w-lg flex-col items-start gap-3">
                <span className="flex size-12 items-center justify-center rounded-md bg-brand-soft text-brand">
                  <Icon name="book" size={22} />
                </span>
                <h2 className="text-h2 text-ink">No courses assigned yet</h2>
                <p className="text-body-m text-muted">
                  An administrator will assign courses to you. They then appear
                  here for authoring.
                </p>
              </div>
            </Card>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {summaries.map(({ course, modules: courseModules, contentCount, durationMinutes, quizzes: courseQuizzes, enrolled }) => {
                const thumb = thumbnailUrl(course.thumbnail_url);
                const duration = formatDuration(durationMinutes);
                return (
                  <Card key={course.id} padding="none" className="flex min-w-0 flex-col gap-4 p-5 lg:p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt=""
                            className="h-10 w-16 shrink-0 rounded-md border border-line object-cover"
                          />
                        ) : (
                          <IconChip icon="book" size={40} iconSize={20} />
                        )}
                        <div className="min-w-0">
                          <h3 className="truncate text-h3 text-ink">{course.title}</h3>
                          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-caption text-muted">
                            {course.category && <span>{course.category}</span>}
                            {duration && <span>{course.category ? '· ' : ''}{duration}</span>}
                          </p>
                        </div>
                      </div>
                      <Badge tone={courseStatusTone(course.status)}>
                        {COURSE_STATUS_OPTIONS.find(
                          (option) => option.value === course.status,
                        )?.label ?? course.status}
                      </Badge>
                    </div>

                    {course.description && (
                      <p className="text-body-s text-muted">{course.description}</p>
                    )}

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted">
                      <span>{courseModules.length} module{courseModules.length === 1 ? '' : 's'}</span>
                      <span>{contentCount} content item{contentCount === 1 ? '' : 's'}</span>
                      <span>{courseQuizzes.length} quiz{courseQuizzes.length === 1 ? '' : 'zes'}</span>
                      <span>{enrolled} enrolled</span>
                    </div>

                    <div className="flex flex-col gap-2 rounded-md border border-line bg-subtle p-3">
                      <p className="text-eyebrow text-muted uppercase">Modules & schedule</p>
                      {courseModules.length === 0 ? (
                        <p className="text-body-s text-muted">No modules added yet.</p>
                      ) : (
                        courseModules.map((module) => (
                          <div key={module.id} className="flex flex-wrap items-center gap-2.5">
                            <span className="flex size-6 shrink-0 items-center justify-center rounded-sm bg-surface text-caption text-accent">
                              {module.position}
                            </span>
                            <p className="min-w-0 flex-1 truncate text-label-s text-ink">{module.title}</p>
                            {module.prerequisite_lock === false && (
                              <Badge tone="neutral" className="text-xs">
                                <Icon name="lock" size={10} className="mr-1" />
                                Open
                              </Badge>
                            )}
                            <span className="shrink-0 text-caption text-muted">
                              {module.quizCount} quiz{module.quizCount === 1 ? '' : 'zes'}
                            </span>
                            <span className="flex shrink-0 items-center gap-1.5 text-caption text-muted">
                              <Icon name="calendar" size={12} />
                              {moduleDueLabel(module)}
                            </span>
                            {module.due_date && isOverdue(module.due_date) && (
                              <Badge tone="danger" className="text-xs">Overdue</Badge>
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <Link to="/trainer/assessments" className="text-label-s text-accent hover:underline">
                          View assessments
                        </Link>
                        {courseQuizzes[0] && (
                          <Link
                            to={`/trainer/assessments/${courseQuizzes[0].id}/results`}
                            className="text-label-s text-accent hover:underline"
                          >
                            Quiz results
                          </Link>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to="/trainer/assessments/create">
                          <Button size="sm" variant="secondary">Create quiz</Button>
                        </Link>
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<Icon name="copy" size={13} />}
                          onClick={() => void duplicateCourse(course)}
                          disabled={duplicatingId !== null}
                        >
                          {duplicatingId === course.id ? 'Duplicating…' : 'Duplicate'}
                        </Button>
                        <Link to={`/trainer/courses/${course.id}`}>
                          <Button size="sm">Manage course</Button>
                        </Link>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
