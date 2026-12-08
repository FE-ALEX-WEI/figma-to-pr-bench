import type { StackKind } from '@bench/grader';

export type PromptInputMode = 'screenshot' | 'figma-json' | 'figma-compressed';
export type PromptDsContextMode = 'none' | 'agents-md';

export interface BuildPromptOptions {
  caseId: string;
  caseName: string;
  stack: StackKind;
  inputMode: PromptInputMode;
  dsContextMode: PromptDsContextMode;
  round: 1 | 2 | 3;
  agentsDsMarkdown?: string;
  figmaPayload?: string;
  previousFeedbackMd?: string;
  previousCode?: string;
}

export function buildBenchPrompt(opts: BuildPromptOptions): {
  systemPrompt: string;
  userPrompt: string;
} {
  const targetFile = opts.stack === 'react' ? 'Submission.tsx' : 'Submission.vue';
  const stackLabel =
    opts.stack === 'react'
      ? 'React 19 + TypeScript + Tailwind CSS v4'
      : 'Vue 3 (<script setup lang="ts">) + TypeScript + Tailwind CSS v4';

  const systemParts = [
    `You are a senior frontend engineer delivering production PR code in ${stackLabel}.`,
    `Output ONLY the complete contents of \`${targetFile}\` inside a single fenced code block.`,
    'Ensure responsive safety across 1440px, 768px, and 390px viewports, handle empty/overflow states cleanly, and support Dark Mode.',
  ];

  if (opts.dsContextMode === 'agents-md' && opts.agentsDsMarkdown) {
    systemParts.push(
      '',
      '## Project Design System Rules (Mandatory)',
      '- Reuse canonical components from `@/components/ui` instead of raw HTML primitives (`<button>`, `<input>`, `<textarea>`, `<select>`, `<table>`, `<hr>`).',
      '- Use ONLY semantic Tailwind v4 tokens defined below; NEVER hardcode hex/rgb colors, default Tailwind color palettes, arbitrary px spacing, or `!important`.',
      '',
      opts.agentsDsMarkdown,
    );
  }

  const userParts = [
    `# Task: Implement Case \`${opts.caseId}\` (${opts.caseName})`,
    `Input mode: \`${opts.inputMode}\` | Design-system context: \`${opts.dsContextMode}\` | Round: ${opts.round}`,
  ];

  if (opts.inputMode === 'screenshot') {
    userParts.push('Refer to the attached reference design screenshot to reconstruct the layout and visual hierarchy.');
  } else if (opts.figmaPayload) {
    userParts.push(
      '',
      `## Design Payload (${opts.inputMode})`,
      '```json',
      opts.figmaPayload,
      '```',
    );
  }

  if (opts.round > 1 && opts.previousFeedbackMd) {
    userParts.push(
      '',
      '## Automated Grader Feedback From Previous Round (Fix All Priority Items)',
      opts.previousFeedbackMd,
    );
    if (opts.previousCode) {
      userParts.push('', '## Your Previous Submission', '```', opts.previousCode, '```');
    }
  }

  return {
    systemPrompt: systemParts.join('\n'),
    userPrompt: userParts.join('\n'),
  };
}
