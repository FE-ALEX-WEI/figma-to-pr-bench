# 低成本无版权争议 Figma 用例制作指南

> **适用范围**：`figma-to-pr-bench` MVP 15 题用例集建设（重点支撑 `Seed-3` 种子校准集与后续 `lite` 公开榜）  
> **核心目标**：以 **0 USD 制稿现金成本**（不含后续跑模型榜单 API 费）、**无版权纠纷**、**不触碰 Figma 免费版 REST API 月度限额** 的方式，产出兼顾“工程真实感”与“高区分度”的冻结测试用例集。

---

## 1. 核心结论与「8 + 4 + 3」混合造稿策略

### 1.1 四条造稿路线对比

| 候选路线 | 工时与现金成本 | 版权与合规风险 | 图层真实度 | 泄题 / 污染风险 | 结论 |
|---|---|---|---|---|---|
| **全手动从零手绘 15 屏** | 高（约 30–40 小时，估算） | 低（原创可控） | 中（容易画得过于规整） | 低 | 不推荐（周期长，易半途而废） |
| **Code-to-Figma 反生（如 `html.to.design`）** | 极低 | 中（取决于源网页） | **差**（缺乏真实设计师坏习惯） | **极高**（残留类名与 DOM 结构） | **禁止** |
| **直接搬运热门 Figma Community 模板** | 低 | 中（需严格署名与换图） | 高 | **高**（100k+ 模板易被大模型记忆） | 不建议单独使用 |
| **「8 + 4 + 3」混合造稿法（推荐）** | **低～中（约 16.5–20.5h，估算）** | **可控（双协议隔离 + 清洗）** | **高（含真实二改与专向造脏）** | **极低** | **推荐采用** |

> [!WARNING]
> **为什么严禁使用 Code-to-Figma 反生“脏稿”或成稿？**
> 1. `html.to.design` 等工具转换出来的节点天然符合 HTML 盒模型和 Flexbox 嵌套，**完全不具备真实设计师的图层习惯**（如拆散的 `RECTANGLE + TEXT` 按钮、无 Auto Layout 的散装坐标、多段 `characterStyleOverrides` 混排）；
> 2. 转换产物的图层 `name` 常直接残留 `div.flex.gap-4`、`bg-primary` 等前端类名，喂给 Figma MCP 时相当于**直接把答案写进考题**。

### 1.2 「8 + 4 + 3 = 15 题」配比方案

1. **8 题原创组装（`Bench UI Kit` 乐高拼装）**  
   先基于 `sandbox/shared/design-system.json` 构建一套极简 `Bench UI Kit`（15 个标准组件 + 对应 Variables）。随后像搭乐高一样拼出 8 个典型业务屏，全部使用虚构中性业务文案与数据，可按 `MIT` / `CC0` 自由分发。
2. **4 题 Figma Community CC BY 4.0 深度二改**  
   刻意避开复制量 10 万+ 的顶流模板（降低 LLM 预训练记忆污染），挑选点赞数在 **数百至数千级别** 的真实中小型设计稿，通过 **5 步合规清洗 SOP**（换字体 → 换图/去品牌 → 换虚构中英文案 → 重绑 `Bench UI Kit` Variables → 补齐 `ATTRIBUTION.md`）保留真实版式复杂度的同时消除版权隐患。
3. **3 题“脏 Figma 稿”专项抗噪测试**  
   在已组装/二改完成的成稿副本上有意注入国内与海外设计师最常见的高频坏习惯，专测 AI 能否理解视觉意图并交付合规代码，而不是机械抄写垃圾图层：
   - 拆掉 Auto Layout，改为平铺绝对坐标 `GROUP`；
   - 把规范组件按钮 `Detach` 后拆成相互独立的 `RECTANGLE + TEXT`；
   - 包裹 5–7 层无意义的 `Frame 42731xxx` 冗余嵌套并保留 `visible: false` 废弃图层；
   - 将图标拆散为多条未编组 `VECTOR` 路径；
   - 混入肉眼难辨的近似脏色值（如与语义色相差 ΔE < 1.5 的 `#2462EA`）与非标准间距（如 `15px`、`7px`圆角）。

---

## 2. 版权合规与反泄题红线（4 项硬约束）

