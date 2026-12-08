import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_FIXTURE = join(__dirname, 'fixtures/sample-figma-rest-v1.json');

const ALLOWED_FONTS = new Set(['Inter', 'Noto Sans SC', 'JetBrains Mono']);
const VECTOR_PRIMITIVE_TYPES = new Set([
  'VECTOR',
  'BOOLEAN_OPERATION',
  'ELLIPSE',
  'STAR',
  'LINE',
  'POLYGON',
  'REGULAR_POLYGON',
]);
const LEAK_NAME_PATTERN = /\b(div\.|span\.|flex-|grid-cols-|bg-primary|bg-\[#|text-\[|rounded-\[)/i;

function resolveRootNode(raw) {
  if (raw.document) return raw.document;
  if (raw.nodes && typeof raw.nodes === 'object') {
    const firstKey = Object.keys(raw.nodes)[0];
    if (firstKey && raw.nodes[firstKey]?.document) return raw.nodes[firstKey].document;
  }
  return raw;
}

function isPureVectorSubtree(node) {
  if (VECTOR_PRIMITIVE_TYPES.has(node.type)) return true;
  if (!Array.isArray(node.children) || node.children.length === 0) return false;
  return node.children.every((child) => isPureVectorSubtree(child));
}

const inputPath = process.argv[2] ? resolve(process.argv[2]) : DEFAULT_FIXTURE;
const isSyntheticDefault = !process.argv[2];
const rawJson = JSON.parse(readFileSync(inputPath, 'utf8'));
const root = resolveRootNode(rawJson);

if (isSyntheticDefault || rawJson.syntheticFixture) {
  console.log('[SYNTHETIC SELF-TEST — NOT A REAL FIGMA EXPORT]');
}
console.log(`Inspecting file: ${inputPath}`);
console.log(`Root node: ${root.name ?? '(unnamed)'} (${root.id ?? 'no-id'}, type=${root.type ?? 'unknown'})`);

let totalNodes = 0;
let visibleNodes = 0;
let hiddenNodes = 0;
const boxDeltas = [];
const mixedStyleTexts = [];
const collapsibleIcons = [];
const largeVectorIllustrations = [];
const nonWhitelistFonts = [];
const leakNameHits = [];

function walk(node, skipVectorChildren = false) {
  totalNodes += 1;
  const isVisible = node.visible !== false;
  if (isVisible) visibleNodes += 1;
  else hiddenNodes += 1;

  if (node.name && LEAK_NAME_PATTERN.test(node.name)) {
    leakNameHits.push({ id: node.id, name: node.name, visible: isVisible });
  }

  if (node.absoluteBoundingBox && node.absoluteRenderBounds) {
    const b = node.absoluteBoundingBox;
    const r = node.absoluteRenderBounds;
    const dx = Math.abs(b.x - r.x);
    const dy = Math.abs(b.y - r.y);
    const dw = Math.abs(b.width - r.width);
    const dh = Math.abs(b.height - r.height);
    const maxDelta = Math.max(dx, dy, dw, dh);
    if (maxDelta > 0.01) {
      boxDeltas.push({ id: node.id, name: node.name, type: node.type, maxDelta, bbox: b, renderBounds: r });
    }
  }

  if (node.type === 'TEXT') {
    const primaryFont = node.style?.fontFamily;
    if (primaryFont && !ALLOWED_FONTS.has(primaryFont)) {
      nonWhitelistFonts.push({ id: node.id, name: node.name, fontFamily: primaryFont, scope: 'primary', visible: isVisible });
    }
    const overrideKeys = Object.keys(node.styleOverrideTable ?? {});
    for (const k of overrideKeys) {
      const f = node.styleOverrideTable[k]?.fontFamily;
      if (f && !ALLOWED_FONTS.has(f)) {
        nonWhitelistFonts.push({ id: node.id, name: node.name, fontFamily: f, scope: `override:${k}`, visible: isVisible });
      }
    }
    if (Array.isArray(node.characterStyleOverrides) && node.characterStyleOverrides.some((x) => x !== 0)) {
      mixedStyleTexts.push({
        id: node.id,
        name: node.name,
        chars: node.characters,
        overrideIds: overrideKeys,
      });
    }
  }

  if (!skipVectorChildren && isVisible && isPureVectorSubtree(node) && node.absoluteBoundingBox) {
    const maxDim = Math.max(node.absoluteBoundingBox.width, node.absoluteBoundingBox.height);
    if (maxDim <= 128) {
      collapsibleIcons.push({ id: node.id, name: node.name, w: node.absoluteBoundingBox.width, h: node.absoluteBoundingBox.height });
      skipVectorChildren = true;
    } else {
      largeVectorIllustrations.push({ id: node.id, name: node.name, w: node.absoluteBoundingBox.width, h: node.absoluteBoundingBox.height });
    }
  }

  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      walk(child, skipVectorChildren);
    }
  }
}

walk(root);

console.log(JSON.stringify({
  summary: {
    totalNodes,
    visibleNodes,
    hiddenNodes,
    boxDeltaCount: boxDeltas.length,
    maxBoxDeltaPx: boxDeltas.reduce((acc, item) => Math.max(acc, item.maxDelta), 0),
    mixedStyleTextCount: mixedStyleTexts.length,
    collapsibleIconCount: collapsibleIcons.length,
    largeVectorIllustrationCount: largeVectorIllustrations.length,
    nonWhitelistFontCount: nonWhitelistFonts.length,
    leakNameHitCount: leakNameHits.length,
  },
  boxDeltas,
  mixedStyleTexts,
  collapsibleIcons,
  largeVectorIllustrations,
  nonWhitelistFonts,
  leakNameHits,
}, null, 2));
