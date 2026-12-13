import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Badge, Button, Icon } from '../ui';
import { supabase } from '../../lib/supabase';
import {
  isStoragePath,
  removeCourseFile,
  signedAssetUrl,
  uploadCourseFile,
} from '../../lib/storage';
import { formatBytes } from '../../lib/course';

export type ModuleAttachment = {
  id: string;
  module_id: string;
  title: string;
  file_path: string | null;
  external_url: string | null;
  mime_type: string | null;
  size_bytes: number | string | null;
  position: number;
};

type ModuleAttachmentsProps = {
  moduleId: string;
  courseId: string;
  canEdit: boolean;
};

function sizeOf(row: ModuleAttachment) {
  const bytes = Number(row.size_bytes ?? 0);
  return Number.isFinite(bytes) && bytes > 0 ? formatBytes(bytes) : null;
}

/**
 * Downloadable files and reference links attached to a module. Files live in
 * the private course-assets bucket and are handed to the browser as
 * short-lived signed URLs; links are stored and opened directly.
 */
export function ModuleAttachments({
  moduleId,
  courseId,
  canEdit,
}: ModuleAttachmentsProps) {
  const [rows, setRows] = useState<ModuleAttachment[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [savingLink, setSavingLink] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkDraft, setLinkDraft] = useState({ title: '', url: '' });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      const { data, error: loadError } = await supabase
        .from('module_attachments')
        .select(
          'id,module_id,title,file_path,external_url,mime_type,size_bytes,position',
        )
        .eq('module_id', moduleId)
        .order('position', { ascending: true });

      if (cancelled) return;

      if (loadError) {
        // The table only exists once fix-phase4-authoring.sql has run.
        setError(loadError.message);
        setLoading(false);
        return;
      }

      const list = (data ?? []) as ModuleAttachment[];
      setRows(list);
      setLoading(false);

      const entries = await Promise.all(
        list
          .filter((row) => row.file_path)
          .map(async (row) => {
            const url = await signedAssetUrl(row.file_path);
            return [row.id, url] as const;
          }),
      );

      if (cancelled) return;
      setUrls(
        Object.fromEntries(
          entries.filter((entry): entry is readonly [string, string] =>
            Boolean(entry[1]),
          ),
        ),
      );
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [moduleId]);

  const nextPosition = useMemo(
    () => rows.reduce((max, row) => Math.max(max, row.position), 0) + 1,
    [rows],
  );

  async function registerFile(file: File) {
    if (!canEdit || uploading) return;
    setError(null);
    setNotice(null);
    setUploading(true);

    let path: string | null = null;
    try {
      path = await uploadCourseFile(courseId, 'attachments', file, 'attachment');

      const { data, error: insertError } = await supabase
        .from('module_attachments')
        .insert({
          module_id: moduleId,
          title: file.name,
          file_path: path,
          mime_type: file.type || null,
          size_bytes: file.size,
          position: nextPosition,
        })
        .select(
          'id,module_id,title,file_path,external_url,mime_type,size_bytes,position',
        )
        .maybeSingle();

      if (insertError) throw new Error(insertError.message);
      if (!data) throw new Error('You do not have permission to attach files.');

      const row = data as ModuleAttachment;
      setRows((current) =>
        [...current, row].sort((a, b) => a.position - b.position),
      );
      const url = await signedAssetUrl(row.file_path);
      if (url) setUrls((current) => ({ ...current, [row.id]: url }));
      setNotice(`Attached “${row.title}”.`);
    } catch (uploadError) {
      if (path) await removeCourseFile(path, 'attachment');
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : 'The file could not be attached.',
      );
    } finally {
      setUploading(false);
    }
  }

  async function addLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || savingLink) return;

    const title = linkDraft.title.trim();
    const rawUrl = linkDraft.url.trim();
    if (!title || !rawUrl) {
      setError('Give the link a title and a URL.');
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      setError('Enter a full link starting with https://');
      return;
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      setError('Only http and https links can be attached.');
      return;
    }

    setError(null);
    setNotice(null);
    setSavingLink(true);

    const { data, error: insertError } = await supabase
      .from('module_attachments')
      .insert({
        module_id: moduleId,
        title,
        external_url: parsed.toString(),
        position: nextPosition,
      })
      .select(
        'id,module_id,title,file_path,external_url,mime_type,size_bytes,position',
      )
      .maybeSingle();

    if (insertError) {
      setError(insertError.message);
    } else if (!data) {
      setError('You do not have permission to attach links.');
    } else {
      const row = data as ModuleAttachment;
      setRows((current) =>
        [...current, row].sort((a, b) => a.position - b.position),
      );
      setLinkDraft({ title: '', url: '' });
      setShowLinkForm(false);
      setNotice(`Attached “${row.title}”.`);
    }

    setSavingLink(false);
  }

  async function removeAttachment(row: ModuleAttachment) {
    if (!canEdit || removingId) return;
    if (!window.confirm(`Remove “${row.title}” from this module?`)) return;

    setError(null);
    setNotice(null);
    setRemovingId(row.id);

    const { data, error: deleteError } = await supabase
      .from('module_attachments')
      .delete()
      .eq('id', row.id)
      .select('id')
      .maybeSingle();

    if (deleteError) {
      setError(deleteError.message);
    } else if (!data) {
      setError('You do not have permission to remove this attachment.');
    } else {
      if (row.file_path) {
        // A duplicated course shares the same storage object. Only delete the
        // file once no attachment row still points at it.
        const { count } = await supabase
          .from('module_attachments')
          .select('id', { count: 'exact', head: true })
          .eq('file_path', row.file_path);
        if ((count ?? 0) === 0) {
          await removeCourseFile(row.file_path, 'attachment');
        }
      }
      setRows((current) => current.filter((item) => item.id !== row.id));
      setNotice(`Removed “${row.title}”.`);
    }

    setRemovingId(null);
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-line bg-subtle p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon name="file" size={14} className="text-muted" />
          <span className="text-label-s text-ink">Downloadable materials</span>
          <Badge tone="neutral">
            {rows.length} file{rows.length === 1 ? '' : 's'}
          </Badge>
        </div>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <label
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-label-s text-ink hover:bg-subtle ${
                uploading ? 'pointer-events-none opacity-50' : ''
              }`}
            >
              <Icon name="upload" size={13} />
              {uploading ? 'Uploading…' : 'Upload file'}
              <input
                type="file"
                className="sr-only"
                disabled={uploading}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void registerFile(file);
                }}
              />
            </label>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Icon name="link" size={13} />}
              onClick={() => setShowLinkForm((value) => !value)}
            >
              {showLinkForm ? 'Close link' : 'Add link'}
            </Button>
          </div>
        )}
      </div>

      <p className="text-caption text-muted">
        PDFs, slide decks, starter files and lab sheets. Up to 50 MB per file.
      </p>

      {error && <p className="text-caption text-danger">{error}</p>}
      {notice && <p className="text-caption text-success">{notice}</p>}

      {showLinkForm && canEdit && (
        <form
          onSubmit={addLink}
          className="grid gap-2 rounded-md border border-line bg-surface p-3 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-caption text-ink">Title</span>
            <input
              value={linkDraft.title}
              onChange={(event) =>
                setLinkDraft((current) => ({
                  ...current,
                  title: event.target.value,
                }))
              }
              placeholder="Starter worksheet"
              className="h-9 rounded-md border border-line bg-surface px-2.5 text-body-s text-ink outline-none focus:border-accent"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-caption text-ink">Link</span>
            <input
              value={linkDraft.url}
              onChange={(event) =>
                setLinkDraft((current) => ({
                  ...current,
                  url: event.target.value,
                }))
              }
              placeholder="https://…"
              className="h-9 rounded-md border border-line bg-surface px-2.5 text-body-s text-ink outline-none focus:border-accent"
            />
          </label>
          <Button
            type="submit"
            size="sm"
            disabled={savingLink || !linkDraft.title.trim() || !linkDraft.url.trim()}
          >
            {savingLink ? 'Saving…' : 'Attach link'}
          </Button>
        </form>
      )}

      {loading ? (
        <p className="text-caption text-muted">Loading materials…</p>
      ) : rows.length === 0 ? (
        <p className="text-caption text-muted">
          No materials attached to this module yet.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-md border border-line bg-surface">
          {rows.map((row) => {
            const url = row.file_path
              ? urls[row.id]
              : row.external_url ?? undefined;
            const meta = [
              row.file_path ? 'File' : 'Link',
              row.file_path ? sizeOf(row) : null,
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <li
                key={row.id}
                className="flex flex-wrap items-center gap-2.5 p-2.5"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-brand-soft text-brand">
                  <Icon
                    name={
                      row.file_path
                        ? isStoragePath(row.file_path)
                          ? 'file'
                          : 'link'
                        : 'link'
                    }
                    size={14}
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-label-s text-ink">{row.title}</p>
                  <p className="text-caption text-muted">{meta}</p>
                </div>
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-label-s text-ink hover:bg-subtle"
                  >
                    <Icon name="download" size={13} />
                    {row.file_path ? 'Download' : 'Open'}
                  </a>
                ) : (
                  <span className="text-caption text-muted">
                    Link unavailable
                  </span>
                )}
                {canEdit && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void removeAttachment(row)}
                    disabled={removingId !== null}
                    aria-label={`Remove ${row.title}`}
                  >
                    {removingId === row.id ? 'Removing…' : 'Remove'}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
