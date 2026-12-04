import { roles } from '../lib/navigation';
import type { Role } from '../lib/navigation';
import { Icon } from '../components/ui';

export type PagePlaceholderProps = {
  role: Role;
  title: string;
};

/**
 * Temporary stand-in for the role screens. The shell, navigation and header
 * are final; page content is implemented in Phase 6.
 */
export function PagePlaceholder({ role, title }: PagePlaceholderProps) {
  return (
    <section className="flex min-h-[420px] items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface px-6 py-10">
      <div className="flex max-w-md flex-col items-center text-center">
        <span className="flex size-12 items-center justify-center rounded-md bg-brand-soft text-brand">
          <Icon name="book" size={22} />
        </span>
        <p className="mt-4 text-eyebrow text-accent uppercase">Phase 4 scaffold</p>
        <h2 className="mt-1 text-h2 text-ink">{title}</h2>
        <p className="mt-2 text-body-s text-muted">
          The {roles[role].workspace.toLowerCase()} shell and navigation are in
          place. This screen’s content will be built from the Figma design in
          Phase 6.
        </p>
      </div>
    </section>
  );
}
