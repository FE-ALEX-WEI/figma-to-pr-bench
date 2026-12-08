# figma-to-pr-bench

> **Figma-to-PR Benchmark**：不止衡量“从零写一张像设计稿的单页 HTML”，而是评测 AI Coding Agent 能否在**既有前端仓库**中，按项目组件库、语义 Token 与稳定性要求，把 Figma 设计稿交付为**可直接合并的 PR（React 19 + Vue 3）**。

---

## 1. 核心定位与两张关键视图

传统 Design-to-Code 基准往往只看静态截图相似度，无法区分“可维护工程交付”与“作弊拼图”：
1. **不沿用既有规范**：绕开项目 UI 组件库和语义 Token，用裸 `<button>`/`<table>` 与硬编码 `#hex` 凑出静态外观，在 Dark Mode 下对比度崩溃；
2. **结构与响应式作弊**：为追求 Desktop 单张截图贴合，滥用 `position: absolute` + 固定 `px` 偏移，在 `390px` 移动端或极端长文本数据下直接溢出裁切。

`figma-to-pr-bench`（v0.1）通过交互式榜单网站 `site/` 收敛出两张直观对比视图：
- **二维能力象限图（X = `0.5·D2 + 0.5·D3` 视觉/结构还原度，Y = `0.55·D1 + 0.45·D4` 规范与 PR 稳定性）**：直接把“高像素、零合规”的 `Pixel-Cheat` 方案隔离在右下陷阱区；
- **React 19 vs Vue 3 双栈对称横评**：同一套 `design-system.json` 与同一组 15 道冻结 `CaseBundle`，精确衡量模型与评分器跨栈偏差（Gold Reference 双栈最大绝对偏差 **0.04 pts**，均差 **0.00 pts**）。

---

## 2. v0.1 实测基准结果（120 组实时无头 Chromium 评测）

> **数据声明（Data Provenance）**：下表 8 条（`4 组策略 × React 19 / Vue 3 × 15 用例 = 120 组实时评测`）均由本仓库 `@bench/grader` 在本机无头 Chromium 下实测导出至 [`site/public/data/leaderboard.json`](./site/public/data/leaderboard.json)，类型为 **`synthetic-baseline`**（用例基于 `snapshotSource: "synthetic-v0.1-baseline"` 冻结基准包）。**不包含任何虚构的外部商业大模型得分**；外部模型评测需由用户自行配置 API Key 后执行 `pnpm bench:run --mode llm`。

| Run | Stack | Type | Total | D1 规范 | D2 结构 | D3 像素 | D4 压测 | Merge-Ready |
|---|---|---|---|---|---|---|---|---|
| **Gold Reference (SSOT)** | React 19 | `synthetic-baseline` | **99.74** | 100.0 | 99.9 | 100.0 | 98.87 | **100% (15/15)** |
| **Gold Reference (SSOT)** | Vue 3 | `synthetic-baseline` | **99.74** | 100.0 | 99.9 | 100.0 | 98.86 | **100% (15/15)** |
| **Baseline: Naive One-Shot** | React 19 | `synthetic-baseline` | **51.90** | 52.49 | 42.24 | 17.41 | 100.0 | **0% (0/15)** |
| **Baseline: Naive One-Shot** | Vue 3 | `synthetic-baseline` | **51.90** | 52.49 | 42.24 | 17.41 | 100.0 | **0% (0/15)** |
| **Baseline: Pixel-Cheat (Absolute)** | Vue 3 | `synthetic-baseline` | **48.82** | 1.46 | 91.36 | 53.42 | 51.42 | **0% (0/15)** |
| **Baseline: Pixel-Cheat (Absolute)** | React 19 | `synthetic-baseline` | **48.38** | 0.00 | 91.36 | 53.42 | 51.42 | **0% (0/15)** |
| **Baseline: No Design System** | React 19 | `synthetic-baseline` | **33.33** | 25.00 | 31.10 | 0.00 | 82.50 | **0% (0/15)** |
| **Baseline: No Design System** | Vue 3 | `synthetic-baseline` | **33.33** | 25.00 | 31.10 | 0.00 | 82.50 | **0% (0/15)** |

**现象解构**：`Baseline: Pixel-Cheat (Absolute)` 拿到了 **91.36** 的 D2 DOM 结构几何高分与 **53.42** 的 D3 像素得分，但因违反组件/Token 规范（D1 = `0.00` / `1.46`）以及在 `390px` 移动端横向溢出/暗黑模式失效（D4 = `51.42`），`Merge-Ready = 0%`，印证了单独用视觉分数无法反映 PR 可合入质量。

---

## 3. 已完成仓库架构（v0.1）

