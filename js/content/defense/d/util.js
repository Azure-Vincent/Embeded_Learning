// Helpers shared by the part-d lesson files.

/** Source text as a raw string: backslashes stay as typed, the leading newline is dropped. */
export const C = (strings, ...vals) => String.raw(strings, ...vals).replace(/^\n/, '');

/** A code block. `status` is one of host-tested / reviewed / pseudo. */
export const code = (src, status, extra = {}) => ({ t: 'code', lang: 'c', code: src, status, ...extra });

export const PAPER = `Practice for this lesson is on paper and on your own projects. The products, components and version strings in the examples are fictional.`;
