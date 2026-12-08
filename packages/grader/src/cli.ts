import { parseArgs } from 'node:util';
import type { StackKind } from './d1-static/ir.js';
import { gradeSubmission } from './grade.js';

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      root: { type: 'string', default: process.cwd() },
      stack: { type: 'string' },
      case: { type: 'string' },
      submission: { type: 'string' },
      sandbox: { type: 'string' },
      url: { type: 'string' },
      selector: { type: 'string' },
      out: { type: 'string' },
      'skip-build': { type: 'boolean', default: false },
      'skip-integrity': { type: 'boolean', default: false },
      'require-merge-ready': { type: 'boolean', default: false },
    },
    strict: true,
  });

  if (!values.stack || (values.stack !== 'react' && values.stack !== 'vue')) {
    console.error('Missing or invalid --stack (expected "react" or "vue")');
    process.exitCode = 2;
    return;
  }
  if (!values.case || !values.submission) {
    console.error('Usage: bench-grader --stack <react|vue> --case <caseDir> --submission <dir> [--out <outDir>]');
    process.exitCode = 2;
    return;
  }

  const report = await gradeSubmission({
    rootDir: values.root!,
    stack: values.stack as StackKind,
    caseDir: values.case,
    submissionDir: values.submission,
    sandboxDir: values.sandbox,
    baseUrl: values.url,
    rootSelector: values.selector,
    outDir: values.out,
    skipBuildGate: values['skip-build'],
    skipIntegrityGate: values['skip-integrity'],
  });

  console.log(
    JSON.stringify(
      {
        caseId: report.meta.caseId,
        stack: report.meta.stack,
        gate: report.gate.status,
        scores: report.scores,
        durationMs: report.meta.durationMs,
      },
      null,
      2,
    ),
  );

  if (values['require-merge-ready'] && !report.scores.mergeReady) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
