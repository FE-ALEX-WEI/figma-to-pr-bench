# 三项动工前技术探针实测报告

> **实测时间**：2026-12-07  
> **运行环境**：macOS (`MacIntel` / Darwin arm64)，Node `v24.11.1`，pnpm `10.28.1` (`node-linker=hoisted`)  
> **Chromium**：Playwright 本地缓存 `chromium_headless_shell-1255`（Chromium `159.0.8154.6`），全程离线执行（非本地回环请求全部阻断，拦截数 `0`）

---

## 1. 总结论与架构去留决策

| 探针 | 状态 | 核心实证结论 | 是否需要调整技术选型 |
|---|---|---|---|
| **探针 2：Tailwind v4 色彩与对比度** | **已实测通过** | React 与 Vue 3 在 Light/Dark 模式下全部 12 项 Token 与 `culori` 计算结果 **`maxDeltaE = 0`**；全部 8 组 WCAG 2.1 AA 对比度均 `>= 5.83:1` | **锁定 Tailwind CSS v4**（无需回退 v3） |
| **探针 1：Figma `JSON_REST_V1` 结构** | **合成夹具自测通过 / 真实稿待测** | 脚本准确检出 `boundingBox` vs `renderBounds` 差值（`16px`）、混排 `characterStyleOverrides`、可折叠图标（`20×20`）、非白名单字体与泄漏命名 | 需用户用 `tools/figma-exporter` 导出 1 个真实 Frame 复测 |
| **探针 3：字体渲染基线** | **宿主机实测通过 / Docker Linux 待测** | 验证了 `Range.getBoundingClientRect()` vs `lineHeight` 存在 `-2px ~ +1px` 紧凑框偏移；并发现 `document.fonts.check()` 在无 `@font-face` 时对未安装字体也会误报 `true` | Docker 容器须改用 `fc-match` 校验字体落地，而非 `document.fonts.check()` |

---

## 2. 探针 2 实测详情：Tailwind v4 `getComputedStyle()` 与 `culori`

命令：`pnpm build:sandboxes && pnpm probe:color`  
基线检查：React (`sandbox/react/dist`) 与 Vue 3 (`sandbox/vue/dist`) 各自构建出完全一致的 CSS bundle（`index-BSgOnpHO.css`，`12.23 kB`），页面 `pageerror = 0`、`blockedRequests = 0`。

### 2.1 Chromium 159 真实计算样式字符串格式

| 测试场景 | 实测 `getComputedStyle()` 原文示例 | `culori` 解析与合成结果 | CIEDE2000 ΔE（React & Vue 3） |
|---|---|---|---|
| **直接语义 Token（Light）** | `oklch(0.49 0.21 262)` (`bg-primary`)<br>`oklch(0.88 0.008 255)` (`border-default`) | `parseToRgba()` 无损转 sRGB（`#0f52d4` / `#d4d8dd`） | **`0`** |
| **直接语义 Token（Dark）** | `oklch(0.51 0.2 262)` (`bg-primary`)<br>`oklch(0.32 0.016 260)` (`border-default`) | `parseToRgba()` 无损转 sRGB（`#1c5bd6` / `#2e333b`） | **`0`** |
| **透明度修饰符 `bg-primary/50`（Light）** | `oklab(0.49 -0.0292264 -0.207956 / 0.5)` | `compositeOver()` 叠加到 `surface` 后 `#87a9ea` | **`0`** |
| **透明度修饰符 `bg-primary/50`（Dark）** | `oklab(0.51 -0.0278347 -0.198054 / 0.5)` | `compositeOver()` 叠加到 `surface` 后 `#163778` | **`0`** |

### 2.2 顺带发现的关键工程约束：Gate 禁动画样式必须前置注入
首次运行探针 2 时，未注入 Gate 规范中的禁动画 CSS，而 `<UiButton>` 自带 `transition-colors`；在切换 `<html class="dark">` 仅等待 `30ms` 后采样的 `bg-primary` 与 `bg-destructive` 返回了过渡中间态字符串 `oklab(0.4935 -0.0289828 -0.206223)`（导致 `ΔE = 2.2145`）。  
补充注入 `*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }` 后，全量 Token 立即稳定收敛至 **`ΔE = 0`**。这实证了 `grader-design.md` §4.4 禁动画注入在主题切换压测中的必要性。

### 2.3 WCAG 2.1 AA 对比度实测结果（`design-system.json` v0.1.0）

