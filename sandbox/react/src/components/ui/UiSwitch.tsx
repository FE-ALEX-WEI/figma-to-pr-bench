export type UiSwitchSize = 'sm' | 'md';

export interface UiSwitchProps {
  size?: UiSwitchSize;
  checked?: boolean;
  disabled?: boolean;
  label?: string;
  onChange?: (checked: boolean) => void;
  className?: string;
}

export function UiSwitch({
  size = 'md',
  checked = false,
  disabled = false,
  label,
  onChange,
  className = '',
}: UiSwitchProps) {
  const trackSize = size === 'sm' ? 'h-5 w-9' : 'h-6 w-11';
  const thumbSize = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  const thumbShift = size === 'sm' ? (checked ? 'translate-x-4' : 'translate-x-0.5') : checked ? 'translate-x-5' : 'translate-x-0.5';

  return (
    <div
      data-ui-component="UiSwitch"
      data-size={size}
      data-checked={String(checked)}
      className={['inline-flex items-center gap-2', className].filter(Boolean).join(' ')}
    >
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={[
          'relative inline-flex shrink-0 items-center rounded-full border border-transparent transition-colors',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus',
          'disabled:cursor-not-allowed disabled:opacity-50',
          trackSize,
          checked ? 'bg-primary' : 'bg-border-strong',
        ].join(' ')}
      >
        <span
          className={[
            'pointer-events-none inline-block rounded-full bg-surface shadow-sm transition-transform',
            thumbSize,
            thumbShift,
          ].join(' ')}
        />
      </button>
      {label ? <span className="text-sm text-fg-primary">{label}</span> : null}
    </div>
  );
}
