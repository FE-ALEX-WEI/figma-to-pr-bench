import type { SelectHTMLAttributes } from 'react';

export type UiSelectSize = 'sm' | 'md' | 'lg';

export interface UiSelectOption {
  label: string;
  value: string;
  disabled?: boolean;
}

export interface UiSelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  size?: UiSelectSize;
  options: UiSelectOption[];
}

const SIZE_CLASSES: Record<UiSelectSize, string> = {
  sm: 'h-8 px-2.5 text-xs',
  md: 'h-9 px-3 text-sm',
  lg: 'h-10 px-3.5 text-base',
};

export function UiSelect({
  size = 'md',
  options,
  className = '',
  ...rest
}: UiSelectProps) {
  const classes = [
    'w-full rounded-md border border-border-default bg-surface text-fg-primary',
    'focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-border-focus',
    'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60',
    SIZE_CLASSES[size],
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <select
      data-ui-component="UiSelect"
      data-size={size}
      className={classes}
      {...rest}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value} disabled={opt.disabled}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
