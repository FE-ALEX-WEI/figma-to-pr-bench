# `@bench/figma-exporter`（零 REST API 配额本地导出插件）

使用 Figma Plugin API `node.exportAsync({ format: 'JSON_REST_V1' })` 直接导出与 Figma REST API `/v1/files/:key/nodes` 完全同构的节点快照、`1x` PNG 参考图和内嵌图片资产，全程消耗 **0 次 REST API 月度配额**，并在本地提前扫描字体白名单与防泄题图层命名。

## 使用步骤（3 步）

1. 在仓库根目录构建插件产物：
   ```bash
   pnpm build:plugin
   ```
2. 打开 Figma Desktop，进入任意文件后依次点击：
   `Plugins → Development → Import plugin from manifest...`
   选择本目录下的 `manifest.json`。
3. 在画布中选中 1 个用例根 Frame（如 `pricing-tiers-card`），运行 `Figma-to-PR Bench Exporter`，点击导出并下载 `figma.json`、`desktop-light.png`（或切换 Dark Variable Mode 后改名为 `desktop-dark.png`）与图片资产到 `cases/<case-id>/`。
