import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');
const CASES_DIR = join(ROOT_DIR, 'cases');

const ALLOWED_FONTS = new Set(['Inter', 'Noto Sans SC', 'JetBrains Mono']);
const LEAK_NAME_PATTERN = /\b(div\.|span\.|flex-|grid-cols-|bg-primary|bg-\[#|text-\[|rounded-\[)/i;

function resolveRootNode(raw) {
  if (raw.document) return raw.document;
  if (raw.nodes && typeof raw.nodes === 'object') {
    const first = Object.keys(raw.nodes)[0];
    if (first && raw.nodes[first]?.document) return raw.nodes[first].document;
  }
  return raw;
}

function validateFigmaTree(figmaJson, label, errors) {
  const root = resolveRootNode(figmaJson);
  if (!root || typeof root !== 'object' || !root.absoluteBoundingBox) {
    errors.push(`${label}: invalid Figma root node or missing absoluteBoundingBox`);
    return;
  }

  function walk(node) {
    if (node.name && LEAK_NAME_PATTERN.test(node.name)) {
      errors.push(`${label}: leak node name detected "${node.name}" (${node.id})`);
    }
    if (node.type === 'TEXT') {
      const ff = node.style?.fontFamily;
      if (!ff || !ALLOWED_FONTS.has(ff)) {
        errors.push(`${label}: disallowed or missing fontFamily "${ff}" on node ${node.id}`);
      }
      for (const k of Object.keys(node.styleOverrideTable ?? {})) {
        const ovFont = node.styleOverrideTable[k]?.fontFamily;
        if (ovFont && !ALLOWED_FONTS.has(ovFont)) {
          errors.push(`${label}: disallowed override fontFamily "${ovFont}" on node ${node.id}`);
        }
      }
    }
    if (Array.isArray(node.fills)) {
      for (const fill of node.fills) {
        if (typeof fill.imageUrl === 'string' && /^https?:\/\//i.test(fill.imageUrl)) {
          errors.push(`${label}: external image URL detected (${fill.imageUrl})`);
        }
      }
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child);
    }
  }
  walk(root);
}

const caseIds = readdirSync(CASES_DIR)
  .filter((name) => /^c\d{2}$/.test(name))
  .sort();

const errors = [];
if (caseIds.length !== 15) {
  errors.push(`Expected 15 cases (c01..c15), found ${caseIds.length}: ${caseIds.join(', ')}`);
}

for (const id of caseIds) {
  const dir = join(CASES_DIR, id);
  for (const reqFile of ['case.json', 'figma.json', 'expected-spec.json', 'props.fixtures.json']) {
    if (!existsSync(join(dir, reqFile))) {
      errors.push(`${id}: missing ${reqFile}`);
    }
  }

  const caseJsonPath = join(dir, 'case.json');
  if (!existsSync(caseJsonPath)) continue;
  const caseCfg = JSON.parse(readFileSync(caseJsonPath, 'utf8'));

  if (caseCfg.darkMode !== true) {
    errors.push(`${id}: darkMode must be true in v0.1`);
  }

  const fixturesPath = join(dir, 'props.fixtures.json');
  if (existsSync(fixturesPath)) {
    const fx = JSON.parse(readFileSync(fixturesPath, 'utf8'));
    for (const key of ['default', 'overflow', 'empty']) {
      if (!fx[key] || typeof fx[key] !== 'object') {
        errors.push(`${id}: props.fixtures.json missing "${key}" object`);
      }
    }
  }

  if (caseCfg.origin === 'remix-cc-by') {
    const attrPath = join(dir, 'ATTRIBUTION.md');
    if (!existsSync(attrPath) || readFileSync(attrPath, 'utf8').trim().length < 20) {
      errors.push(`${id}: remix-cc-by case requires non-empty ATTRIBUTION.md`);
    }
  }

  const figmaPath = join(dir, 'figma.json');
  if (existsSync(figmaPath)) {
    validateFigmaTree(JSON.parse(readFileSync(figmaPath, 'utf8')), `${id}/figma.json`, errors);
  }

  for (const vp of caseCfg.viewports ?? []) {
    if (vp.name !== 'desktop') {
      const vpFigmaPath = join(dir, `figma-${vp.name}.json`);
      if (!existsSync(vpFigmaPath)) {
        errors.push(`${id}: multi-viewport case missing figma-${vp.name}.json`);
      } else {
        validateFigmaTree(JSON.parse(readFileSync(vpFigmaPath, 'utf8')), `${id}/figma-${vp.name}.json`, errors);
      }
    }

    const refPngPath = join(dir, 'references', `${vp.name}-light.png`);
    if (!existsSync(refPngPath)) {
      errors.push(`${id}: missing references/${vp.name}-light.png`);
    } else {
      const png = PNG.sync.read(readFileSync(refPngPath));
      if (png.width !== vp.width || png.height <= 20) {
        errors.push(`${id}: references/${vp.name}-light.png dimensions ${png.width}x${png.height} do not match expected width ${vp.width}`);
      }
    }
  }

  if (caseCfg.isOriginal) {
    const darkPngPath = join(dir, 'references/desktop-dark.png');
    if (!existsSync(darkPngPath)) {
      errors.push(`${id}: original case missing references/desktop-dark.png`);
    }
  }
}

if (errors.length > 0) {
  console.error(`Case validation failed (${errors.length} errors):\n` + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

console.log(`Validated all ${caseIds.length} CaseBundles (c01..c15) with 0 errors.`);