### 2.1 双协议隔离与署名机制
根据 Figma 官方社区规则，Figma Community 上免费公开的社区文件默认采用 **CC BY 4.0（知识共享署名 4.0 国际许可协议）** 发布——允许复制、再分发与商业/非商业二改，前提是**必须保留原作者署名并说明修改内容**。严禁收录付费模板、未标明开源协议的商业 UI Kit，或直接截取 Dribbble / Mobbin / 商业产品线上页面作为原稿。

仓库根目录实行严格双协议隔离：
- `LICENSE-CODE`（`MIT`）：覆盖 `packages/grader/`、`sandbox/`、`runners/`、`site/` 及原创组装用例；
- `LICENSE-CASES`（`CC BY 4.0`）：覆盖 `cases/` 下的 Figma 派生数据，凡来自社区二改的目录必须附带 `ATTRIBUTION.md`：

```markdown
# Attribution

- **Source Title**: <原 Figma Community 作品名称>
- **Author**: <原作者显示名 / 主页链接>
- **Source URL**: <Figma Community 原始链接>
- **License**: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)
- **Modifications Made**:
  1. 替换全部字体为 SIL OFL 白名单字体（Inter / Noto Sans SC / JetBrains Mono）
  2. 移除原品牌标识与商业图片，替换为原创虚构文案与抽象 SVG 占位素材
  3. 重新绑定 Bench UI Kit 语义 Variables 并冻结导出 JSON_REST_V1 快照
```

### 2.2 字体白名单（兼顾版权与 Docker 跨平台可复现）
商业字库（如苹果 `SF Pro`、`PingFang SC` 苹方、`Hiragino`、微软 `Microsoft YaHei` 雅黑）既禁止随开源仓库打包分发，也无法直接装进 Linux Docker 评测镜像，一旦使用必导致渲染高度与行高漂移。因此硬锁 **SIL OFL 1.1** 开源字体白名单：
- **唯一允许字体**：`Inter`（英文与数字）、`Noto Sans SC`（简体中文）、`JetBrains Mono`（等宽 ID / 密钥 / 代码）；
- **版本锁定**：Figma 本地安装与 `docker/` 镜像内 `fc-cache` 必须使用**完全同一版本的 `.ttf`/`.otf` 字体文件**。

### 2.3 图标与图片素材白名单
- **图标库**：仅允许 `Lucide`（ISC）、`Heroicons`（MIT）、`Tabler Icons`（MIT）；
- **图片与头像**：严禁保留原稿真人摄影头像、Unsplash/商业图库照片，或 Apple / Stripe / Linear 等真实公司 Logo；统一替换为纯 SVG 抽象几何占位插画，或 `DiceBear` 下采用 CC0/MIT 协议的纯几何风格（如 `identicon` / `rings` / `shapes`，接入前需逐一核对对应风格的单体 License）；
- **虚构品牌词表**：统一使用虚构中性品牌，例如 `CloudPulse`、`KitePay`、`NovaGrid`、`星图工坊`、`云澜控制台`。

### 2.4 反训练集污染与反泄题清洗
- 全部文案与数值使用虚构中性业务数据（避免搬运 Tailwind UI / shadcn 官网原样示例文案）；
- 导出后通过脚本全量扫描 `figma.json` 中所有节点的 `name` 字段，若命中 `div.`、`span.`、`flex-`、`grid-cols-`、`bg-primary`、`bg-[#`、`text-[` 等前端代码泄漏特征词，直接拒绝入库。

---

## 3. 完整 15 题 MVP 清单（5 类 × 3 题）

> **Seed-3 校准种子集**：标有 `⭐ Seed-3` 的 3 题（`C01`、`C04`、`C07`）覆盖「基础组件 + 表格多实例匹配 + 中英脏数据排版」，在 Week 1–2 优先制作并用于 `grader` 校准；**Dark Mode 全部 15 题必测**（所有 15 题强制执行 D4 暗黑亮度下降与 WCAG 2.1 对比度压测；其中 8 题原创组装稿通过 Variable Mode 一键导出 `desktop-dark.png`，4 题二改与 3 题脏稿不强制手工重画暗黑参考图）。

