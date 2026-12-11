// Helpers shared by the part-c lesson files.

import type { CodeBlock, CodeStatus, WidgetBlock, WidgetProps } from '../../../core/types.ts';
import type { WidgetName } from '../../../widgets/registry.ts';

/** Optional fields of a code block. */
export type CodeExtra = Partial<Pick<CodeBlock, 'lang' | 'caption' | 'explain'>>;

/** C source as a raw string: backslashes stay as typed, the leading newline is dropped. */
export const C = (strings: TemplateStringsArray, ...vals: unknown[]) => String.raw(strings, ...vals).replace(/^\n/, '');

/** A code block. `status` is one of host-tested / reviewed / pseudo. */
export const code = (src: string, status: CodeStatus, extra: CodeExtra = {}): CodeBlock => ({
  t: 'code',
  lang: 'c',
  code: src,
  status,
  ...extra,
});

/** A widget block. */
export const widget = (name: WidgetName, props: WidgetProps, caption?: string, title?: string): WidgetBlock => ({
  t: 'widget',
  name,
  props,
  ...(caption ? { caption } : {}),
  ...(title ? { title } : {}),
});

export const SCOPE = `Practice for this lesson is on paper, in the app's simulations and, if you want to go further, on hardware and networks you own. The devices described are fictional. Nothing here is a procedure for equipment that belongs to someone else.`;
