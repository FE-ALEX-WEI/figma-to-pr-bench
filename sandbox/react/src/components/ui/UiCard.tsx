import type { HTMLAttributes, ReactNode } from 'react';

export type UiCardPadding = 'sm' | 'md' | 'lg';

export interface UiCardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: UiCardPadding;
  elevated?: boolean;
  children?: ReactNode;
}

const PADDING_CLASSES: Record<UiCardPadding, string> = {
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export function UiCard({
  padding = 'md',
  elevated = false,
  className = '',
  children,
  ...rest
}: UiCardProps) {
  const classes = [
    'rounded-lg border border-border-default bg-surface text-fg-primary',
    PADDING_CLASSES[padding],
    elevated ? 'shadow-md' : 'shadow-sm',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      data-ui-component="UiCard"
      data-padding={padding}
      data-elevated={String(elevated)}
      className={classes}
      {...rest}
    >
      {children}
    </div>
  );
}
