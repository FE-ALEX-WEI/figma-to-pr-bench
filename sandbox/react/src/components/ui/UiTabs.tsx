export type UiTabsVariant = 'underline' | 'pill';

export interface UiTabItem {
  id: string;
  label: string;
  count?: number;
}

export interface UiTabsProps {
  variant?: UiTabsVariant;
  items: UiTabItem[];
  activeId: string;
  onSelect?: (id: string) => void;
  className?: string;
}

export function UiTabs({
  variant = 'underline',
  items,
  activeId,
  onSelect,
  className = '',
}: UiTabsProps) {
  const containerClass =
    variant === 'pill'
      ? 'inline-flex flex-wrap items-center gap-1 rounded-lg bg-surface-muted p-1 border border-border-default'
      : 'flex flex-wrap items-center gap-4 border-b border-border-default';

  return (
    <div
      role="tablist"
      data-ui-component="UiTabs"
      data-variant={variant}
      className={[containerClass, className].filter(Boolean).join(' ')}
    >
      {items.map((item) => {
        const active = item.id === activeId;
        const tabClass =
          variant === 'pill'
            ? active
              ? 'rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-fg-inverse shadow-sm'
              : 'rounded-md px-3 py-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary'
            : active
              ? 'border-b-2 border-border-focus pb-2.5 text-sm font-semibold text-fg-primary'
              : 'border-b-2 border-transparent pb-2.5 text-sm font-medium text-fg-muted hover:text-fg-primary';

        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect?.(item.id)}
            className={['inline-flex items-center gap-1.5 whitespace-nowrap transition-colors', tabClass].join(' ')}
          >
            <span>{item.label}</span>
            {item.count !== undefined ? (
              <span className="rounded-full bg-surface-muted px-1.5 py-0.5 text-xs text-fg-secondary">
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
