import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Card, Icon, ProgressBar } from '../../components/ui';
import { DashboardHeading, IconChip } from '../../components/dashboard/DashboardUI';
import { supabase } from '../../lib/supabase';

type LessonType = 'video' | 'notes' | 'worksheet';

type Lesson = {
  id: string;
  title: string;
  type: LessonType;
  content: string | null;
  position: number;
};

type Module = {
  id: string;
  title: string;
  position: number;
  lessons: Lesson[];
};

type Course = {
  id: string;
  title: string;
  description: string | null;
};

const typeMeta: Record<LessonType, { icon: 'video' | 'file' | 'pencil'; label: string; tone: 'brand' | 'neutral' | 'warning' }> = {
  video: { icon: 'video', label: 'Video', tone: 'brand' },
  notes: { icon: 'file', label: 'Notes', tone: 'neutral' },
  worksheet: { icon: 'pencil', label: 'Worksheet', tone: 'warning' },
};

export function CourseMaterials() {
  const { courseId } = useParams<{ courseId: string }>();
  const [course, setCourse] = useState<Course | null>(null);
  const [modules, setModules] = useState<Module[]>([]);
  const [selected, setSelected] = useState<Lesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!courseId) { setError('Missing course.'); setLoading(false); return; }
      setLoading(true);
      setError(null);

      const { data: courseData, error: courseErr } = await supabase
        .from('courses')
        .select('id,title,description')
        .eq('id', courseId)
        .maybeSingle();

      if (cancelled) return;
      if (courseErr) { setError(courseErr.message); setLoading(false); return; }
      setCourse(courseData);

      const { data: moduleData, error: moduleErr } = await supabase
        .from('modules')
        .select('id,title,position,lessons(id,title,type,content,position)')
        .eq('course_id', courseId)
        .order('position', { ascending: true });

      if (cancelled) return;
      if (moduleErr) { setError(moduleErr.message); setLoading(false); return; }

      const normalized: Module[] = (moduleData ?? []).map((m: any) => ({
        id: m.id,
        title: m.title,
        position: m.position,
        lessons: ((m.lessons ?? []) as Lesson[]).sort((a, b) => a.position - b.position),
      }));
      setModules(normalized);
      const first = normalized[0]?.lessons[0] ?? null;
      setSelected(first);
      setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [courseId]);

  const allLessons = modules.flatMap((m) => m.lessons);
  const selectedIndex = selected ? allLessons.findIndex((l) => l.id === selected.id) : -1;
  const total = allLessons.length;
  const progress = total > 0 && selectedIndex >= 0 ? Math.round(((selectedIndex + 1) / total) * 100) : 0;
  const selectedMeta = selected ? typeMeta[selected.type] ?? typeMeta.notes : null;

  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <DashboardHeading
        eyebrow="Trainee workspace"
        title={course?.title ?? 'Course materials'}
        mobileTitle={course?.title ?? 'Course'}
        description={course?.description ?? 'Browse modules and lessons for this course.'}
        mobileDescription={course?.description ?? 'Browse course materials'}
        actions={
          <>
            <Link to="/trainee/courses">
              <Button variant="secondary">Back to courses</Button>
            </Link>
            {courseId && (
              <Link to={`/trainee/courses/${courseId}/quiz`}>
                <Button>Take quiz</Button>
              </Link>
            )}
          </>
        }
      />

      {loading ? (
        <Card className="p-6"><p className="text-body-m text-muted">Loading course materials…</p></Card>
      ) : error ? (
        <Card className="p-6">
          <p className="text-label-m text-danger">Could not load materials</p>
          <p className="mt-1 text-body-s text-muted">{error}</p>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-5">
          <Card padding="none" className="overflow-hidden">
            <div className="border-b border-line p-4">
              <p className="text-label-m text-ink">Modules</p>
              <p className="mt-0.5 text-caption text-muted">{total} lesson{total === 1 ? '' : 's'} · {progress}% through</p>
              <ProgressBar value={progress} label="Course progress" className="mt-3" />
            </div>
            <div className="flex max-h-[520px] flex-col overflow-y-auto p-2">
              {modules.length === 0 ? (
                <p className="p-3 text-body-s text-muted">No modules available yet.</p>
              ) : modules.map((module) => (
                <div key={module.id} className="mb-2 last:mb-0">
                  <p className="px-2 py-2 text-eyebrow text-accent uppercase">{module.title}</p>
                  <div className="flex flex-col gap-1">
                    {module.lessons.map((lesson) => {
                      const meta = typeMeta[lesson.type] ?? typeMeta.notes;
                      const active = selected?.id === lesson.id;
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => setSelected(lesson)}
                          className={[
                            'flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors',
                            active ? 'bg-brand-soft' : 'hover:bg-subtle',
                          ].join(' ')}
                        >
                          <IconChip icon={meta.icon} size={32} iconSize={16} tone={active ? 'brand' : 'neutral'} />
                          <span className="min-w-0 flex-1">
                            <span className={['block truncate text-label-s', active ? 'text-accent' : 'text-ink'].join(' ')}>{lesson.title}</span>
                            <span className="block text-caption text-muted">{meta.label}</span>
                          </span>
                          {active && <Icon name="chevronRight" size={16} className="shrink-0 text-accent" />}
                        </button>
                      );
                    })}
                    {module.lessons.length === 0 && (
                      <p className="px-2 py-1 text-caption text-muted">No lessons in this module.</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="min-h-[320px]">
            {!selected ? (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center text-center">
                <IconChip icon="book" size={48} iconSize={24} />
                <p className="mt-4 text-h3 text-ink">Select a lesson</p>
                <p className="mt-1 text-body-s text-muted">Choose a lesson from the modules list to view its content.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-eyebrow text-accent uppercase">Lesson {selectedIndex + 1} of {total}</p>
                    <h3 className="mt-1 text-h2 text-ink">{selected.title}</h3>
                  </div>
                  {selectedMeta && <Badge tone={selectedMeta.tone}>{selectedMeta.label}</Badge>}
                </div>

                <div className="rounded-md border border-line bg-subtle p-4 lg:p-5">
                  {selected.type === 'video' ? (
                    <div className="flex flex-col gap-3">
                      <div className="flex aspect-video items-center justify-center rounded-md border border-line bg-surface">
                        <div className="flex flex-col items-center gap-2 text-muted">
                          <span className="flex size-14 items-center justify-center rounded-full bg-brand-soft text-accent"><Icon name="play" size={24} /></span>
                          <span className="text-label-s">Video lesson</span>
                        </div>
                      </div>
                      {selected.content && <p className="text-body-s text-muted whitespace-pre-wrap">{selected.content}</p>}
                    </div>
                  ) : (
                    <div className="text-body-m text-ink whitespace-pre-wrap">
                      {selected.content || 'Content for this lesson will be available soon.'}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
                  <Button
                    variant="secondary"
                    disabled={selectedIndex <= 0}
                    onClick={() => selectedIndex > 0 && setSelected(allLessons[selectedIndex - 1])}
                  >
                    Previous
                  </Button>
                  <Button
                    disabled={selectedIndex < 0 || selectedIndex >= total - 1}
                    onClick={() => selectedIndex < total - 1 && setSelected(allLessons[selectedIndex + 1])}
                  >
                    Next lesson
                  </Button>
                </div>
              </div>
            )}
          </Card>
          </div>

          {courseId && (
            <Card className="flex items-center justify-between gap-3 p-4 lg:hidden">
              <div className="min-w-0">
                <p className="text-label-m text-ink">Ready for the quiz?</p>
                <p className="text-caption text-muted">Check what you have learned.</p>
              </div>
              <Link to={`/trainee/courses/${courseId}/quiz`} className="shrink-0">
                <Button size="sm">Take quiz</Button>
              </Link>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
