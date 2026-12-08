import { accessSync, constants, existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export interface ChromiumLocation {
  executablePath: string;
  source: string;
  revision: number | null;
}

function isExecutableFile(filePath: string): boolean {
  try {
    if (!statSync(filePath).isFile()) return false;
    accessSync(filePath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findBinaryRecursive(dir: string, candidateNames: Set<string>): string | null {
  if (!existsSync(dir)) return null;
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.includes('.dSYM') || entry.name === 'Helpers') continue;
    const full = join(dir, entry.name);
    if (entry.isFile() && candidateNames.has(entry.name) && isExecutableFile(full)) {
      return full;
    }
    if (entry.isDirectory()) {
      const found = findBinaryRecursive(full, candidateNames);
      if (found) return found;
    }
  }
  return null;
}

export function findChromiumExecutable(): ChromiumLocation {
  const envPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (envPath && isExecutableFile(envPath)) {
    return {
      executablePath: envPath,
      source: 'env:PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH',
      revision: null,
    };
  }

  const cacheRoots = [
    join(homedir(), 'Library', 'Caches', 'ms-playwright'),
    join(homedir(), '.cache', 'ms-playwright'),
  ];

  const candidateNames = new Set([
    'chrome-headless-shell',
    'headless_shell',
    'Google Chrome for Testing',
    'Chromium',
    'chrome',
  ]);

  const dirs: Array<{ fullPath: string; kind: string; revision: number }> = [];
  for (const root of cacheRoots) {
    if (!existsSync(root)) continue;
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const match = /^(chromium_headless_shell|chromium)-(\d+)$/.exec(entry.name);
      if (!match) continue;
      dirs.push({
        fullPath: join(root, entry.name),
        kind: match[1]!,
        revision: Number(match[2]),
      });
    }
  }

  dirs.sort((a, b) => {
    if (b.revision !== a.revision) return b.revision - a.revision;
    if (a.kind === b.kind) return 0;
    return a.kind === 'chromium' ? -1 : 1;
  });

  for (const item of dirs) {
    const bin = findBinaryRecursive(item.fullPath, candidateNames);
    if (bin) {
      return { executablePath: bin, source: item.fullPath, revision: item.revision };
    }
  }

  throw new Error(
    'No cached Playwright Chromium executable found. Set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH or install Playwright Chromium.',
  );
}
