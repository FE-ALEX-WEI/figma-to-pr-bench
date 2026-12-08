const ALLOWED_FONTS = new Set(['Inter', 'Noto Sans SC', 'JetBrains Mono']);
const LEAK_NAME_PATTERN = /\b(div\.|span\.|flex-|grid-cols-|bg-primary|bg-\[#|text-\[|rounded-\[)/i;

interface ExportAsset {
  hash: string;
  bytes: Uint8Array;
}

interface ExportAudit {
  nodeCount: number;
  textNodesChecked: number;
  nonWhitelistFonts: Array<{ nodeId: string; nodeName: string; fontFamily: string }>;
  leakNameHits: Array<{ nodeId: string; nodeName: string }>;
}

interface SyncDesignSystemInput {
  tokens: {
    color: Array<{ name: string; light: string; dark: string }>;
    spacing: Array<{ name: string; px: number }>;
    radius: Array<{ name: string; px: number }>;
    fontSize: Array<{ name: string; px: number }>;
  };
}

function linearToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

function oklchToFigmaRgba(cssColor: string): RGBA {
  const m = /oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)/i.exec(cssColor.trim());
  if (!m) {
    throw new Error(`Unsupported color format in design-system.json: ${cssColor}`);
  }
  const L = Number(m[1]);
  const C = Number(m[2]);
  const Hdeg = Number(m[3]);
  const alpha = m[4] !== undefined ? Number(m[4]) : 1;

  const hRad = (Hdeg * Math.PI) / 180;
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const rLin = +4.0767416621 * l - 3.3077115913 * m3 + 0.2309699292 * s;
  const gLin = -1.2684380046 * l + 2.6097574011 * m3 - 0.3413193965 * s;
  const bLin = -0.0041960863 * l - 0.7034186147 * m3 + 1.7076147010 * s;

  return {
    r: linearToSrgb(rLin),
    g: linearToSrgb(gLin),
    b: linearToSrgb(bLin),
    a: Math.max(0, Math.min(1, alpha)),
  };
}

async function syncVariablesFromDesignSystem(jsonText: string): Promise<{ colorCount: number; scaleCount: number }> {
  const ds = JSON.parse(jsonText) as SyncDesignSystemInput;
  if (!ds.tokens?.color || !ds.tokens?.spacing) {
    throw new Error('JSON 缺少 tokens.color 或 tokens.spacing 字段，请粘贴完整的 sandbox/shared/design-system.json。');
  }

  const collections = await figma.variables.getLocalVariableCollectionsAsync();
  const localVars = await figma.variables.getLocalVariablesAsync();

  let colorCol = collections.find((c) => c.name === 'Bench Colors');
  if (!colorCol) {
    colorCol = figma.variables.createVariableCollection('Bench Colors');
  }
  const lightModeId = colorCol.modes[0].modeId;
  if (colorCol.modes[0].name !== 'Light') {
    colorCol.renameMode(lightModeId, 'Light');
  }
  let darkMode = colorCol.modes.find((m) => m.name === 'Dark');
  const darkModeId = darkMode ? darkMode.modeId : colorCol.addMode('Dark');

  let colorCount = 0;
  for (const c of ds.tokens.color) {
    const varName = `color/${c.name}`;
    let variable = localVars.find((v) => v.variableCollectionId === colorCol!.id && v.name === varName);
    if (!variable) {
      variable = figma.variables.createVariable(varName, colorCol, 'COLOR');
    }
    variable.setValueForMode(lightModeId, oklchToFigmaRgba(c.light));
    variable.setValueForMode(darkModeId, oklchToFigmaRgba(c.dark));
    colorCount += 1;
  }

  let scaleCol = collections.find((c) => c.name === 'Bench Scale');
  if (!scaleCol) {
    scaleCol = figma.variables.createVariableCollection('Bench Scale');
  }
  const defaultModeId = scaleCol.modes[0].modeId;

  let scaleCount = 0;
  const scaleEntries: Array<{ name: string; px: number }> = [
    ...ds.tokens.spacing.map((s) => ({ name: `spacing/${s.name}`, px: s.px })),
    ...(ds.tokens.radius ?? []).map((r) => ({ name: `radius/${r.name}`, px: r.px })),
    ...(ds.tokens.fontSize ?? []).map((f) => ({ name: `fontSize/${f.name}`, px: f.px })),
  ];

  for (const item of scaleEntries) {
    let variable = localVars.find((v) => v.variableCollectionId === scaleCol!.id && v.name === item.name);
    if (!variable) {
      variable = figma.variables.createVariable(item.name, scaleCol, 'FLOAT');
    }
    variable.setValueForMode(defaultModeId, item.px);
    scaleCount += 1;
  }

  return { colorCount, scaleCount };
}

async function auditAndCollectAssets(root: SceneNode): Promise<{
  assets: ExportAsset[];
  audit: ExportAudit;
}> {
  const seenHashes = new Set<string>();
  const assets: ExportAsset[] = [];
  const audit: ExportAudit = {
    nodeCount: 0,
    textNodesChecked: 0,
    nonWhitelistFonts: [],
    leakNameHits: [],
  };

  async function walk(node: SceneNode): Promise<void> {
    audit.nodeCount += 1;

    if (LEAK_NAME_PATTERN.test(node.name)) {
      audit.leakNameHits.push({ nodeId: node.id, nodeName: node.name });
    }

    if (node.type === 'TEXT') {
      audit.textNodesChecked += 1;
      if (node.fontName === figma.mixed) {
        const len = node.characters.length;
        const fonts = len > 0 ? node.getRangeAllFontNames(0, len) : [];
        const checked = new Set<string>();
        for (const f of fonts) {
          if (!checked.has(f.family) && !ALLOWED_FONTS.has(f.family)) {
            checked.add(f.family);
            audit.nonWhitelistFonts.push({
              nodeId: node.id,
              nodeName: node.name,
              fontFamily: f.family,
            });
          }
        }
      } else if (!ALLOWED_FONTS.has(node.fontName.family)) {
        audit.nonWhitelistFonts.push({
          nodeId: node.id,
          nodeName: node.name,
          fontFamily: node.fontName.family,
        });
      }
    }

    if ('fills' in node && Array.isArray(node.fills)) {
      for (const fill of node.fills) {
        if (fill.visible !== false && fill.type === 'IMAGE' && fill.imageHash && !seenHashes.has(fill.imageHash)) {
          seenHashes.add(fill.imageHash);
          const image = figma.getImageByHash(fill.imageHash);
          if (image) {
            const bytes = await image.getBytesAsync();
            assets.push({ hash: fill.imageHash, bytes });
          }
        }
      }
    }

    if ('children' in node) {
      for (const child of node.children) {
        await walk(child);
      }
    }
  }

  await walk(root);
  return { assets, audit };
}

function sendSelectionStatus(): void {
  const sel = figma.currentPage.selection;
  if (sel.length === 0) {
    figma.ui.postMessage({ type: 'selection-change', selection: null });
    return;
  }
  const node = sel[0];
  figma.ui.postMessage({
    type: 'selection-change',
    selection: {
      count: sel.length,
      id: node.id,
      name: node.name,
      type: node.type,
      width: Math.round(node.width),
      height: Math.round(node.height),
    },
  });
}

figma.showUI(__html__, { width: 440, height: 590 });
sendSelectionStatus();
figma.on('selectionchange', sendSelectionStatus);

figma.ui.onmessage = async (msg: { type: string; scale?: number; jsonText?: string }) => {
  if (msg.type === 'close') {
    figma.closePlugin();
    return;
  }

  if (msg.type === 'sync-variables') {
    try {
      const res = await syncVariablesFromDesignSystem(msg.jsonText ?? '');
      figma.ui.postMessage({ type: 'sync-result', payload: res });
    } catch (error) {
      figma.ui.postMessage({
        type: 'sync-error',
        message: error instanceof Error ? error.message : String(error),
      });
    }
    return;
  }

  if (msg.type !== 'export-selected') return;

  const selection = figma.currentPage.selection;
  if (selection.length === 0) {
    figma.ui.postMessage({ type: 'export-error', message: '请先在画布中选中 1 个用例根 Frame / Component。' });
    return;
  }

  const node = selection[0];
  const scale = msg.scale === 2 ? 2 : 1;

  try {
    const restJsonObj = await node.exportAsync({ format: 'JSON_REST_V1' });
    const pngBytes = await node.exportAsync({
      format: 'PNG',
      constraint: { type: 'SCALE', value: scale },
    });
    const { assets, audit } = await auditAndCollectAssets(node);

    figma.ui.postMessage({
      type: 'export-result',
      payload: {
        frameName: node.name,
        nodeId: node.id,
        width: Math.round(node.width),
        height: Math.round(node.height),
        scale,
        restJsonString: JSON.stringify(restJsonObj, null, 2),
        pngBytes,
        assets,
        audit,
      },
    });
  } catch (error) {
    figma.ui.postMessage({
      type: 'export-error',
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