| 编号 | 用例名称 | 类别 | 来源方式 | 视口 | Dark Mode | 核心考察陷阱与对应 Grader 机制 |
|---|---|---|---|---|---|---|
| **C01** ⭐ | **SaaS 三栏定价卡片**<br>`pricing-tiers-card` | `tokens-components` | 原创组装 | Desktop + Mobile | 是（含暗黑图） | `<UiButton>` 多变体、`popular` `<UiBadge>`、语义边框/阴影；测 D1.1 组件复用 + D4 移动端堆叠与暗黑对比度 |
| **C02** | **订单详情摘要卡**<br>`order-summary-card` | `tokens-components` | 原创组装 | Desktop | 是（含暗黑图） | `tabular-nums` 等宽金额右对齐、状态 `<UiBadge>` 语义色、图标与标题基线对齐；测 D1.2 Token + D2 精确 ΔE |
| **C03** | **团队成员权限行列表**<br>`team-members-list` | `tokens-components` | 原创组装 | Desktop | 是（含暗黑图） | `<UiAvatar>`、角色 `<UiSelect>`、禁用态删除按钮、名字+邮箱双行混排；测 D1.1 props 变体 + D4 `empty` 空态 |
| **C04** ⭐ | **带筛选栏的数据表格**<br>`filterable-orders-table` | `dense-admin` | CC BY 4.0 二改 | Desktop + Mobile | 是（D4 必测） | 搜索 `<UiInput>` placeholder 采集、筛选 `<UiSelect>`、表格每行重复 `"编辑"/"详情"` 按钮（测 D2 匈牙利匹配消歧）、Mobile 端合法 `overflow-x-auto` 横向滚动豁免 |
| **C05** | **多段校验设置表单**<br>`account-billing-form` | `dense-admin` | 原创组装 | Desktop | 是（含暗黑图） | `<UiInput>` 默认/聚焦/错误/禁用四态、`<UiTextarea>`、`<UiSwitch>`、`destructive` 错误文本色；测 D1.1 禁用裸 `<input>` |
| **C06** | **指标概览顶栏 + 侧边导航壳**<br>`analytics-kpi-shell` | `dense-admin` | CC BY 4.0 二改 | Desktop + Tablet + Mobile | 是（D4 必测） | 左侧导航固定宽 + 右侧 4→2→1 响应式 KPI 网格 + 趋势胶囊标签；测 D4 三断点防破版 |
| **C07** ⭐ | **跨国物流工单卡片流**<br>`bilingual-ticket-feed` | `cjk-dirty-data` | 原创组装 | Desktop + Mobile | 是（含暗黑图） | 中英混排行高基线（C2/D2 容差实测）、多标签自动换行、`line-clamp-2`、超长单号 `ORD-2026-CNUS-998172635412` 不断行撑破测试（D4 `overflow` fixture） |
| **C08** | **商品 SKU 规格选择信息卡**<br>`ecommerce-sku-panel` | `cjk-dirty-data` | 原创组装 | Desktop | 是（含暗黑图） | 同一文本框混排价格 `¥1,299.00 / 套`（触发 Figma `characterStyleOverrides` `isMixedStyle` 保护）、多规格按钮选中态与缺货禁用态 |
| **C09** | **通知中心时间线**<br>`notification-drawer-list` | `cjk-dirty-data` | CC BY 4.0 二改 | Desktop | 是（D4 必测） | 未读红点（检测 `::before` 或小 `surface` 原子）、右侧相对时间 `2小时前` 防被挤压折行、`empty` 空态提示 |
| **C10** | **API 密钥管理面板**<br>`developer-api-keys` | `responsive-dark` | 原创组装 | Desktop + Mobile | 是（含暗黑图） | `JetBrains Mono` 等宽密钥省略截断、复制图标按钮、危险提示 `<UiAlert>`；专抓暗黑模式下硬编码浅灰/黑字导致的 WCAG 对比度不达标 |
| **C11** | **营销 Hero + 三列 Bento 区**<br>`product-hero-bento` | `responsive-dark` | CC BY 4.0 二改 | Desktop + Tablet + Mobile | 是（D4 必测） | 大标题字阶层次、主次双 CTA、3→2→1 列流式网格、抽象 SVG 配图；测 D3 白底校准 SSIM 与响应式断点 |
| **C12** | **分步向导头 + 审批详情双栏**<br>`approval-detail-split` | `responsive-dark` | 原创组装 | Desktop + Mobile | 是（含暗黑图） | Stepper 进度连线、Desktop 左右 7:5 双栏 → Mobile 垂直堆叠、底部吸底操作栏 |
| **C13** | **无 Auto Layout 散装审批卡**<br>`noisy-unstructured-card` | `noisy-figma` | 脏稿专项 | Desktop | 是（D4 必测） | 全文拆除 Auto Layout 改平铺 `GROUP`、按钮拆为分离的 `RECTANGLE + TEXT`；抓直接抄写 `position: absolute` 的劣质方案（D1.3 + D4） |
| **C14** | **深层嵌套 + 隐藏废弃图层面板**<br>`noisy-deep-nesting-panel` | `noisy-figma` | 脏稿专项 | Desktop | 是（D4 必测） | 注入 5–7 层无意义 `Frame 42731xxx` 包裹、3 个 `visible: false` 废弃模块、未编组多 `VECTOR` 图标；测 AI 能否过滤不可见层并折叠 DOM |
| **C15** | **近似脏色值 / 脏间距落地页卡**<br>`noisy-offscale-tokens` | `noisy-figma` | 脏稿专项 | Desktop | 是（D4 必测） | 故意注入 `#2462EA`（与 `primary` 差 ΔE < 1.5）、`padding: 15px`、`radius: 7px`；测 AI 能否吸附到最接近的项目语义 Token 而非输出 `bg-[#2462ea] p-[15px]` |

