import { Fragment, type ReactNode, useEffect, useRef, useState, type ReactElement, cloneElement } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cx } from '../../lib/cx';

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector = [
    'a[href]', 'button:not([disabled])', 'input:not([disabled])',
    'select:not([disabled])', 'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
  ].join(', ');
  return Array.from(container.querySelectorAll<HTMLElement>(selector))
    .filter(el => el.offsetParent !== null && !el.hasAttribute('disabled'));
}

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
};

const sizes = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export function Modal({
  open,
  onClose,
  title,
  children,
  size = 'md',
}: ModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousActiveElement.current = document.activeElement as HTMLElement;
    document.body.style.overflow = 'hidden';

    // Focus the first focusable element
    setTimeout(() => {
      contentRef.current?.focus();
    }, 0);

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
        return;
      }

      // Tab trapping
      if (e.key === 'Tab' && contentRef.current) {
        const focusable = getFocusableElements(contentRef.current);
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
      previousActiveElement.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <Fragment>
      <div
        ref={overlayRef}
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={contentRef}
        tabIndex={-1}
        className={cx(
          'fixed inset-0 z-50 flex items-center justify-center p-4',
          'animate-in fade-in zoom-in-95 duration-150',
        )}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div
          className={cx(
            'w-full bg-surface rounded-xl shadow-xl overflow-hidden',
            sizes[size],
          )}
        >
          <div className="flex items-center justify-between border-b border-line px-6 py-4">
            <h2 id="modal-title" className="text-h4">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-muted hover:text-ink hover:bg-subtle transition-colors"
              aria-label="Close"
            >
              <X size={20} />
            </button>
          </div>
          <div className="p-6 max-h-[calc(100vh-200px)] overflow-y-auto">
            {children}
          </div>
        </div>
      </div>
    </Fragment>,
    document.body,
  );
}

type ModalTriggerProps = {
  children: ReactNode;
  modal: ReactNode | ((props: { open: boolean; onOpen: () => void; onClose: () => void }) => ReactNode);
};

export function ModalTrigger({ children, modal }: ModalTriggerProps) {
  const [open, setOpen] = useState(false);

  const modalProps = { open, onOpen: () => setOpen(true), onClose: () => setOpen(false) };

  const renderModal = () => {
    if (typeof modal === 'function') {
      return modal(modalProps);
    }
    if (typeof modal === 'object' && modal !== null && 'type' in modal) {
      const modalElement = modal as ReactElement<any>;
      return cloneElement(modalElement, { open, onClose: () => setOpen(false) });
    }
    return null;
  };

  return (
    <>
      {children}
      {renderModal()}
    </>
  );
}