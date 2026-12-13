import { useMemo, useState } from 'react';
import { renderMarkdown } from '../../lib/markdown';

type MarkdownEditorProps = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  minRows?: number;
};

/**
 * Split-pane Markdown authoring field. The preview uses the same sanitising
 * renderer as the trainee module viewer, so authors see exactly what learners
 * will see. On narrow screens the panes stack and the preview is collapsed by
 * default to keep the form short.
 */
export function MarkdownEditor({
  value,
  onChange,
  disabled = false,
  placeholder = '# Heading\n\nWrite the module content here.',
  minRows = 14,
}: MarkdownEditorProps) {
  const [showPreview, setShowPreview] = useState(true);
  const html = useMemo(() => renderMarkdown(value), [value]);
  const words = useMemo(
    () => value.trim().split(/\s+/).filter(Boolean).length,
    [value],
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-label-m text-ink">Reading content</span>
          <span className="text-caption text-muted">
            {words} word{words === 1 ? '' : 's'} · Markdown
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowPreview((current) => !current)}
          className="inline-flex items-center gap-1 text-label-s text-accent hover:underline lg:hidden"
        >
          {showPreview ? 'Hide preview' : 'Show preview'}
        </button>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-caption text-muted">Write</span>
          <textarea
            value={value}
            onChange={(event) => onChange(event.target.value)}
            disabled={disabled}
            rows={minRows}
            placeholder={placeholder}
            spellCheck
            className="w-full resize-y rounded-md border border-line bg-surface px-3.5 py-3 font-mono text-body-s text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60"
          />
        </label>

        <div
          className={`flex flex-col gap-1.5 ${showPreview ? '' : 'hidden lg:flex'}`}
        >
          <span className="text-caption text-muted">Preview</span>
          <div className="min-h-[120px] overflow-auto rounded-md border border-line bg-subtle px-4 py-3">
            {value.trim() ? (
              <div
                className="prose prose-sm max-w-none text-ink"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            ) : (
              <p className="text-body-s text-muted">
                The formatted preview appears here as you type.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
