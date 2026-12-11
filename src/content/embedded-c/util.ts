// Small helpers shared by the Embedded C section parts.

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

export interface WidgetBlock<P> {
  t: 'widget';
  name: string;
  props: P;
  caption?: string;
  title?: string;
}

/** C source as a raw string: backslashes stay as typed, the leading newline is dropped. */
export const C = (strings: TemplateStringsArray, ...vals: unknown[]) => String.raw(strings, ...vals).replace(/^\n/, '');

/** A c-lab widget block. */
export const clab = <P>(props: P, caption?: string): WidgetBlock<P> => ({
  t: 'widget',
  name: 'c-lab',
  props,
  ...(caption ? { caption } : {}),
});

/** A C code block. `status` is one of host-tested / interp / reviewed / hw / pseudo. */
export const code = (src: string, status: CodeStatus, extra: CodeExtra = {}): CodeBlock => ({
  t: 'code',
  lang: 'c',
  code: src,
  status,
  ...extra,
});
