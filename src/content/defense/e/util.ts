// Helpers shared by the part-e lesson files.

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

/** A C code block. `status` is one of host-tested / interp / reviewed / hw / pseudo. */
export const code = (src: string, status: CodeStatus, extra: CodeExtra = {}): CodeBlock => ({
  t: 'code',
  lang: 'c',
  code: src,
  status,
  ...extra,
});

/** A widget block. */
export const widget = <P>(name: string, props: P, caption?: string, title?: string): WidgetBlock<P> => ({
  t: 'widget',
  name,
  props,
  ...(caption ? { caption } : {}),
  ...(title ? { title } : {}),
});

export const OWN = `Everything in this lesson is practised on paper, in the course's simulations, or on a device that you own or have written authorisation to examine. Opening, reading out or monitoring equipment that belongs to someone else without that authorisation is not part of this course.`;
