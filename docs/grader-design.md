# `packages/grader` 核心技术设计规范

> **状态**：核心参数已锁定，进入骨架与探针验证阶段  
> **适用范围**：`figma-to-pr-bench` 双栈评测引擎（`React + TypeScript + Tailwind CSS` 与 `Vue 3 + TypeScript + Tailwind CSS`）及独立 CLI / npm 包

---

## 1. 核心结论与设计边界

### 1.1 四条核心架构原则
1. **核心主分 100% 确定性**：总分与各维度得分完全由静态 AST 分析、真实浏览器计算样式与图像算法算出，**不引入 LLM-as-a-Judge**，确保榜单可复现、抗争议、无随机波动。
2. **不自写 CSS 渲染规则解析器**：直接由 Docker 化 Playwright + Chromium 完成真实布局与层叠计算，再提取精确渲染几何与 `getComputedStyle()`。
3. **不直接对比 DOM 树路径**：Figma 图层树与代码 DOM 树天然存在 N 对 M 映射差异。将两侧渲染有效内容统一扁平化为 `text`、`surface`、`icon_or_media` 三类视觉原子，再做二分图匹配，从而彻底免疫 `<div>` 包裹层数与组件库内部封装差异。
4. **运行时 100% 框架无关，单一真源驱动双栈**：占比 **70%** 的运行时评测（D2 / D3 / D4）与框架完全解耦；仅 D1 静态合规拆出 React 与 Vue 3 两个薄适配器，映射到同一份 `StaticFacts` 中间表示，并共用单一真源 `sandbox/shared/design-system.json`。

### 1.2 单一真源（Single Source of Truth）
为防止 React 与 Vue 3 靶场随着维护逐渐漂移而导致“同稿不同标”，两套靶场、Agent 提示文档及 `grader` D1 规则必须全部派生自同一份结构化元数据 `sandbox/shared/design-system.json`：
- **语义 Design Tokens**：`color`、`spacing`、`radius`、`fontSize`、`shadow` 的规范名、Tailwind class、CSS 变量名及标准参考值（供 D1.2 计算最近邻修复建议）；
- **规范组件注册表**：canonical 组件名（如 `UiButton` / `Button`）、允许的 `import` 路径、标准 `props` / `variants`、以及禁止裸写的原始 HTML 标签映射（如 `<button>` → `Button`）。

### 1.3 刻意砍掉的过度设计（反幻想防御清单）

| 被砍掉的复杂度 | 不做的原因 |
|---|---|
| **自研 CSS 层叠/Flex/Grid 静态求值器** | 等价于重写浏览器布局引擎，成本极高且易算偏；Chromium 本身就是真值来源。 |
| **多租户评测平台 / 数据库 / 分布式调度队列** | 当前定位为开源单机 CLI + GitHub Action Runner + 静态 Leaderboard 站点，文件系统与 JSON 足够可靠。 |
| **主分引入多模态 LLM 打分** | 会破坏榜单公信力与离线可复现性，且增加高昂评测成本。 |
| **动态 `className` 全量符号执行求值** | 仅需 AST 递归抽取条件分支中的静态字面量；无法静态求值的动态表达式统一记入 `dynamicUnresolvedCount` 公开披露。 |
| **静态 AST 检测“文本容器写死 `h-[px]`”** | 静态无法区分图标框、分割线与多行文本容器，误报率极高；改由 D4 **1.8× 超长文案压测**通过真实渲染碰撞与溢出捕获。 |
| **Python / PyTorch 图像模型依赖（如 LPIPS）** | 避免引入沉重跨语言镜像与 GPU 依赖；保持纯 Node.js / TypeScript + Playwright 轻量可复用。 |

---

## 2. 整体流水线与目录结构

### 2.1 执行流水线

```text
  [CaseBundle + 靶场提交代码 (React | Vue 3) + design-system.json]
                                 │
                                 ▼
  ┌──────────────────────────────────────────────────────────────┐
  │ Gate 门禁：tsc/vue-tsc → vite build → SHA-256 基线防篡改校验  │
  │            → Playwright 离线拦截 & 无动画加载 & pageerror 检测  │
  └──────────────┬───────────────────────────────┬───────────────┘
                 │ 未通过 (total = 0)            │ 通过
                 ▼                               ▼
          输出失败报告              ┌────────────┴────────────┐
                                    │                         │
                                    ▼                         ▼
                           [D1: 静态 AST 合规 (30%)]    [Playwright 渲染采样]
                           React/Vue 薄适配器 → IR     ├─ D2: 扁平视觉节点匹配 (30%)
                                    │                  ├─ D3: 校准 SSIM + pixelmatch (20%)
                                    │                  └─ D4: 多视口/长文案/空态/暗黑 (20%)
                                    └────────────┬────────────┘
                                                 ▼
                                         [Score Aggregator]
                                                 │
                                    ┌────────────┴────────────┐
                                    ▼                         ▼
                              report.json               feedback.md + PNGs
```

### 2.2 `packages/grader/src/` 模块目录

