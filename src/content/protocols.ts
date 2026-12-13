import a from './protocols/a.ts';
import b from './protocols/b.ts';
import c from './protocols/c.ts';
import labs from './protocols/labs.ts';
import meta from './protocols/meta.ts';
import type { Section } from '../core/types.ts';
import type { SectionPart } from './part.ts';

const parts: SectionPart[] = [a, b, c, labs, meta];
// Not every part has every list, so the implementation reads the parts through the common optional shape;
// the overload gives each call the list type of the key it asks for.
function cat<K extends keyof SectionPart>(k: K): NonNullable<SectionPart[K]>;
function cat(k: keyof SectionPart): unknown[] {
  return parts.flatMap((p: Partial<Record<keyof SectionPart, unknown[]>>) => p[k] || []);
}

const section: Section = {
  id: 'protocols',
  title: 'Communication Protocols',
  track: 'hardware',
  requires: ['esp32'],
  tagline:
    'UART, I2C, SPI, CAN and USB, starting from the voltage on the wire and working up to messages that are framed, checked and retried.',
  intro: `Every embedded system is a set of chips talking to each other, and most of the bugs you'll chase live on the wires between them. So in this section you'll learn each bus at two levels at once: what the voltages are doing, and what the bits mean.

From there we build upward. You'll see how to frame bytes into messages, how to protect them with a CRC, how a bus decides who may talk, and how to find the fault when a link is silent.

One thing to know before you start: nothing here was measured on physical hardware. The interactive tools are simulations, and the two labs tell you what you should see on a real bench and how to check it.`,
  skills: cat('skills'),
  lessons: cat('lessons'),
  labs: cat('labs'),
  glossary: cat('glossary'),
  troubleshooting: cat('troubleshooting'),
  refs: cat('refs'),
};
export default section;
