// Hardware debugging and reverse engineering. Content lives in js/content/debugging/*.js.
import a from './debugging/part-a.ts';
import b from './debugging/part-b.ts';
import c from './debugging/part-c.ts';
import labs from './debugging/labs.ts';
import type { Section } from '../core/types.ts';
import type { SectionPart } from './part.ts';

const parts: SectionPart[] = [a, b, c, labs];
// Not every part has every list, so the implementation reads the parts through the common optional shape;
// the overload gives each call the list type of the key it asks for.
function cat<K extends keyof SectionPart>(k: K): NonNullable<SectionPart[K]>;
function cat(k: keyof SectionPart): unknown[] {
  return parts.flatMap((p: Partial<Record<keyof SectionPart, unknown[]>>) => p[k] || []);
}

const section: Section = {
  id: 'debugging',
  title: 'Hardware Debugging',
  track: 'hardware',
  requires: ['embedded-c', 'protocols'],
  tagline: `How to find out what a board is really doing, using bench instruments, debug ports, GDB and firmware analysis.`,
  intro: `When a board misbehaves, you find the cause by measuring, and this section teaches you what to measure with. We start with the instruments on the bench: the multimeter, the oscilloscope and the logic analyser. Then we move to the interfaces that let you stop a processor and look inside it (UART consoles, JTAG, SWD, OpenOCD, GDB). We end with reading the firmware itself: file formats, extraction and disassembly.

Engineers fixing their own boards use these skills, and so do security researchers examining someone else's. Every analysis technique here is taught on hardware you own or on the synthetic firmware images bundled with this app. Each one is also paired with what a designer does to protect a product against it.

Nothing in this section was run on physical hardware. Command transcripts marked as host-tested were produced on an x86-64 Linux host with gcc, binutils and gdb, using the small programs in \`examples/debugging/\`. Transcripts for boards are written from vendor documentation, and they say what you should expect to see.`,
  skills: cat('skills'),
  lessons: cat('lessons'),
  labs: cat('labs'),
  glossary: cat('glossary'),
  troubleshooting: cat('troubleshooting'),
  refs: cat('refs'),
};
export default section;