| 配色对 | Light 模式对比度 | Dark 模式对比度 | 门限 (`>= 4.5:1`) |
|---|---|---|---|
| `fg-primary` on `canvas` | `17.34` | `17.52` | PASS |
| `fg-primary` on `surface` | `18.10` | `16.45` | PASS |
| `fg-primary` on `surface-muted` | `15.89` | `14.65` | PASS |
| `fg-secondary` on `surface` | `10.86` | `11.69` | PASS |
| `fg-muted` on `surface` | `6.82` | `8.02` | PASS |
| `fg-muted` on `surface-muted` | `5.99` | `7.14` | PASS |
| `fg-inverse` on `primary` | `6.40` | `5.83` | PASS |
| `destructive-fg` on `destructive` | `6.37` | `5.94` | PASS |

---

## 3. 探针 1 实测详情：`JSON_REST_V1` 解析脚本自检

命令：`pnpm probe:figma`（使用内置合成夹具 `tools/probes/fixtures/sample-figma-rest-v1.json`，标注 `[SYNTHETIC SELF-TEST — NOT A REAL FIGMA EXPORT]`）

- 扫描统计：`totalNodes = 8`，`visibleNodes = 7`，`hiddenNodes = 1`；
- 包围盒差异：`boxDeltaCount = 2`，`maxBoxDeltaPx = 16`（阴影卡片 `TierCardPro` `absoluteBoundingBox` `300×420` vs `absoluteRenderBounds` `316×436`）；
- 混排文本：`mixedStyleTextCount = 1`（`¥1,299.00 / 年` 检出 `characterStyleOverrides` 与 `styleOverrideTable["1"]`）；
- 矢量归类：`collapsibleIconCount = 1`（`CheckIcon` `20×20`），`largeVectorIllustrationCount = 2`（`220×160` 容器及其内部 `200×160` 矢量）；
- 合规拦截：`nonWhitelistFontCount = 1`（检出隐藏图层中的 `PingFang SC`），`leakNameHitCount = 1`（检出 `div.flex-col.bg-primary`）。

---

## 4. 探针 3 实测详情：宿主机字体基线与 `document.fonts.check` 陷阱

命令：`pnpm probe:fonts`（宿主机 macOS，**未安装 `Inter` / `Noto Sans SC` / `JetBrains Mono` 本地字库**，已由系统字体兜底渲染）

- **关键 API 陷阱**：宿主机 `loadedFacesCount === 0`，但浏览器 `document.fonts.check('14px "Inter"')`、`Noto Sans SC`、`JetBrains Mono` 均返回 `true`（依据 CSS Font Loading 规范，页面没有对应 `@font-face` 时 `check()` 不检测系统字体是否存在，一律返回 `true`）。**结论**：Docker 镜像构建自检必须使用 `fc-match "Inter"` 等 `fontconfig` 命令验证字体安装，不可依赖 `document.fonts.check()`。
- **宿主机盒模型偏移实测**：
  - `s1`（`Inter` `14px/20px` 英文单行）：`rangeRect.height = 20px`，`topInset = 0px`，`rangeVsLineHeightDeltaPx = 0px`；
  - `s2`（`Noto Sans SC` `14px/20px` 中文单行）：`rangeRect.height = 20px`，`topInset = 0px`，`rangeVsLineHeightDeltaPx = 0px`；
  - `s3`（`Inter + Noto Sans SC` `14px/20px` 两行）：`rangeRect.height = 40px`（`clientRectLines = 2`），`topInset = 0px`；
  - `s4`（混排 `24px/32px` `¥1,299.00 / 年订阅方案`）：`rangeRect.height = 33px`（超出 `lineHeight` `+1px`，`topInset = -1px`）；
  - `s5`（`JetBrains Mono` `12px/16px`）与 `s6`（`Inter` `16px/24px`）：`Range` 紧凑框分别高 `14px` 与 `22px`（比 `lineHeight` 小 `2px`，上下各留 `1px` inset）。

---

## 5. 尚未验证的边界（下一步前需补齐）

1. **Linux Docker 容器与真实开源字体基线未验证**：本机 Docker daemon 当前处于停止状态（`DOCKER_STOPPED`），`docker/Dockerfile` 尚未 `docker build` 运行，Linux 容器内安装 `Inter` / `Noto Sans SC` / `JetBrains Mono` 后的真实行高与与 Figma 导出图的跨端误差尚待实测（待启动 Docker Desktop 后即可一行验证）。
2. **真实 Figma 导出的 `JSON_REST_V1` 结构未验证**：当前仅跑通合成夹具；需在 Figma Desktop 导入 [tools/figma-exporter/manifest.json](../tools/figma-exporter/manifest.json)，导出 1 个包含实例、阴影、混排文本与嵌套图标的真实 Frame，再执行 `pnpm probe:figma <真实路径/figma.json>` 锁定真实字段细节。
