import { UiBadge, UiButton, UiCard, UiInput, UiSelect, UiTable } from '@/components/ui';

export interface C04Props {
  data: {
    searchPlaceholder?: string;
    selectedStatus?: string;
    rows?: Array<{
      id: string;
      customer: string;
      amount: string;
      status: string;
      variant: 'success' | 'warning' | 'destructive' | 'neutral' | 'primary';
      updatedAt: string;
    }>;
  };
}

const STATUS_OPTIONS = [
  { label: '全部状态', value: 'all' },
  { label: '已完成', value: 'done' },
  { label: '处理中', value: 'pending' },
  { label: '已取消', value: 'cancelled' },
];

const COLUMNS = [
  { key: 'id', label: '订单编号' },
  { key: 'customer', label: '客户名称' },
  { key: 'amount', label: '结算金额', align: 'right' as const },
  { key: 'status', label: '状态' },
  { key: 'updatedAt', label: '更新时间' },
  { key: 'actions', label: '操作', align: 'right' as const },
];

export default function Submission({ data }: C04Props) {
  const rows = data.rows ?? [];

  return (
    <div className="mx-auto w-full max-w-5xl">
      <UiCard padding="lg" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1 sm:max-w-xs">
              <UiInput
                size="md"
                placeholder={data.searchPlaceholder || '搜索订单号或客户名称'}
              />
            </div>
            <div className="w-full sm:w-40">
              <UiSelect
                size="md"
                value={data.selectedStatus || 'all'}
                options={STATUS_OPTIONS}
              />
            </div>
          </div>
          <UiButton variant="primary" size="md">
            导出报表
          </UiButton>
        </div>

        <UiTable columns={COLUMNS} dense>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-8 text-center text-sm text-fg-muted">
                暂无匹配的订单记录。
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.id} className="bg-surface">
                <td className="px-3 py-2.5 font-mono text-xs text-fg-primary whitespace-nowrap">
                  {row.id}
                </td>
                <td className="px-3 py-2.5 text-sm font-medium text-fg-primary whitespace-nowrap">
                  {row.customer}
                </td>
                <td className="px-3 py-2.5 text-right font-mono text-sm text-fg-primary tabular-nums whitespace-nowrap">
                  {row.amount}
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <UiBadge variant={row.variant}>{row.status}</UiBadge>
                </td>
                <td className="px-3 py-2.5 text-xs text-fg-muted whitespace-nowrap">
                  {row.updatedAt}
                </td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                  <UiButton variant="ghost" size="sm">
                    编辑
                  </UiButton>
                </td>
              </tr>
            ))
          )}
        </UiTable>
      </UiCard>
    </div>
  );
}