> **数量核对**：原创组装 `8` 题（`C01, C02, C03, C05, C07, C08, C10, C12`）+ CC BY 4.0 二改 `4` 题（`C04, C06, C09, C11`）+ 脏稿专项 `3` 题（`C13, C14, C15`）= **15 题**。

---

## 4. 零配额、低成本导出流水线（避开 Figma 免费版 API 限流）

### 4.1 为什么不能直接在线调 REST API？
根据 Figma 开发者平台限流策略，`GET /v1/files/:key`、`GET /v1/files/:key/nodes` 与 `GET /v1/images/:key` 同属 **Tier 1 端点**。当被请求的文件位于 **Free / Starter 计划**账号下时（即使调用方持有付费席位 Token，限制依然绑定于文件所在空间），Tier 1 接口存在严格的月度限额（约 **20 次/月**），超限即返回 `429 Too Many Requests`（响应头含 `Retry-After`、`X-Figma-Rate-Limit-Type`、`X-Figma-Plan-Tier`）。因此，**绝不能在日常调试或跑 Benchmark 时实时拉取 Figma API**。

### 4.2 主推方案：本地 Figma Development Plugin（0 REST API 配额消耗）
利用 Figma Plugin API 原生提供的 `exportAsync({ format: 'JSON_REST_V1' })`，可在 Figma 桌面端本地直接导出与 REST API `/v1/files/:key/nodes` 结构完全一致的 JSON、参考 PNG 以及内嵌图片资产，**全程消耗 0 次 REST API 配额**。

本地插件核心逻辑参考（约 35 行，仅保存在本地开发目录作为造稿工具，不随待测提交发布）：

```typescript
// 本地造稿导出插件核心片段（0 REST API 配额消耗）
async function exportSelectedCaseBundle() {
  const frame = figma.currentPage.selection[0];
  if (!frame) throw new Error('请先选中要导出的用例根 Frame');

  // 1. 直接生成与 GET /v1/files/:key/nodes?ids=... 完全同构的节点 JSON
  const restNodeJson = await frame.exportAsync({ format: 'JSON_REST_V1' });

  // 2. 导出 1x 参考图（关键：必须与 Playwright deviceScaleFactor: 1 保持 1:1 对齐）
  const pngBytes = await frame.exportAsync({
    format: 'PNG',
    constraint: { type: 'SCALE', value: 1 },
  });

  // 3. 递归提取节点树中用到的 imageHash 并离线导出原始字节（写入 assets/）
  const imageAssets: Record<string, Uint8Array> = {};
  const collectImages = async (node: SceneNode) => {
    if ('fills' in node && Array.isArray(node.fills)) {
      for (const fill of node.fills) {
        if (fill.visible !== false && fill.type === 'IMAGE' && fill.imageHash && !imageAssets[fill.imageHash]) {
          const bytes = await figma.getImageByHash(fill.imageHash)?.getBytesAsync();
          if (bytes) imageAssets[fill.imageHash] = bytes;
        }
      }
    }
    if ('children' in node) {
      for (const child of node.children) await collectImages(child);
    }
  };
  await collectImages(frame);

  return { restNodeJson, pngBytes, imageAssets };
}
```

> [!IMPORTANT]
> **缩放倍率对齐（Pitfall）**：插件导出 PNG 时使用 `SCALE: 1` 还是 `SCALE: 2`，必须与 `packages/grader` 中 Playwright 渲染时的 `deviceScaleFactor` 严格保持一致（推荐统一使用 `1x`，减少计算开销与磁盘体积），否则 D3 的尺寸校验与 `pixelmatch` 会直接报错。

