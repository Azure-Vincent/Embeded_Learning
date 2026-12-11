// Helpers shared by the part-d lesson files.

import type { CodeBlock, CodeStatus } from '../../../core/types.ts';

/** Optional fields of a code block. */
export type CodeExtra = Partial<Pick<CodeBlock, 'lang' | 'caption' | 'explain'>>;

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
