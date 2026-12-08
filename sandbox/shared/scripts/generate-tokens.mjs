import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '../../..');
const dsPath = join(rootDir, 'sandbox/shared/design-system.json');
const ds = JSON.parse(readFileSync(dsPath, 'utf8'));

function generateTokensCss() {
  const lightVars = ds.tokens.color
    .map((c) => `  ${c.cssVar}: ${c.light};`)
    .join('\n');
  const darkVars = ds.tokens.color
    .map((c) => `  ${c.cssVar}: ${c.dark};`)
    .join('\n');
  const themeColors = ds.tokens.color
    .map((c) => `  ${c.twToken}: var(${c.cssVar});`)
    .join('\n');
  const themeRadii = ds.tokens.radius
    .map((r) => `  ${r.twToken}: ${r.px === 9999 ? '9999px' : `${r.px}px`};`)
    .join('\n');
  const themeShadows = ds.tokens.shadow
    .map((s) => `  ${s.twToken}: ${s.value};`)
    .join('\n');

  const fontSans = ds.fonts.sans.map((f) => (f.includes(' ') ? `"${f}"` : f)).join(', ');
  const fontMono = ds.fonts.mono.map((f) => (f.includes(' ') ? `"${f}"` : f)).join(', ');

  return `/* AUTO-GENERATED from sandbox/shared/design-system.json — DO NOT EDIT */
@import "tailwindcss";

@custom-variant dark (&:where(.dark, .dark *));

:root {
${lightVars}
}

.dark {
${darkVars}
}

@theme inline {
${themeColors}
${themeRadii}
${themeShadows}
  --font-sans: ${fontSans};
  --font-mono: ${fontMono};
}
`;
}

function generateAgentsMd() {
  const colorRows = ds.tokens.color
    .map((c) => `| \`${c.name}\` | \`${c.role}\` | \`${c.cssVar}\` | \`${c.light}\` | \`${c.dark}\` |`)
    .join('\n');
  const spacingRow = ds.tokens.spacing.map((s) => `\`${s.name}\` (${s.px}px)`).join(', ');
  const radiusRow = ds.tokens.radius.map((r) => `\`rounded-${r.name}\` (${r.px}px)`).join(', ');
  const fontRow = ds.tokens.fontSize.map((f) => `\`text-${f.name}\` (${f.px}/${f.lineHeightPx}px)`).join(', ');
  const compRows = ds.components
    .map((c) => {
      const variants = Object.entries(c.variants || {})
        .map(([k, vals]) => `${k}: ${vals.join(' | ')}`)
        .join('; ') || '-';
      const forbidden = (c.forbiddenRawTags || []).map((t) => `\`<${t}>\``).join(', ') || '-';
      return `| \`${c.canonicalName}\` | \`${c.status}\` | \`@/components/ui\` | ${variants} | ${forbidden} |`;
    })
    .join('\n');

  return `# Design System Specification (Auto-Generated)

> Derived from \`sandbox/shared/design-system.json\` (v${ds.version}, Tailwind CSS v${ds.tailwindVersion}).

## Semantic Color Tokens

| Token | Role | CSS Variable | Light (` + '`oklch`' + `) | Dark (` + '`oklch`' + `) |
|---|---|---|---|---|
${colorRows}

## Scale Tokens
- **Spacing**: ${spacingRow}
- **Radius**: ${radiusRow}
- **Font Sizes**: ${fontRow}
- **Allowed Fonts**: ${ds.fonts.allowedFigmaFamilies.map((f) => `\`${f}\``).join(', ')}

## Canonical UI Components (15 Symmetric React & Vue 3 Primitives)

| Component | Status | Import Path | Variants / Props | Forbidden Raw HTML |
|---|---|---|---|---|
${compRows}
`;
}

function sha256File(absPath) {
  return createHash('sha256').update(readFileSync(absPath)).digest('hex');
}

function collectFiles(dir) {
  if (!existsSync(dir)) return [];
  const results = [];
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

const isCheckMode = process.argv.includes('--check');

const cssContent = generateTokensCss();
const reactTokensPath = join(rootDir, 'sandbox/react/src/styles/tokens.css');
const vueTokensPath = join(rootDir, 'sandbox/vue/src/styles/tokens.css');
const generatedDir = join(rootDir, 'sandbox/shared/generated');
const agentsMdPath = join(generatedDir, 'AGENTS-DS.md');
const manifestPath = join(generatedDir, 'integrity-manifest.json');

const trackedPaths = [
  dsPath,
  reactTokensPath,
  vueTokensPath,
  ...collectFiles(join(rootDir, 'sandbox/react/src/components/ui')),
  ...collectFiles(join(rootDir, 'sandbox/vue/src/components/ui')),
];

if (isCheckMode) {
  const drift = [];
  for (const outPath of [reactTokensPath, vueTokensPath]) {
    if (!existsSync(outPath) || readFileSync(outPath, 'utf8') !== cssContent) {
      drift.push(`Out-of-date tokens.css: ${relative(rootDir, outPath)}`);
    }
  }
  const expectedAgentsMd = generateAgentsMd();
  if (!existsSync(agentsMdPath) || readFileSync(agentsMdPath, 'utf8') !== expectedAgentsMd) {
    drift.push(`Out-of-date AGENTS-DS.md: ${relative(rootDir, agentsMdPath)}`);
  }
  if (!existsSync(manifestPath)) {
    drift.push('Missing integrity-manifest.json');
  } else {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const actualFiles = {};
    for (const p of trackedPaths) {
      if (existsSync(p)) actualFiles[relative(rootDir, p)] = sha256File(p);
    }
    if (JSON.stringify(manifest.files) !== JSON.stringify(actualFiles)) {
      drift.push('integrity-manifest.json file hashes do not match current disk state');
    }
  }
  if (drift.length > 0) {
    console.error('SSOT drift detected (run `pnpm gen:tokens`):\n' + drift.map((d) => `  - ${d}`).join('\n'));
    process.exit(1);
  }
  console.log(`SSOT check passed (${trackedPaths.length} files verified in sync with design-system.json).`);
} else {
  for (const outPath of [reactTokensPath, vueTokensPath]) {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, cssContent, 'utf8');
  }

  mkdirSync(generatedDir, { recursive: true });
  writeFileSync(agentsMdPath, generateAgentsMd(), 'utf8');

  const files = {};
  for (const p of trackedPaths) {
    if (existsSync(p)) {
      files[relative(rootDir, p)] = sha256File(p);
    }
  }

  writeFileSync(
    manifestPath,
    JSON.stringify({ version: ds.version, generatedAt: new Date().toISOString(), files }, null, 2) + '\n',
    'utf8',
  );

  console.log(`Generated tokens.css (React & Vue), AGENTS-DS.md, and integrity-manifest.json (${Object.keys(files).length} files hashed).`);
}
