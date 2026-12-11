// Helpers shared by the Defense in Depth part-b lesson files (embedded operating system security).

import type { CodeBlock, CodeStatus } from '../../../core/types.ts';

/** Optional fields of a code block. */
export type CodeExtra = Partial<Pick<CodeBlock, 'lang' | 'caption' | 'explain'>>;

/** Source text as a raw string: backslashes stay as typed, the leading newline is dropped. */
export const C = (strings: TemplateStringsArray, ...vals: unknown[]) => String.raw(strings, ...vals).replace(/^\n/, '');

/** A code block. `status` is one of host-tested / reviewed / pseudo; `extra.lang` overrides the language. */
export const code = (src: string, status: CodeStatus, extra: CodeExtra = {}): CodeBlock => ({
  t: 'code',
  lang: 'c',
  code: src,
  status,
  ...extra,
});

export const SCOPE = `Practice for this lesson is on paper, in a host build on your own computer, or on a board or Linux image that you own. The products described are fictional. Nothing here is a procedure for equipment that belongs to someone else.`;
