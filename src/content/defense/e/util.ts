// Helpers shared by the part-e lesson files.

/** C source as a raw string: backslashes stay as typed, the leading newline is dropped. */
export const C = (strings, ...vals) => String.raw(strings, ...vals).replace(/^\n/, '');

/** A C code block. `status` is one of host-tested / interp / reviewed / hw / pseudo. */
export const code = (src, status, extra = {}) => ({ t: 'code', lang: 'c', code: src, status, ...extra });

/** A widget block. */
export const widget = (name, props, caption, title) => ({
  t: 'widget',
  name,
  props,
  ...(caption ? { caption } : {}),
  ...(title ? { title } : {}),
});

export const OWN = `Everything in this lesson is practised on paper, in the course's simulations, or on a device that you own or have written authorisation to examine. Opening, reading out or monitoring equipment that belongs to someone else without that authorisation is not part of this course.`;
