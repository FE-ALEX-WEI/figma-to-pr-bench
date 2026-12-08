import type { TextareaHTMLAttributes } from 'react';

export interface UiTextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export function UiTextarea({
  invalid = false,
  rows = 3,
  className = '',
  ...rest
}: UiTextareaProps) {
  const borderClass = invalid
    ? 'border-border-destructive focus-visible:outline-border-destructive'
    : 'border-border-default focus-visible:outline-border-focus';

  const classes = [
    'w-full rounded-md border bg-surface px-3 py-2 text-sm text-fg-primary placeholder:text-fg-muted',
    'focus-visible:outline-2 focus-visible:outline-offset-0 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60',
    borderClass,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <textarea
      rows={rows}
      aria-invalid={invalid || undefined}
      data-ui-component="UiTextarea"
      data-invalid={String(invalid)}
      className={classes}
      {...rest}
    />
  );
}