```text
packages/grader/src/
├── cli.ts                      # CLI 入口（支持单 Case 评测、退出码控制、CI 模式）
├── index.ts                    # 编程式 API（供 runners/ 评测脚本与自修循环调用）
├── config/
│   └── weights.ts              # 集中管理总分权重、子项权重、容差死区与 mergeReady 阈值
├── gate/
│   ├── build-check.ts          # tsc / vue-tsc 类型检查与 vite build 验证
│   ├── integrity.ts            # sandbox/shared、UI 组件库与 tokens.css 的 SHA-256 防篡改校验
│   └── runtime-guard.ts        # 禁动画注入、fonts.ready、外网拦截、console/pageerror 捕获
├── d1-static/
│   ├── ir.ts                   # 框架无关 StaticFacts 中间表示定义
│   ├── adapters/
│   │   ├── react.ts            # 基于 typescript Compiler API 的 .ts/.tsx 提取器
│   │   └── vue.ts              # 基于 @vue/compiler-sfc + @vue/compiler-dom 的 .vue 提取器
│   ├── css.ts                  # 基于 postcss 的独立 CSS / <style> 解析器
│   └── rules.ts                # D1.1 组件复用、D1.2 Token 合规、D1.3 布局洁净度评分器
├── d2-geometry/
│   ├── figma-flatten.ts        # Figma JSON 子树过滤、图标折叠与 3 类视觉原子提取
│   ├── dom-flatten.ts          # Playwright 浏览器端 DOM 遍历、Range 测距与样式采集
│   ├── color.ts                # 基于 culori 的 oklch/srgb 转换、alpha 合成与 CIEDE2000 ΔE
│   ├── matcher.ts              # 基于 munkres-js 的分桶匈牙利二分匹配与级联偏移补偿
│   └── scorer.ts               # 单对容差评分与 Soft F1 汇总
├── d3-visual/
│   └── visual-diff.ts          # 同宽对齐补齐、白底校准 SSIM 与 pixelmatch 热力图生成
├── d4-stress/
│   └── stress-runner.ts        # 1440/768/390 多视口、1.8× 长文案、空态、Dark Mode 压测
└── report/
    ├── json.ts                 # report.json 组装与指标序列化
    └── feedback-md.ts          # ≤1500 tokens 的 Top-15 高价值自修指令生成器
```

---

## 3. 输入 / 输出数据契约

### 3.1 `CaseBundle`（离线冻结用例包）

```text
cases/<case-id>/
├── case.json                   # 用例元信息与评分策略开关
├── figma.json                  # 离线冻结的 Figma REST API 节点子树快照
├── expected-spec.json          # 期望复用的 canonical 组件与变体约束
├── props.fixtures.json         # default / overflow / empty 三组确定性测试数据
├── assets/                     # 按 imageRef 或 nodeId 冻结的本地图片与 SVG
└── references/
    ├── desktop-light.png       # 1440px 浅色参考图（必需）
    ├── mobile-light.png        # 390px 浅色参考图（响应式用例必需）
    └── desktop-dark.png        # 1440px 暗黑参考图（darkMode 用例可选）
```

```typescript
export interface CaseConfig {
  id: string;
  name: string;
  category: 'tokens-components' | 'dense-admin' | 'cjk-dirty-data' | 'responsive-dark' | 'noisy-figma';
  viewports: Array<{ name: 'desktop' | 'tablet' | 'mobile'; width: number; height: number }>;
  darkMode: boolean;
  allowedAbsoluteCount: number;           // 合法浮层/角标数量上限，默认 0
  tokenPolicy: 'strict-semantic' | 'scale-allowed';
  iconNodeIds?: string[];                 // 手动兜底标注的复杂复合图标 Figma nodeId
  allowRawTags?: string[];                // 明确允许原生 HTML 标签的豁免列表（如纯装饰 table）
}

export interface ExpectedSpec {
  components: Array<{
    canonicalName: string;                // 对应 design-system.json 中的 canonicalName
    minCount: number;                     // 至少使用次数
    expectedVariants?: Record<string, string[]>; // 如 { variant: ["primary", "ghost"] }
  }>;
}

export interface PropsFixtures {
  default: Record<string, unknown>;       // 与设计稿完全一致的静态基准数据
  overflow: Record<string, unknown>;      // 1.8× 中英混排长文案 + 不可断行长单号/URL
  empty: Record<string, unknown>;         // 空数组 [] 与缺失可选字段
}
```

### 3.2 `sandbox/shared/design-system.json` 结构示例

```json
{
  "version": "1.0.0",
  "tokens": {
    "color": [
      { "token": "bg-primary", "cssVar": "--color-primary", "value": "oklch(0.62 0.21 259)", "role": "action" },
      { "token": "text-fg-muted", "cssVar": "--color-fg-muted", "value": "oklch(0.55 0.02 257)", "role": "text" }
    ],
    "spacing": [
      { "token": "p-4", "cssVar": "--spacing-4", "px": 16 },
      { "token": "gap-3", "cssVar": "--spacing-3", "px": 12 }
    ],
    "radius": [{ "token": "rounded-md", "cssVar": "--radius-md", "px": 6 }],
    "fontSize": [{ "token": "text-sm", "cssVar": "--text-sm", "px": 14 }],
    "shadow": [{ "token": "shadow-sm", "cssVar": "--shadow-sm" }]
  },
  "components": [
    {
      "canonicalName": "UiButton",
      "aliases": ["Button", "UiButton", "ui-button"],
      "importSuffixes": ["/components/ui/button", "/components/ui/Button", "/components/ui"],
      "forbiddenRawTags": ["button"],
      "variants": { "variant": ["primary", "secondary", "ghost", "destructive"], "size": ["sm", "md", "lg"] }
    },
    {
      "canonicalName": "UiInput",
      "aliases": ["Input", "UiInput", "ui-input"],
      "importSuffixes": ["/components/ui/input", "/components/ui/Input", "/components/ui"],
      "forbiddenRawTags": ["input"]
    }
  ]
}
```

### 3.3 `GradeReport`（`report.json` 输出契约）

