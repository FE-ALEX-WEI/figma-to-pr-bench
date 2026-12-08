# @bench/grader

确定性、支持 **React 19** 与 **Vue 3** 双栈的 Figma-to-PR 工程评分引擎。既作为本基准的底层裁判，也可嵌入自动化自修循环或 CI PR 门禁。

> **重要声明**：v0.1 源码位于本仓库 Monorepo（`private: true`），暂未发布到 npm 公共 registry；可通过 workspace 包 `@bench/grader` 直接引用或使用内置 CLI / Playwright 能力。

---

## 评分维度与 PR 合并门禁（Merge Gate）

评分公式分为**前置硬性门禁（Gate）**与四个定量维度：

$$\text{Total} = 0.30 \cdot D_1 + 0.30 \cdot D_2 + 0.20 \cdot D_3 + 0.20 \cdot D_4$$

| 维度 | 权重 | 检测内容 | 关键规则 |
|---|---|---|---|
| **Gate** | 前置一票否决 | Build + Typecheck + SHA-256 完整度校验 + 运行时崩溃 + 空挂载 + 外网请求拦截 | 任意失败即 `Total = 0`、`mergeReady = false` |
| **D1 规范合规** | `30%` | 组件复用 (`45%`) + 语义 Token 合规 (`35%`) + 布局洁净度 (`20%`) | `scoreD1()` 结合静态 AST 与渲染 DOM `[data-ui-component]` 计数（仅当静态已导入并使用至少 1 次且无手工伪造属性时计入 `.map()`/`v-for` 循环实例） |
| **D2 结构对齐** | `30%` | Figma Visual-IR 与 DOM 树扁平视觉节点按匈牙利算法二分匹配 | 兼容父容器微调或兄弟增删带来的级联偏移 (`absDelta` + `gapDelta` + `ΔE2000`) |
| **D3 像素视觉** | `20%` | 多视口截图对比：白底基线校准 SSIM (`60%`) + Pixelmatch (`25%`) + 高度差 (`15%`) | 若用例存在 `figma-mobile.json` / `figma-tablet.json` 与对应参考图，自动按多视口平均 |
| **D4 稳定压测** | `20%` | 视口安全 (`1440 / 768 / 390px`) + `overflow` 极长 CJK / `empty` 空态 + Dark Mode 亮度下降与 WCAG AA (`>= 4.5:1`) | 默认开启，专杀固定像素绝对定位作弊与硬编码白底黑字 |

当且仅当 **同时满足** 以下条件时，`scores.mergeReady === true`：
- `gate.passed === true`
- `total >= 75`
- `d1 >= 80`
- `d3 >= 60`
- `d4 >= 70`

---

## TypeScript API 用法

```ts
import { chromium } from 'playwright-core';
import { findChromiumExecutable, gradeSubmission } from '@bench/grader';

const { executablePath } = findChromiumExecutable();
const browser = await chromium.launch({ executablePath, headless: true });

try {
  const report = await gradeSubmission({
    rootDir: '/path/to/figma-to-pr-bench',
    stack: 'react', // 或 'vue'
    caseDir: '/path/to/figma-to-pr-bench/cases/c01',
    submissionDir: '/path/to/figma-to-pr-bench/sandbox/react/src/cases/c01',
    rootSelector: '#bench-root',
    outDir: '/path/to/output/c01',
    browser, // 可选：批量评测时复用同一个 Chromium 实例
  });

  console.log(report.scores);
} finally {
  await browser.close();
}
```

### 主要 `GradeOptions` 选项

| 字段 | 说明 |
|---|---|
| `rootDir` | 仓库根目录，用于读取 `sandbox/shared/design-system.json` 与完整度清单 |
| `stack` | `'react'` \| `'vue'` |
| `caseDir` | 目标冻结用例目录（需包含 `case.json`、`expected-spec.json`、`figma.json`、`references/`） |
| `submissionDir` | 待评测组件代码目录（用于 D1 静态提取与变体检查） |
| `baseUrl` | 可选；若已挂载静态或 Vite 服务可直接传入目标 URL（含 `?case=...&fixture=default&theme=light`），未传时自动 build 对应 sandbox 并托管 |
| `browser` | 可选；复用外部启动的 Playwright `Browser` 实例 |
| `skipBuildGate` / `skipIntegrityGate` | 仅在提前统一执行过双栈 Build 与 Integrity 校验的批量基准中开启（默认 `false`） |

---

## 输出产物（`outDir`）

每次 `gradeSubmission()` 执行会在 `outDir` 生成：
- `report.json`：完整结构化报告（得分分解、D1 违规行号与建议 Token、D2 匹配明细、D3 各视口指标、D4 压测结果）
- `feedback.md`：供 Agent 下一轮自动修复使用的精简 Markdown 反馈（上限 15 条违规 / 4500 字符）
- `actual-<viewport>.png`：目标组件根节点实拍渲染图
- `diff-<viewport>.png`：参考图与实拍图的 Pixelmatch 像素差异热力图

## 运行自身单元测试与对抗变异测试

```bash
pnpm --filter @bench/grader typecheck
pnpm test:grader
```

内置 12 项测试覆盖匈牙利匹配、白底校准 SSIM、`culori` ΔE2000/WCAG、SHA-256 完整度防篡改、循环渲染组件计数防伪造，以及 M1–M6 对抗变异场景（绝对定位作弊、动态类隐藏违规、级联位移宽容度、暗黑模式硬编码及 React/Vue 双栈等价性）。
