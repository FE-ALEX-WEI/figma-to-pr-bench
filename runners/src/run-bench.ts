import {
  copyFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  findChromiumExecutable,
  gradeSubmission,
  type StackKind,
} from '@bench/grader';
import { chromium } from 'playwright-core';
import { runAllBaselines, type BaselineRunMeta } from './baselines.js';
import { compressFigmaContext } from './figma-compress.js';
import {
  buildBenchPrompt,
  type PromptDsContextMode,
  type PromptInputMode,
} from './prompt-builder.js';
import { callModelProvider, type ProviderName } from './providers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '../..');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function startFreshStaticServer(distDir: string): Promise<{ server: Server; baseUrl: string }> {
  return new Promise((resolveServer, rejectServer) => {
    const server = createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let filePath = join(distDir, reqUrl.pathname === '/' ? 'index.html' : reqUrl.pathname);
      if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
        filePath = join(distDir, 'index.html');
      }
      res.writeHead(200, { 'Content-Type': MIME_TYPES[extname(filePath)] || 'application/octet-stream' });
      createReadStream(filePath).pipe(res);
    });
    server.on('error', rejectServer);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        rejectServer(new Error('Failed to start sandbox static server'));
        return;
      }
      resolveServer({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

interface ParsedArgs {
  mode: 'baselines' | 'llm';
  provider?: ProviderName;
  model?: string;
  cases: string;
  stack: 'react' | 'vue' | 'both';
  input: PromptInputMode;
  dsContext: PromptDsContextMode;
  rounds: 1 | 2 | 3;
  out?: string;
  dryRun: boolean;
  help: boolean;
}

function printHelp(): void {
  console.log(`Figma-to-PR Bench Runner

Usage:
  pnpm bench:run [options]

Options:
  --mode baselines|llm                     Run mode (default: baselines)
  --provider openai|anthropic|gemini       LLM provider (required for --mode llm)
  --model <name>                           Model identifier (required for --mode llm)
  --cases seed3|all|c01,c02,...            Target cases (default: all for baselines, seed3 for llm)
  --stack react|vue|both                   Target framework stack (default: both)
  --input screenshot|figma-json|figma-compressed
                                           Design input representation (default: figma-compressed)
  --ds-context none|agents-md              Design system prompt context (default: agents-md)
  --rounds 1|2|3                           Feedback repair rounds (default: 1)
  --out <dir>                              Output root directory
  --dry-run                                Print prompt & token stats without API calls (llm mode)
  --help                                   Show this help
`);
}

function parseCliArgs(argv: string[]): ParsedArgs {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (!token.startsWith('--')) continue;
    const eqIdx = token.indexOf('=');
    if (eqIdx !== -1) {
      args[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      continue;
    }
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = true;
    }
  }

  const mode = args.mode === 'llm' ? 'llm' : 'baselines';
  const defaultCases = mode === 'llm' ? 'seed3' : 'all';
  const stackRaw = String(args.stack ?? 'both');
  const stack: 'react' | 'vue' | 'both' =
    stackRaw === 'react' || stackRaw === 'vue' ? stackRaw : 'both';

  const inputRaw = String(args.input ?? 'figma-compressed');
  const input: PromptInputMode =
    inputRaw === 'screenshot' || inputRaw === 'figma-json' ? inputRaw : 'figma-compressed';

  const dsRaw = String(args['ds-context'] ?? 'agents-md');
  const dsContext: PromptDsContextMode = dsRaw === 'none' ? 'none' : 'agents-md';

  const roundsNum = Number(args.rounds ?? 1);
  const rounds: 1 | 2 | 3 = roundsNum === 3 ? 3 : roundsNum === 2 ? 2 : 1;

  const providerRaw = args.provider ? String(args.provider) : undefined;
  const provider =
    providerRaw === 'openai' || providerRaw === 'anthropic' || providerRaw === 'gemini'
      ? providerRaw
      : undefined;

  return {
    mode,
    provider,
    model: typeof args.model === 'string' ? args.model : undefined,
    cases: typeof args.cases === 'string' ? args.cases : defaultCases,
    stack,
    input,
    dsContext,
    rounds,
    out: typeof args.out === 'string' ? args.out : undefined,
    dryRun: Boolean(args['dry-run']),
    help: Boolean(args.help),
  };
}

function resolveCaseIds(casesArg: string): string[] {
  const defs = JSON.parse(
    readFileSync(join(ROOT_DIR, 'sandbox/shared/case-definitions.json'), 'utf8'),
  ) as {
    cases: Array<{ id: string; name: string; seed3?: boolean }>;
  };

  if (casesArg === 'all') return defs.cases.map((c) => c.id);
  if (casesArg === 'seed3') return defs.cases.filter((c) => c.seed3).map((c) => c.id);
  return casesArg
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function checkProviderKey(provider: ProviderName): void {
  const envVar =
    provider === 'openai'
      ? 'OPENAI_API_KEY'
      : provider === 'anthropic'
        ? 'ANTHROPIC_API_KEY'
        : 'GEMINI_API_KEY';
  if (!process.env[envVar]) {
    throw new Error(`Missing environment variable ${envVar} for --provider ${provider}`);
  }
}

async function runLlmBench(parsed: ParsedArgs): Promise<void> {
  if (!parsed.provider) {
    throw new Error('--provider <openai|anthropic|gemini> is required in --mode llm');
  }
  if (!parsed.model) {
    throw new Error('--model <name> is required in --mode llm');
  }
  if (!parsed.dryRun) {
    checkProviderKey(parsed.provider);
  }

  const caseIds = resolveCaseIds(parsed.cases);
  const stacks: StackKind[] = parsed.stack === 'both' ? ['react', 'vue'] : [parsed.stack];
  const baseRunKey = `${parsed.model.replace(/[^a-zA-Z0-9._-]+/g, '-')}--${parsed.input}--${parsed.dsContext}--r${parsed.rounds}`;
  const outRoot = resolve(parsed.out ?? join(ROOT_DIR, 'results/runs', baseRunKey));

  const agentsDsPath = join(ROOT_DIR, 'sandbox/shared/generated/AGENTS-DS.md');
  const agentsDsMarkdown =
    parsed.dsContext === 'agents-md' && existsSync(agentsDsPath)
      ? readFileSync(agentsDsPath, 'utf8')
      : undefined;

  if (parsed.dryRun) {
    console.log(
      `[DRY-RUN] provider=${parsed.provider} model=${parsed.model} stacks=${stacks.join(',')} cases=${caseIds.join(',')} input=${parsed.input} dsContext=${parsed.dsContext} rounds=${parsed.rounds}`,
    );
    for (const stack of stacks) {
      for (const caseId of caseIds) {
        const caseDir = join(ROOT_DIR, 'cases', caseId);
        const caseConfig = JSON.parse(readFileSync(join(caseDir, 'case.json'), 'utf8')) as { name: string };
        const figmaRaw = JSON.parse(readFileSync(join(caseDir, 'figma.json'), 'utf8')) as unknown;
        const figmaPayload =
          parsed.input === 'figma-json'
            ? JSON.stringify(figmaRaw)
            : parsed.input === 'figma-compressed'
              ? JSON.stringify(compressFigmaContext(figmaRaw).compressed)
              : undefined;
        const prompt = buildBenchPrompt({
          caseId,
          caseName: caseConfig.name,
          stack,
          inputMode: parsed.input,
          dsContextMode: parsed.dsContext,
          round: 1,
          agentsDsMarkdown,
          figmaPayload,
        });
        console.log(
          `  -> ${stack}/${caseId}: systemChars=${prompt.systemPrompt.length}, userChars=${prompt.userPrompt.length}, estInputTokens=${Math.ceil((prompt.systemPrompt.length + prompt.userPrompt.length) / 4)}`,
        );
      }
    }
    return;
  }

  const chromiumLoc = findChromiumExecutable();
  const browser = await chromium.launch({ executablePath: chromiumLoc.executablePath, headless: true });

  try {
    for (const stack of stacks) {
      const stackServer = await startFreshStaticServer(join(ROOT_DIR, 'sandbox', stack, 'dist'));
      try {
        for (const caseId of caseIds) {
          const caseDir = join(ROOT_DIR, 'cases', caseId);
          const caseConfig = JSON.parse(readFileSync(join(caseDir, 'case.json'), 'utf8')) as { name: string };
          const figmaRaw = JSON.parse(readFileSync(join(caseDir, 'figma.json'), 'utf8')) as unknown;
          const figmaPayload =
            parsed.input === 'figma-json'
              ? JSON.stringify(figmaRaw)
              : parsed.input === 'figma-compressed'
                ? JSON.stringify(compressFigmaContext(figmaRaw).compressed)
                : undefined;

          const refPngPath = join(caseDir, 'references/desktop-light.png');
          const imageBase64 =
            parsed.input === 'screenshot' && existsSync(refPngPath)
              ? readFileSync(refPngPath).toString('base64')
              : undefined;

          const targetFile = stack === 'react' ? 'Submission.tsx' : 'Submission.vue';
          const submissionDir = join(ROOT_DIR, 'sandbox', stack, 'src/cases', caseId);
          const submissionFile = join(submissionDir, targetFile);
          const originalContent = readFileSync(submissionFile, 'utf8');

          let previousFeedbackMd: string | undefined;
          let previousCode: string | undefined;
          let totalTokensIn = 0;
          let totalTokensOut = 0;
          let totalCostUsd = 0;

          try {
            for (let round = 1; round <= parsed.rounds; round += 1) {
              const roundTyped = (round === 3 ? 3 : round === 2 ? 2 : 1) as 1 | 2 | 3;
              const { systemPrompt, userPrompt } = buildBenchPrompt({
                caseId,
                caseName: caseConfig.name,
                stack,
                inputMode: parsed.input,
                dsContextMode: parsed.dsContext,
                round: roundTyped,
                agentsDsMarkdown,
                figmaPayload,
                previousFeedbackMd,
                previousCode,
              });

              const llmRes = await callModelProvider({
                provider: parsed.provider,
                model: parsed.model,
                systemPrompt,
                userPrompt,
                imageBase64,
              });
              totalTokensIn += llmRes.usage.inputTokens;
              totalTokensOut += llmRes.usage.outputTokens;
              totalCostUsd += llmRes.costUsd;

              writeFileSync(submissionFile, llmRes.code + '\n', 'utf8');
              const roundOutDir = join(outRoot, stack, caseId, `round-${round}`);
              mkdirSync(roundOutDir, { recursive: true });
              writeFileSync(join(roundOutDir, targetFile), llmRes.code + '\n', 'utf8');

              const report = await gradeSubmission({
                rootDir: ROOT_DIR,
                stack,
                caseDir,
                submissionDir,
                baseUrl: `${stackServer.baseUrl}/?case=${caseId}&fixture=default&theme=light`,
                rootSelector: '#bench-root',
                outDir: roundOutDir,
                browser,
              });

              const meta: Omit<BaselineRunMeta, 'kind'> & { kind: 'llm-run' } = {
                runId: `${baseRunKey}--${stack}`,
                label: `${parsed.model} (${parsed.input}, ${parsed.dsContext}, r${parsed.rounds})`,
                kind: 'llm-run',
                stack,
                caseId,
                inputMode: parsed.input,
                dsContext: parsed.dsContext,
                round,
                tokensIn: totalTokensIn,
                tokensOut: totalTokensOut,
                costUsd: Number(totalCostUsd.toFixed(6)),
                report,
              };

              writeFileSync(join(roundOutDir, 'summary.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');

              // Mirror latest round cleanly at case level so site exporter sees final attempt + PNG artifacts
              const caseOutDir = join(outRoot, stack, caseId);
              for (const existing of readdirSync(caseOutDir)) {
                if (/^(actual-|diff-).*\.png$/.test(existing) || existing === 'report.json' || existing === 'feedback.md') {
                  rmSync(join(caseOutDir, existing), { force: true });
                }
              }
              writeFileSync(join(caseOutDir, 'summary.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');
              for (const entry of readdirSync(roundOutDir)) {
                if (/^(actual-|diff-).*\.png$/.test(entry) || entry === 'report.json') {
                  copyFileSync(join(roundOutDir, entry), join(caseOutDir, entry));
                }
              }
              const feedbackPath = join(roundOutDir, 'feedback.md');
              if (existsSync(feedbackPath)) {
                previousFeedbackMd = readFileSync(feedbackPath, 'utf8');
                writeFileSync(join(caseOutDir, 'feedback.md'), previousFeedbackMd, 'utf8');
              }
              previousCode = llmRes.code;

              if (report.scores.mergeReady) {
                break;
              }
            }
          } finally {
            writeFileSync(submissionFile, originalContent, 'utf8');
          }
        }
      } finally {
        stackServer.server.close();
      }
    }
  } finally {
    await browser.close();
  }
}

async function main(): Promise<void> {
  const parsed = parseCliArgs(process.argv.slice(2));
  if (parsed.help) {
    printHelp();
    return;
  }

  if (parsed.mode === 'baselines') {
    const caseIds = resolveCaseIds(parsed.cases);
    const stacks: StackKind[] = parsed.stack === 'both' ? ['react', 'vue'] : [parsed.stack];
    await runAllBaselines({
      outDir: parsed.out,
      caseIds,
      stacks,
    });
    return;
  }

  await runLlmBench(parsed);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
