import { UiAvatar, UiBadge, UiButton, UiCard, UiSelect } from '@/components/ui';

export interface C03Props {
  data: {
    workspaceName?: string;
    members?: Array<{
      initials: string;
      name: string;
      email: string;
      role: string;
      status: string;
      owner: boolean;
    }>;
  };
}

const ROLE_OPTIONS = [
  { label: '管理员', value: 'admin' },
  { label: '编辑者', value: 'editor' },
  { label: '只读访客', value: 'viewer' },
];

export default function Submission({ data }: C03Props) {
  const members = data.members ?? [];

  return (
    <div className="mx-auto w-full max-w-3xl">
      <UiCard padding="lg" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="text-lg font-semibold text-fg-primary break-words">
              {data.workspaceName || '工作区成员'}
            </h1>
            <p className="text-xs text-fg-muted">管理团队角色权限与邀请状态。</p>
          </div>
          <UiButton variant="primary" size="sm">
            邀请成员
          </UiButton>
        </div>

        {members.length === 0 ? (
          <div className="rounded-md bg-surface-muted p-6 text-center text-sm text-fg-muted">
            暂无团队成员，请点击右上角发起邀请。
          </div>
        ) : (
          <div className="divide-y divide-border-default">
            {members.map((member) => (
              <div
                key={member.email}
                className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <UiAvatar initials={member.initials} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-fg-primary break-words">
                        {member.name}
                      </span>
                      {member.owner ? (
                        <UiBadge variant="primary">{member.status}</UiBadge>
                      ) : (
                        <UiBadge variant="neutral">{member.status}</UiBadge>
                      )}
                    </div>
                    <p className="truncate text-xs text-fg-muted">{member.email}</p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <div className="w-32">
                    <UiSelect size="sm" value={member.role} options={ROLE_OPTIONS} disabled={member.owner} />
                  </div>
                  <UiButton variant="ghost" size="sm" disabled={member.owner}>
                    移除
                  </UiButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </UiCard>
    </div>
  );
}
