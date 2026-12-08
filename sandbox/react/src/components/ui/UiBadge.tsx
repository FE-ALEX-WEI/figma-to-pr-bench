import type { HTMLAttributes, ReactNode } from 'react';

export type UiBadgeVariant = 'neutral' | 'primary' | 'success' | 'warning' | 'destructive';

export interface UiBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: UiBadgeVariant;
  children?: ReactNode;
}

const VARIANT_CLASSES: Record<UiBadgeVariant, string> = {
  neutral: 'bg-surface-muted text-fg-secondary border border-border-default',
  primary: 'bg-primary text-fg-inverse',
  success: 'bg-success text-success-fg',
  warning: 'bg-warning text-warning-fg',
  destructive: 'bg-destructive text-destructive-fg',
};

export function UiBadge({
  variant = 'neutral',
  className = '',
  children,
  ...rest
}: UiBadgeProps) {
  const classes = [
    'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
    VARIANT_CLASSES[variant],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span data-ui-component="UiBadge" data-variant={variant} className={classes} {...rest}>
      {children}
    </span>
  );
}
