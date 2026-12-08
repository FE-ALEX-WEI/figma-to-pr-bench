export type UiAvatarSize = 'sm' | 'md' | 'lg';

export interface UiAvatarProps {
  size?: UiAvatarSize;
  initials: string;
  src?: string;
  alt?: string;
  className?: string;
}

const SIZE_CLASSES: Record<UiAvatarSize, string> = {
  sm: 'h-7 w-7 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-11 w-11 text-base',
};

export function UiAvatar({
  size = 'md',
  initials,
  src,
  alt = '',
  className = '',
}: UiAvatarProps) {
  const classes = [
    'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full',
    'bg-surface-muted text-fg-primary border border-border-default font-medium select-none',
    SIZE_CLASSES[size],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span data-ui-component="UiAvatar" data-size={size} className={classes}>
      {src ? (
        <img src={src} alt={alt || initials} className="h-full w-full object-cover" />
      ) : (
        <span>{initials}</span>
      )}
    </span>
  );
}
