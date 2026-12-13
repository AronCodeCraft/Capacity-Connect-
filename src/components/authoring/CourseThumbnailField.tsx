import { useState } from 'react';
import { Icon } from '../ui';
import { thumbnailUrl, uploadCourseFile } from '../../lib/storage';

type CourseThumbnailFieldProps = {
  courseId: string;
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
};

/**
 * Course cover image. Uploads go to the public course-thumbnails bucket; a
 * direct image URL can also be pasted. The chosen value is only persisted when
 * the surrounding course form is saved.
 */
export function CourseThumbnailField({
  courseId,
  value,
  onChange,
  disabled = false,
}: CourseThumbnailFieldProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [urlDraft, setUrlDraft] = useState('');
  const preview = thumbnailUrl(value);

  async function handleFile(file: File) {
    if (disabled || uploading) return;
    setError(null);
    setUploading(true);
    try {
      const path = await uploadCourseFile(courseId, 'thumbnails', file, 'thumbnail');
      onChange(path);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : 'The image could not be uploaded.',
      );
    } finally {
      setUploading(false);
    }
  }

  function clear() {
    // The file is only removed after the course form is saved, so cancelling
    // an edit never breaks the thumbnail that is still live.
    onChange(null);
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-label-m text-ink">Course thumbnail</span>
      <div className="flex flex-col gap-3 rounded-md border border-line bg-subtle p-3 sm:flex-row sm:items-start">
        <div className="flex aspect-video w-full max-w-[220px] shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-surface">
          {preview ? (
            <img
              src={preview}
              alt="Course thumbnail preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <Icon name="image" size={26} className="text-muted" />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {!disabled && (
            <>
              <label className="inline-flex h-9 w-fit cursor-pointer items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-label-s text-ink hover:bg-subtle">
                <Icon name="upload" size={13} />
                {uploading ? 'Uploading…' : 'Upload image'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  disabled={uploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) void handleFile(file);
                  }}
                />
              </label>

              <div className="flex flex-col gap-1.5 sm:flex-row">
                <input
                  value={urlDraft}
                  onChange={(event) => setUrlDraft(event.target.value)}
                  placeholder="…or paste an image URL"
                  className="h-9 min-w-0 flex-1 rounded-md border border-line bg-surface px-2.5 text-body-s text-ink outline-none focus:border-accent"
                />
                <button
                  type="button"
                  disabled={!urlDraft.trim()}
                  onClick={() => {
                    const next = urlDraft.trim();
                    if (!/^https?:\/\//i.test(next)) {
                      setError('Image links must start with https://');
                      return;
                    }
                    setError(null);
                    onChange(next);
                    setUrlDraft('');
                  }}
                  className="h-9 shrink-0 rounded-md border border-line bg-surface px-3 text-label-s text-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Use link
                </button>
              </div>
            </>
          )}

          <p className="text-caption text-muted">
            PNG, JPG or WebP up to 5 MB. Shown on course cards.
          </p>
          {error && <p className="text-caption text-danger">{error}</p>}
          {value && !disabled && (
            <button
              type="button"
              onClick={clear}
              className="w-fit text-caption text-danger hover:underline"
            >
              Remove thumbnail
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