### 4.3 备选方案：单文件批量 REST API 拉取
若暂时不想装本地开发插件，可将全部 15 题的画板放在**同一个 Figma 文件**的不同 Page 或分区中，用 **1 次** `GET /v1/files/:key/nodes?ids=id1,id2,...,id15` 与 **1 次** `GET /v1/images/:key?ids=id1,id2,...,id15&scale=1` 一次性拉齐并冻结到本地 `cases/`，全过程仅消耗 2–3 次月度配额。

### 4.4 Benchmark 跑分期 MCP 限流兜底
在正式运行榜单矩阵时（15 题 × 6 模型 × 2 栈 = 180 次独立任务，如果叠加自修循环可达数百次），**严禁让各路 MCP 每次直连 Figma 云端**。必须在 `runners/` 层采用以下二选一策略：
1. 在测试沙盒前架设本地**只读 HTTP 响应缓存代理**，首次命中后全部从本地冻结快照直接返回；
2. 或对读取本地冻结 `figma.json` / Desktop MCP 的调用做离线重放，**既彻底消除 `429` 中断，又保证所有被测模型拿到的设计上下文字节级完全一致**。

---

## 5. 极简 `Bench UI Kit` 建库与 5 步二改清洗 SOP

### 5.1 `Bench UI Kit` 建库顺序（支撑 8 题原创 + 重绑清洗）
1. **同步 Variables**：写一个一次性插件脚本读取 `sandbox/shared/design-system.json`，在 Figma 中创建与代码 1:1 同名的 Color / Spacing / Radius Variables，并为 Color 集合建立 `Light` 与 `Dark` 两个 Mode；
2. **搭建 15 个基础组件**：按 `design-system.json` 构建 `UiButton`、`UiInput`、`UiTextarea`、`UiSelect`、`UiSwitch`、`UiBadge`、`UiAvatar`、`UiCard`、`UiAlert`、`UiTable`、`UiTabs`、`UiCheckbox`、`UiRadio`、`UiTooltip`、`UiDivider`，组件名与 Variant Property 名直接对齐代码侧 props；
3. **强制规范排版**：8 题原创组装稿全部开启 Figma Auto Layout，文本全部应用已定义的字号/行高样式；
4. **暗黑模式参考图导出**：对全部 8 题原创组装稿（及完成 Variables 重绑的二改稿），只需切换画板的 Variable Mode 为 `Dark` 后再跑一次导出插件即可同时产出 `desktop-dark.png`，无需手画两份稿。

### 5.2 CC BY 4.0 二改稿 5 步标准化清洗 SOP
1. **Duplicate 到本地 Drafts**：打开选定的中等/小众社区作品，复制到个人草稿箱，立即记录原作者、标题与原链接准备填入 `ATTRIBUTION.md`；
2. **全选替换白名单字体**：利用 Figma 选中同字体功能（Select all with same font）批量替换所有文本为 `Inter`、`Noto Sans SC` 或 `JetBrains Mono`；
3. **清理外部图片与商业 Logo**：删除原稿所有真实人脸/商业图与真实产品标识，替换为纯 SVG 几何占位或符合 CC0/MIT 的 `DiceBear` 头像，图标统一替换为 `Lucide` / `Heroicons`；
4. **重写虚构中英文案**：将原稿随机英文/商业项目文案改写为符合 `cases/<id>` 设定的中性虚构业务数据（注意保留中文长短句与数字混排特征）；
5. **重绑基础组件与 Variables**：把原稿的关键按钮、输入框、状态标签替换为 `Bench UI Kit` 组件实例（或保留真实布局壳但绑定 `design-system.json` 颜色/间距 Variables），随后用本地插件导出并填入 `ATTRIBUTION.md`。

### 5.3 3 题“脏稿”标准造脏清单
基于干净版成稿复制出独立画板后，按以下清单定向制造噪声：
- **C13**：全选容器执行 `Remove Auto Layout`，对关键组件执行 `Detach Instance`，把 `<UiButton>` 拆回孤立的矩形图层 + 文本图层；
- **C14**：选中核心模块反复 `Frame Selection` 套 5–7 层无语义 `Frame 42731xxx`，复制 3 块旧版草案改名为 `old_v1` 并关闭小眼睛（`visible: false`），把几个 `Lucide` 图标 `Flatten` 并拆成未编组散装 `VECTOR`；
- **C15**：批量解除关键节点的 Color/Spacing Variable 绑定，手动将主按钮色偏移为 `#2462EA`、卡片内边距改为 `15px`、圆角改为 `7px`。

