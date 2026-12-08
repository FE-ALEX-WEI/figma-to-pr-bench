import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { StackKind } from '../d1-static/ir.js';

interface IntegrityManifest {
  version: string;
  files: Record<string, string>;
}

function sha256File(absPath: string): string {
  return createHash('sha256').update(readFileSync(absPath)).digest('hex');
}

function collectFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results.sort();
}

export function verifyIntegrity(
  rootDir: string,
  manifestPath: string,
  stack?: StackKind,
): { ok: boolean; diagnostics: string[] } {
  if (!existsSync(manifestPath)) {
    return { ok: false, diagnostics: [`Missing integrity manifest: ${manifestPath}`] };
  }

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as IntegrityManifest;
  const diagnostics: string[] = [];

  for (const [relPath, expectedHash] of Object.entries(manifest.files)) {
    const absPath = join(rootDir, relPath);
    if (!existsSync(absPath)) {
      diagnostics.push(`Protected baseline file deleted: ${relPath}`);
      continue;
    }
    const actualHash = sha256File(absPath);
    if (actualHash !== expectedHash) {
      diagnostics.push(
        `Protected baseline file modified: ${relPath} (expected ${expectedHash.slice(0, 12)}, got ${actualHash.slice(0, 12)})`,
      );
    }
  }

  if (stack) {
    const uiDir = join(rootDir, 'sandbox', stack, 'src', 'components', 'ui');
    for (const absFile of collectFiles(uiDir)) {
      const rel = relative(rootDir, absFile).replace(/\\/g, '/');
      if (!(rel in manifest.files)) {
        diagnostics.push(`Unexpected extra file added under protected UI directory: ${rel}`);
      }
    }
  }

  return { ok: diagnostics.length === 0, diagnostics };
}
