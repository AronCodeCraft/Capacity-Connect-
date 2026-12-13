import { type ReactNode } from 'react';
import { cx } from '../../lib/cx';

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('w-full overflow-x-auto', className)}>{children}</div>;
}

export function Thead({ children, className }: { children: ReactNode; className?: string }) {
  return <thead className={cx('', className)}>{children}</thead>;
}

export function Tbody({ children, className }: { children: ReactNode; className?: string }) {
  return <tbody className={cx('', className)}>{children}</tbody>;
}

export function Tr({ children, className }: { children: ReactNode; className?: string }) {
  return <tr className={cx('', className)}>{children}</tr>;
}

export function Th({ children, className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement> & { className?: string }) {
  return <th className={cx('text-left p-3 text-label-m text-muted border-b border-line', className)} {...props} />;
}

export function Td({ children, className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement> & { className?: string }) {
  return <td className={cx('p-3 border-b border-line/50', className)} {...props} />;
}