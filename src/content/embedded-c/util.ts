// Small helpers shared by the Embedded C section parts.

import type { CodeBlock, CodeStatus, WidgetBlock, WidgetProps } from '../../core/types.ts';

/** Optional fields of a code block. */
export type CodeExtra = Partial<Pick<CodeBlock, 'lang' | 'caption' | 'explain'>>;

/** C source as a raw string: backslashes stay as typed, the leading newline is dropped. */
export const C = (strings: TemplateStringsArray, ...vals: unknown[]) => String.raw(strings, ...vals).replace(/^\n/, '');

/** A c-lab widget block. */
export const clab = (props: WidgetProps, caption?: string): WidgetBlock => ({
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
