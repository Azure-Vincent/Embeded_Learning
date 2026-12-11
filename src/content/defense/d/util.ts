// Helpers shared by the part-d lesson files.

/** How a code sample was verified. */
export type CodeStatus = 'host-tested' | 'interp' | 'idf-built' | 'idf-checked' | 'reviewed' | 'hw' | 'pseudo';

/** Optional fields of a code block. */
export interface CodeExtra {
  lang?: string;
  caption?: string;
  explain?: { lines: string; md: string }[];
}

export interface CodeBlock extends CodeExtra {
  t: 'code';
  lang: string;
  code: string;
  status: CodeStatus;
}

/** Source text as a raw string: backslashes stay as typed, the leading newline is dropped. */
export const C = (strings: TemplateStringsArray, ...vals: unknown[]) => String.raw(strings, ...vals).replace(/^\n/, '');

/** A code block. `status` is one of host-tested / reviewed / pseudo. */
export const code = (src: string, status: CodeStatus, extra: CodeExtra = {}): CodeBlock => ({
  t: 'code',
  lang: 'c',
  code: src,
  status,
  ...extra,
});

export const PAPER = `Practice for this lesson is on paper and on your own projects. The products, components and version strings in the examples are fictional.`;
