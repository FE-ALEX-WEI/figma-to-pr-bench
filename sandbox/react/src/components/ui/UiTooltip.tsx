import type { ReactNode } from 'react';

export interface UiTooltipProps {
  content: string;
  open?: boolean;
  children?: ReactNode;
  className?: string;
}

export function UiTooltip({
  content,
  open = false,
  children,
  className = '',
}: UiTooltipProps) {
  return (
    <span
      data-ui-component="UiTooltip"
      data-open={String(open)}
      title={content}
      className={['relative inline-flex items-center', className].filter(Boolean).join(' ')}
    >
      {children}
      {open ? (
        <span
          role="tooltip"
          className="ml-2 inline-flex rounded-md border border-border-default bg-surface-muted px-2 py-1 text-xs text-fg-primary shadow-sm whitespace-nowrap"
        >
          {content}
        </span>
      ) : null}
    </span>
  );
}