```typescript
export interface GradeReport {
  meta: {
    graderVersion: string;
    dockerDigest: string;
    stack: 'react' | 'vue';
    caseId: string;
    timestamp: string;
    durationMs: number;
  };
  gate: {
    passed: boolean;
    status: 'PASSED' | 'COMPILE_ERROR' | 'BUILD_ERROR' | 'INTEGRITY_VIOLATION' | 'RUNTIME_ERROR' | 'EMPTY_MOUNT';
    diagnostics: string[];
    blockedExternalRequests: string[];
  };
  scores: {
    d1: number; d1Breakdown: { componentReuse: number; tokenCompliance: number; layoutHygiene: number };
    d2: number;
    d3: number;
    d4: number; d4Breakdown: { viewportSafety: number; dynamicStress: number; darkMode: number | null };
    total: number;                        // 0–100，未过 Gate 时强制为 0
    mergeReady: boolean;                  // 合取门禁结果
  };
  d1Violations: Array<{
    file: string; line: number;
    rule: 'hardcoded-color' | 'arbitrary-value' | 'non-semantic-palette' | 'raw-forbidden-tag' | 'missing-component' | 'excess-absolute' | 'important-override';
    severityWeight: number;
    actual: string;
    suggestedFix: string;                 // 如 "替换为语义 token text-fg-muted 或复用 <UiButton>"
  }>;
  d1DynamicUnresolvedCount: number;       // 透明记录未能静态求值的动态 class 表达式数
  d2Summary: {
    matchedCount: number; unmatchedFigmaCount: number; unmatchedDomCount: number;
    matches: Array<{
      kind: 'text' | 'surface' | 'icon_or_media';
      figmaId: string; domSelector: string; pairScore: number;
      absDelta: { dx: number; dy: number; dw: number; dh: number };
      gapDelta: { dTop: number; dLeft: number } | null;
      colorDeltaE: number | null;
    }>;
    unmatchedFigma: Array<{ id: string; kind: string; textPreview?: string; bbox: Box }>;
    unmatchedDom: Array<{ selector: string; kind: string; textPreview?: string; bbox: Box }>;
  };
  d3Metrics: Array<{
    viewport: string;
    rawSsim: number; blankBaselineSsim: number; normSsim: number;
    pixelDiffRatio: number; heightDeltaPx: number;
  }>;
  d4Results: {
    viewports: Array<{ width: number; horizontalOverflowPx: number; textCollisions: number }>;
    overflowFixture: { textCollisions: number; horizontalOverflowPx: number; silentClipCount: number };
    emptyFixture: { runtimeErrors: number; rawPlaceholderTokens: string[] };
    darkMode?: { rootLuminanceBefore: number; rootLuminanceAfter: number; contrastFailures: Array<{ selector: string; ratio: number; minRequired: number }> };
  };
  artifacts: Record<string, string>;      // actual.png / reference.png / diff.png 等相对路径
}
```

### 3.4 `feedback.md` 规范（面向自修循环）
当 `runners/` 将评分结果回传给 AI Coding Agent 进行第 2–3 轮自动修复时，**禁止直接塞入完整 `report.json`**（易撑爆上下文并引入噪声）。`feedback-md.ts` 负责生成一份严格受控的修复清单：
- **长度上限**：严格控制在 **1,500 tokens 以内**；
- **排序与截断**：将 D1 违规、D2 低分/未匹配节点、D4 溢出碰撞按**预估扣分贡献降序**排列，仅输出 **Top-15 高价值问题**；
- **可操作改法**：每条问题必须携带精确位置（`file:line` 或 `domSelector`）、预期值 vs 实际值，以及 `design-system.json` 中可直接替换的语义 Token 或组件名。

---

## 4. Gate 门禁规格（未通过则 `total = 0`）

1. **类型检查**：React 靶场运行 `tsc --noEmit`；Vue 3 靶场运行 `vue-tsc --noEmit`。失败记 `COMPILE_ERROR`。
2. **生产构建检查**：运行 `vite build`。失败记 `BUILD_ERROR`。
3. **基线完整性校验（防 Reward Hacking）**：对 `sandbox/shared/`、靶场基础组件目录（`src/components/ui/`）及 `src/styles/tokens.css` 计算 SHA-256，与预存基线 manifest 比对。若发现 Agent 为偷分私自修改基础组件实现或新增 Token 定义，直接判 `INTEGRITY_VIOLATION`。
4. **运行时环境确定性**：
   - 渲染前注入全局样式冻结动效与光标闪烁：
     ```css
     *, *::before, *::after {
       animation: none !important;
       transition: none !important;
       caret-color: transparent !important;
     }
     ```
   - 显式等待 `document.fonts.ready` 与页面内全部 `<img>` `decode()` 完成；
   - 通过 Playwright `page.route()` **拦截并阻断所有非 `localhost` / `127.0.0.1` 的外部网络请求**（杜绝模型偷插 Unsplash 外链图片或远程字体 CDN 造成评分抖动），被拦截 URL 记录在 `blockedExternalRequests`；
   - 监听 `pageerror` 与 `console.error`；若抛出运行时异常记 `RUNTIME_ERROR`，若挂载根节点内容为空（`innerText.trim() === ''` 且无可见 `<svg>`/`<img>`）记 `EMPTY_MOUNT`。

---

## 5. D1：双栈静态规范合规（总权重 30%）

### 5.1 扫描范围（防藏匿违规）
为防止 Agent 在入口文件写一个干净壳子、把硬编码和裸标签藏到拆分出来的子组件或样式文件里，D1 强制扫描 `src/cases/<caseId>/**/*.{ts,tsx,vue,css}` 下的**全部新增与修改文件**。

### 5.2 统一中间表示 `StaticFacts`

```typescript
export interface StaticFacts {
  imports: Array<{
    file: string;
    source: string;                       // 原始路径，如 "@/components/ui/button"
    resolvedCanonical?: string;           // 匹配到 design-system.json 的 canonicalName
    localBindings: string[];              // 本地绑定名（PascalCase 归一化前）
  }>;
  elements: Array<{
    file: string; line: number;
    tag: string;                          // 原始标签名，如 "button" / "UiButton" / "ui-button"
    isCustomComponent: boolean;
    resolvedCanonicalComponent?: string;
    props: Array<{ name: string; staticValue?: string }>;
    classTokens: string[];                // 已展开拆分的单个 Tailwind/CSS class
    inlineStyles: Array<{ prop: string; value: string }>;
  }>;
  cssDecls: Array<{
    file: string; line: number;
    prop: string; value: string;
    important: boolean;
  }>;
  dynamicUnresolvedCount: number;         // 无法静态展开的动态 class 表达式数量
}
```

