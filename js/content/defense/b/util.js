// Helpers shared by the Defense in Depth part-b lesson files (embedded operating system security).

/** Source text as a raw string: backslashes stay as typed, the leading newline is dropped. */
export const C = (strings, ...vals) => String.raw(strings, ...vals).replace(/^\n/, '');

/** A code block. `status` is one of host-tested / reviewed / pseudo; `extra.lang` overrides the language. */
export const code = (src, status, extra = {}) => ({ t: 'code', lang: 'c', code: src, status, ...extra });

export const SCOPE = `Practice for this lesson is on paper, in a host build on your own computer, or on a board or Linux image that you own. The products described are fictional. Nothing here is a procedure for equipment that belongs to someone else.`;
