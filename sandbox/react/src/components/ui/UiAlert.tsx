import type { ReactNode } from 'react';

export type UiAlertVariant = 'info' | 'success' | 'warning' | 'destructive';

export interface UiAlertProps {
  variant?: UiAlertVariant;
  title?: string;
  children?: ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<UiAlertVariant, string> = {
  info: 'border-border-focus bg-surface-muted text-fg-primary',
  success: 'border-success bg-surface-muted text-fg-primary',
  warning: 'border-warning bg-surface-muted text-fg-primary',
  destructive: 'border-border-destructive bg-surface-muted text-fg-primary',
};

const DOT_CLASSES: Record<UiAlertVariant, string> = {
  info: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  destructive: 'bg-destructive',
};

export function UiAlert({
  variant = 'info',
  title,
  children,
  className = '',
}: UiAlertProps) {
  const classes = [
    'flex items-start gap-3 rounded-lg border p-4 text-sm',
    VARIANT_CLASSES[variant],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div role="alert" data-ui-component="UiAlert" data-variant={variant} className={classes}>
      <span className={['mt-1.5 h-2 w-2 shrink-0 rounded-full', DOT_CLASSES[variant]].join(' ')} />
      <div className="min-w-0 flex-1 space-y-1">
        {title ? <div className="font-semibold text-fg-primary">{title}</div> : null}
        {children ? <div className="text-fg-secondary">{children}</div> : null}
      </div>
    </div>
  );
}