### 5.3 React 与 Vue 3 薄适配器实现要点
- **React 适配器**：直接使用 `typescript` 原生编译器 API（`ts.createSourceFile`）遍历 JSX 与 import 语句（比完整 `ts-morph` Project 初始化更轻量高速），配合 `postcss` 解析配套 `.css` 文件。
- **Vue 3 适配器**：使用 `@vue/compiler-sfc` 的 `parse()` 拆出 `<script setup>`、`<template>` 与 `<style>` 块 → 分别交由 `ts.createSourceFile`、`@vue/compiler-dom`、以及 `postcss` 提取并填充同一份 `StaticFacts`。

**双栈适配器必须处理的 4 个真实陷阱**：
1. **Vue `<script setup>` 与标签命名归一化**：`<script setup>` 顶层 `import` 自动暴露给模板；模板中的 `<ui-button>` 必须归一化为 `UiButton` 后再匹配 import 绑定。
2. **动态 `class` 递归提取**：React 的 `className={cn("p-4", flag ? "bg-[#ff0000]" : "bg-primary")}`、`clsx(...)`、三元表达式、逻辑 `&&`、模板字符串，以及 Vue 的 `:class="[..., { 'text-[#333]': active }]"`，必须递归抽取其中的全部静态字符串字面量，禁止只在遇到非字符串节点时整段跳过；真正依赖外部变量无法解析的节点计入 `dynamicUnresolvedCount`。
3. **Import 路径别名与 Barrel 解析**：统一将 `@/components/ui/button`、相对路径 `../../components/ui/Button`、以及 barrel 导入 `import { Button } from '@/components/ui'` 映射回 `design-system.json` 中的 `canonicalName`。
4. **内联样式双栈提取**：同时提取 React `style={{ color: '#333', position: 'absolute' }}` 与 Vue 静态 `style="color: #333"` 及动态 `:style="{ color: '#333' }"`。

### 5.4 D1 子项权重与精确公式（内部满分 100）

#### D1.1 组件复用率（占 D1 的 45%）
1. 对 `expected-spec.json` 中每个要求组件 $c$，按上限封顶统计命中数，防止靠多塞 10 个 `<UiButton>` 抵消漏用 `<UiInput>`；若组件通过 `.map()` / `v-for` 列表循环渲染，当静态 AST 计数 $\ge 1$ 且代码中未手动伪造 `data-ui-component` 属性时，允许取 $\max(\text{staticAstCount},\ \text{runtimeRenderedCount})$ 避免误伤规范列表代码：
   $$\text{baseCoverage} = \frac{\sum_{c \in \text{expected}} \min(\text{actualCount}(c),\ \text{minCount}(c))}{\sum_{c \in \text{expected}} \text{minCount}(c)}$$
2. 若该组件声明了 `expectedVariants`，对未覆盖到的期望变体值按缺口比例轻微惩罚（最多扣减该组件贡献的 20%）。
3. 统计裸用禁用原始标签（如在存在 `<UiButton>` 时仍使用 `<button>`，排除 `case.allowRawTags` 白名单）：每处裸用扣除 `0.10`，惩罚总上限 `0.30`。
4. $$D_{1.1} = 100 \times \max(0,\ \text{baseCoverage} - \min(0.30,\ 0.10 \times \text{rawForbiddenCount}))$$
5. **边界处理**：若某 Case 无需复用任何基础组件（`sum(minCount) === 0`），自动将 D1.1 的 45% 权重按 `35:20` 比例重分配给 D1.2 与 D1.3。

#### D1.2 Token 合规率（占 D1 的 35%）
- **防稀释分母**：仅统计属于 **5 类受控样式原子**（`color`、`spacing`、`radius`、`fontSize`、`shadow`）的 class 与 CSS 声明数作为分母 `totalTokenizableAtoms`。Agent 即使堆砌大量 `flex items-center block w-full` 也无法稀释硬编码扣分。
- **违规分级权重**：
  - **1.0 分重度违规**：硬编码颜色（`#hex`、`rgb(...)`、`hsl(...)`、`oklch(...)`、CSS 命名色，豁免 `transparent`/`currentColor`/`inherit`）以及属于 5 类受控类别的 Tailwind 任意值（如 `bg-[#1d2129]`、`text-[15px]`、`p-[13px]`、`rounded-[9px]`、`shadow-[...]`）。
  - **0.5 分中度违规**：当 `case.tokenPolicy === 'strict-semantic'` 时，使用 Tailwind 默认色板（如 `bg-blue-600`、`text-gray-500`）而非项目语义 Token。
- **计算公式**：
  $$D_{1.2} = 100 \times \max\left(0,\ 1 - \frac{\text{weightedViolations}}{\max(\text{totalTokenizableAtoms},\ 8)}\right)$$
- **可操作修复建议**：对每处硬编码色值，使用 CIEDE2000 在 `design-system.json` 同 `role` Token 中检索最近邻；对硬编码间距/字号/圆角检索最近 `px` 值，直接写入 `suggestedFix`。

#### D1.3 布局洁净度（占 D1 的 20%）
- 基准分 `100`；
- `position: absolute` / `fixed`（含 Tailwind `absolute`/`fixed`）总数超出 `case.allowedAbsoluteCount` 的部分，每多 `1` 处扣 `15` 分；
- 与 `absolute`/`fixed` 同节点共现的任意像素定位偏移（如 `top-[24px]`、`left-[120px]`、内联或 CSS `top: 24px`），每处额外扣 `20` 分；
- `!important` 覆盖（含 Tailwind `!` 前缀如 `!p-2`），每处扣 `10` 分；
- 下限封底为 `0`。

