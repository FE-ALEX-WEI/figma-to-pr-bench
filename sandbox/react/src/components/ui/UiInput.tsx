import type { InputHTMLAttributes } from 'react';

export type UiInputSize = 'sm' | 'md' | 'lg';

export interface UiInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  size?: UiInputSize;
  invalid?: boolean;
}

const SIZE_CLASSES: Record<UiInputSize, string> = {
  sm: 'h-8 px-2.5 text-xs',
  md: 'h-9 px-3 text-sm',
  lg: 'h-10 px-3.5 text-base',
};

export function UiInput({
  size = 'md',
  invalid = false,
  type = 'text',
  className = '',
  ...rest
}: UiInputProps) {
  const borderClass = invalid
    ? 'border-border-destructive focus-visible:outline-border-destructive'
    : 'border-border-default focus-visible:outline-border-focus';

  const classes = [
    'w-full rounded-md border bg-surface text-fg-primary placeholder:text-fg-muted',
    'focus-visible:outline-2 focus-visible:outline-offset-0 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60',
    SIZE_CLASSES[size],
    borderClass,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <input
      type={type}
      aria-invalid={invalid || undefined}
      data-ui-component="UiInput"
      data-size={size}
      data-invalid={String(invalid)}
      className={classes}
      {...rest}
    />
  );
}
