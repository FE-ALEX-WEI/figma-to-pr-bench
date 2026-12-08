import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { StackKind } from '../d1-static/ir.js';

const execFileAsync = promisify(execFile);

function resolveBin(sandboxDir: string, rootDir: string, binName: string): string {
  const localBin = join(sandboxDir, 'node_modules', '.bin', binName);
  if (existsSync(localBin)) return localBin;
  const rootBin = join(rootDir, 'node_modules', '.bin', binName);
  if (existsSync(rootBin)) return rootBin;
  return binName;
}

async function runCmd(cmd: string, args: string[], cwd: string): Promise<{ ok: boolean; output: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, {
      cwd,
      timeout: 120_000,
      maxBuffer: 4 * 1024 * 1024,
    });
    return { ok: true, output: `${stdout}\n${stderr}`.trim() };
  } catch (error: unknown) {
    const err = error as { stdout?: string; stderr?: string; message?: string };
    const text = [err.stdout, err.stderr, err.message].filter(Boolean).join('\n').trim();
    return { ok: false, output: text };
  }
}

export async function runBuildGate(opts: {
  rootDir: string;
  sandboxDir: string;
  stack: StackKind;
}): Promise<{ passed: boolean; status: 'PASSED' | 'COMPILE_ERROR' | 'BUILD_ERROR'; diagnostics: string[] }> {
  const typechecker = opts.stack === 'react' ? 'tsc' : 'vue-tsc';
  const tcBin = resolveBin(opts.sandboxDir, opts.rootDir, typechecker);
  const tcRes = await runCmd(tcBin, ['--noEmit'], opts.sandboxDir);
  if (!tcRes.ok) {
    return {
      passed: false,
      status: 'COMPILE_ERROR',
      diagnostics: [tcRes.output || `${typechecker} --noEmit failed`],
    };
  }

  const viteBin = resolveBin(opts.sandboxDir, opts.rootDir, 'vite');
  const buildRes = await runCmd(viteBin, ['build'], opts.sandboxDir);
  if (!buildRes.ok) {
    return {
      passed: false,
      status: 'BUILD_ERROR',
      diagnostics: [buildRes.output || 'vite build failed'],
    };
  }

  return { passed: true, status: 'PASSED', diagnostics: [] };
}