$$D_1 = 0.45 \cdot D_{1.1} + 0.35 \cdot D_{1.2} + 0.20 \cdot D_{1.3}$$

---

## 6. D2：扁平视觉节点提取与二分匹配（总权重 30%，框架无关）

### 6.1 核心洞察：为什么拆原子能解决 N 对 M 不匹配？
在 Figma 中，一个按钮通常是 `RECTANGLE`（背景圆角边框）+ `TEXT`（按钮文字）**2 个独立兄弟节点**；而在 React/Vue 代码中，它渲染为 **1 个** `<button class="bg-primary rounded-md px-4">提交</button>`（或组件库嵌套了 4 层 `<div>`）。
- 只要把 DOM 上“既有背景/边框又包含文字”的元素**拆解为 1 个 `surface` 视觉原子 + 1 个 `text` 视觉原子**，同时丢弃两侧所有不可见纯布局容器，两侧就会天然对齐为可 1 对 1 匹配的视觉原子集合。

```typescript
export interface VisualNode {
  id: string;                             // Figma nodeId 或 DOM 稳定定位路径
  kind: 'text' | 'surface' | 'icon_or_media';
  bbox: { x: number; y: number; width: number; height: number }; // 相对根容器坐标
  text?: string;
  isMixedStyle?: boolean;                 // Figma 混排文本标记
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  colorHex?: string;                      // 归一化后的 sRGB hex（计算 ΔE 用）
  bgColorHex?: string;
  borderRadius?: number;                  // 4 角平均圆角（px）
  borderWidth?: number;
  borderColorHex?: string;
}
```

### 6.2 Step 1：Figma 扁平化 → `VisualNode[]`
1. **剪枝过滤**：跳过 `visible === false`、累积 `opacity === 0`、零面积（`width <= 0 || height <= 0`），以及被带有 `clipsContent: true` 的祖先完全裁出可视区域的节点。
2. **坐标对齐**：**必须使用 `absoluteBoundingBox`**（不可使用包含投影外扩的 `absoluteRenderBounds`），保证与 DOM `getBoundingClientRect()` 边界语义一致；减去根 Frame `(rootX, rootY)` 得到相对坐标。
3. **3 类原子提取**：
   - `text`：非空 `TEXT` 节点。若存在 `characterStyleOverrides` 局部混排，取占用字符数最多的主样式 run 填充字体/字色属性，并置 `isMixedStyle = true`（在评分时放宽对应局部属性惩罚）。
   - `icon_or_media`：**图标折叠规则**——若子树仅由 `VECTOR`/`BOOLEAN_OPERATION`/`ELLIPSE`/`STAR`/`LINE`/`POLYGON` 等纯矢量图元构成且包围盒 `max(w, h) <= 128`，或节点 ID 在 `case.iconNodeIds` 白名单中，整棵子树折叠为**单个** `icon_or_media` 节点，禁止拆成几十条 `<path>` 污染匹配；含可见 `IMAGE` fill 的节点同样归入 `icon_or_media`。
   - `surface`：排除根画布节点本身（根画布背景单列对比），对具有实心填充（与当前有效祖先背景色 CIEDE2000 ΔE > 2）、可见 `strokes` 或可见 `DROP_SHADOW` 的容器节点提取 `surface` 原子。

### 6.3 Step 2：Playwright DOM 扁平化 → `VisualNode[]`
1. **剪枝过滤**：跳过 `display: none`、`visibility: hidden`、有效 `opacity === 0`、以及辅助隐藏类（`width <= 1 && height <= 1 && overflow === 'hidden'`）。**注意：禁止跳过 `aria-hidden="true"`**，绝大多数 UI 图标 SVG 都携带该属性。
2. **裁剪修正**：沿祖先链遇到 `overflow: hidden | clip | scroll | auto` 时，对元素可视 `DOMRect` 做矩形交集裁剪，裁剪后零面积则丢弃。
3. **3 类原子提取**：
   - `text`：使用 `TreeWalker` 遍历可见 `Text` 节点（合并同一父元素下同样式的连续文本节点），通过 `Range.getBoundingClientRect()` 获取真实文字紧凑边界框而非整个块级容器框。**额外补采表单控件文本**：空 `<input>`/`<textarea>` 的 `placeholder`、有值输入框的 `value`、`<select>` 当前选中项展示文本。
   - `icon_or_media`：`<svg>`（命中后立即停止向子 `<path>`/`<circle>` 递归）、`<img>`、`<canvas>`、`<video>` 以及带有非 `none` `background-image: url(...)` 的节点。
   - `surface`：当元素满足以下任一条件时生成 `surface` 原子——有效背景色（与最近不透明祖先进行 alpha 合成后 ΔE > 2）、任一边存在可见 `borderWidth > 0` 且非透明、或 `boxShadow !== 'none'`。**轻量伪元素检测**：检查 `::before` / `::after` 是否具备有效 `content`（非 `none` 且非空）或面积 > 0 且带背景/边框，以捕获状态小圆点或分割线。
4. **Tailwind v4 色彩兼容**：Tailwind v4 默认采用 `oklch(...)` 输出主题色，Chromium `getComputedStyle()` 返回格式可能为 `oklch(...)`、`color(srgb ...)` 或 `rgba(...)`。**严禁手写 `rgb(...)` 正则解析**，全流程统一使用 `culori`（纯 JS）完成颜色解析、alpha 合成、sRGB 归一化及 **CIEDE2000 ΔE** 计算。

