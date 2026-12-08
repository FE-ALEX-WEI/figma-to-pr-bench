<script setup lang="ts">
import { computed } from 'vue';
import { UiAvatar, UiBadge, UiButton, UiCard, UiSelect } from '@/components/ui';

const props = defineProps<{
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
}>();

const ROLE_OPTIONS = [
  { label: '管理员', value: 'admin' },
  { label: '编辑者', value: 'editor' },
  { label: '只读访客', value: 'viewer' },
];

const members = computed(() => props.data.members ?? []);
</script>

<template>
  <div class="mx-auto w-full max-w-3xl">
    <UiCard padding="lg" class="space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0 flex-1 space-y-1">
          <h1 class="text-lg font-semibold text-fg-primary break-words">
            {{ data.workspaceName || '工作区成员' }}
          </h1>
          <p class="text-xs text-fg-muted">管理团队角色权限与邀请状态。</p>
        </div>
        <UiButton variant="primary" size="sm">邀请成员</UiButton>
      </div>

      <div v-if="members.length === 0" class="rounded-md bg-surface-muted p-6 text-center text-sm text-fg-muted">
        暂无团队成员，请点击右上角发起邀请。
      </div>

      <div v-else class="divide-y divide-border-default">
        <div
          v-for="member in members"
          :key="member.email"
          class="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="flex min-w-0 flex-1 items-center gap-3">
            <UiAvatar :initials="member.initials" size="md" />
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-medium text-fg-primary break-words">{{ member.name }}</span>
                <UiBadge v-if="member.owner" variant="primary">{{ member.status }}</UiBadge>
                <UiBadge v-else variant="neutral">{{ member.status }}</UiBadge>
              </div>
              <p class="truncate text-xs text-fg-muted">{{ member.email }}</p>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-2">
            <div class="w-32">
              <UiSelect size="sm" :value="member.role" :options="ROLE_OPTIONS" :disabled="member.owner" />
            </div>
            <UiButton variant="ghost" size="sm" :disabled="member.owner">移除</UiButton>
          </div>
        </div>
      </div>
    </UiCard>
  </div>
</template>
