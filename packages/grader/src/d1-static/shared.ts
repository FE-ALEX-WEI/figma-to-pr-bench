import ts from 'typescript';
import type { DesignSystemSpec } from '../types.js';

export function toPascalCase(tag: string): string {
  if (!tag.includes('-')) return tag;
  return tag
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

export function camelToKebab(name: string): string {
  return name.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

export function splitClassString(raw: string): string[] {
  return raw
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizeImportSource(source: string): string {
  return source
    .replace(/\\/g, '/')
    .replace(/\.(tsx?|jsx?|vue)$/i, '')
    .replace(/\/index$/i, '');
}

export function resolveCanonicalComponent(
  source: string,
  importedName: string,
  ds: DesignSystemSpec,
): string | undefined {
  const norm = normalizeImportSource(source);
  for (const comp of ds.components) {
    const matchesSuffix = comp.importSuffixes.some((suffix) => {
      const cleanSuffix = normalizeImportSource(suffix);
      return norm === cleanSuffix || norm.endsWith(cleanSuffix);
    });
    if (!matchesSuffix) continue;

    const isBarrel = norm.endsWith('/components/ui');
    if (isBarrel) {
      if (importedName === comp.canonicalName || comp.aliases.includes(importedName)) {
        return comp.canonicalName;
      }
      continue;
    }

    if (
      importedName === 'default' ||
      importedName === comp.canonicalName ||
      comp.aliases.includes(importedName)
    ) {
      return comp.canonicalName;
    }
  }
  return undefined;
}

export function unwrapExpression(expr: ts.Expression): ts.Expression {
  let curr = expr;
  while (true) {
    if (ts.isParenthesizedExpression(curr)) {
      curr = curr.expression;
    } else if (ts.isAsExpression(curr) || ts.isTypeAssertionExpression(curr) || ts.isSatisfiesExpression(curr)) {
      curr = curr.expression;
    } else if (ts.isNonNullExpression(curr)) {
      curr = curr.expression;
    } else {
      return curr;
    }
  }
}

export function collectLocalConstMap(sf: ts.SourceFile): Map<string, ts.Expression> {
  const map = new Map<string, ts.Expression>();
  function visit(node: ts.Node): void {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      map.set(node.name.text, node.initializer);
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
  return map;
}

export function extractClassTokensFromExpr(
  rawExpr: ts.Expression,
  constMap: Map<string, ts.Expression>,
  visited: Set<string> = new Set(),
): { tokens: string[]; unresolved: number } {
  const expr = unwrapExpression(rawExpr);

  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return { tokens: splitClassString(expr.text), unresolved: 0 };
  }

  if (ts.isTemplateExpression(expr)) {
    const tokens: string[] = [...splitClassString(expr.head.text)];
    let unresolved = 0;
    const headEndsTight = expr.head.text.length > 0 && !/\s$/.test(expr.head.text);

    for (const span of expr.templateSpans) {
      const sub = extractClassTokensFromExpr(span.expression, constMap, visited);
      if (headEndsTight && sub.tokens.length === 0) {
        unresolved += 1;
      } else {
        tokens.push(...sub.tokens);
        unresolved += sub.unresolved;
      }
      tokens.push(...splitClassString(span.literal.text));
    }
    return { tokens, unresolved };
  }

  if (ts.isConditionalExpression(expr)) {
    const t = extractClassTokensFromExpr(expr.whenTrue, constMap, visited);
    const f = extractClassTokensFromExpr(expr.whenFalse, constMap, visited);
    return { tokens: [...t.tokens, ...f.tokens], unresolved: t.unresolved + f.unresolved };
  }

  if (ts.isBinaryExpression(expr)) {
    const op = expr.operatorToken.kind;
    if (
      op === ts.SyntaxKind.AmpersandAmpersandToken ||
      op === ts.SyntaxKind.BarBarToken ||
      op === ts.SyntaxKind.QuestionQuestionToken ||
      op === ts.SyntaxKind.PlusToken
    ) {
      if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
        return extractClassTokensFromExpr(expr.right, constMap, visited);
      }
      const l = extractClassTokensFromExpr(expr.left, constMap, visited);
      const r = extractClassTokensFromExpr(expr.right, constMap, visited);
      return { tokens: [...l.tokens, ...r.tokens], unresolved: l.unresolved + r.unresolved };
    }
  }

  if (ts.isArrayLiteralExpression(expr)) {
    const tokens: string[] = [];
    let unresolved = 0;
    for (const elem of expr.elements) {
      if (ts.isSpreadElement(elem)) {
        const sub = extractClassTokensFromExpr(elem.expression, constMap, visited);
        tokens.push(...sub.tokens);
        unresolved += sub.unresolved;
      } else {
        const sub = extractClassTokensFromExpr(elem, constMap, visited);
        tokens.push(...sub.tokens);
        unresolved += sub.unresolved;
      }
    }
    return { tokens, unresolved };
  }

  if (ts.isObjectLiteralExpression(expr)) {
    const tokens: string[] = [];
    let unresolved = 0;
    for (const prop of expr.properties) {
      if (ts.isPropertyAssignment(prop)) {
        if (ts.isIdentifier(prop.name)) {
          tokens.push(...splitClassString(prop.name.text));
        } else if (ts.isStringLiteral(prop.name) || ts.isNoSubstitutionTemplateLiteral(prop.name)) {
          tokens.push(...splitClassString(prop.name.text));
        } else if (ts.isComputedPropertyName(prop.name)) {
          const sub = extractClassTokensFromExpr(prop.name.expression, constMap, visited);
          tokens.push(...sub.tokens);
          unresolved += sub.unresolved;
        }
      } else if (ts.isShorthandPropertyAssignment(prop)) {
        tokens.push(prop.name.text);
      } else if (ts.isSpreadAssignment(prop)) {
        const sub = extractClassTokensFromExpr(prop.expression, constMap, visited);
        tokens.push(...sub.tokens);
        unresolved += sub.unresolved;
      }
    }
    return { tokens, unresolved };
  }

  if (ts.isCallExpression(expr)) {
    const tokens: string[] = [];
    let unresolved = 0;
    for (const arg of expr.arguments) {
      const sub = extractClassTokensFromExpr(arg, constMap, visited);
      tokens.push(...sub.tokens);
      unresolved += sub.unresolved;
    }
    return { tokens, unresolved };
  }

  if (ts.isIdentifier(expr)) {
    if (expr.text === 'undefined' || expr.text === 'null') {
      return { tokens: [], unresolved: 0 };
    }
    if (!visited.has(expr.text) && constMap.has(expr.text)) {
      const nextVisited = new Set(visited);
      nextVisited.add(expr.text);
      return extractClassTokensFromExpr(constMap.get(expr.text)!, constMap, nextVisited);
    }
    return { tokens: [], unresolved: 1 };
  }

  if (
    expr.kind === ts.SyntaxKind.NullKeyword ||
    expr.kind === ts.SyntaxKind.TrueKeyword ||
    expr.kind === ts.SyntaxKind.FalseKeyword
  ) {
    return { tokens: [], unresolved: 0 };
  }

  return { tokens: [], unresolved: 1 };
}

export function extractInlineStylesFromExpr(
  rawExpr: ts.Expression,
  constMap: Map<string, ts.Expression>,
  visited: Set<string> = new Set(),
): Array<{ prop: string; value: string }> {
  const expr = unwrapExpression(rawExpr);

  if (ts.isIdentifier(expr) && !visited.has(expr.text) && constMap.has(expr.text)) {
    const nextVisited = new Set(visited);
    nextVisited.add(expr.text);
    return extractInlineStylesFromExpr(constMap.get(expr.text)!, constMap, nextVisited);
  }

  if (ts.isArrayLiteralExpression(expr)) {
    return expr.elements.flatMap((el) => extractInlineStylesFromExpr(el, constMap, visited));
  }

  if (!ts.isObjectLiteralExpression(expr)) return [];

  const styles: Array<{ prop: string; value: string }> = [];
  for (const prop of expr.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    let rawKey: string | undefined;
    if (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) || ts.isNoSubstitutionTemplateLiteral(prop.name)) {
      rawKey = prop.name.text;
    }
    if (!rawKey) continue;

    const valExpr = unwrapExpression(prop.initializer);
    let rawVal: string | undefined;
    if (ts.isStringLiteral(valExpr) || ts.isNoSubstitutionTemplateLiteral(valExpr)) {
      rawVal = valExpr.text.trim();
    } else if (ts.isNumericLiteral(valExpr)) {
      rawVal = `${valExpr.text}px`;
    }
    if (rawVal !== undefined) {
      styles.push({ prop: camelToKebab(rawKey), value: rawVal });
    }
  }

  return styles;
}

export function parseTsExpression(code: string): ts.Expression | null {
  const sf = ts.createSourceFile('__expr__.ts', `(${code})`, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  const stmt = sf.statements[0];
  if (stmt && ts.isExpressionStatement(stmt)) {
    return unwrapExpression(stmt.expression);
  }
  return null;
}