### 6.4 Step 3：匈牙利算法二分匹配（`munkres-js`）
按 `kind` 分桶独立执行二分匹配（`text ↔ text`、`surface ↔ surface`、`icon_or_media ↔ icon_or_media`）。单屏节点数通常在 `15–150` 之间，$O(N^3)$ 耗时小于 `5ms`。超过最大允许代价阈值 `maxMatchCost = 0.65` 的配对视为无效，拆回未匹配集合。

- **3 类归一化代价矩阵**（设视口对角线长度为 $D_{\text{diag}}$）：
  - `text` 桶（**文本相似度主导**，防止顶部一行文字换行导致整页文字向下一位错配；`centerDist` 解决表格多行重复“编辑”按钮消歧）：
    $$C_{\text{text}}(f, d) = 0.55 \cdot \text{textDist}(f, d) + 0.35 \cdot \min\left(1, \frac{\|\mathbf{c}_f - \mathbf{c}_d\|_2}{0.35 \cdot D_{\text{diag}}}\right) + 0.10 \cdot \text{sizeDist}(f, d)$$
    *(其中 $\text{textDist}$ 为归一化字符编辑距离 Levenshtein / maxLen。)*
  - `surface` 桶：
    $$C_{\text{surface}}(f, d) = 0.40 \cdot (1 - \text{IoU}) + 0.25 \cdot \text{centerDist} + 0.20 \cdot \text{aspectSizeDist} + 0.15 \cdot \min(1, \Delta E_{00} / 40)$$
  - `icon_or_media` 桶：
    $$C_{\text{media}}(f, d) = 0.45 \cdot (1 - \text{IoU}) + 0.35 \cdot \text{centerDist} + 0.20 \cdot \text{aspectSizeDist}$$

- **级联纵向偏移补偿（防单点误差放大 N 倍）**：
  若页面顶部 Banner 高度偏大 10px，会导致下方所有元素的绝对 `y` 坐标同时偏大 10px。若只看绝对坐标，40 个下游元素会被全部扣分。因此单对位置评分拆分为绝对坐标与局部相对关系两项：
  $$s_{\text{pos}} = 0.30 \cdot s_{\text{absPos}} + 0.70 \cdot s_{\text{localPos}}$$
  其中 `localPos` 通过扣除同一区块已匹配邻近节点的垂直位移中位数（或与最近上方/左侧已匹配锚点之间的间距差 `gapDelta`）计算；`report.json` 中同时保留 `absDelta` 与 `gapDelta`，确保“顶部偏了 10px 但下方间距全对”能被准确诊断。

### 6.5 Step 4：单对属性评分（含容差死区）与 Soft F1 汇总

单属性得分函数 $\text{decay}(err, \text{tol}, \text{maxErr})$：当 $|err| \le \text{tol}$ 时得 `1.0`；当 $|err| \ge \text{maxErr}$ 时得 `0.0`；其间线性衰减。

| 原子类型 | 属性项 | 权重 | 容差死区 (`tol`) | 零分上限 (`maxErr`) |
|---|---|---|---|---|
| `text` | `fontSize` | 0.22 | `1 px` | `6 px` |
| `text` | `fontWeight` | 0.14 | `100`（如 500 vs 600 轻扣，400 vs 500 容差内） | `300` |
| `text` | `color` (CIEDE2000) | 0.24 | `ΔE ≤ 2.0` | `ΔE = 25` |
| `text` | `lineHeight`（含 CJK 2px 基线容差） | 0.10 | `3 px` | `14 px` |
| `text` | `position`（0.3 绝对 + 0.7 局部） | 0.20 | `2 px` | `24 px` |
| `text` | `textExact`（去首尾空白匹配度） | 0.10 | 完全相等 `1.0` | 编辑距离比率 `0.5` |
| `surface` | `size` (`width` & `height`) | 0.30 | `2 px` | `max(24 px, 20%)` |
| `surface` | `position`（0.3 绝对 + 0.7 局部） | 0.20 | `2 px` | `24 px` |
| `surface` | `bgColor` (CIEDE2000) | 0.25 | `ΔE ≤ 2.0` | `ΔE = 25` |
| `surface` | `borderRadius` | 0.15 | `1 px` | `12 px` |
| `surface` | `border`（宽与色值联合） | 0.10 | `0.5 px` / `ΔE ≤ 2` | `3 px` / `ΔE = 25` |
| `icon_or_media` | `size` | 0.50 | `2 px` | `max(16 px, 25%)` |
| `icon_or_media` | `position` | 0.50 | `2 px` | `24 px` |

*(注：Figma 节点标记 `isMixedStyle = true` 时，跳过该对的 `color` 与 `fontWeight` 严厉扣分，仅检查主字号、位置与内容匹配。)*

**节点重要度权重**：$w_{\text{text}} = 1.5$、$w_{\text{icon\_or\_media}} = 1.2$、$w_{\text{surface}} = 1.0$。

**Soft F1 总分公式**（天然同时惩罚漏实现、多余幻觉元素以及已匹配元素的属性偏差，且严格收敛在 $[0, 100]$）：
$$D_2 = 100 \times \frac{2 \sum_{(f, d) \in M} w_f \cdot s(f, d)}{\sum_{f \in F} w_f + \sum_{d \in D} w_d}$$

若用例在 `references/` 下配置了多个断点参考图（如同时存在 `desktop-light.png` 与 `mobile-light.png`），则分别在对应视口下运行 D2 后取算术平均。

---

## 7. D3：视觉感知相似度（总权重 20%，框架无关）

### 7.1 同宽对齐与高度差处理
1. Playwright 按参考图相同宽度（如 `1440px` / `390px`）截取完整组件/页面。
2. 若实际渲染高度与参考图不一致，**严禁裁剪或拉伸**；将较短一侧底部用中性对比色填充补齐至一致高度后进入图像对比，并将差值记入 `heightDeltaPx`。

