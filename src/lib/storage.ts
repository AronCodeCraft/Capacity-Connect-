import { supabase } from './supabase';

export const COURSE_ASSET_BUCKET = 'course-assets';
export const COURSE_THUMBNAIL_BUCKET = 'course-thumbnails';
export const SUBMISSION_BUCKET = 'submissions';
export const PROFILE_PHOTO_BUCKET = 'profile-photos';
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;

export type UploadKind = 'video' | 'thumbnail' | 'attachment' | 'scorm';

const VIDEO_EXTENSIONS = ['mp4', 'webm', 'mov'];
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];
const ATTACHMENT_EXTENSIONS = [
  'pdf',
  'ppt',
  'pptx',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'zip',
  'txt',
  'csv',
];

function extensionOf(name: string) {
  const match = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  return match ? match[1] : '';
}

// Only the providers the trainee player can actually embed. A direct video
// file is also accepted so authors can point at an external MP4/WebM/MOV.
const YOUTUBE_LINK = /^https?:\/\/(?:[a-z0-9-]+\.)?youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)[\w-]{11}/i;
const YOUTU_BE_LINK = /^https?:\/\/youtu\.be\/[\w-]{11}/i;
const VIMEO_LINK = /^https?:\/\/(?:[a-z0-9-]+\.)?vimeo\.com\/(?:video\/)?\d+/i;
const LOOM_LINK = /^https?:\/\/(?:[a-z0-9-]+\.)?loom\.com\/(?:embed\/|share\/)[a-zA-Z0-9]+/i;
const DIRECT_VIDEO_LINK = /^https?:\/\/\S+\.(?:mp4|webm|mov)(?:\?\S*)?$/i;

/**
 * Checks a pasted video link before it is stored. Returns an error message, or
 * null when the link is blank or playable by the trainee viewer.
 */
export function validateVideoLink(value: string | null | undefined): string | null {
  const link = value?.trim() ?? '';
  if (!link) return null;

  if (!/^https?:\/\//i.test(link)) {
    return 'Paste a full link starting with https://.';
  }

  if (
    !YOUTUBE_LINK.test(link) &&
    !YOUTU_BE_LINK.test(link) &&
    !VIMEO_LINK.test(link) &&
    !LOOM_LINK.test(link) &&
    !DIRECT_VIDEO_LINK.test(link)
  ) {
    return 'Use a YouTube, Vimeo or Loom link, or a direct MP4, WebM or MOV file.';
  }

  return null;
}

// Some browsers report an empty File.type (notably .mov and older Office
// formats). The bucket enforces an allow-list of MIME types, so fall back to
// the known type for the extension instead of sending octet-stream.
const MIME_BY_EXTENSION: Record<string, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip',
  txt: 'text/plain',
  csv: 'text/csv',
};

export function validateUpload(file: File, kind: UploadKind): string | null {
  if (file.size <= 0) return 'That file is empty.';

  const limit = kind === 'thumbnail' ? 5 * 1024 * 1024 : MAX_UPLOAD_BYTES;
  if (file.size > limit) {
    return kind === 'thumbnail'
      ? 'Thumbnails must be 5 MB or smaller.'
      : 'Files must be 50 MB or smaller. Use a hosted video link for larger videos.';
  }

  const extension = extensionOf(file.name);
  if (kind === 'video' && !VIDEO_EXTENSIONS.includes(extension)) {
    return 'Upload an MP4, WebM or MOV video, or paste a YouTube, Vimeo or Loom link.';
  }
  if (kind === 'thumbnail' && !IMAGE_EXTENSIONS.includes(extension)) {
    return 'Upload a PNG, JPG or WebP image.';
  }
  if (kind === 'attachment' && !ATTACHMENT_EXTENSIONS.includes(extension)) {
    return 'Attach a PDF, slide deck, document, spreadsheet, zip or text file.';
  }

  return null;
}

/**
 * True when a stored value is a path inside Supabase Storage rather than a
 * normal http(s) URL.
 */
export function isStoragePath(value: string | null | undefined) {
  if (!value) return false;
  return !/^(https?:|blob:|data:)/i.test(value);
}

/** Public URL for a course thumbnail stored in the public bucket. */
export function thumbnailUrl(value: string | null | undefined) {
  if (!value) return null;
  if (!isStoragePath(value)) return value;
  return supabase.storage
    .from(COURSE_THUMBNAIL_BUCKET)
    .getPublicUrl(value).data.publicUrl;
}

