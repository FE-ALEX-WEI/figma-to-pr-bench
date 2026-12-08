import postcss from 'postcss';
import type { StaticCssDeclFact } from './ir.js';

export function parseCssDecls(
  cssText: string,
  file: string,
  lineOffset = 0,
): StaticCssDeclFact[] {
  const decls: StaticCssDeclFact[] = [];
  if (!cssText.trim()) return decls;

  try {
    const root = postcss.parse(cssText, { from: file });
    root.walkDecls((decl) => {
      decls.push({
        file,
        line: (decl.source?.start?.line ?? 1) + lineOffset,
        prop: decl.prop.toLowerCase(),
        value: decl.value.trim(),
        important: decl.important === true,
      });
    });
  } catch {
    // Malformed CSS will be caught by Gate vite build; do not crash static extractor.
  }

  return decls;
}

export function parseInlineStyleString(
  styleAttr: string,
): Array<{ prop: string; value: string }> {
  const out: Array<{ prop: string; value: string }> = [];
  if (!styleAttr.trim()) return out;

  try {
    const root = postcss.parse(`div { ${styleAttr} }`);
    root.walkDecls((decl) => {
      out.push({
        prop: decl.prop.toLowerCase(),
        value: decl.important ? `${decl.value.trim()} !important` : decl.value.trim(),
      });
    });
  } catch {
    for (const part of styleAttr.split(';')) {
      const idx = part.indexOf(':');
      if (idx > 0) {
        const prop = part.slice(0, idx).trim().toLowerCase();
        const value = part.slice(idx + 1).trim();
        if (prop && value) out.push({ prop, value });
      }
    }
  }

  return out;
}
