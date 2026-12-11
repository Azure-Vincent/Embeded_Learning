import a from './protocols/a.ts';
import b from './protocols/b.ts';
import c from './protocols/c.ts';
import labs from './protocols/labs.ts';
import meta from './protocols/meta.ts';

const parts = [a, b, c, labs, meta];
type Part = (typeof parts)[number];
/** Every key that at least one part declares. */
type PartKey = Part extends infer P ? (P extends Part ? keyof P : never) : never;
/** The element type of the arrays the parts hold under key K. */
type PartItem<K extends PartKey> = Part extends infer P
  ? P extends Partial<Record<K, readonly (infer E)[]>>
    ? E
    : never
  : never;
// Not every part has every key, so the implementation reads the parts through the common optional shape;
// the overload gives each call the element type of the key it asks for.
function cat<K extends PartKey>(k: K): PartItem<K>[];
function cat(k: string): unknown[] {
  return parts.flatMap((p: Partial<Record<string, unknown[]>>) => p[k] || []);
}
export default {
  id: 'protocols',
  title: 'Communication Protocols',
  track: 'hardware',
  requires: ['esp32'],
  tagline: 'UART, I2C, SPI, CAN and USB from the voltage on the wire up to framed, checked, retried messages.',
  intro: `Every embedded system is a set of chips talking to each other, and most bugs you will chase live on the wires between them. This section teaches each bus at two levels at once: what the voltages are doing, and what the bits mean. Then it builds upward: how to frame bytes into messages, protect them with a CRC, decide who may talk, and find the fault when a link is silent. Nothing here was measured on physical hardware; the interactive tools are simulations, and the two labs tell you what you should see on a real bench and how to check it.`,
  skills: cat('skills'),
  lessons: cat('lessons'),
  labs: cat('labs'),
  glossary: cat('glossary'),
  troubleshooting: cat('troubleshooting'),
  refs: cat('refs'),
};
