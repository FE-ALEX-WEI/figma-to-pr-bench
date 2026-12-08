<script setup lang="ts">
import { UiButton, UiCard, UiInput, UiSwitch, UiTextarea } from '@/components/ui';

defineProps<{
  data: {
    orgName?: string;
    orgId?: string;
    billingEmail?: string;
    emailError?: string;
    invoiceNote?: string;
    autoRenew?: boolean;
  };
}>();
</script>

<template>
  <div class="mx-auto w-full max-w-2xl">
    <UiCard padding="lg" class="space-y-5">
      <div class="space-y-1">
        <h1 class="text-lg font-semibold text-fg-primary">企业账户与账单设置</h1>
        <p class="text-xs text-fg-muted">配置组织基本信息、结算通知邮箱及自动续费策略。</p>
      </div>

      <div class="space-y-4">
        <div class="space-y-1.5">
          <label class="block text-sm font-medium text-fg-primary">组织名称</label>
          <UiInput
            size="md"
            :invalid="false"
            :value="data.orgName ?? ''"
            placeholder="请输入组织名称"
            readonly
          />
        </div>

        <div class="space-y-1.5">
          <label class="block text-sm font-medium text-fg-primary">组织编号（只读）</label>
          <UiInput
            size="md"
            :invalid="false"
            :value="data.orgId ?? ''"
            disabled
            readonly
          />
        </div>

        <div class="space-y-1.5">
          <label class="block text-sm font-medium text-fg-primary">企业结算邮箱</label>
          <UiInput
            size="md"
            :invalid="true"
            :value="data.billingEmail ?? ''"
            placeholder="finance@company.com"
            readonly
          />
          <p v-if="data.emailError" class="text-xs text-destructive break-words">{{ data.emailError }}</p>
        </div>

        <div class="space-y-1.5">
          <label class="block text-sm font-medium text-fg-primary">开票备注</label>
          <UiTextarea
            :rows="3"
            :invalid="false"
            :value="data.invoiceNote ?? ''"
            placeholder="选填开票说明"
            readonly
          />
        </div>

        <div class="flex items-center justify-between gap-4 rounded-md bg-surface-muted p-3">
          <div class="min-w-0 space-y-0.5">
            <p class="text-sm font-medium text-fg-primary">到期自动续费</p>
            <p class="text-xs text-fg-muted">避免 CI 配额在月底突然中断。</p>
          </div>
          <UiSwitch :checked="Boolean(data.autoRenew)" size="md" />
        </div>
      </div>

      <div class="flex flex-wrap justify-end gap-3 pt-1">
        <UiButton variant="secondary" size="md">重置修改</UiButton>
        <UiButton variant="primary" size="md">保存配置</UiButton>
      </div>
    </UiCard>
  </div>
</template>
