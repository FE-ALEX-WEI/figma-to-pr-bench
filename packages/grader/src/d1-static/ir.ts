export type StackKind = 'react' | 'vue';

export interface StaticImportFact {
  file: string;
  source: string;
  resolvedCanonical?: string;
  localBindings: string[];
}

export interface StaticElementFact {
  file: string;
  line: number;
  tag: string;
  isCustomComponent: boolean;
  resolvedCanonicalComponent?: string;
  props: Array<{ name: string; staticValue?: string }>;
  classTokens: string[];
  inlineStyles: Array<{ prop: string; value: string }>;
}

export interface StaticCssDeclFact {
  file: string;
  line: number;
  prop: string;
  value: string;
  important: boolean;
}

export interface StaticFacts {
  imports: StaticImportFact[];
  elements: StaticElementFact[];
  cssDecls: StaticCssDeclFact[];
  dynamicUnresolvedCount: number;
}

export interface StaticAdapter {
  readonly stack: StackKind;
  extract(files: string[]): Promise<StaticFacts>;
}