/** Short-lived signed URL for a private video or attachment. */
export async function signedAssetUrl(
  value: string | null | undefined,
  expiresInSeconds = 3600,
): Promise<string | null> {
  if (!value) return null;
  if (!isStoragePath(value)) return value;
  const { data, error } = await supabase.storage
    .from(COURSE_ASSET_BUCKET)
    .createSignedUrl(value, expiresInSeconds);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

function safeFileName(name: string) {
  return (
    name
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(-120) || 'file'
  );
}

/**
 * Uploads a file under courses/<courseId>/<folder>/ and returns the storage
 * path that is saved on the course, module or attachment row.
 */
export async function uploadCourseFile(
  courseId: string,
  folder: 'videos' | 'attachments' | 'thumbnails' | 'scorm',
  file: File,
  kind: UploadKind,
) {
  const message = validateUpload(file, kind);
  if (message) throw new Error(message);

  const bucket =
    kind === 'thumbnail' ? COURSE_THUMBNAIL_BUCKET : COURSE_ASSET_BUCKET;
  const path = `courses/${courseId}/${folder}/${Date.now()}-${safeFileName(file.name)}`;

  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType:
      file.type || MIME_BY_EXTENSION[extensionOf(file.name)] || undefined,
  });

  if (error) throw new Error(error.message);
  return path;
}

export async function removeCourseFile(
  value: string | null | undefined,
  kind: UploadKind,
) {
  if (!value || !isStoragePath(value)) return;
  const bucket =
    kind === 'thumbnail' ? COURSE_THUMBNAIL_BUCKET : COURSE_ASSET_BUCKET;
  await supabase.storage.from(bucket).remove([value]);
}

/**
 * Submission paths must match the `submissions` bucket policies:
 * courses/<courseId>/assignments/<assignmentId>/<userId>/<file>.
 */
export function submissionFilePath(
  courseId: string,
  assignmentId: string,
  userId: string,
  file: File,
) {
  return `courses/${courseId}/assignments/${assignmentId}/${userId}/${Date.now()}-${safeFileName(file.name)}`;
}

export async function uploadSubmissionFile(
  courseId: string,
  assignmentId: string,
  userId: string,
  file: File,
) {
  const message = validateUpload(file, 'attachment');
  if (message) throw new Error(message);

  const path = submissionFilePath(courseId, assignmentId, userId, file);
  const { error } = await supabase.storage.from(SUBMISSION_BUCKET).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType:
      file.type || MIME_BY_EXTENSION[extensionOf(file.name)] || undefined,
  });

  if (error) throw new Error(error.message);
  return path;
}

/** Short-lived signed URL for a private assignment submission file. */
export async function signedSubmissionUrl(
  path: string | null | undefined,
  expiresInSeconds = 3600,
): Promise<string | null> {
  if (!path || !isStoragePath(path)) return null;
  const { data, error } = await supabase.storage
    .from(SUBMISSION_BUCKET)
    .createSignedUrl(path, expiresInSeconds);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function removeSubmissionFile(path: string | null | undefined) {
  if (!path || !isStoragePath(path) || !path.startsWith('courses/')) return;
  await supabase.storage.from(SUBMISSION_BUCKET).remove([path]);
}

/**
 * Profile photo helpers
 * Path convention: <userId>/<timestamp>-<filename>
 */
export function profilePhotoPath(userId: string, file: File) {
  return `${userId}/${Date.now()}-${safeFileName(file.name)}`;
}

export async function uploadProfilePhoto(userId: string, file: File) {
  if (file.size <= 0) throw new Error('That file is empty.');
  if (file.size > PROFILE_PHOTO_MAX_BYTES) throw new Error('Profile photo must be 5 MB or smaller.');

  const extension = extensionOf(file.name);
  if (!['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(extension)) {
    throw new Error('Upload a PNG, JPG, WebP or GIF image.');
  }

  const path = profilePhotoPath(userId, file);
  const { error } = await supabase.storage.from(PROFILE_PHOTO_BUCKET).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type || MIME_BY_EXTENSION[extension] || undefined,
  });

  if (error) throw new Error(error.message);
  return path;
}

/** Public URL for a profile photo (bucket is public). */
export function profilePhotoUrl(path: string | null | undefined) {
  if (!path) return null;
  if (!isStoragePath(path)) return path;
  return supabase.storage.from(PROFILE_PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function removeProfilePhoto(path: string | null | undefined) {
  if (!path || !isStoragePath(path)) return;
  await supabase.storage.from(PROFILE_PHOTO_BUCKET).remove([path]);
}
