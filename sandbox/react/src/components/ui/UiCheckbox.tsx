export interface UiCheckboxProps {
  checked?: boolean;
  disabled?: boolean;
  label?: string;
  onChange?: (checked: boolean) => void;
  className?: string;
}

export function UiCheckbox({
  checked = false,
  disabled = false,
  label,
  onChange,
  className = '',
}: UiCheckboxProps) {
  return (
    <div
      data-ui-component="UiCheckbox"
      data-checked={String(checked)}
      className={['inline-flex items-center gap-2', className].filter(Boolean).join(' ')}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={[
          'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border transition-colors',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus',
          'disabled:cursor-not-allowed disabled:opacity-50',
          checked
            ? 'border-primary bg-primary text-fg-inverse'
            : 'border-border-strong bg-surface text-transparent',
        ].join(' ')}
      >
        <span className="text-xs leading-none font-bold">{checked ? '✓' : ''}</span>
      </button>
      {label ? <span className="text-sm text-fg-primary">{label}</span> : null}
    </div>
  );
}
