// Hardware debugging and reverse engineering. Content lives in js/content/debugging/*.js.
import a from './debugging/part-a.ts';
import b from './debugging/part-b.ts';
import c from './debugging/part-c.ts';
import labs from './debugging/labs.ts';

const parts = [a, b, c, labs];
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
  id: 'debugging',
  title: 'Hardware Debugging',
  track: 'hardware',
  requires: ['embedded-c', 'protocols'],
  tagline: 'Bench instruments, debug ports, GDB and firmware analysis: finding out what a board is really doing.',
  intro: `Debugging is measurement. This section starts with the instruments on the bench (multimeter, oscilloscope, logic analyser), moves to the interfaces that let you stop a processor and look inside it (UART consoles, JTAG, SWD, OpenOCD, GDB), and ends with reading firmware itself: file formats, extraction and disassembly.

The same skills are used by engineers fixing their own boards and by security researchers examining someone else's. Every analysis technique here is taught on hardware you own or on the synthetic firmware images bundled with this app, and each one is paired with what a designer does to protect a product against it.

Nothing in this section was run on physical hardware. Command transcripts marked as host-tested were produced on an x86-64 Linux host with gcc, binutils and gdb, using the small programs in \`examples/debugging/\`. Transcripts for boards are written from vendor documentation and say what you should expect to see.`,
  skills: cat('skills'),
  lessons: cat('lessons'),
  labs: cat('labs'),
  glossary: cat('glossary'),
  troubleshooting: cat('troubleshooting'),
  refs: cat('refs'),
};
