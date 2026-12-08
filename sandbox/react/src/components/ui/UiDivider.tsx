export type UiDividerOrientation = 'horizontal' | 'vertical';

export interface UiDividerProps {
  orientation?: UiDividerOrientation;
  className?: string;
}

export function UiDivider({
  orientation = 'horizontal',
  className = '',
}: UiDividerProps) {
  const dirClass =
    orientation === 'vertical'
      ? 'h-full w-px border-l border-border-default'
      : 'w-full h-px border-t border-border-default';

  return (
    <div
      role="separator"
      aria-orientation={orientation}
      data-ui-component="UiDivider"
      data-orientation={orientation}
      className={[dirClass, className].filter(Boolean).join(' ')}
    />
  );
}
