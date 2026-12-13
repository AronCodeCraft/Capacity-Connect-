import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Avatar, Badge, Button, Card, Icon, Input, Tabs } from '../../components/ui';
import {
  DashboardHeading,
  PanelHeading,
} from '../../components/dashboard/DashboardUI';
import { MarkdownEditor } from '../../components/authoring/MarkdownEditor';
import { ModuleAttachments } from '../../components/authoring/ModuleAttachments';
import { CourseThumbnailField } from '../../components/authoring/CourseThumbnailField';
import { CohortManager } from '../../components/admin/CohortManager';
import { CertificateManager } from '../../components/admin/CertificateManager';
import { ScormImporter } from '../../components/admin/ScormImporter';
import { supabase } from '../../lib/supabase';
import {
  COURSE_STATUS_OPTIONS,
  COMPLETION_RULE_OPTIONS,
  courseStatusTone,
  formatDuration,
} from '../../lib/course';
import type { CompletionRule, CourseStatus } from '../../lib/course';
import {
  isStoragePath,
  removeCourseFile,
  uploadCourseFile,
  validateVideoLink,
} from '../../lib/storage';

type EditorRole = 'admin' | 'trainer';

type Course = {
  id: string;
  title: string;
  description: string | null;
  trainer_id: string | null;
  created_at: string;
  category: string | null;
  thumbnail_url: string | null;
  status: CourseStatus;
  completion_rule: CompletionRule;
};

type ModuleRow = {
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
  passing_score: number;
};

type Quiz = {
  id: string;
  module_id: string | null;
  title: string;
  quiz_type: string;
  passing_score: number | null;
  created_at: string;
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
  category: string;
  status: CourseStatus;
  completionRule: CompletionRule;
  thumbnailUrl: string | null;
};

type DueMode = 'none' | 'relative' | 'fixed';

const MODULE_COLUMNS =
  'id,course_id,title,position,video_url,content,due_date,due_days,duration_minutes,prerequisite_lock,passing_score';

const COURSE_COLUMNS =
  'id,title,description,trainer_id,created_at,category,thumbnail_url,status,completion_rule';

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

function dueMode(module: ModuleRow): DueMode {
  if (module.due_date) return 'fixed';
  if (module.due_days != null) return 'relative';
  return 'none';
}