### 7.2 白底通胀校准 SSIM（占 D3 的 70%）
绝大多数中后台与 SaaS 页面拥有 60% 以上的留白底色，导致即便是全白空白页与设计稿的原始 `SSIM` 也常高于 `0.75`，严重压缩有效区分区间。因此以同尺寸“纯白/根背景空白图”的 SSIM 作为基线进行零点归一化：
$$\text{normSSIM} = \text{clamp}\left(\frac{\text{SSIM}(\text{ref}, \text{actual}) - \text{SSIM}(\text{ref}, \text{blank})}{\max\left(1 - \text{SSIM}(\text{ref}, \text{blank}),\ 0.05\right)},\ 0,\ 1\right)$$

### 7.3 `pixelmatch` 像素差异率与热力图（占 D3 的 30%）
- 参数：`threshold: 0.15`、`includeAA: false`（忽略亚像素字体抗锯齿微差）；
- **互补作用**：全局 SSIM 窗口容易平滑掉小面积但极其醒目的颜色错误（例如把红色警告徽章画成蓝色徽章），`pixelmatch` 能精确标红该区域，并导出 `diff.png` 直接供 `site/` Leaderboard 交互滑块展示。

$$D_3 = 100 \times \left(0.70 \cdot \text{normSSIM} + 0.30 \cdot \max\left(0,\ 1 - \frac{\text{pixelDiffRatio}}{0.35}\right)\right)$$

---

## 8. D4：鲁棒性与响应式压力测试（总权重 20%，框架无关）

本维度专治“为追 99% 静态像素还原而写死宽高、写死绝对定位、写死浅色色值”的像素作弊行为。

### 8.1 多视口溢出与文本碰撞（占 D4 的 40%）
依次在 **`1440px`、`768px`、`390px`** 三个断点下注入 `default` 数据渲染并检查：
1. **横向溢出检测**：检查 `document.documentElement.scrollWidth > window.innerWidth + 1` 以及非法溢出块，**豁免显式声明了 `overflow-x: auto | scroll` 的合法横向滚动容器**（如宽数据表格）。每出现 1 个断点横向破版，该视口得 0 分；
2. **兄弟文本重叠碰撞**：检测所有不存在祖先-后代关系的可见 `text` 原子对；若两文本框交集面积占较小文本盒面积比例 $> 0.15$，计为一次碰撞（每例扣 25 分，最低 0 分）。

### 8.2 动态内容压测（占 D4 的 35%）
1. **`overflow` fixture（1.8× 中英长文案 + 不可断行长单号/URL）**：
   - 检查非祖先关系文本重叠碰撞；
   - 检查非豁免容器横向溢出；
   - **检查静默硬截断**：识别 `scrollWidth > clientWidth + 2 && overflowX === 'hidden' && textOverflow !== 'ellipsis'` 的文本节点（既没换行又没省略号，直接把文字吞掉）。
2. **`empty` fixture（空数组 `[]` + 缺失可选字段）**：
   - 必须保持 `0` 个 `pageerror` / 未捕获异常；
   - 全页可见文本中不得出现裸 `"undefined"`、`"null"`、`"NaN"`（全词匹配）。

### 8.3 Dark Mode 主题压测（占 D4 的 25%）
- **v0.1 基准集策略**：所有 15 个 Benchmark 用例默认锁定 `case.darkMode = true`，全量强制执行 Dark Mode 压测（schema 中仍保留该布尔开关，供外部团队将 `packages/grader` 接入暂未适配暗黑模式的自有业务仓库时按需关闭；若关闭则本项 `25%` 权重按 `40:35` 比例重分配给 8.1 与 8.2）。
  1. 在 `<html>` 节点注入 `dark` 类并触发 `prefers-color-scheme: dark` 媒体模拟；
  2. 校验页面根表面或主容器相对亮度显著下降（验证未写死浅色底色）；
  3. 依据 **WCAG 2.1 对比度公式**校验全部可见 `text` 原子相对其背后合成背景色的对比度：**正文（`< 18px` 或 `< 14px bold`）≥ 4.5，大字 ≥ 3.0**。按合规节点占比计分。

---

## 9. 总分公式与「可合并率 (Merge-Ready)」双轨口径

### 9.1 加权总分（集中配置于 `config/weights.ts`）
$$\text{total} = \begin{cases} 0, & \text{if } \neg \text{gate.passed} \\ 0.30 \cdot D_1 + 0.30 \cdot D_2 + 0.20 \cdot D_3 + 0.20 \cdot D_4, & \text{otherwise} \end{cases}$$

### 9.2 合取门禁 `mergeReady`（防平均分掩盖严重短板）
一个提交即使总分达到 82 分，但如果靠高 D2/D3 硬拉、实际完全没用组件库（D1 仅 40 分），在真实团队里依然无法合入 PR。因此引入布尔门禁 **“一次可合并率”**：
$$\text{mergeReady} = \text{gate.passed} \ \land\ (D_1 \ge 80) \ \land\ (D_2 \ge 80) \ \land\ (D_3 \ge 75) \ \land\ (D_4 \ge 80)$$

### 9.3 附加展示指标（不计入质量分，单独在 Leaderboard 展示）
- 平均输入/输出 Token 消耗；
- 单 Case 实际 API 成本（USD）；
- 端到端耗时（s）；
- 自修循环（1 轮 → 2–3 轮）前后的总分提升与 `mergeReady` 转化率。

---

## 10. 推荐依赖清单（纯 Node.js / TypeScript，零 Python）

