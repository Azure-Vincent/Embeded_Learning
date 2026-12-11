import a from './rtos/part-a.ts';
import b from './rtos/part-b.ts';
import c from './rtos/part-c.ts';
import d from './rtos/part-d.ts';

const parts = [a, b, c, d];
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
  id: 'rtos',
  title: 'Real-Time Systems',
  track: 'programming',
  requires: ['embedded-c', 'esp32'],
  tagline:
    'From a superloop to a measured multitasking design: scheduling, interrupts, shared state, and proving that deadlines are met.',
  intro: `A microcontroller has one processor (sometimes two) and many things to do, some of which cannot wait. This section is about deciding what runs when. It starts with what you can do with no operating system at all, then opens up FreeRTOS — the kernel that ESP-IDF builds on — far enough that you can predict a schedule on paper, find a race condition by reading, and explain a deadlock from a lock order. Code examples are ESP-IDF flavoured FreeRTOS, written against the documentation and not run on a board here; the simulators let you step through schedules and interleavings that are hard to catch on real hardware.`,
  skills: cat('skills'),
  lessons: cat('lessons'),
  labs: cat('labs'),
  glossary: cat('glossary'),
  troubleshooting: cat('troubleshooting'),
  refs: cat('refs'),
};
