import type { ReactNode } from 'react';

export interface UiTableColumn {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
}

export interface UiTableProps {
  columns: UiTableColumn[];
  dense?: boolean;
  children?: ReactNode;
  className?: string;
}

export function UiTable({
  columns,
  dense = false,
  children,
  className = '',
}: UiTableProps) {
  const cellPad = dense ? 'px-3 py-2' : 'px-4 py-3';
  const alignClass = (align?: 'left' | 'center' | 'right') =>
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';

  return (
    <div
      data-ui-component="UiTable"
      data-dense={String(dense)}
      className={['w-full overflow-x-auto rounded-lg border border-border-default bg-surface', className]
        .filter(Boolean)
        .join(' ')}
    >
      <table className="w-full border-collapse text-sm text-fg-primary">
        <thead className="bg-surface-muted border-b border-border-default">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={[
                  cellPad,
                  alignClass(col.align),
                  'text-xs font-semibold text-fg-secondary whitespace-nowrap',
                ].join(' ')}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-default">{children}</tbody>
      </table>
    </div>
  );
}