```text
figma-to-pr-bench/
├── .github/workflows/       # ci.yml（全量校验与测试）与 pages.yml（静态榜单部署）
├── cases/c01..c15/          # 15 个离线冻结 CaseBundle（figma*.json + references/*.png + expected-spec.json + props.fixtures.json）
├── docker/                  # Playwright + Chromium + Inter / Noto Sans SC / JetBrains Mono 字体锁镜像定义与 verify-fonts.sh
├── packages/
│   └── grader/              # @bench/grader：Gate + D1/D2/D3/D4 评分引擎、反馈生成器与 12 项测试（含 M1–M6 对抗变异）
├── runners/                 # @bench/runners：只读 Figma 缓存代理、上下文压缩器、Prompt 构造器、LLM Provider、基线运行器与站点导出器
├── sandbox/
│   ├── shared/              # design-system.json 单一真源、case-definitions.json、tokens/AGENTS-DS.md/SHA-256 清单生成器
│   ├── react/               # React 19 + TypeScript + Tailwind v4 靶场（15 对等 UI 原语 + c01..c15 Gold 提交）
│   └── vue/                 # Vue 3 + TypeScript + Tailwind v4 靶场（与 React 完全对称的 15 UI 原语 + c01..c15 Gold 提交）
├── site/                    # Vite + React 19 + Tailwind v4 静态 Leaderboard 站点（象限图、双栈 Parity、滑块/热力图对比模态框、Case 目录）
├── tools/
│   ├── build-case-bundles.mjs / validate-cases.mjs  # 离线用例生成与一致性/无禁用词校验证工具
│   ├── figma-exporter/      # Figma Desktop 本地双页插件（导出 Case Bundle + 同步 Bench UI Kit Variables）
│   └── probes/              # 动工前 3 项技术探针（Figma 结构 / Tailwind v4 oklch 与 WCAG / 字体基线）
├── docs/
│   ├── grader-design.md     # 评分系统技术设计规范
│   ├── case-creation-guide.md  # 8+4+3 混合造稿与零配额导出指南
│   └── probe-results.md     # 动工前探针实测报告
├── CONTRIBUTING.md          # 新增 Token / Case / 真实 Figma 导出替换 / 提交模型评测 PR 指南
├── LICENSE-CODE             # 代码与工具协议（MIT）
└── LICENSE-CASES            # 评测用例协议（CC BY 4.0）
```

---

## 4. 快速开始（Quick Start）

```bash
# 1. 安装全部 workspace 依赖（要求 Node >= 20, pnpm 10）
pnpm install

# 2. 校验 Design System SSOT、构建并校验 15 个离线 CaseBundle
pnpm check:tokens
pnpm build:sandboxes
pnpm validate:cases

# 3. 运行静态检查与单元测试（含 M1–M6 对抗变异、Figma 缓存代理与压缩测试）
pnpm typecheck
pnpm test:grader
pnpm test:runners

# 4. 在本地无头 Chromium 中重跑 120 组基线评测并生成静态站点
pnpm bench:baselines
pnpm bench:export-site
pnpm build:site
```

如需验证外置真实模型工作流（需自行配置 `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY`）：

```bash
# 仅估算压缩后 Prompt 规模与 Token（不产生费用）
pnpm bench:run --mode llm --provider openai --model gpt-4.1 --cases seed3 --dry-run

# 实际运行并开启最多 3 轮自动修复闭环
pnpm bench:run --mode llm --provider openai --model gpt-4.1 --cases seed3 --rounds 3
pnpm bench:export-site
```

---

## 5. 已知环境边界与人工待办项（Honest Boundaries）

1. **Docker 字体锁定镜像尚未在本地构建**：当前宿主机 Docker Desktop 未启动，`docker/Dockerfile` 与 `docker/verify-fonts.sh` 需在启用 Docker daemon 的环境执行 `docker build` 验证跨平台 Linux 像素一致性。
2. **v0.1 CaseBundle 暂使用 `synthetic-v0.1-baseline` 快照**：`cases/c01..c15/` 由对等 Gold 参考渲染与结构重建工具离线冻结生成。若要在真实设计师 Figma 文件上对外发布商业模型榜单，需在有 Figma 桌面端账户的环境通过 [`tools/figma-exporter`](./tools/figma-exporter) 导出替换。
3. **付费大模型跑分留白**：为严格遵守零未授权 API 消费原则，本仓库仅预置零费用的本地确定性基线数据；商业模型的 3 轮自修与输入消融榜单需在配置 API Key 后触发。

---

## 6. 文档与协议

- [packages/grader 使用文档](./packages/grader/README.md)
- [Grader 评分引擎详细设计规范](./docs/grader-design.md)
- [Case 制作与双协议隔离规范](./docs/case-creation-guide.md)
- [三项技术探针实测报告](./docs/probe-results.md)
- [贡献指南（CONTRIBUTING）](./CONTRIBUTING.md)
- 代码采用 [MIT](./LICENSE-CODE)，基准用例采用 [CC BY 4.0](./LICENSE-CASES)。