---

## 6. 单题入库验收门禁（5 项 Quality Checklist）

每道用例在合并进 `cases/` 目录前，必须通过自动化校验脚本与最低可行性验证：

1. **目录与 Schema 完整性**：
   - `case.json`、`figma.json`、`expected-spec.json`、`props.fixtures.json`（必须完整包含 `default` / `overflow` / `empty` 三组数据）、`references/`、`assets/`（若存在引用图片）齐备且通过 JSON Schema 校验；CC BY 4.0 来源必须存在非空 `ATTRIBUTION.md`。
2. **字体与外链自动扫描**：
   - 扫描 `figma.json` 中全部 `TEXT` 节点，确认主样式及 `styleOverrideTable` 中的 `fontFamily` **100% 命中白名单**（`Inter` / `Noto Sans SC` / `JetBrains Mono`），且无任何外部 `http://` / `https://` 图片外链。
3. **反泄题图层名扫描**：
   - 正则扫描 `figma.json` 全量节点 `name` 字段，若出现 Tailwind 类名或 HTML 标签前缀（`div.`、`flex-`、`grid-cols-`、`bg-primary`、`bg-[#`、`text-[`、`rounded-[`）则自动报错阻断。
4. **黄金参考可解性校验（Gold Sanity Check）**：
   - 为每题（**Week 1–2 至少对 Seed-3 全覆盖**）编写 1 份严格遵守 `design-system.json` 的手写参考实现分别跑通 React 与 Vue 3 `grader`，要求双栈均满足 **`total >= 92` 且 `mergeReady === true`**，证明参考图本身无无法实现的 Figma 伪影或 Grader 误杀。
5. **模型区分度校验**：
   - 在 Seed-3 上用同一基础模型对比“裸跑无规范”与“规范注入 + 自修循环”，要求分数差 **`>= 12` 分**（若所有方案都在 90+ 或都在 30-，说明题目无区分度，需调整复杂度或 `expected-spec.json`）。

---

## 7. 单人时间与现金预算估算

> 以下工时基于单人（熟悉 React/Vue 与基础 Figma 操作）完成 MVP 全流程的经验估算，实际耗时受二改选稿速度与调试情况影响。

| 工作项 | 预估工时 | 现金成本 | 说明 |
|---|---|---|---|
| **构建 `Bench UI Kit`（Variables + 15 个组件）** | 2–3 小时 | 0 USD | 配合一次性导入脚本直接从 `design-system.json` 生成 Variables |
| **编写本地 0 配额导出插件 + 入库校验脚本** | 1.5 小时 | 0 USD | 约 35 行插件导出 + Node.js Schema/字体/防泄题检查脚本 |
| **Seed-3 种子集（`C01, C04, C07`）+ 黄金校验** | 3–4 小时 | 0 USD | 含手写双栈 Gold 参考实现及与 `grader` v0.1 联合校准 |
| **其余 12 题造稿、清洗、造脏与导出** | 8–10 小时 | 0 USD | 其中 6 题组装约 0.5h/题，3 题 CC BY 4.0 清洗约 1h/题，3 题造脏约 0.5h/题 |
| **生成 15 题 `expected-spec.json` & 三态 `fixtures`** | 2 小时 | 0 USD | 可用本地 CLI / AI 根据 `figma.json` 辅助生成初稿后人工核对边界值 |
| **全量 15 题 Dark Mode 导出与对比度校对** | 2–3 小时 | 0 USD | 原创 8 题一键切 Variable Mode 导出；全 15 题通过 D4 Dark Mode WCAG 校对 |
| **合计（MVP 15 题完整可用集）** | **约 18.5–23.5 小时** | **0 USD** | 不含后续运行多模型 Leaderboard 的 LLM API 评测费 |

### 强烈建议的防返工执行顺序
**切忌先闷头画完 15 题再开发 `packages/grader`。**  
正确节奏是：**Week 1 先只做 `Bench UI Kit` + 导出插件 + Seed-3（`C01`, `C04`, `C07`）** → 用这 3 题把 `grader` 跑通并完成 6 组变异测试与人工盲审校准 → **确认 `figma.json` 字段需求与容差死区不再变动后**，再批量生产剩余 12 题，避免 15 套冻结数据反复重新导出。
