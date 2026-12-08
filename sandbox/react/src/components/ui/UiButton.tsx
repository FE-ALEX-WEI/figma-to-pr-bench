import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type UiButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';
export type UiButtonSize = 'sm' | 'md' | 'lg';

export interface UiButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: UiButtonVariant;
  size?: UiButtonSize;
  children?: ReactNode;
}

const BASE_CLASSES =
  'inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap select-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus disabled:pointer-events-none disabled:opacity-50';

const VARIANT_CLASSES: Record<UiButtonVariant, string> = {
  primary: 'bg-primary text-fg-inverse hover:bg-primary-hover shadow-sm',
  secondary: 'bg-secondary text-fg-primary border border-border-default hover:bg-surface-muted',
  ghost: 'bg-transparent text-fg-primary hover:bg-surface-muted',
  destructive: 'bg-destructive text-destructive-fg shadow-sm',
};

const SIZE_CLASSES: Record<UiButtonSize, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-9 px-4 text-sm',
  lg: 'h-10 px-6 text-base',
};

export function UiButton({
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  children,
  ...rest
}: UiButtonProps) {
  const classes = [BASE_CLASSES, VARIANT_CLASSES[variant], SIZE_CLASSES[size], className]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type={type}
      data-ui-component="UiButton"
      data-variant={variant}
      data-size={size}
      className={classes}
      {...rest}
    >
      {children}
    </button>
  );
}
