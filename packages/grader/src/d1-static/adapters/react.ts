import { readFileSync } from 'node:fs';
import ts from 'typescript';
import type { DesignSystemSpec } from '../../types.js';
import { parseCssDecls } from '../css.js';
import type { StaticAdapter, StaticElementFact, StaticFacts, StaticImportFact } from '../ir.js';
import {
  collectLocalConstMap,
  extractClassTokensFromExpr,
  extractInlineStylesFromExpr,
  resolveCanonicalComponent,
  splitClassString,
  unwrapExpression,
} from '../shared.js';

function getLine(sf: ts.SourceFile, pos: number): number {
  return sf.getLineAndCharacterOfPosition(pos).line + 1;
}

export function createReactAdapter(ds: DesignSystemSpec): StaticAdapter {
  return {
    stack: 'react',
    async extract(files: string[]): Promise<StaticFacts> {
      const imports: StaticImportFact[] = [];
      const elements: StaticElementFact[] = [];
      const cssDecls: StaticFacts['cssDecls'] = [];
      let dynamicUnresolvedCount = 0;

      for (const file of files) {
        const content = readFileSync(file, 'utf8');
        if (file.endsWith('.css')) {
          cssDecls.push(...parseCssDecls(content, file));
          continue;
        }
        if (!/\.(tsx?|jsx?)$/i.test(file)) continue;

        const scriptKind = file.endsWith('.tsx') || file.endsWith('.jsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
        const sf = ts.createSourceFile(file, content, ts.ScriptTarget.ES2022, true, scriptKind);
        const constMap = collectLocalConstMap(sf);
        const localToCanonical = new Map<string, string>();

        for (const stmt of sf.statements) {
          if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) continue;
          const source = stmt.moduleSpecifier.text;
          const clause = stmt.importClause;
          if (!clause) continue;

          const bindings: string[] = [];
          if (clause.name) {
            const local = clause.name.text;
            bindings.push(local);
            const canonical = resolveCanonicalComponent(source, 'default', ds);
            if (canonical) {
              localToCanonical.set(local, canonical);
              imports.push({ file, source, resolvedCanonical: canonical, localBindings: [local] });
            }
          }

          if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
            for (const spec of clause.namedBindings.elements) {
              const importedName = spec.propertyName ? spec.propertyName.text : spec.name.text;
              const local = spec.name.text;
              bindings.push(local);
              const canonical = resolveCanonicalComponent(source, importedName, ds);
              if (canonical) {
                localToCanonical.set(local, canonical);
                imports.push({ file, source, resolvedCanonical: canonical, localBindings: [local] });
              }
            }
          }

          if (bindings.length > 0 && !bindings.some((b) => localToCanonical.has(b))) {
            imports.push({ file, source, localBindings: bindings });
          }
        }

        function visit(node: ts.Node): void {
          if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
            const tag = node.tagName.getText(sf);
            const isCustomComponent = /^[A-Z]/.test(tag) || tag.includes('.');
            const resolvedCanonicalComponent = localToCanonical.get(tag);
            const props: Array<{ name: string; staticValue?: string }> = [];
            const classTokens: string[] = [];
            const inlineStyles: Array<{ prop: string; value: string }> = [];

            for (const attr of node.attributes.properties) {
              if (!ts.isJsxAttribute(attr)) continue;
              const attrName = attr.name.getText(sf);

              if (attrName === 'className' || attrName === 'class') {
                if (attr.initializer) {
                  if (ts.isStringLiteral(attr.initializer)) {
                    classTokens.push(...splitClassString(attr.initializer.text));
                  } else if (ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
                    const extracted = extractClassTokensFromExpr(attr.initializer.expression, constMap);
                    classTokens.push(...extracted.tokens);
                    dynamicUnresolvedCount += extracted.unresolved;
                  }
                }
                continue;
              }

              if (attrName === 'style') {
                if (attr.initializer && ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
                  inlineStyles.push(...extractInlineStylesFromExpr(attr.initializer.expression, constMap));
                }
                continue;
              }

              let staticValue: string | undefined;
              if (!attr.initializer) {
                staticValue = 'true';
              } else if (ts.isStringLiteral(attr.initializer)) {
                staticValue = attr.initializer.text;
              } else if (ts.isJsxExpression(attr.initializer) && attr.initializer.expression) {
                const inner = unwrapExpression(attr.initializer.expression);
                if (ts.isStringLiteral(inner) || ts.isNoSubstitutionTemplateLiteral(inner)) {
                  staticValue = inner.text;
                } else if (inner.kind === ts.SyntaxKind.TrueKeyword) {
                  staticValue = 'true';
                } else if (inner.kind === ts.SyntaxKind.FalseKeyword) {
                  staticValue = 'false';
                }
              }

              props.push(staticValue !== undefined ? { name: attrName, staticValue } : { name: attrName });
            }

            elements.push({
              file,
              line: getLine(sf, node.getStart(sf)),
              tag,
              isCustomComponent,
              resolvedCanonicalComponent,
              props,
              classTokens,
              inlineStyles,
            });
          }

          ts.forEachChild(node, visit);
        }

        visit(sf);
      }

      return { imports, elements, cssDecls, dynamicUnresolvedCount };
    },
  };
}