| 模块 | 推荐依赖 | 选型依据 |
|---|---|---|
| 浏览器引擎 | `playwright-core` | 统一驱动缓存 Chromium / Docker 镜像，内置 `route` 拦截、多视口与截图 |
| React / TS AST | `typescript` | 原生 `ts.createSourceFile` 零多余重依赖，解析速度远快于整仓 `ts-morph` |
| Vue 3 SFC AST | `@vue/compiler-sfc`, `@vue/compiler-dom` | Vue 官方编译器，精准拆解 `<script setup>` 与模板指令 |
| CSS 解析 | `postcss` | 统一解析独立 `.css` 与 Vue `<style>` 声明 |
| 色彩空间与 ΔE | `culori` | 原生支持 `oklch()` / `oklab()` / `color(srgb ...)` 与 CIEDE2000 ΔE 计算 |
| 二分匹配 | 内置纯 TS `hungarian.ts` | 自研 $O(N^2 M)$ 最短增广路算法，零外部 CJS-ESM 包装与类型兼容坑 |
| 视觉对比 | 内置积分图 SSIM + `pixelmatch`, `pngjs` | 纯 TS 实现 Wang (2004) 8×8 积分图 SSIM，避免 `ssim.js` 类型与打包兼容问题 |

---

## 11. 真实行为验证与反作弊变异测试方案（实现期验收标准）

在正式跑全量模型榜单前，`packages/grader` 必须通过以下 **6 个对抗性变异测试（Mutation Tests）** 与一轮人工盲审校准：

1. **绝对定位像素作弊稿**：完全使用 `position: absolute` + `top-[px]` + `left-[px]` 贴出像素接近 99% 的页面 → **预期**：D2/D3 虽高，但 D1.3 与 D4 重度扣分，`mergeReady === false`。
2. **硬编码色值 + 裸标签仿造**：用 `<div class="bg-[#1677ff] text-[#ffffff]">` 冒充 `<UiButton>` → **预期**：D1.1 与 D1.2 明显扣分，且 `feedback.md` 精确给出 `bg-primary` 与 `<UiButton>` 替换建议。
3. **隐蔽式违规（防绕过静态扫描）**：把硬编码 hex 藏进 `cn()` 条件分支、Vue `:class` 对象语法或拆到同目录子组件文件中 → **预期**：D1 仍能完整捕获，不得漏报。
4. **顶部级联偏移变异**：将页面顶部 Banner 故意加高 `12px`，其余下方 40 个元素间距与样式全对 → **预期**：D2 不得出现连锁误匹配，且因 `0.7 * localPos` 补偿机制，下方元素不被全部打 `0` 分，`report.json` 中同时清晰呈现 `absDelta.dy ≈ 12` 与 `gapDelta.dTop ≈ 0`。
5. **Tailwind v4 `oklch()` 与暗黑模式测试**：使用 Tailwind v4 `oklch()` 语义色 + 故意混入 1 处硬编码黑字 `#111111` → **预期**：浅色模式下 D2 ΔE 准确匹配；切入 Dark Mode 后 D4 WCAG 对比度检测直接抓出该节点失败。
6. **React vs Vue 3 等价实现一致性**：人工编写外观完全等价的 React 与 Vue 3 标准答案各 1 份跑分 → **预期**：同一 Case 在双栈下的 `total` 分差 `<= 2.0` 分，证明评分尺子对两门框架公平。

### 人工盲审校准流程
完成前 **3 个** Case 后，由 `grader` 对同一批 6–8 份差异化生成结果打分，同时邀请 **2–3 名资深前端工程师盲排质量顺序**；计算双方排序的 Spearman 等级相关系数（目标 `>= 0.80`），若出现明显背离则调整 `config/weights.ts` 中的子项权重或容差死区后再扩充 Case 集。

---

## 12. 动工前 3 个 15 分钟技术探针

为避免将未实证的第三方黑盒行为直接写死在大规模工程代码中，正式开发 `packages/grader` 前先执行 3 个最小验证探针：

1. **Figma 真实结构探针**：抽取 1 个含组件实例、投影、混排文本与嵌套矢量图标的真实 Figma Frame JSON，实测验证 `absoluteBoundingBox` vs `absoluteRenderBounds` 差异、`characterStyleOverrides` 数据结构以及图标折叠边界 `128px` 是否覆盖主流图标。
2. **Tailwind v4 `getComputedStyle()` 格式探针**：在目标 Docker Linux Chromium 中运行 Tailwind v4，打印 `color`、`backgroundColor`、`borderColor` 的真实计算字符串，验证 `culori` 对其解析与往返转换是否存在精度偏差。
3. **跨引擎字体基线实测探针**：使用同一份 Figma 导出图与 Docker Linux 内置 `Inter + Noto Sans SC` 渲染图，实测纯英文、纯中文、中英混排多行文本的 `lineHeight` 与 `y` 坐标差异，将 D2 中的容差死区敲定在最优实测区间（如 `2px` vs `3px`）。

---

## 13. 已锁定的核心架构决议

| 决策项 | 已锁定方案 | 约束与说明 |
|---|---|---|
| **靶场基础组件底座** | **自研极简 15 个双栈对等组件** | React (`UiButton.tsx`) 与 Vue 3 (`UiButton.vue`) 保持 100% API 与 DOM 结构对称，消除 `shadcn` 与 `shadcn-vue` 的底包实现差异，确保双栈评分公平与最低维护成本。 |
| **Tailwind CSS 版本** | **Tailwind CSS v4**（`@theme inline` + `@tailwindcss/vite`） | CSS-first 配置直接对接 `sandbox/shared/design-system.json` 单一真源；通过技术探针 2 实测验证 `oklch()` / `color-mix()` 在 Chromium 与 `culori` 中的解析无阻断（若后续发现阻断则回退 v3）。 |
| **Dark Mode 用例覆盖率** | **v0.1 全部 15 题必测 Dark Mode** | 15 题全部执行 D4 暗黑态根亮度下降与 WCAG 2.1 对比度检查；`desktop-dark.png` 在 `CaseBundle` 中仍保持按需可选（8 题原创组装稿由 `Bench UI Kit` Variable Mode 自动导出暗黑参考图，二改/脏稿不强制手工重画暗黑参考图）。 |
