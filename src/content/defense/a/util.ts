// Helpers shared by the part-a (Hardware Security) lesson files.

/** C source as a raw string: backslashes stay as typed, the leading newline is dropped. */
export const C = (strings, ...vals) => String.raw(strings, ...vals).replace(/^\n/, '');

/** A C code block. `status` is one of host-tested / reviewed / pseudo. */
export const code = (src, status, extra = {}) => ({ t: 'code', lang: 'c', code: src, status, ...extra });

/** A widget block. */
export const widget = (name, props, caption, title) => ({
  t: 'widget',
  name,
  props,
  ...(caption ? { caption } : {}),
  ...(title ? { title } : {}),
});

export const FICTIONAL = `The boards and products in this lesson are fictional and exist only for practice. Apply the method on paper, in the app's simulations, or to hardware you own.`;
