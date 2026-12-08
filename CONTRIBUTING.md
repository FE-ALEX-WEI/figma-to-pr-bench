# Contributing to Figma-to-PR Bench

感谢参与共建 `figma-to-pr-bench`。本仓库遵循**代码与用例双协议隔离**：
- 引擎、靶场与站点代码（`packages/`、`runners/`、`sandbox/`、`site/`、`tools/`）使用 **MIT**（见 [LICENSE-CODE](./LICENSE-CODE)）。
- 评测用例资产（`cases/`、`sandbox/shared/case-definitions.json`）使用 **CC BY 4.0**（见 [LICENSE-CASES](./LICENSE-CASES)）。

---

## 1. 修改 Design System Token（单一真源）

所有颜色、间距、圆角、字号、阴影及 15 个规范 UI 原语均定义于 `sandbox/shared/design-system.json`：

```bash
# 编辑 sandbox/shared/design-system.json 后重新生成双栈 CSS / AGENTS-DS.md / SHA-256 清单
pnpm gen:tokens

# 验证无手改漂移与 WCAG 2.1 AA 对比度
pnpm check:tokens
pnpm probe:color
```

请勿直接手改 `sandbox/shared/generated/*` 与 `sandbox/*/src/index.css` 中的自动生成片段，也不要修改 `integrity-manifest.json` 的手工哈希。

---

## 2. 新增或升级基准用例（Case）

1. 在 `sandbox/shared/case-definitions.json` 注册用例元数据（`id`、`category`、`expectedSpec`、`fixtures.default/overflow/empty`）。
2. 对等实现 React 与 Vue 3 黄金参考组件：
   - `sandbox/react/src/cases/<id>/Submission.tsx`
   - `sandbox/vue/src/cases/<id>/Submission.vue`
3. 导出或替换 Figma 快照后重建离线包并校验：

```bash
pnpm build:sandboxes
pnpm build:cases
pnpm validate:cases
```

若用例属于二次改编外部社区开源设计稿（如 v0.1 中的 `c04`/`c06`/`c09`/`c11`），必须在 `cases/<id>/ATTRIBUTION.md` 写明原作者、原始许可证与改编说明。

---

## 3. 使用真 Figma Desktop 导出替换基线快照

v0.1 冻结包默认标记 `snapshotSource: "synthetic-v0.1-baseline"`。如需导入真实 Figma 设计师文件（零 REST API 配额消耗）：

```bash
pnpm build:plugin
```

在 Figma Desktop 中加载 `tools/figma-exporter/manifest.json`：
- **Tab 1（导出 Case Bundle）**：选择目标 Frame（支持 Desktop / Mobile / Tablet 多帧），导出 `figma.json`、`references/*.png` 与本地视觉资源。
- **Tab 2（同步 Bench UI Kit 变量）**：把 `Bench Colors`（Light/Dark 模式）与 `Bench Scale` 一键写入 Figma Variables。

替换 `cases/<id>/` 文件后，务必重新运行 `pnpm validate:cases` 与 `pnpm bench:baselines` 确认 React/Vue 黄金参考仍满足 `mergeReady = true` 且 `|React - Vue| <= 2.0`。

---

## 4. 提交模型或工作流评测结果（PR Checklist）

```bash
# 1. 先用 --dry-run 检查压缩率与估算 Token 成本
pnpm bench:run --mode llm --provider openai --model gpt-4.1 --cases seed3 --dry-run

# 2. 实际跑通并导出榜单数据（需提前配置对应 API Key 环境变量）
pnpm bench:run --mode llm --provider openai --model gpt-4.1 --cases seed3 --rounds 3
pnpm bench:export-site
```

提交 PR 前请确认全套检查全部通过：

```bash
pnpm check:tokens
pnpm typecheck
pnpm test:grader
pnpm test:runners
pnpm validate:cases
pnpm build:sandboxes
pnpm build:plugin
pnpm build:site
```

注意：`results/` 默认被 `.gitignore` 忽略；仅经过实测并明确标注模型、Prompt 模式、轮次与实测成本的汇总结果方可导出至 `site/public/data/`。禁止提交任何未运行实测的估算或伪造分数。
