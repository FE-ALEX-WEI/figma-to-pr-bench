import type { GradeReport } from '../types.js';

interface RankedIssue {
  impact: number;
  category: string;
  location: string;
  detail: string;
  fix: string;
}

const MAX_ITEMS = 15;
const MAX_CHARS = 4500; // ~<= 1500 tokens

export function generateFeedbackMarkdown(report: GradeReport): string {
  const header = [
    `# Grader Feedback — ${report.meta.caseId} (${report.meta.stack})`,
    '',
    `- **Gate**: \`${report.gate.status}\` | **Total**: **${report.scores.total}** | **Merge-Ready**: ${report.scores.mergeReady ? 'YES' : 'NO'}`,
    `- **Dimensions**: D1=${report.scores.d1} | D2=${report.scores.d2} | D3=${report.scores.d3} | D4=${report.scores.d4}`,
    '',
  ];

  if (!report.gate.passed) {
    const gateBody = [
      '## Blocking Gate Failure',
      ...report.gate.diagnostics.slice(0, 6).map((d) => `- ${d.slice(0, 400)}`),
      ...report.gate.blockedExternalRequests.slice(0, 4).map((u) => `- Blocked external URL: \`${u}\``),
    ];
    return [...header, ...gateBody].join('\n').slice(0, MAX_CHARS);
  }

  const issues: RankedIssue[] = [];

  for (const v of report.d1Violations) {
    const impact =
      v.rule === 'missing-component' || v.rule === 'raw-forbidden-tag'
        ? 9 * v.severityWeight
        : v.rule === 'excess-absolute' || v.rule === 'important-override'
          ? 8 * v.severityWeight
          : 7 * v.severityWeight;
    issues.push({
      impact,
      category: `D1:${v.rule}`,
      location: `${v.file.split('/').slice(-2).join('/')}:${v.line}`,
      detail: v.actual,
      fix: v.suggestedFix,
    });
  }

  for (const uf of report.d2Summary.unmatchedFigma) {
    issues.push({
      impact: uf.kind === 'text' ? 8.5 : 6.5,
      category: `D2:missing-${uf.kind}`,
      location: `figma:${uf.id}`,
      detail: `未渲染或未匹配元素 (${uf.textPreview ? `"${uf.textPreview}"` : `${uf.bbox.width}x${uf.bbox.height}`})`,
      fix: '检查是否漏实现该视觉元素或尺寸/文本偏差过大',
    });
  }

  for (const m of report.d2Summary.matches) {
    if (m.pairScore >= 0.75) continue;
    issues.push({
      impact: (1 - m.pairScore) * 7,
      category: `D2:drift-${m.kind}`,
      location: m.domSelector,
      detail: `pairScore=${m.pairScore}, absΔ=(${m.absDelta.dx},${m.absDelta.dy},${m.absDelta.dw},${m.absDelta.dh}), ΔE=${m.colorDeltaE ?? '-'}`,
      fix: '对齐字号、色值与相对间距',
    });
  }

  for (const vp of report.d4Results.viewports) {
    if (vp.horizontalOverflowPx > 1 || vp.textCollisions > 0) {
      issues.push({
        impact: vp.horizontalOverflowPx > 1 ? 9.5 : 7.5,
        category: `D4:viewport-${vp.width}`,
        location: `viewport=${vp.width}px`,
        detail: `横向溢出 ${vp.horizontalOverflowPx}px，文本碰撞 ${vp.textCollisions} 处`,
        fix: '改用流式 Flex/Grid 与响应式换行，宽表加 overflow-x-auto',
      });
    }
  }

  if (
    report.d4Results.overflowFixture.horizontalOverflowPx > 1 ||
    report.d4Results.overflowFixture.textCollisions > 0 ||
    report.d4Results.overflowFixture.silentClipCount > 0
  ) {
    issues.push({
      impact: 8.2,
      category: 'D4:long-text-overflow',
      location: 'fixture:overflow',
      detail: `长文案下溢出 ${report.d4Results.overflowFixture.horizontalOverflowPx}px / 碰撞 ${report.d4Results.overflowFixture.textCollisions} / 静默硬截断 ${report.d4Results.overflowFixture.silentClipCount}`,
      fix: '允许换行或使用 truncate / line-clamp 与 break-all',
    });
  }

  if (
    report.d4Results.emptyFixture.runtimeErrors > 0 ||
    report.d4Results.emptyFixture.rawPlaceholderTokens.length > 0
  ) {
    issues.push({
      impact: 8.5,
      category: 'D4:empty-state',
      location: 'fixture:empty',
      detail: `空态报错 ${report.d4Results.emptyFixture.runtimeErrors} 次，裸字面量 ${report.d4Results.emptyFixture.rawPlaceholderTokens.join(', ') || '无'}`,
      fix: '补齐空态兜底与可选字段默认文案',
    });
  }

  if (report.d4Results.darkMode) {
    if (!report.d4Results.darkMode.luminanceDropped) {
      issues.push({
        impact: 9.8,
        category: 'D4:dark-bg-hardcoded',
        location: 'html.dark',
        detail: `暗黑模式根背景未变暗 (${report.d4Results.darkMode.rootLuminanceBefore} -> ${report.d4Results.darkMode.rootLuminanceAfter})`,
        fix: '使用 bg-canvas / bg-surface 等语义背景 Token 替代硬编码白底',
      });
    }
    for (const cf of report.d4Results.darkMode.contrastFailures) {
      issues.push({
        impact: 8.8,
        category: 'D4:dark-contrast',
        location: cf.selector,
        detail: `"${cf.textPreview}" 对比度 ${cf.ratio}:1 < ${cf.minRequired}:1`,
        fix: '使用 text-fg-primary / text-fg-secondary / text-fg-muted 语义文本色',
      });
    }
  }

  issues.sort((a, b) => b.impact - a.impact);
  const top = issues.slice(0, MAX_ITEMS);

  const lines = [...header, `## Top-${top.length} Priority Fixes`, ''];
  top.forEach((item, idx) => {
    const entry = `${idx + 1}. **[${item.category}]** \`${item.location}\` — ${item.detail} → *建议*：${item.fix}`;
    if (lines.join('\n').length + entry.length + 2 <= MAX_CHARS) {
      lines.push(entry);
    }
  });

  if (top.length === 0) {
    lines.push('No blocking issues detected.');
  }

  return lines.join('\n').slice(0, MAX_CHARS);
}