function dueSummary(module: ModuleRow) {
  if (module.due_date) return formatDate(module.due_date);
  if (module.due_days != null) return `+${module.due_days} days after enrolment`;
  return 'No due date';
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
 * Shared course authoring studio for admins and trainers.
 *
 * Admins can edit every course, assign its trainer, duplicate it, author
 * modules, upload media and attachments, and manage the roster. Trainers can do
 * the same on courses assigned to them. Row-level security backs up what the UI
 * shows.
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
    category: '',
    status: 'draft',
    completionRule: 'modules_and_final',
    thumbnailUrl: null,
  });
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [dirtyModules, setDirtyModules] = useState<Set<string>>(new Set());
  // Last persisted video path per module, so a successful save can clean up a
  // replaced upload without ever deleting a file the database still points to.
  const savedVideoRef = useRef<Map<string, string | null>>(new Map());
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
  const [uploadingVideoId, setUploadingVideoId] = useState<string | null>(null);
  const [showAddModule, setShowAddModule] = useState(false);
  const [addingModule, setAddingModule] = useState(false);
  const [newModule, setNewModule] = useState({ title: '', videoUrl: '' });
  const [newEnrollee, setNewEnrollee] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const [deletingCourse, setDeletingCourse] = useState(false);
  const [duplicating, setDuplicating] = useState(false);

  // Phase 5: tabs for admin features
  const [activeTab, setActiveTab] = useState<'details' | 'curriculum' | 'roster' | 'cohorts' | 'certificates' | 'scorm'>('details');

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
            .select(COURSE_COLUMNS)
            .eq('id', courseId)
            .maybeSingle(),
          supabase
            .from('modules')
            .select(MODULE_COLUMNS)
            .eq('course_id', courseId)
            .order('position', { ascending: true }),
          supabase
            .from('quizzes')
            .select('id,module_id,title,quiz_type,passing_score,created_at')
            .eq('course_id', courseId)
            .order('created_at', { ascending: true }),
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
        category: courseRow.category ?? '',
        status: courseRow.status,
        completionRule: courseRow.completion_rule,
        thumbnailUrl: courseRow.thumbnail_url,
      });
      const loadedModules = ((moduleRes.data ?? []) as ModuleRow[])
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((module) => ({
          ...module,
          due_date: toInputDateTime(module.due_date),
        }));
      savedVideoRef.current = new Map(
        loadedModules.map((module) => [module.id, module.video_url]),
      );
      setModules(loadedModules);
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
      courseDraft.category !== (course?.category ?? '') ||
      courseDraft.status !== course?.status ||
      courseDraft.completionRule !== course?.completion_rule ||
      (courseDraft.thumbnailUrl ?? null) !== (course?.thumbnail_url ?? null) ||
      (role === 'admin' &&
        courseDraft.trainerId !== (course?.trainer_id ?? '')));

  const trainerProfile = course?.trainer_id
    ? profiles.find((profile) => profile.id === course.trainer_id)
    : null;
  const trainerName = course?.trainer_id
    ? displayName(trainerProfile, course.trainer_id)
    : 'Unassigned';

  const statusOption = COURSE_STATUS_OPTIONS.find(
    (option) => option.value === courseDraft.status,
  );
  const ruleOption = COMPLETION_RULE_OPTIONS.find(
    (option) => option.value === courseDraft.completionRule,
  );

  async function reloadModules() {
    const { data, error: loadError } = await supabase
      .from('modules')
      .select(MODULE_COLUMNS)
      .eq('course_id', courseId)
      .order('position', { ascending: true });

    if (loadError) {
      setError(loadError.message);
      return;
    }

    const loadedModules = ((data ?? []) as ModuleRow[]).map((module) => ({
      ...module,
      due_date: toInputDateTime(module.due_date),
    }));
    savedVideoRef.current = new Map(
      loadedModules.map((module) => [module.id, module.video_url]),
    );
    setModules(loadedModules);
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
    const previousThumbnail = course.thumbnail_url;

    const payload: Record<string, unknown> = {
      title,
      description: courseDraft.description.trim() || null,
      category: courseDraft.category.trim() || null,
      status: courseDraft.status,
      completion_rule: courseDraft.completionRule,
      thumbnail_url: courseDraft.thumbnailUrl || null,
    };
    if (role === 'admin') {
      payload.trainer_id = courseDraft.trainerId || null;
    }

    const { data, error: updateError } = await supabase
      .from('courses')
      .update(payload)
      .eq('id', courseId)
      .select(COURSE_COLUMNS)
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
        category: row.category ?? '',
        status: row.status,
        completionRule: row.completion_rule,
        thumbnailUrl: row.thumbnail_url,
      });
      setNotice('Course details saved.');

      if (
        previousThumbnail &&
        previousThumbnail !== row.thumbnail_url &&
        isStoragePath(previousThumbnail)
      ) {
        // Duplicated courses share the thumbnail until one is replaced.
        const { count } = await supabase
          .from('courses')
          .select('id', { count: 'exact', head: true })
          .eq('thumbnail_url', previousThumbnail);
        if ((count ?? 0) === 0) {
          await removeCourseFile(previousThumbnail, 'thumbnail');
        }
      }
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

  function changeDueMode(module: ModuleRow, mode: DueMode) {
    if (mode === 'none') {
      updateModule(module.id, { due_date: null, due_days: null });
    } else if (mode === 'relative') {
      updateModule(module.id, {
        due_date: null,
        due_days: module.due_days ?? 7,
      });
    } else {
      const fallback = new Date();
      fallback.setDate(fallback.getDate() + 7);
      updateModule(module.id, {
        due_days: null,
        due_date: module.due_date || toInputDateTime(fallback.toISOString()),
      });
    }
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

    if (module.video_url && !isStoragePath(module.video_url)) {
      const linkError = validateVideoLink(module.video_url);
      if (linkError) {
        setError(linkError);
        return;
      }
    }

    if (
      module.duration_minutes != null &&
      (!Number.isFinite(module.duration_minutes) ||
        module.duration_minutes < 1 ||
        module.duration_minutes > 10000)
    ) {
      setError('Estimated duration must be between 1 and 10000 minutes.');
      return;
    }

    if (
      module.due_days != null &&
      (!Number.isFinite(module.due_days) ||
        module.due_days < 1 ||
        module.due_days > 3650)
    ) {
      setError('Relative due days must be between 1 and 3650.');
      return;
    }

    if (
      !Number.isFinite(module.passing_score) ||
      module.passing_score < 1 ||
      module.passing_score > 100
    ) {
      setError('Passing score must be between 1 and 100.');
      return;
    }

    beginAction();
    setSavingModuleId(module.id);
    const previousVideo = savedVideoRef.current.get(module.id) ?? null;

    const { data, error: updateError } = await supabase
      .from('modules')
      .update({
        title,
        video_url: module.video_url?.trim() || null,
        content: module.content && module.content.trim() ? module.content : null,
        due_date: parsedDue ? parsedDue.toISOString() : null,
        due_days: parsedDue ? null : module.due_days,
        duration_minutes: module.duration_minutes,
        prerequisite_lock: module.prerequisite_lock,
        passing_score: module.passing_score,
      })
      .eq('id', module.id)
      .select(MODULE_COLUMNS)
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
      savedVideoRef.current.set(row.id, row.video_url);
      setDirtyModules((current) => {
        const next = new Set(current);
        next.delete(module.id);
        return next;
      });

      if (previousVideo && previousVideo !== row.video_url && isStoragePath(previousVideo)) {
        // Keep the file while another module (for example in a duplicated
        // course) still references it.
        const { count } = await supabase
          .from('modules')
          .select('id', { count: 'exact', head: true })
          .eq('video_url', previousVideo);
        if ((count ?? 0) === 0) {
          await removeCourseFile(previousVideo, 'video');
        }
      }

      // Keep the linked quiz's pass mark in step with the module setting.
      const quiz = quizByModule.get(module.id);
      if (quiz && quiz.passing_score !== row.passing_score) {
        const { data: quizData, error: quizError } = await supabase
          .from('quizzes')
          .update({ passing_score: row.passing_score })
          .eq('id', quiz.id)
          .select('id,module_id,title,quiz_type,passing_score,created_at')
          .maybeSingle();

        if (quizError) {
          setError(
            `Module saved, but its quiz pass mark could not be updated: ${quizError.message}`,
          );
        } else if (quizData) {
          const updatedQuiz = quizData as Quiz;
          setQuizzes((current) =>
            current.map((item) =>
              item.id === updatedQuiz.id ? updatedQuiz : item,
            ),
          );
        }
      }

      setNotice(`Saved “${row.title}”.`);
    }

    setSavingModuleId(null);
  }

  async function addModule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || addingModule) return;

    const title = newModule.title.trim();
    if (!title) return;

    const linkError = validateVideoLink(newModule.videoUrl);
    if (linkError) {
      setError(linkError);
      return;
    }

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
      .select(MODULE_COLUMNS)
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

  async function uploadModuleVideo(module: ModuleRow, file: File) {
    if (!canEdit || uploadingVideoId) return;
    beginAction();
    setUploadingVideoId(module.id);
    try {
      const path = await uploadCourseFile(courseId, 'videos', file, 'video');
      updateModule(module.id, { video_url: path });
      setNotice('Video uploaded. Save the module to apply it.');
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : 'The video could not be uploaded.',
      );
    } finally {
      setUploadingVideoId(null);
    }
  }

  function clearModuleVideo(module: ModuleRow) {
    if (!canEdit) return;
    // The stored file is cleaned up only after the module edit is saved.
    updateModule(module.id, { video_url: null });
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

  async function duplicateCourse() {
    if (!course || !canEdit || duplicating) return;

    beginAction();
    setDuplicating(true);

    const { data, error: rpcError } = await supabase.rpc('duplicate_course', {
      p_course_id: courseId,
    });

    if (rpcError) {
      setError(rpcError.message);
      setDuplicating(false);
      return;
    }

    if (!data) {
      setError('The course could not be duplicated.');
      setDuplicating(false);
      return;
    }

    navigate(`/${role}/courses/${data as string}`);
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
        description="Course details, curriculum and the enrolled roster."
        mobileDescription="Author this course"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/${role}/courses`}>
              <Button variant="secondary">All courses</Button>
            </Link>
            {course && canEdit && (
              <Button
                variant="secondary"
                leftIcon={<Icon name="copy" size={14} />}
                onClick={() => void duplicateCourse()}
                disabled={duplicating}
              >
                {duplicating ? 'Duplicating…' : 'Duplicate'}
              </Button>
            )}
          </div>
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

          {/* Tab Navigation for Admin */}
          {role === 'admin' && (
            <Card className="p-0">
              <Tabs
                value={activeTab}
                onChange={(value: string) => setActiveTab(value as 'details' | 'curriculum' | 'roster' | 'cohorts' | 'certificates' | 'scorm')}
                className="border-b border-line"
              >
                <Tabs.List className="p-1">
                  <Tabs.Trigger value="details">Details</Tabs.Trigger>
                  <Tabs.Trigger value="curriculum">Curriculum</Tabs.Trigger>
                  <Tabs.Trigger value="roster">Roster</Tabs.Trigger>
                  <Tabs.Trigger value="cohorts">Cohorts</Tabs.Trigger>
                  <Tabs.Trigger value="certificates">Certificates</Tabs.Trigger>
                  <Tabs.Trigger value="scorm">SCORM Import</Tabs.Trigger>
                </Tabs.List>
              </Tabs>
            </Card>
          )}

          {(!(role === 'admin') || activeTab === 'details') && (
            <Card padding="none" className="flex flex-col gap-4 p-5 lg:p-6">
              <PanelHeading
                title="Course details"
                description="Title, catalogue details, status, completion rule and owner."
                action={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={courseStatusTone(course.status)}>
                      {COURSE_STATUS_OPTIONS.find(
                        (option) => option.value === course.status,
                      )?.label ?? course.status}
                    </Badge>
                    <Badge tone={canEdit ? 'success' : 'neutral'}>
                      {canEdit ? 'Editable' : 'Read-only'}
                    </Badge>
                  </div>
                }
              />

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void saveCourse();
              }}
              className="mt-4 flex flex-col gap-4"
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

              <div className="grid gap-3 lg:grid-cols-2">
                <Input
                  label="Category / domain"
                  value={courseDraft.category}
                  onChange={(event) =>
                    setCourseDraft((current) => ({
                      ...current,
                      category: event.target.value,
                    }))
                  }
                  placeholder="Workplace communication"
                  disabled={!canEdit}
                />

                <label className="flex flex-col gap-2">
                  <span className="text-label-m text-ink">Course status</span>
                  <select
                    value={courseDraft.status}
                    onChange={(event) =>
                      setCourseDraft((current) => ({
                        ...current,
                        status: event.target.value as CourseStatus,
                      }))
                    }
                    disabled={!canEdit}
                    className="h-[46px] rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {COURSE_STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {statusOption && (
                    <span className="text-caption text-muted">
                      {statusOption.description}
                    </span>
                  )}
                </label>
              </div>

              <label className="flex flex-col gap-2">
                <span className="text-label-m text-ink">Completion rule</span>
                <select
                  value={courseDraft.completionRule}
                  onChange={(event) =>
                    setCourseDraft((current) => ({
                      ...current,
                      completionRule: event.target.value as CompletionRule,
                    }))
                  }
                  disabled={!canEdit}
                  className="h-[46px] rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {COMPLETION_RULE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {ruleOption && (
                  <span className="text-caption text-muted">
                    {ruleOption.description}
                  </span>
                )}
              </label>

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

              <CourseThumbnailField
                courseId={courseId}
                value={courseDraft.thumbnailUrl}
                onChange={(value) =>
                  setCourseDraft((current) => ({
                    ...current,
                    thumbnailUrl: value,
                  }))
                }
                disabled={!canEdit}
              />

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
          )}

          {(!(role === 'admin') || activeTab === 'curriculum') && (
            <Card padding="none" className="flex flex-col gap-4 p-5 lg:p-6">
              <PanelHeading
                title="Curriculum"
              description="Modules, video, reading content, materials, schedule and pass marks, in learner order."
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
                    label="Video link (optional)"
                    value={newModule.videoUrl}
                    onChange={(event) =>
                      setNewModule((current) => ({
                        ...current,
                        videoUrl: event.target.value,
                      }))
                    }
                    placeholder="YouTube, Vimeo or Loom link"
                  />
                </div>
                <p className="text-caption text-muted">
                  Add the module first, then upload media, write the reading
                  content, attach materials and set its schedule below.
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
                  const mode = dueMode(module);
                  const duration = formatDuration(module.duration_minutes);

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
                              {dueSummary(module)}
                              {isOverdue(module.due_date) && ' · overdue'}
                              {duration ? ` · ${duration}` : ''}
                              {quiz ? ` · ${quiz.title}` : ' · no quiz linked'}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {quiz && <Badge tone="brand">Quiz</Badge>}
                          {module.prerequisite_lock && (
                            <Badge tone="neutral">
                              <Icon name="lock" size={10} className="mr-1" />
                              Sequential
                            </Badge>
                          )}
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
                        <div className="flex flex-col gap-2">
                          <Input
                            label="Video link"
                            value={
                              isStoragePath(module.video_url)
                                ? ''
                                : module.video_url ?? ''
                            }
                            onChange={(event) =>
                              updateModule(module.id, {
                                video_url: event.target.value,
                              })
                            }
                            placeholder="https://www.youtube.com/watch?v=…"
                            disabled={!canEdit}
                            helperText="YouTube, Vimeo or Loom link, or upload a file below."
                          />
                          {canEdit && (
                            <div className="flex flex-wrap items-center gap-2">
                              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-label-s text-ink hover:bg-subtle">
                                <Icon name="upload" size={13} />
                                {uploadingVideoId === module.id
                                  ? 'Uploading…'
                                  : 'Upload video'}
                                <input
                                  type="file"
                                  accept="video/mp4,video/webm,video/quicktime"
                                  className="sr-only"
                                  disabled={uploadingVideoId !== null}
                                  onChange={(event) => {
                                    const file = event.target.files?.[0];
                                    event.target.value = '';
                                    if (file) void uploadModuleVideo(module, file);
                                  }}
                                />
                              </label>
                              {isStoragePath(module.video_url) && (
                                <>
                                  <Badge tone="brand">Hosted file</Badge>
                                  <button
                                    type="button"
                                    onClick={() => void clearModuleVideo(module)}
                                    className="text-caption text-danger hover:underline"
                                  >
                                    Remove upload
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <Input
                          label="Duration (minutes)"
                          type="number"
                          min={1}
                          max={10000}
                          value={
                            module.duration_minutes == null
                              ? ''
                              : module.duration_minutes
                          }
                          onChange={(event) =>
                            updateModule(module.id, {
                              duration_minutes:
                                event.target.value === ''
                                  ? null
                                  : Number(event.target.value),
                            })
                          }
                          placeholder="30"
                          disabled={!canEdit}
                        />
                        <Input
                          label="Passing score (%)"
                          type="number"
                          min={1}
                          max={100}
                          value={module.passing_score}
                          onChange={(event) =>
                            updateModule(module.id, {
                              passing_score: Number(event.target.value),
                            })
                          }
                          disabled={!canEdit}
                        />
                        <label className="flex flex-col gap-2">
                          <span className="text-label-m text-ink">Due date</span>
                          <select
                            value={mode}
                            onChange={(event) =>
                              changeDueMode(
                                module,
                                event.target.value as DueMode,
                              )
                            }
                            disabled={!canEdit}
                            className="h-[46px] rounded-md border border-line bg-surface px-3 text-body-s text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            <option value="none">No due date</option>
                            <option value="relative">Days after enrolment</option>
                            <option value="fixed">Fixed date</option>
                          </select>
                        </label>
                        {mode === 'fixed' ? (
                          <Input
                            label="Fixed due date"
                            type="datetime-local"
                            value={module.due_date ?? ''}
                            onChange={(event) =>
                              updateModule(module.id, {
                                due_date: event.target.value || null,
                              })
                            }
                            disabled={!canEdit}
                          />
                        ) : mode === 'relative' ? (
                          <Input
                            label="Due after (days)"
                            type="number"
                            min={1}
                            max={3650}
                            value={module.due_days ?? ''}
                            onChange={(event) =>
                              updateModule(module.id, {
                                due_days:
                                  event.target.value === ''
                                    ? null
                                    : Number(event.target.value),
                              })
                            }
                            disabled={!canEdit}
                          />
                        ) : (
                          <div className="flex flex-col gap-2">
                            <span className="text-label-m text-ink">Schedule</span>
                            <div className="flex h-[46px] items-center rounded-md border border-line bg-subtle px-3.5 text-body-s text-muted">
                              No deadline
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-subtle px-3.5 py-3">
                        <label className="flex items-center gap-2.5 text-body-s text-ink">
                          <input
                            type="checkbox"
                            checked={module.prerequisite_lock}
                            onChange={(event) =>
                              updateModule(module.id, {
                                prerequisite_lock: event.target.checked,
                              })
                            }
                            disabled={!canEdit}
                            className="size-4 accent-accent"
                          />
                          Lock until earlier modules are passed
                        </label>
                        <div className="flex items-center gap-2 text-caption text-muted">
                          <Icon name="file" size={13} />
                          <span className="truncate">
                            {quiz ? quiz.title : 'No quiz on this module'}
                          </span>
                          {quiz && role === 'trainer' && (
                            <Link
                              to="/trainer/assessments"
                              className="text-accent hover:underline"
                            >
                              Manage quiz
                            </Link>
                          )}
                        </div>
                      </div>

                      {!quiz && module.prerequisite_lock && (
                        <p className="flex items-start gap-1.5 text-caption text-warning">
                          <Icon name="alert" size={12} className="mt-0.5 shrink-0" />
                          This module has no quiz, so it can never be marked
                          passed. Later modules set to lock until earlier modules
                          pass will stay locked — add a quiz or turn the lock off.
                        </p>
                      )}

                      <MarkdownEditor
                        value={module.content ?? ''}
                        onChange={(value) =>
                          updateModule(module.id, { content: value })
                        }
                        disabled={!canEdit}
                        minRows={12}
                      />

                      <ModuleAttachments
                        moduleId={module.id}
                        courseId={courseId}
                        canEdit={canEdit}
                      />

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
          )}

          {(!(role === 'admin') || activeTab === 'roster') && (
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
          )}

          {role === 'admin' && activeTab === 'cohorts' && (
            <Card padding="none" className="p-5 lg:p-6">
              <PanelHeading
                title="Cohorts"
                description="Create and manage cohorts — groups of trainees that take the course on a shared schedule."
              />
              <CohortManager courseId={courseId} />
            </Card>
          )}

          {role === 'admin' && activeTab === 'certificates' && (
            <Card padding="none" className="p-5 lg:p-6">
              <PanelHeading
                title="Certificates"
                description="View and issue certificates for trainees who complete this course."
              />
              <CertificateManager courseId={courseId} />
            </Card>
          )}

          {role === 'admin' && activeTab === 'scorm' && (
            <Card padding="none" className="p-5 lg:p-6">
              <PanelHeading
                title="SCORM Import"
                description="Upload a SCORM 1.2 or 2004 package to automatically create modules and quizzes."
              />
              <ScormImporter courseId={courseId} />
            </Card>
          )}

          {role === 'admin' && activeTab === 'details' && (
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
