import { readFileSync } from 'node:fs';
import {
  NodeTypes,
  parse as parseTemplate,
  type AttributeNode,
  type DirectiveNode,
  type ElementNode,
  type TemplateChildNode,
} from '@vue/compiler-dom';
import { parse as parseSfc } from '@vue/compiler-sfc';
import ts from 'typescript';
import type { DesignSystemSpec } from '../../types.js';
import { parseCssDecls, parseInlineStyleString } from '../css.js';
import type { StaticAdapter, StaticElementFact, StaticFacts, StaticImportFact } from '../ir.js';
import {
  collectLocalConstMap,
  extractClassTokensFromExpr,
  extractInlineStylesFromExpr,
  parseTsExpression,
  resolveCanonicalComponent,
  splitClassString,
  toPascalCase,
  unwrapExpression,
} from '../shared.js';

export function createVueAdapter(ds: DesignSystemSpec): StaticAdapter {
  return {
    stack: 'vue',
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
        if (/\.ts$/i.test(file)) {
          // Helper .ts files in Vue submissions may hold className strings or constants, though unlikely JSX.
          const sf = ts.createSourceFile(file, content, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
          for (const stmt of sf.statements) {
            if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) continue;
            const source = stmt.moduleSpecifier.text;
            const clause = stmt.importClause;
            if (!clause) continue;
            if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
              for (const spec of clause.namedBindings.elements) {
                const importedName = spec.propertyName ? spec.propertyName.text : spec.name.text;
                const local = spec.name.text;
                const canonical = resolveCanonicalComponent(source, importedName, ds);
                imports.push({
                  file,
                  source,
                  resolvedCanonical: canonical,
                  localBindings: [local],
                });
              }
            }
          }
          continue;
        }
        if (!file.endsWith('.vue')) continue;

        const { descriptor } = parseSfc(content, { filename: file });
        const constMap = new Map<string, ts.Expression>();
        const localToCanonical = new Map<string, string>();

        for (const block of [descriptor.scriptSetup, descriptor.script]) {
          if (!block?.content) continue;
          const sf = ts.createSourceFile(
            file,
            block.content,
            ts.ScriptTarget.ES2022,
            true,
            block.lang === 'ts' ? ts.ScriptKind.TS : ts.ScriptKind.JS,
          );
          for (const [k, v] of collectLocalConstMap(sf)) {
            constMap.set(k, v);
          }

          for (const stmt of sf.statements) {
            if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) continue;
            const source = stmt.moduleSpecifier.text;
            const clause = stmt.importClause;
            if (!clause) continue;

            if (clause.name) {
              const local = clause.name.text;
              const canonical = resolveCanonicalComponent(source, 'default', ds);
              if (canonical) {
                localToCanonical.set(toPascalCase(local), canonical);
                imports.push({ file, source, resolvedCanonical: canonical, localBindings: [local] });
              } else {
                imports.push({ file, source, localBindings: [local] });
              }
            }

            if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
              for (const spec of clause.namedBindings.elements) {
                const importedName = spec.propertyName ? spec.propertyName.text : spec.name.text;
                const local = spec.name.text;
                const canonical = resolveCanonicalComponent(source, importedName, ds);
                if (canonical) {
                  localToCanonical.set(toPascalCase(local), canonical);
                  imports.push({ file, source, resolvedCanonical: canonical, localBindings: [local] });
                } else {
                  imports.push({ file, source, localBindings: [local] });
                }
              }
            }
          }
        }

        if (descriptor.template?.content) {
          const templateStartOffset = descriptor.template.loc.start.line - 1;
          const templateAst = parseTemplate(descriptor.template.content);

          const walkTemplate = (node: TemplateChildNode): void => {
            if (node.type === NodeTypes.ELEMENT) {
              const el = node as ElementNode;
              const rawTag = el.tag;
              const normalizedTag = toPascalCase(rawTag);
              const isCustomComponent =
                /^[A-Z]/.test(rawTag) || rawTag.includes('-') || localToCanonical.has(normalizedTag);
              const resolvedCanonicalComponent = localToCanonical.get(normalizedTag);
              const props: Array<{ name: string; staticValue?: string }> = [];
              const classTokens: string[] = [];
              const inlineStyles: Array<{ prop: string; value: string }> = [];

              for (const prop of el.props) {
                if (prop.type === NodeTypes.ATTRIBUTE) {
                  const attr = prop as AttributeNode;
                  if (attr.name === 'class') {
                    if (attr.value?.content) classTokens.push(...splitClassString(attr.value.content));
                  } else if (attr.name === 'style') {
                    if (attr.value?.content) inlineStyles.push(...parseInlineStyleString(attr.value.content));
                  } else {
                    props.push(
                      attr.value !== undefined
                        ? { name: attr.name, staticValue: attr.value.content }
                        : { name: attr.name, staticValue: 'true' },
                    );
                  }
                } else if (prop.type === NodeTypes.DIRECTIVE) {
                  const dir = prop as DirectiveNode;
                  if (dir.name === 'bind' && dir.arg && dir.arg.type === NodeTypes.SIMPLE_EXPRESSION && dir.exp && dir.exp.type === NodeTypes.SIMPLE_EXPRESSION) {
                    const argName = dir.arg.content;
                    const parsedExpr = parseTsExpression(dir.exp.content);
                    if (argName === 'class') {
                      if (parsedExpr) {
                        const extracted = extractClassTokensFromExpr(parsedExpr, constMap);
                        classTokens.push(...extracted.tokens);
                        dynamicUnresolvedCount += extracted.unresolved;
                      } else {
                        dynamicUnresolvedCount += 1;
                      }
                    } else if (argName === 'style') {
                      if (parsedExpr) {
                        inlineStyles.push(...extractInlineStylesFromExpr(parsedExpr, constMap));
                      }
                    } else {
                      let staticValue: string | undefined;
                      if (parsedExpr) {
                        const inner = unwrapExpression(parsedExpr);
                        if (ts.isStringLiteral(inner) || ts.isNoSubstitutionTemplateLiteral(inner)) {
                          staticValue = inner.text;
                        } else if (inner.kind === ts.SyntaxKind.TrueKeyword) {
                          staticValue = 'true';
                        } else if (inner.kind === ts.SyntaxKind.FalseKeyword) {
                          staticValue = 'false';
                        }
                      }
                      props.push(staticValue !== undefined ? { name: argName, staticValue } : { name: argName });
                    }
                  }
                }
              }

              elements.push({
                file,
                line: el.loc.start.line + templateStartOffset,
                tag: rawTag,
                isCustomComponent,
                resolvedCanonicalComponent,
                props,
                classTokens,
                inlineStyles,
              });

              for (const child of el.children) walkTemplate(child);
            } else if ('children' in node && Array.isArray(node.children)) {
              for (const child of node.children) {
                walkTemplate(child as TemplateChildNode);
              }
            }
          };

          for (const child of templateAst.children) {
            walkTemplate(child);
          }
        }

        for (const styleBlock of descriptor.styles) {
          cssDecls.push(...parseCssDecls(styleBlock.content, file, styleBlock.loc.start.line - 1));
        }
      }

      return { imports, elements, cssDecls, dynamicUnresolvedCount };
    },
  };
}
